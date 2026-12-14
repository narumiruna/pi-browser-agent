import type { SessionAction } from "../sessions/session-inspection.js"

export type { SessionAction }

const PORT_NAME = "sessions"

function fields(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  )
}

function index(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

function identifier(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{1,128}$/.test(value)
}

function isAction(value: unknown): value is SessionAction {
  if (fields(value, "action", "id", "updatedAt")) {
    return (
      identifier(value.id) &&
      index(value.updatedAt) &&
      (value.action === "resume" || value.action === "fork" || value.action === "delete")
    )
  }
  if (!fields(value, "action", "id", "updatedAt", "target")) return false
  const { target } = value
  return (
    value.action === "tree" &&
    identifier(value.id) &&
    index(value.updatedAt) &&
    fields(target, "node", "digest") &&
    (target.node === null || identifier(target.node) || index(target.node)) &&
    typeof target.digest === "string" &&
    /^[a-f0-9]{64}$/.test(target.digest)
  )
}

type Manager = {
  windowId: number
  previousId?: number
  next: number
  port?: chrome.runtime.Port
}

export function createSessionsOpener(
  handle: (action: SessionAction, assertConnected: () => void) => Promise<void>,
  activeId: () => string,
) {
  const managers = new Map<number, Manager>()
  let url: string | undefined
  let opening: Promise<void> | undefined
  let disposed = false
  let busy = false

  function revoke(tabId: number): void {
    const manager = managers.get(tabId)
    if (manager) {
      managers.delete(tabId)
      manager.port?.disconnect()
      manager.port = undefined
    }
    for (const item of managers.values()) {
      if (item.previousId === tabId) item.previousId = undefined
    }
  }

  function onUpdated(tabId: number, change: chrome.tabs.OnUpdatedInfo): void {
    if (change.url === undefined || (change.url === url && managers.has(tabId))) return
    revoke(tabId)
  }

  async function returnToConversation(tabId: number, manager: Manager, port: chrome.runtime.Port) {
    const { previousId, windowId } = manager
    if (previousId === undefined) return
    const [source, destination] = await Promise.all([
      chrome.tabs.get(tabId),
      chrome.tabs.get(previousId),
    ])
    if (
      manager.port === port &&
      manager.previousId === previousId &&
      source.active &&
      source.url === url &&
      !source.pendingUrl &&
      source.windowId === windowId &&
      destination.windowId === windowId &&
      !destination.pendingUrl
    )
      await chrome.tabs.update(previousId, { active: true })
  }

  function post(manager: Manager, message: object): void {
    try {
      manager.port?.postMessage(message)
    } catch {
      manager.port?.disconnect()
      manager.port = undefined
    }
  }

  function notify(manager: Manager): void {
    const id = activeId()
    if (identifier(id)) post(manager, { activeId: id, next: manager.next })
  }

  async function connect(port: chrome.runtime.Port): Promise<void> {
    const sender = port.sender
    const tab = sender?.tab
    if (
      port.name !== PORT_NAME ||
      sender?.id !== chrome.runtime.id ||
      sender.frameId !== 0 ||
      sender.url !== url ||
      !tab ||
      !index(tab.id) ||
      (tab.url && tab.url !== url)
    )
      return

    // runtime.connect fans out to other extension pages. Never disconnect another owner's port.
    const tabId = tab.id
    if (!managers.has(tabId) && !opening) return
    let disconnected = false
    port.onDisconnect.addListener(() => {
      disconnected = true
      const manager = managers.get(tabId)
      if (manager?.port === port) manager.port = undefined
    })
    if (!managers.has(tabId) && opening) {
      try {
        await opening
      } catch {
        return
      }
    }
    const manager = managers.get(tabId)
    if (!manager || disconnected || manager.windowId !== tab.windowId) return
    manager.port?.disconnect()
    manager.port = port
    port.onMessage.addListener(async (message: unknown) => {
      if (
        manager.port !== port ||
        !fields(message, "request", "action") ||
        message.request !== manager.next ||
        !isAction(message.action)
      )
        return
      // Consume the sequence before any await, including rejected requests. It survives reload.
      const request = manager.next++
      if (busy) {
        post(manager, { request, ok: false })
        return
      }
      busy = true
      const assertConnected = () => {
        if (manager.port !== port) throw new Error()
      }
      let ok = false
      try {
        await handle(message.action, assertConnected)
        ok = true
        if (message.action.action === "resume" || message.action.action === "tree") {
          await returnToConversation(tabId, manager, port)
        }
      } catch {
        // A refused action returns only its status. Focus failures cannot undo a commit.
      } finally {
        busy = false
        if (manager.port === port) post(manager, { request, ok })
      }
    })
    notify(manager)
  }

  async function launch(): Promise<void> {
    const current = await chrome.tabs.getCurrent()
    const previous = index(current?.id)
      ? current
      : (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
    if (disposed || !index(previous?.id) || !index(previous.windowId)) throw new Error()
    if (!url) {
      const path = chrome.runtime.getManifest().side_panel?.default_path
      if (!path) throw new Error()
      url = `${chrome.runtime.getURL(path)}?view=sessions`
      chrome.runtime.onConnect.addListener(connect)
      chrome.tabs.onRemoved.addListener(revoke)
      chrome.tabs.onDetached.addListener(revoke)
      chrome.tabs.onUpdated.addListener(onUpdated)
    }
    const { id, windowId } = await chrome.tabs.create({
      url,
      windowId: previous.windowId,
      openerTabId: previous.id,
    })
    if (disposed || !index(id) || windowId !== previous.windowId) throw new Error()
    managers.set(id, { previousId: previous.id, windowId, next: 1 })
  }

  return {
    async open(): Promise<void> {
      if (opening || disposed) throw new Error()
      opening = launch()
      try {
        await opening
      } finally {
        opening = undefined
      }
    },
    refresh() {
      for (const manager of managers.values()) notify(manager)
    },
    dispose() {
      disposed = true
      if (!url) return
      chrome.runtime.onConnect.removeListener(connect)
      chrome.tabs.onRemoved.removeListener(revoke)
      chrome.tabs.onDetached.removeListener(revoke)
      chrome.tabs.onUpdated.removeListener(onUpdated)
      for (const id of managers.keys()) revoke(id)
    },
  }
}

export function connectSessions(onChange: (activeId: string | undefined) => void) {
  let port: chrome.runtime.Port | undefined
  let next: number | undefined
  let pending: { resolve: () => void; reject: (error: Error) => void } | undefined
  let closed = false
  // Unrelated extension views can keep a port open even if no opener recognizes this tab.
  const timeout = setTimeout(dispose, 5000)

  function dispose(): void {
    if (closed) return
    closed = true
    clearTimeout(timeout)
    pending?.reject(new Error())
    pending = undefined
    port?.disconnect()
    onChange(undefined)
  }

  try {
    port = chrome.runtime.connect({ name: PORT_NAME })
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError
      dispose()
    })
    port.onMessage.addListener((message: unknown) => {
      if (closed) return
      if (
        fields(message, "activeId", "next") &&
        identifier(message.activeId) &&
        index(message.next) &&
        message.next > 0
      ) {
        clearTimeout(timeout)
        next ??= message.next
        onChange(message.activeId)
      } else if (
        pending &&
        next !== undefined &&
        fields(message, "request", "ok") &&
        message.request === next - 1 &&
        typeof message.ok === "boolean"
      ) {
        const { resolve, reject } = pending
        pending = undefined
        if (message.ok) resolve()
        else reject(new Error())
      }
    })
  } catch {
    dispose()
  }

  return {
    run(action: SessionAction): Promise<void> {
      return new Promise((resolve, reject) => {
        if (closed || !port || next === undefined || pending || !isAction(action)) throw new Error()
        pending = { resolve, reject }
        try {
          port.postMessage({ request: next++, action })
        } catch {
          dispose()
        }
      })
    },
    dispose,
  }
}
