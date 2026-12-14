import { JSDOM } from "jsdom"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { SessionLease } from "../../src/browser/sessions/session-lease.js"
import { type SessionRecord, SessionStore } from "../../src/browser/sessions/session-store.js"
import { createSessionTree } from "../../src/browser/sessions/session-tree.js"
import { connectSessions } from "../../src/browser/sidepanel/sessions-channel.js"
import { initializeSessionsPage } from "../../src/browser/sidepanel/sessions-page.js"

vi.mock("../../src/browser/sidepanel/sessions-channel.js", () => ({ connectSessions: vi.fn() }))

function record(id: string, updatedAt: number, domain?: string | null): SessionRecord {
  return {
    schemaVersion: 1,
    id,
    title: `Title ${id}`,
    domain,
    status: "idle",
    createdAt: 0,
    updatedAt,
    model: { id: "unused", provider: "unused", thinkingLevel: "medium" },
    messages: [{ role: "user", content: `Question <img src=${id}>`, timestamp: 1 }],
  }
}

function get<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing ${selector}`)
  return element
}

const ids = () =>
  [...document.querySelectorAll<HTMLElement>("tr[data-session-id]:not([hidden])")].map(
    (row) => row.dataset.sessionId,
  )
const row = (id: string) => get(`tr[data-session-id="${id}"]`)
const action = (id: string, name: string) =>
  get<HTMLButtonElement>(`tr[data-session-id="${id}"] [data-action="${name}"]`)
const inspect = vi.fn<SessionStore["inspect"]>()
const run = vi.fn<ReturnType<typeof connectSessions>["run"]>()
const current = record("current", 12, "sub.test")
const saved = record("saved", 2, "sub.test")
const peer = record("peer", 9, null)
const old = { ...record("old", 9), status: "interrupted" as const }
let onChange: Parameters<typeof connectSessions>[0]

beforeEach(() => {
  const dom = new JSDOM(`
    <button id="settings-tab-model">Model</button>
    <div hidden role="tabpanel" tabindex="0" id="sessions-page"><p id="sessions-error" role="alert"></p></div>
    <dialog id="session-tree-dialog"><div id="session-tree-list"></div><p id="session-tree-error"></p><button data-tree-cancel></button></dialog>
  `)
  const { window } = dom
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("navigator", window.navigator)
  vi.stubGlobal("indexedDB", {})
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event("close"))
  }
  vi.mocked(connectSessions).mockImplementation((change) => {
    onChange = change
    change(current.id)
    return { run, dispose: vi.fn() }
  })
  vi.spyOn(SessionLease.prototype, "protectedSessionIds").mockResolvedValue(
    new Set([peer.id, current.id]),
  )
  vi.spyOn(SessionStore.prototype, "list").mockResolvedValue([saved, peer, old, current])
  vi.spyOn(SessionStore.prototype, "inspect").mockImplementation(inspect)
  inspect.mockImplementation(async (id) => [saved, peer, old, current].find((s) => s.id === id))
})

async function activate() {
  const controller = await initializeSessionsPage(true)
  get("#sessions-page").hidden = false
  controller.setActive(true)
  await vi.waitFor(() => expect(ids()).toHaveLength(4))
  return controller
}

afterEach(() => {
  window.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe("Sessions controller", () => {
  test("waits for activation and never connects or changes the shell for Settings entry", async () => {
    const tab = get("#settings-tab-model")
    tab.focus()
    document.title = "Settings"
    document.body.dataset.view = "settings"
    const controller = await initializeSessionsPage(false)
    window.dispatchEvent(new window.Event("focus"))
    expect(SessionStore.prototype.list).not.toHaveBeenCalled()
    expect(SessionLease.prototype.protectedSessionIds).not.toHaveBeenCalled()
    expect(get("#sessions-page").hidden).toBe(true)
    expect(controller.isBusy()).toBe(false)
    controller.setActive(true)
    await vi.waitFor(() => expect(ids()).toHaveLength(4))
    expect(get("#sessions-page").hidden).toBe(true)
    expect(document.activeElement).toBe(tab)
    expect(document.title).toBe("Settings")
    expect(document.body.dataset.view).toBe("settings")
    expect(document.documentElement.dataset.fontSize).toBeUndefined()
    expect(get(".sessions-heading p").textContent).toContain("Read-only")
    expect(get(".sessions-heading h1").textContent).toBe("Sessions4")
    expect(row("current").dataset.status).toBe("in-use")
    expect(document.querySelectorAll("[data-action]:enabled")).toHaveLength(0)
    get(".sessions-title").click()
    expect(controller.isBusy()).toBe(true)
    await vi.waitFor(() => expect(get("#session-preview-dialog").textContent).toContain("Question"))
    get("#session-preview-dialog button").click()
    expect(controller.isBusy()).toBe(false)
    controller.setActive(false)
    controller.setActive(true)
    expect(connectSessions).not.toHaveBeenCalled()
    expect(run).not.toHaveBeenCalled()
  })

  test("ignores late reads and refreshes the existing controls and owner only on return", async () => {
    const controller = await activate()
    const search = get<HTMLInputElement>("input")
    search.value = "sub.test"
    search.dispatchEvent(new window.Event("input"))
    get("#group-by-domain").click()
    get("[aria-sort] button").click()
    const list = vi.mocked(SessionStore.prototype.list)
    let finish!: (records: SessionRecord[]) => void
    list.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    window.dispatchEvent(new window.Event("focus"))
    controller.setActive(false)
    const tab = get("#settings-tab-model")
    tab.focus()
    onChange(saved.id)
    window.dispatchEvent(new window.Event("focus"))
    expect(list).toHaveBeenCalledTimes(2)
    expect(SessionLease.prototype.protectedSessionIds).toHaveBeenCalledTimes(2)
    const revised = { ...saved, title: "Renamed", updatedAt: 3 }
    list.mockResolvedValueOnce([current, revised])
    controller.setActive(true)
    controller.setActive(true)
    expect(action("saved", "fork").disabled).toBe(true)
    await vi.waitFor(() => expect(row("saved").textContent).toContain("Renamed"))
    finish([])
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(list).toHaveBeenCalledTimes(3)
    expect(document.activeElement).toBe(tab)
    expect(get("input")).toBe(search)
    expect(search.value).toBe("sub.test")
    expect(get("#group-by-domain").getAttribute("aria-pressed")).toBe("true")
    expect(get("[aria-sort]").getAttribute("aria-sort")).toBe("ascending")
    expect(ids()).toEqual(["saved", "current"])
    expect(row("saved").dataset.status).toBe("current")
    expect(action("current", "resume").disabled).toBe(true)
    expect(run).not.toHaveBeenCalled()
    action("saved", "fork").click()
    expect(controller.isBusy()).toBe(true)
    action("saved", "fork").click()
    expect(run.mock.calls).toEqual([[{ id: saved.id, action: "fork", updatedAt: 3 }]])
    await vi.waitFor(() => expect(controller.isBusy()).toBe(false))
    expect(connectSessions).toHaveBeenCalledTimes(1)
  })

  test("suspends previews and handles a disconnect while away without reconnecting", async () => {
    const controller = await activate()
    vi.useFakeTimers()
    const card = get("#session-preview")
    row("saved").dispatchEvent(new window.Event("pointerenter"))
    controller.setActive(false)
    get(".sessions-title").click()
    row("current").dispatchEvent(new window.Event("pointerenter"))
    await vi.advanceTimersByTimeAsync(500)
    expect(inspect).not.toHaveBeenCalled()
    expect(controller.isBusy()).toBe(false)
    controller.setActive(true)
    await vi.advanceTimersByTimeAsync(0)
    let finish!: (record: SessionRecord) => void
    inspect.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    row("saved").dispatchEvent(new window.Event("pointerenter"))
    await vi.advanceTimersByTimeAsync(300)
    expect(inspect).toHaveBeenCalledTimes(1)
    controller.setActive(false)
    onChange(undefined)
    finish(saved)
    await vi.advanceTimersByTimeAsync(0)
    expect(card.hidden).toBe(true)
    expect(card.textContent).toBe("")
    expect(SessionStore.prototype.list).toHaveBeenCalledTimes(2)
    controller.setActive(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(get(".sessions-heading p").textContent).toContain("Read-only")
    expect(document.querySelectorAll("[data-action]:enabled")).toHaveLength(0)
    expect(row("current").dataset.status).toBe("in-use")
    expect(connectSessions).toHaveBeenCalledTimes(1)
    expect(run).not.toHaveBeenCalled()
  })
})

describe("Sessions table", () => {
  test("orders tied timestamps, filters before grouping and counts collapsed matches", async () => {
    await activate()
    expect(get("tr[data-session-id=saved] .sessions-state").textContent).toBe("Saved")
    expect(ids()).toEqual(["current", "old", "peer", "saved"])
    expect(row("old").textContent).toContain("No recorded domain")
    expect(row("peer").textContent).toContain("Multiple domains")
    const group = get("#group-by-domain")
    group.click()
    expect(ids()).toEqual(["current", "saved", "old", "peer"])
    const sort = get("[aria-sort] button")
    sort.focus()
    sort.click()
    expect(document.activeElement).toBe(sort)
    expect(ids()).toEqual(["saved", "current", "old", "peer"])
    const input = get<HTMLInputElement>("input")
    input.value = " SUB.test "
    input.dispatchEvent(new window.Event("input"))
    get("th[scope=rowgroup] button").click()
    expect(ids()).toEqual([])
    expect(get("h1 [role=status]").textContent).toBe("2")
    const select = get<HTMLSelectElement>("select")
    select.value = "saved"
    select.dispatchEvent(new window.Event("change"))
    group.click()
    expect(ids()).toEqual(["saved"])
    input.value = "none"
    input.dispatchEvent(new window.Event("input"))
    expect(get(".sessions-empty").hidden).toBe(false)
    expect(inspect).not.toHaveBeenCalled()
  })

  test("requires confirmation, guards duplicate actions and disables disconnected and peer actions", async () => {
    await activate()
    expect(action("peer", "delete").disabled).toBe(true)
    expect(action("current", "delete").disabled).toBe(false)
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true)
    const remove = action("saved", "delete")
    remove.click()
    expect(confirm).toHaveBeenCalledWith(
      "Delete “Title saved” with all its branches and stored images?",
    )
    expect(run).not.toHaveBeenCalled()
    run.mockRejectedValueOnce(new Error("private diagnostic"))
    remove.click()
    remove.click()
    await vi.waitFor(() =>
      expect(get("#sessions-error").textContent).toMatch(/^Session action failed/),
    )
    expect(run.mock.calls).toStrictEqual([[{ action: "delete", id: "saved", updatedAt: 2 }]])
    onChange(undefined)
    expect(action("saved", "resume").disabled).toBe(true)
    inspect.mockResolvedValueOnce({ ...current, title: "Saved on shutdown", updatedAt: 15 })
    get(".sessions-title").click()
    await vi.waitFor(() =>
      expect(get("#session-preview-dialog").textContent).toContain("Saved on shutdown"),
    )
    expect(run).toHaveBeenCalledTimes(1)
  })

  test.each(["linear", "tree", "root"])(
    "sends only a verified %s target after an explicit selection",
    async (mode) => {
      const controller = await activate()
      const tree = createSessionTree(saved.messages)
      if (mode === "tree") inspect.mockResolvedValue({ ...saved, tree })
      action("saved", "tree").click()
      expect(controller.isBusy()).toBe(true)
      await vi.waitFor(() => get("[role=treeitem]"))
      expect(controller.isBusy()).toBe(true)
      expect(run).not.toHaveBeenCalled()
      get(mode === "root" ? "[data-role=root]" : "[data-role=user]").click()
      expect(run).toHaveBeenCalledWith({
        action: "tree",
        id: "saved",
        updatedAt: 2,
        target: {
          digest: expect.stringMatching(/^[a-f0-9]{64}$/),
          node: mode === "root" ? null : mode === "tree" ? tree.activeLeafId : 0,
        },
      })
    },
  )
})

describe("Sessions preview", () => {
  beforeEach(async () => {
    await activate()
  })

  test("reads only after settling, allows pointer travel and never interprets markup", async () => {
    vi.useFakeTimers()
    const card = get("#session-preview")
    row("old").dispatchEvent(new window.Event("pointerenter"))
    await vi.advanceTimersByTimeAsync(150)
    row("saved").dispatchEvent(new window.Event("pointerenter"))
    await vi.advanceTimersByTimeAsync(299)
    expect(inspect).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(inspect.mock.calls).toEqual([["saved"]])
    row("saved").dispatchEvent(new window.MouseEvent("pointerleave", { relatedTarget: card }))
    expect(card.hidden).toBe(false)
    expect(card.textContent).toContain("Question <img src=saved>")
    expect(card.textContent).toContain("No reply yet")
    expect(card.querySelector("img")).toBeNull()
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }))
    expect(card.hidden).toBe(true)
  })

  test("ignores late results after a new focus or a filter change", async () => {
    vi.useFakeTimers()
    let finish = (_record: SessionRecord) => {}
    inspect.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    get(".sessions-title").focus()
    await vi.advanceTimersByTimeAsync(300)
    const next = get("[data-session-id=saved] .sessions-title")
    next.focus()
    await vi.advanceTimersByTimeAsync(300)
    finish(current)
    await vi.advanceTimersByTimeAsync(0)
    expect(document.activeElement).toBe(next)
    const card = get("#session-preview")
    expect(card.textContent).toContain("Title saved")
    get("input").dispatchEvent(new window.Event("input"))
    expect(card.hidden).toBe(true)
    expect(run).not.toHaveBeenCalled()
  })
})
