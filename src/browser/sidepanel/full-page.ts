import { t } from "../i18n/index.js"
import { SETTINGS_KEY, settingsFromStorage } from "../storage.js"
import { initializeSettingsTabs, type View } from "./settings-tabs.js"
import { applyAppearance, element, setErrorOutput } from "./ui.js"

interface Controller {
  isBusy(): boolean
  setActive(active: boolean): void
}

export function initializeFullPage(params: URLSearchParams): void {
  // The launch URL identifies the opening panel. Selecting a tab cannot change that binding.
  const entry = params.get("view") === "sessions" ? "sessions" : "settings"
  const shell = element("full-page")
  const status = element("section-status")
  const settings = element("settings-page")
  const header = element("settings-header")
  const controllers: Partial<Record<View, Promise<Controller>>> = {}
  let active: Controller | undefined
  let requested: View | undefined

  async function load(view: View): Promise<Controller> {
    if (view === "settings") {
      const { initializeSettingsPage } = await import("./settings-page.js")
      return initializeSettingsPage(params)
    }
    // Do not run the Settings migration or discover providers just to browse sessions.
    const stored = await chrome.storage.local.get(SETTINGS_KEY)
    const { fontFamily, fontSize } = settingsFromStorage(stored[SETTINGS_KEY])
    const { initializeSessionsPage } = await import("./sessions-page.js")
    const sessions = initializeSessionsPage(entry === "sessions")
    return {
      isBusy: sessions.isBusy,
      setActive(visible) {
        if (visible) applyAppearance(fontFamily, fontSize)
        sessions.setActive(visible)
      },
    }
  }

  async function show(view: View): Promise<void> {
    requested = view
    active?.setActive(false)
    active = undefined
    settings.hidden = header.hidden = true
    status.hidden = false
    status.textContent = t("Working…")
    document.body.dataset.view = view
    try {
      controllers[view] ??= load(view)
      const controller = await controllers[view]
      if (requested !== view || active) return
      status.hidden = true
      settings.hidden = header.hidden = view !== "settings"
      active = controller
      controller.setActive(true)
      shell
        .querySelector('[aria-selected="true"]')
        ?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
    } catch (error) {
      if (requested === view) setErrorOutput(status, error)
    }
  }

  element<HTMLImageElement>("settings-logo").src = chrome.runtime.getURL("icons/icon-32.png")
  shell.hidden = false
  initializeSettingsTabs(shell, entry, (view) => {
    if (active?.isBusy() || document.querySelector("dialog[open]")) return false
    if (view !== requested) void show(view)
    return true
  })
  element("model-shortcut").addEventListener("click", () => {
    const model = element("settings-tab-model")
    model.click()
    if (model.getAttribute("aria-selected") === "true") model.focus()
  })
}
