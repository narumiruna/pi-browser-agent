import type { AgentMessage, ThinkingLevel } from "@earendil-works/pi-agent-core"
import { type SessionDomain, validDomain } from "./session-domain.js"
import {
  getTreePath,
  isSessionMessage,
  type SessionTree,
  syncSessionTree,
  validateSessionTree,
} from "./session-tree.js"

const DATABASE_NAME = "pi-browser-agent-sessions"
const DATABASE_VERSION = 1
const STORE_NAME = "sessions"
export const MAX_SESSIONS = 50
export const MAX_SESSION_BYTES = 5 * 1024 * 1024

export type SessionStatus = "idle" | "interrupted" | "running"

export interface SessionRecord extends SessionSummary {
  schemaVersion: 1
  model: { provider: string; id: string; thinkingLevel: ThinkingLevel }
  messages: AgentMessage[]
  tree?: SessionTree
}

export interface SessionSummary {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  status: SessionStatus
  domain?: SessionDomain
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"))
  })
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"))
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"))
  })
}

function isSessionSummary(value: unknown): value is SessionSummary {
  if (typeof value !== "object" || value === null) return false
  const record = value as Partial<SessionSummary>
  return (
    typeof record.id === "string" &&
    typeof record.title === "string" &&
    Number.isFinite(record.createdAt) &&
    Number.isFinite(record.updatedAt) &&
    ["idle", "interrupted", "running"].includes(record.status ?? "")
  )
}

function isSessionRecord(value: unknown): value is SessionRecord {
  if (!isSessionSummary(value)) return false
  const record = value as Partial<SessionRecord>
  return (
    record.schemaVersion === 1 &&
    Array.isArray(record.messages) &&
    typeof record.model === "object" &&
    record.model !== null &&
    typeof record.model.provider === "string" &&
    typeof record.model.id === "string"
  )
}

function assertValidTreeRecord(value: unknown): void {
  if (typeof value !== "object" || value === null || !("tree" in value)) return
  const record = value as SessionRecord
  if (!validateSessionTree(record.tree)) throw new Error("Invalid session tree in saved session")
  if (!Array.isArray(record.messages)) {
    throw new Error("Session tree active messages do not match the saved session")
  }
  const projection =
    record.messages[0]?.role === "system" ? record.messages.slice(1) : record.messages
  if (getTreePath(record.tree).length !== projection.length) {
    throw new Error("Session tree active messages do not match the saved session")
  }
  try {
    syncSessionTree(record.tree, record.messages)
  } catch {
    throw new Error("Session tree active messages do not match the saved session")
  }
}

export class SessionSizeLimitError extends Error {
  constructor() {
    super(`Session exceeds the ${MAX_SESSION_BYTES / 1024 / 1024} MB storage limit`)
    this.name = "SessionSizeLimitError"
  }
}

export function sessionByteLength(record: SessionRecord): number {
  return new TextEncoder().encode(JSON.stringify(record)).byteLength
}

function fitsSession(record: SessionRecord): boolean {
  // Reserve room for recovery without dropping messages or rewriting the tree.
  return (
    sessionByteLength(
      record.status === "running" ? { ...record, status: "interrupted" } : record,
    ) <= MAX_SESSION_BYTES
  )
}

/** On a write candidate, drop the optional label before considering any loss of history. */
export function assertSessionSize(candidate: SessionRecord): void {
  if (fitsSession(candidate)) return
  if (candidate.domain !== undefined) {
    delete candidate.domain
    if (fitsSession(candidate)) return
  }
  throw new SessionSizeLimitError()
}

export function compactSession(record: SessionRecord): {
  record: SessionRecord
  removedImages: number
  removedMessages: number
} {
  if ("tree" in record) {
    const candidate = structuredClone(record)
    assertSessionSize(candidate)
    assertValidTreeRecord(candidate)
    return { record: candidate, removedImages: 0, removedMessages: 0 }
  }
  const compacted = structuredClone(record)
  if (compacted.domain !== undefined && !fitsSession(compacted)) {
    delete compacted.domain
    if (fitsSession(compacted)) return { record: compacted, removedImages: 0, removedMessages: 0 }
  }
  let removedImages = 0
  for (const message of compacted.messages) {
    const value = message as unknown as { content?: unknown }
    if (!Array.isArray(value.content)) continue
    for (let index = value.content.length - 1; index >= 0; index -= 1) {
      const item = value.content[index]
      if (typeof item === "object" && item !== null && "type" in item && item.type === "image") {
        value.content.splice(index, 1, {
          type: "text",
          text: "[image omitted because the saved session reached its size limit]",
        })
        removedImages += 1
      }
    }
  }

  let removedMessages = 0
  const firstTurnStart = compacted.messages[0]?.role === "system" ? 1 : 0
  while (!fitsSession(compacted) && compacted.messages.length > firstTurnStart) {
    const nextTurn = compacted.messages.findIndex(
      (message, index) => index > firstTurnStart && message.role === "user",
    )
    const turnLength =
      nextTurn === -1 ? compacted.messages.length - firstTurnStart : nextTurn - firstTurnStart
    compacted.messages.splice(firstTurnStart, turnLength)
    removedMessages += turnLength
  }
  if (!fitsSession(compacted)) throw new SessionSizeLimitError()
  return { record: compacted, removedImages, removedMessages }
}

export class SessionStore {
  private database?: Promise<IDBDatabase>

