import { element } from "./ui.js"

export function setupSessionActionsMenu() {
  const trigger = element<HTMLButtonElement>("session-actions-trigger")
  const menu = element<HTMLElement>("session-actions-menu")
  menu.setAttribute("aria-labelledby", trigger.id)
  const items = Array.from(menu.querySelectorAll("button"))
  const enabled = () => items.filter((button) => !button.disabled)
  const isOpen = () => menu.matches(":popover-open")
  const close = () => {
    if (isOpen()) menu.hidePopover()
  }

  // Chrome 116 supports popovers but not command invokers or focusgroup.
  if (!("commandForElement" in window.HTMLButtonElement.prototype)) {
    trigger.setAttribute("popovertarget", menu.id)
  }
  if (!("focusGroup" in window.HTMLElement.prototype)) {
    menu.setAttribute("role", "menu")
    for (const button of items) {
      button.setAttribute("role", "menuitem")
      button.tabIndex = -1
    }
    menu.addEventListener("keydown", (event) => {
      const buttons = enabled()
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
      if (current === -1) return
      let next: number
      if (event.key === "Home") next = 0
      else if (event.key === "End") next = buttons.length - 1
      else if (event.key === "ArrowDown") next = (current + 1) % buttons.length
      else if (event.key === "ArrowUp") next = (current + buttons.length - 1) % buttons.length
      else return
      event.preventDefault()
      buttons[next]?.focus()
    })
  }

  let keyboardOpen = false
  trigger.addEventListener("click", (event) => {
    keyboardOpen = event.detail === 0
  })
  trigger.addEventListener("keydown", (event) => {
    if (event.key === "Tab") return close()
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    if (!isOpen()) trigger.click()
    keyboardOpen = false
    const index = event.key === "ArrowUp" ? -1 : 0
    enabled().at(index)?.focus()
  })
  menu.addEventListener("beforetoggle", (event) => {
    trigger.setAttribute("aria-expanded", String(event.newState === "open"))
  })
  menu.addEventListener("toggle", () => {
    if (isOpen() && keyboardOpen) enabled()[0]?.focus()
    keyboardOpen = false
  })
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      close()
      trigger.focus()
    }
  })
  menu.addEventListener(
    "click",
    (event) => {
      if (!(event.target as Element).closest("button") || !isOpen()) return
      close()
      trigger.focus()
    },
    { capture: true },
  )

  return {
    isOpen,
    close,
    setDisabled(disabled: boolean) {
      if (disabled) close()
      trigger.disabled = disabled
      for (const item of items) item.disabled = disabled
    },
  }
}
