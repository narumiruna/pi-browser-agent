import { readFileSync } from "node:fs"
import { JSDOM } from "jsdom"
import { afterEach, expect, test, vi } from "vitest"
import { initializeFullPage } from "../../src/browser/sidepanel/full-page.js"
import { element } from "../../src/browser/sidepanel/ui.js"

const loadSettings = vi.hoisted(() => vi.fn())
const loadSessions = vi.hoisted(() => vi.fn())
vi.mock("../../src/browser/sidepanel/settings-page.js", () => ({
  initializeSettingsPage: loadSettings,
}))
vi.mock("../../src/browser/sidepanel/sessions-page.js", () => ({
  initializeSessionsPage: loadSessions,
}))

const html = readFileSync(
  new URL("../../src/browser/sidepanel/index.html", import.meta.url),
  "utf8",
)
let dom: JSDOM
afterEach(() => {
  dom.window.close()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function setup() {
  dom = new JSDOM(html)
  vi.stubGlobal("document", dom.window.document)
  vi.stubGlobal("chrome", {
    storage: { local: { get: async () => ({}) } },
    runtime: { getURL: (path: string) => path },
  })
  const sessions = { isBusy: () => false, setActive: vi.fn() }
  loadSessions.mockReturnValue(sessions)
  initializeFullPage(new URLSearchParams("view=sessions"))
  const tab = (name: string) => element<HTMLButtonElement>(`settings-tab-${name}`)
  const select = (name: string) => {
    tab(name).focus()
    tab(name).click()
  }
  return { sessions, select, tab, status: element("section-status") }
}

test("late Settings initialization cannot hide Sessions, steal focus or initialize twice", async () => {
  const { sessions, select, tab } = setup()
  await vi.waitFor(() => expect(sessions.setActive).toHaveBeenCalledWith(true))
  expect(loadSessions).toHaveBeenCalledExactlyOnceWith(true)
  expect(loadSettings).not.toHaveBeenCalled()
  const settings = { isBusy: () => false, setActive: vi.fn() }
  let finish!: () => void
  loadSettings.mockReturnValue(
    new Promise((resolve) => {
      finish = () => resolve(settings)
    }),
  )
  select("tools")
  await vi.waitFor(() => expect(loadSettings).toHaveBeenCalledTimes(1))
  select("sessions")
  select("skills")
  select("sessions")
  finish()
  await vi.waitFor(() => expect(sessions.setActive.mock.calls).toEqual([[true], [false], [true]]))
  expect(settings.setActive).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(tab("sessions"))
  expect(document.body.dataset.view).toBe("sessions")
  expect(document.getElementById("settings-page")?.hidden).toBe(true)
  select("appearance")
  await vi.waitFor(() => expect(settings.setActive).toHaveBeenCalledExactlyOnceWith(true))
  expect(document.activeElement).toBe(tab("appearance"))
  expect(document.getElementById("settings-panel-appearance")?.hidden).toBe(false)
  expect(loadSettings).toHaveBeenCalledTimes(1)
  expect(loadSessions).toHaveBeenCalledTimes(1)
})

test("a failed section reports its error only when selected and leaves navigation usable", async () => {
  const { sessions, select, status } = setup()
  await vi.waitFor(() => expect(sessions.setActive).toHaveBeenCalledWith(true))
  let fail!: (error: Error) => void
  loadSettings.mockReturnValue(
    new Promise((_resolve, reject) => {
      fail = reject
    }),
  )
  select("model")
  await vi.waitFor(() => expect(loadSettings).toHaveBeenCalledTimes(1))
  select("sessions")
  fail(new Error("Configuration unavailable"))
  await vi.waitFor(() => expect(status.hidden).toBe(true))
  expect(status.textContent).not.toContain("Configuration unavailable")
  select("tools")
  await vi.waitFor(() => expect(status.textContent).toBe("Configuration unavailable"))
  expect(status.hidden).toBe(false)
  expect(document.getElementById("settings-page")?.hidden).toBe(true)
  select("sessions")
  await vi.waitFor(() => expect(status.hidden).toBe(true))
  expect(loadSettings).toHaveBeenCalledTimes(1)
  expect(sessions.setActive).toHaveBeenLastCalledWith(true)
})