  constructor(private readonly indexedDb: IDBFactory = indexedDB) {}

  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database
    this.database = new Promise((resolve, reject) => {
      const request = this.indexedDb.open(DATABASE_NAME, DATABASE_VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME, { keyPath: "id" })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error("Unable to open session storage"))
    })
    return this.database
  }

  get(id: string): Promise<SessionRecord | undefined> {
    return this.read(id, "readwrite")
  }

  inspect(id: string): Promise<SessionRecord | undefined> {
    return this.read(id, "readonly")
  }

  private async read(id: string, mode: IDBTransactionMode): Promise<SessionRecord | undefined> {
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, mode)
    const done = transactionDone(transaction)
    const store = transaction.objectStore(STORE_NAME)
    const request = store.get(id)
    const value = new Promise<SessionRecord | undefined>((resolve, reject) => {
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"))
      request.onsuccess = () => {
        const record: unknown = request.result
        try {
          assertValidTreeRecord(record)
        } catch (error) {
          reject(error)
          return
        }
        if (!isSessionRecord(record)) {
          if (typeof record === "object" && record !== null && "tree" in record) {
            reject(new Error("Invalid saved session with a session tree"))
            return
          }
          return resolve(undefined)
        }
        if (mode === "readonly" && !record.tree && !record.messages.every(isSessionMessage)) {
          reject(new Error("Invalid saved session messages"))
          return
        }
        if (validDomain(record.domain) === undefined) delete record.domain
        if (record.model.provider === "azure-openai-responses") {
          record.model.provider = "azure"
          if (mode === "readwrite") store.put(record)
        }
        resolve(record)
      }
    })
    const [record] = await Promise.all([value, done])
    return record
  }

  async list(): Promise<SessionSummary[]> {
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, "readonly")
    const values: unknown[] = await requestResult(transaction.objectStore(STORE_NAME).getAll())
    await transactionDone(transaction)
    return values
      .filter(
        (value): value is SessionSummary =>
          isSessionRecord(value) || (isSessionSummary(value) && "tree" in value),
      )
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map(({ id, title, createdAt, updatedAt, status, domain }) => ({
        id,
        title,
        createdAt,
        updatedAt,
        status,
        ...(validDomain(domain) === undefined ? {} : { domain }),
      }))
  }

  async put(
    record: SessionRecord,
    protectedSessionIds: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    const candidate = structuredClone(record)
    assertValidTreeRecord(candidate)
    if (!isSessionRecord(candidate)) throw new Error("Refusing to persist an invalid session")
    if (candidate.domain !== undefined && validDomain(candidate.domain) === undefined)
      throw new Error("Invalid session domain")
    assertSessionSize(candidate)
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, "readwrite")
    const done = transactionDone(transaction)
    let retentionError: unknown
    try {
      const store = transaction.objectStore(STORE_NAME)
      store.put(candidate)
      const request = store.getAll()
      request.onsuccess = () => {
        try {
          const records: unknown[] = request.result
          const summaries = records.filter(isSessionSummary)
          let excess = summaries.length - MAX_SESSIONS
          for (const record of summaries.sort((left, right) => left.updatedAt - right.updatedAt)) {
            if (excess <= 0) break
            if (
              record.id === candidate.id ||
              protectedSessionIds.has(record.id) ||
              !isSessionRecord(record)
            )
              continue
            try {
              assertValidTreeRecord(record)
            } catch {
              // Corrupt tree records require explicit deletion, not retention cleanup.
              continue
            }
            store.delete(record.id)
            excess -= 1
          }
        } catch (error) {
          retentionError = error
          transaction.abort()
        }
      }
      await done
    } catch (error) {
      try {
        transaction.abort()
      } catch {
        /* The transaction can already be aborted. */
      }
      await done.catch(() => undefined)
      throw retentionError ?? error
    }
  }

  async rename(
    id: string,
    title: string,
    protectedSessionIds: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    const record = await this.get(id)
    if (!record) throw new Error("Session not found")
    const normalized = title.trim().slice(0, 120)
    if (!normalized) throw new Error("Session title cannot be empty")
    await this.put({ ...record, title: normalized, updatedAt: Date.now() }, protectedSessionIds)
  }

  async delete(id: string, updatedAt?: number, replacement?: SessionRecord): Promise<void> {
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, "readwrite")
    const store = transaction.objectStore(STORE_NAME)
    // Do not validate the tree here: malformed records must remain explicitly deletable.
    const request = store.get(id)
    request.onsuccess = () => {
      if (updatedAt !== undefined && request.result?.updatedAt !== updatedAt) {
        transaction.abort()
        return
      }
      store.delete(id)
      if (replacement) store.add(replacement)
    }
    await transactionDone(transaction)
  }

  async clear(): Promise<void> {
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, "readwrite")
    transaction.objectStore(STORE_NAME).clear()
    await transactionDone(transaction)
  }

  async markSessionInterrupted(id: string): Promise<void> {
    const record = await this.get(id)
    if (record?.status !== "running") return
    record.status = "interrupted"
    assertSessionSize(record)
    const database = await this.open()
    const transaction = database.transaction(STORE_NAME, "readwrite")
    transaction.objectStore(STORE_NAME).put(record)
    await transactionDone(transaction)
  }
}

export function createSession(
  modelId: string,
  provider: string,
  thinkingLevel: ThinkingLevel = "medium",
): SessionRecord {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    title: "New session",
    createdAt: now,
    updatedAt: now,
    status: "idle",
    model: { provider, id: modelId, thinkingLevel },
    messages: [],
  }
}
