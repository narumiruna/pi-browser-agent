import "./sessions-page.css"
import { t } from "../i18n/index.js"
import { sessionTreeSnapshot } from "../sessions/session-inspection.js"
import { SessionLease } from "../sessions/session-lease.js"
import { SessionStore, type SessionSummary } from "../sessions/session-store.js"
import { getTreeItems } from "../sessions/session-tree.js"
import { SETTINGS_KEY, settingsFromStorage } from "../storage.js"
import { SessionTreeDialog } from "./session-tree-dialog.js"
import { connectSessions, type SessionAction } from "./sessions-channel.js"
import { createSessionsPreview, sessionTitle } from "./sessions-preview.js"
import { createSessionsTable } from "./sessions-table.js"
import { applyAppearance, element } from "./ui.js"

export async function initializeSessionsPage(): Promise<void> {
  const main = element("sessions-page")
  document.body.dataset.view = "sessions"
  document.title = `${t("Sessions")} · Pi Browser Agent`
  main.hidden = false
  const brand = document.createElement("header")
  const logo = document.createElement("img")
  logo.src = chrome.runtime.getURL("icons/icon-32.png")
  logo.alt = ""
  brand.append(logo, "Pi Browser Agent")
  const shell = document.createElement("div")
  shell.className = "sessions-shell"
  const notice = document.createElement("p")
  notice.setAttribute("role", "status")
  const error = element("sessions-error")
  shell.append(notice, error)
  main.append(brand, shell)

  // getSettings() can migrate a legacy provider. This view must not write settings.
  const stored = await chrome.storage.local.get(SETTINGS_KEY)
  const { fontFamily, fontSize } = settingsFromStorage(stored[SETTINGS_KEY])
  applyAppearance(fontFamily, fontSize)
  const store = new SessionStore()
  const lease = new SessionLease()
  const preview = createSessionsPreview(main, store)
  const update = createSessionsTable(shell, preview, act)
  const failure = t("Session action failed. Check the session, draft and other open panels.")
  let current: string | undefined
  let revision = 0
  let busy = false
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

  function paused(): boolean {
    return busy || dialog.open || preview.dialog.open
  }

  async function refresh(): Promise<void> {
    const request = ++revision
    deferred = true
    if (paused()) return
    try {
      const [list, held] = await Promise.all([store.list(), lease.protectedSessionIds()])
      if (request !== revision || paused()) return
      deferred = false
      update(list, current, held)
    } catch {
      if (request === revision) error.textContent = failure
    }
  }

  async function act(
    session: SessionSummary,
    action: SessionAction["action"],
    target?: SessionAction["target"],
  ): Promise<void> {
    if (!current || busy) return
    preview.dismiss()
    if (action === "delete") {
      const title = sessionTitle(session).replace(/[\p{Cc}\p{Cf}]/gu, " ")
      if (
        !window.confirm(t("Delete “{title}” with all its branches and stored images?", { title }))
      )
        return
    }
    busy = true
    error.textContent = notice.textContent = ""
    const { id, updatedAt } = session
    try {
      if (action === "tree" && !target) {
        const record = await store.inspect(id)
        if (!record || record.updatedAt !== updatedAt) throw new Error()
        const { tree: snapshot, digest } = await sessionTreeSnapshot(record)
        if (!current || preview.dialog.open) throw new Error()
        selection = {
          session,
          digest,
          positions: record.tree ? undefined : snapshot.nodes.map((node) => node.id),
        }
        tree.open(getTreeItems(snapshot), snapshot.activeLeafId)
        return
      }
      await channel.run({ id, updatedAt, action, ...(target && { target }) })
      if (action === "fork") notice.textContent = t("Session forked")
      if (action === "delete") notice.textContent = t("Session deleted")
    } catch {
      error.textContent = failure
    } finally {
      busy = false
      if (!tree.isOpen || target) await refresh()
    }
  }

  const channel = connectSessions((activeId) => {
    current = activeId
    if (!current) {
      notice.textContent = t("Read-only. In the Side Panel, select {menu} → {action}.", {
        menu: t("Session actions"),
        action: t("Manage sessions"),
      })
      for (const button of shell.querySelectorAll<HTMLButtonElement>("[data-action]"))
        button.disabled = true
      tree.close()
    }
    void refresh()
  })
  window.addEventListener("focus", () => void refresh())
  window.addEventListener("pagehide", channel.dispose, { once: true })
  await refresh()
}
