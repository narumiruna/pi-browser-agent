import { t } from "../i18n/index.js"
import { sessionPreview } from "../sessions/session-inspection.js"
import type { SessionStore, SessionSummary } from "../sessions/session-store.js"

export function sessionTitle(session: SessionSummary): string {
  return !session.title || session.title === "New session" ? t("New session") : session.title
}

export function domainLabel(domain: SessionSummary["domain"]): string {
  return domain === null ? t("Multiple domains") : (domain ?? t("No recorded domain"))
}

function position(card: HTMLElement, row: HTMLTableRowElement): void {
  const { top, bottom } = row.getBoundingClientRect()
  const above = top > window.innerHeight - bottom
  const space = above ? top : window.innerHeight - bottom
  const left = row.cells[0]?.getBoundingClientRect().right ?? 0
  card.style.maxHeight = `${Math.max(0, space - 8)}px`
  card.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - card.offsetWidth - 8))}px`
  card.style.top = `${above ? top - card.offsetHeight : bottom}px`
}

export function createSessionsPreview(
  main: HTMLElement,
  store: SessionStore,
  canPreview: () => boolean,
) {
  const card = document.createElement("div")
  card.id = "session-preview"
  card.hidden = true
  card.setAttribute("role", "tooltip")
  const dialog = document.createElement("dialog")
  dialog.id = "session-preview-dialog"
  dialog.setAttribute("aria-label", t("Session preview"))
  const content = document.createElement("div")
  content.setAttribute("role", "status")
  const close = document.createElement("button")
  close.type = "button"
  close.textContent = t("Close")
  close.addEventListener("click", () => dialog.close())
  dialog.append(content, close)
  main.append(card, dialog)

  let generation = 0
  let timer: number | undefined
  let leaveTimer: number | undefined
  let trigger: HTMLButtonElement | undefined

  function cancelRead(): void {
    window.clearTimeout(timer)
    generation++
    trigger?.removeAttribute("aria-describedby")
    trigger = undefined
  }

  function hide(): void {
    window.clearTimeout(leaveTimer)
    leaveTimer = undefined
    card.hidden = true
    card.replaceChildren()
  }

  function dismiss(): void {
    cancelRead()
    hide()
  }

  async function load(session: SessionSummary, row?: HTMLTableRowElement): Promise<void> {
    const request = generation
    const target = row ? card : content
    try {
      const record = await store.inspect(session.id)
      if (request !== generation) return
      if (!record) throw new Error()
      const { user, assistant } = sessionPreview(record)
      const label = document.createElement("small")
      label.textContent = t("Session preview")
      const domain = document.createElement("bdi")
      domain.textContent = domainLabel(record.domain)
      label.append(domain)
      const title = document.createElement("strong")
      title.textContent = sessionTitle(record)
      target.replaceChildren(label, title)
      if (user === null) {
        target.append(t("No messages yet"))
      } else {
        const prompt = document.createElement("p")
        prompt.className = "preview-user"
        const you = document.createElement("span")
        you.className = "visually-hidden"
        you.textContent = `${t("You")}: `
        prompt.append(you, user || t("No text"))
        const response = document.createElement("p")
        const pi = document.createElement("b")
        pi.textContent = "π"
        pi.setAttribute("role", "img")
        pi.ariaLabel = "Pi Browser Agent"
        response.append(pi, assistant === null ? t("No reply yet") : assistant || t("No text"))
        target.append(prompt, response)
      }
    } catch {
      if (request !== generation) return
      target.textContent = t("Preview unavailable")
    }
    if (row) {
      card.hidden = false
      position(card, row)
      trigger?.setAttribute("aria-describedby", card.id)
    }
  }

  function bind(row: HTMLTableRowElement, title: HTMLButtonElement, session: SessionSummary): void {
    function schedule(): void {
      if (!canPreview() || trigger === title || document.querySelector("dialog[open]")) return
      cancelRead()
      trigger = title
      timer = window.setTimeout(() => void load(session, row), 300)
    }
    row.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") schedule()
    })
    row.addEventListener("pointerleave", (event) => {
      if (trigger !== title || card.contains(event.relatedTarget as Node | null)) return
      cancelRead()
      // A diagonal movement from the title to the card can briefly cross another row.
      if (!card.hidden) leaveTimer ??= window.setTimeout(hide, 200)
    })
    title.addEventListener("focus", schedule)
    title.addEventListener("blur", () => {
      if (trigger === title) dismiss()
    })
    title.setAttribute("aria-haspopup", "dialog")
    title.addEventListener("click", () => {
      if (!canPreview() || document.querySelector("dialog[open]")) return
      dismiss()
      dialog.showModal()
      void load(session)
    })
  }

  dialog.addEventListener("close", () => {
    dismiss()
    content.replaceChildren()
  })
  card.addEventListener("pointerenter", () => {
    if (leaveTimer === undefined) return
    window.clearTimeout(leaveTimer)
    leaveTimer = undefined
    cancelRead()
  })
  card.addEventListener("pointerleave", dismiss)
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && canPreview() && !dialog.open) dismiss()
  })
  function hideVisibleCard(): void {
    if (!card.hidden) dismiss()
  }
  main.addEventListener("scroll", hideVisibleCard)
  window.addEventListener("resize", hideVisibleCard)
  return { bind, dismiss, dialog }
}
