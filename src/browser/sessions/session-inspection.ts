import type { AgentMessage } from "@earendil-works/pi-agent-core"
import {
  SELECTED_ELEMENT_CONTEXT_HEADER,
  SELECTED_TEXT_HEADER,
} from "../runtime/element-context.js"
import { createSession, type SessionRecord } from "./session-store.js"
import { createSessionTree, getTreeItems, selectTreeNode } from "./session-tree.js"

const EXCERPT_LENGTH = 320

function excerpt(message: AgentMessage): string {
  const parts = typeof message.content === "string" ? [message.content] : message.content
  let text = ""
  for (const part of parts) {
    if (typeof part !== "string" && part.type !== "text") continue
    let value = typeof part === "string" ? part : part.text
    if (message.role === "user") {
      if (value.startsWith(SELECTED_TEXT_HEADER)) continue
      const end = value.indexOf(SELECTED_ELEMENT_CONTEXT_HEADER)
      if (end >= 0) value = value.slice(0, end)
    }
    text += ` ${value}`
    if (text.length > EXCERPT_LENGTH) break
  }
  text = text.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim()
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text
}

/** null means missing; an empty string means the message had no displayable text. */
export function sessionPreview(record: SessionRecord) {
  let assistant: string | null = null
  for (let index = record.messages.length - 1; index >= 0; index--) {
    const message = record.messages[index]
    if (message?.role === "user") return { user: excerpt(message), assistant }
    if (message?.role === "assistant" && assistant === null && message.stopReason !== "toolUse")
      assistant = excerpt(message)
  }
  return { user: null, assistant: null }
}

export interface SessionAction {
  action: "resume" | "fork" | "tree" | "delete"
  id: string
  updatedAt: number
  target?: TreeTarget
}

export interface TreeTarget {
  node: string | number | null
  digest: string
}

export async function sessionTreeSnapshot(record: SessionRecord) {
  // Linear transcripts get fresh node IDs on every projection. Hash the saved data, not those IDs.
  const bytes = new TextEncoder().encode(JSON.stringify(record.tree ?? record.messages))
  const hash = await crypto.subtle.digest("SHA-256", bytes)
  const digest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")
  return { tree: record.tree ?? createSessionTree(record.messages), digest }
}

export async function selectSavedNode(record: SessionRecord, target: TreeTarget) {
  const { tree, digest } = await sessionTreeSnapshot(record)
  if (target.digest !== digest) throw new Error("The saved conversation changed")
  const node = target.node
  if (node === null) return selectTreeNode(tree, null)
  const id = record.tree
    ? typeof node === "string" && node
    : typeof node === "number" && tree.nodes[node]?.id
  if (!id) throw new Error("Invalid session tree target")
  return selectTreeNode(tree, id)
}

export function forkRecord(source: SessionRecord, title: string): SessionRecord {
  const tree = source.tree ?? createSessionTree(source.messages)
  if (tree.activeLeafId && !getTreeItems(tree).find((item) => item.active)?.selectable)
    throw new Error("Cannot fork incomplete history")
  const { id, provider, thinkingLevel } = source.model
  const fork = createSession(id, provider, thinkingLevel)
  fork.title = title.slice(0, 120)
  fork.messages = structuredClone(source.messages)
  // The aggregate label may refer only to an inactive branch. Never infer it from message text.
  if (!source.tree && source.domain !== undefined) fork.domain = source.domain
  return fork
}
