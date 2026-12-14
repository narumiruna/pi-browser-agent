import "./sessions-page.css"
import { t } from "../i18n/index.js"
import { sessionTreeSnapshot } from "../sessions/session-inspection.js"
import { SessionLease } from "../sessions/session-lease.js"
import { SessionStore, type SessionSummary } from "../sessions/session-store.js"
import { getTreeItems } from "../sessions/session-tree.js"
import { SessionTreeDialog } from "./session-tree-dialog.js"
import { connectSessions, type SessionAction } from "./sessions-channel.js"
import { createSessionsPreview, sessionTitle } from "./sessions-preview.js"
import { createSessionsTable } from "./sessions-table.js"
import { element } from "./ui.js"

export function initializeSessionsPage(allowActions: boolean) {
  const main = element("sessions-page")
  const shell = document.createElement("div")
  shell.className = "sessions-shell"
  const error = element("sessions-error")
  shell.append(error)
  main.append(shell)

  let active = false
  let busy = false
  const store = new SessionStore()
  const lease = new SessionLease()
  const preview = createSessionsPreview(main, store, () => active && !busy)
  const table = createSessionsTable(shell, preview, act)
  const failure = t("Session action failed. Check the session, draft and other open panels.")
  let current: string | undefined
  let revision = 0
  let deferred = false
  let selection: { session: SessionSummary; digest: string; positions?: string[] } | undefined
  const dialog = element<HTMLDialogElement>("session-tree-dialog")
  const tree = new SessionTreeDialog({
    dialog,
    list: element("session-tree-list"),
    error: element("session-tree-error"),
    async onSelect(id) {
      if (!selection || !current) throw new Error(failure)
      const { session, digest, positions } = selection
      const node = id === null || !positions ? id : positions.indexOf(id)
      if (node === -1) throw new Error(failure)
      await act(session, "tree", { node, digest })
    },
  })
  for (const modal of [dialog, preview.dialog]) {
    modal.addEventListener("close", () => {
      selection = undefined
      if (deferred) void refresh()
    })
  }

  function isBusy(): boolean {
    return busy || dialog.open || preview.dialog.open
  }

  function setActive(value: boolean): void {
    if (active === value) return
    active = value
    if (active) {
      void refresh()
    } else {
      revision++
      preview.dismiss()
      // Do not expose old revisions while the next activation reads the list.
      table.disableActions()
    }
  }

  async function refresh(): Promise<void> {
    if (!active) return
    const request = ++revision
    deferred = true
    if (isBusy()) return
    try {
      const [list, held] = await Promise.all([store.list(), lease.protectedSessionIds()])
      if (request !== revision || isBusy()) return
      deferred = false
      table.update(list, current, held)
    } catch {
      if (request === revision && !isBusy()) error.textContent = failure
    }
  }

  async function act(
    session: SessionSummary,
    action: SessionAction["action"],
    target?: SessionAction["target"],
  ): Promise<void> {
    if (!active || !channel || !current || busy || preview.dialog.open || (dialog.open && !target))
      return
    preview.dismiss()
    if (action === "delete") {
      const title = sessionTitle(session).replace(/[\p{Cc}\p{Cf}]/gu, " ")
      if (
        !window.confirm(t("Delete “{title}” with all its branches and stored images?", { title }))
      )
        return
    }
    busy = true
    error.textContent = ""
    table.setNotice("")
    const { id, updatedAt } = session
    try {
      if (action === "tree" && !target) {
        const record = await store.inspect(id)
        if (!record || record.updatedAt !== updatedAt) throw new Error()
        const { tree: snapshot, digest } = await sessionTreeSnapshot(record)
        if (!active || !current || preview.dialog.open) throw new Error()
        selection = {
          session,
          digest,
          positions: record.tree ? undefined : snapshot.nodes.map((node) => node.id),
        }
        tree.open(getTreeItems(snapshot), snapshot.activeLeafId)
        return
      }
      await channel.run({ id, updatedAt, action, ...(target && { target }) })
      if (action === "fork") table.setNotice(t("Session forked"))
      if (action === "delete") table.setNotice(t("Session deleted"))
    } catch {
      error.textContent = failure
    } finally {
      busy = false
      if (!tree.isOpen || target) await refresh()
    }
  }

  function onChange(activeId: string | undefined): void {
    current = activeId
    if (!current) {
      table.disableActions()
      table.setNotice(
        t("Read-only. In the Side Panel, select {menu} → {action}.", {
          menu: t("Session actions"),
          action: t("Manage sessions"),
        }),
        true,
      )
      tree.close()
    }
    void refresh()
  }

  const channel = allowActions ? connectSessions(onChange) : undefined
  if (!channel) onChange(undefined)
  window.addEventListener("focus", () => void refresh())
  window.addEventListener(
    "pagehide",
    () => {
      setActive(false)
      channel?.dispose()
    },
    { once: true },
  )
  return { isBusy, setActive }
}
