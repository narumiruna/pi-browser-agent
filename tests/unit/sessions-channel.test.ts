import { afterEach, describe, expect, test, vi } from "vitest"
import {
  connectSessions,
  createSessionsOpener,
  type SessionAction,
} from "../../src/browser/sidepanel/sessions-channel.js"

const path = "sidepanel/index.html"
const panel = `chrome-extension://owner/${path}`
const url = `${panel}?view=sessions`
const tab = { id: 11, windowId: 3, active: true, url }
const sender = { id: "owner", frameId: 0, tab, url }
const resume: SessionAction = { action: "resume", id: "session-1", updatedAt: 15 }
const digest = "a0".repeat(32)

function event<T extends unknown[]>() {
  type Listener = (...args: T) => void
  const handlers = new Set<Listener>()
  return {
    addListener: (fn: Listener) => handlers.add(fn),
    removeListener: (fn: Listener) => handlers.delete(fn),
    emit: (...args: T) => {
      for (const fn of handlers) fn(...args)
    },
  }
}

function setup() {
  const conversation = { id: 7, windowId: 3, url: panel, active: false }
  const previous = { id: 8, windowId: 3, url: "https://example.org", active: false }
  const tabs = {
    getCurrent: vi.fn<() => Promise<typeof conversation | undefined>>(async () => conversation),
    query: vi.fn(async () => [previous]),
    create: vi.fn(async () => tab),
    get: vi.fn(async (id: number) => [tab, conversation, previous].find((item) => item.id === id)),
    update: vi.fn(),
    onUpdated: event<[number, { url: string }]>(),
    onRemoved: event<[number]>(),
    onDetached: event<[number]>(),
  }
  const runtime = {
    id: "owner",
    getManifest: () => ({ side_panel: { default_path: path } }),
    getURL: (file: string) => `chrome-extension://owner/${file}`,
    onConnect: event<[unknown]>(),
    connect: vi.fn(),
  }
  vi.stubGlobal("chrome", { tabs, runtime })
  const handle = vi.fn<Parameters<typeof createSessionsOpener>[0]>(async () => {})
  const activeId = vi.fn(() => "active-1")
  const owner = createSessionsOpener(handle, activeId)

  function connect(from: object = sender, name = "sessions") {
    const onMessage = event<[unknown]>()
    const onDisconnect = event<[]>()
    const incoming = event<[unknown]>()
    const dropped = event<[]>()
    const send = vi.fn(incoming.emit)
    const reply = vi.fn(onMessage.emit)
    const change = vi.fn()
    runtime.connect.mockReturnValueOnce({
      onMessage,
      onDisconnect,
      postMessage: send,
      disconnect: dropped.emit,
    })
    const client = connectSessions(change)
    runtime.onConnect.emit({
      name,
      sender: from,
      onMessage: incoming,
      onDisconnect: dropped,
      postMessage: reply,
      disconnect: onDisconnect.emit,
    })
    return { ...client, change, send, reply }
  }
  function pauseNextAction() {
    let finish!: () => void
    handle.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve
      }),
    )
    return finish
  }

  return { owner, activeId, handle, connect, runtime, tabs, pauseNextAction }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("Sessions opener", () => {
  test("waits for tabs.create and only the opener acknowledges or handles the action", async () => {
    const { owner, activeId, handle, runtime, tabs, connect } = setup()
    const other = createSessionsOpener(vi.fn(), () => "other")
    tabs.create.mockResolvedValueOnce({ ...tab, id: 22 })
    await other.open()
    let early!: ReturnType<typeof connect>
    tabs.create.mockImplementationOnce(async () => {
      early = connect()
      expect(early.change).not.toHaveBeenCalled()
      await expect(early.run(resume)).rejects.toThrow()
      return tab
    })
    await owner.open()
    expect(tabs.create).toHaveBeenLastCalledWith({ url, openerTabId: 7, windowId: 3 })
    expect(runtime.connect).toHaveBeenCalledWith({ name: "sessions" })
    expect(early.change.mock.calls).toEqual([["active-1"]])
    other.refresh()
    other.dispose()
    activeId.mockReturnValue("active-2")
    owner.refresh()
    expect(early.change.mock.calls).toEqual([["active-1"], ["active-2"]])
    await early.run(resume)
    expect(handle).toHaveBeenCalledWith(resume, expect.any(Function))
    expect(tabs.update).toHaveBeenCalledWith(7, { active: true })
    owner.dispose()
    expect(early.change).toHaveBeenLastCalledWith(undefined)
  })

  test("keeps each owner's refreshes and actions isolated across an unchanged entry URL", async () => {
    const { owner, activeId, handle, tabs, connect } = setup()
    const otherHandle = vi.fn(async () => {})
    const other = createSessionsOpener(otherHandle, () => "other")
    await owner.open()
    const secondTab = { ...tab, id: 12 }
    tabs.create.mockResolvedValueOnce(secondTab)
    await other.open()
    const first = connect()
    const second = connect({ ...sender, tab: secondTab })
    const fork = { ...resume, action: "fork" } as const
    await first.run(fork)
    tabs.onUpdated.emit(tab.id, { url })
    activeId.mockReturnValue("active-2")
    owner.refresh()
    expect(first.change.mock.calls).toEqual([["active-1"], ["active-2"]])
    expect(second.change.mock.calls).toEqual([["other"]])
    expect(handle).toHaveBeenCalledTimes(1)
    expect(otherHandle).not.toHaveBeenCalled()
    owner.dispose()
    await expect(first.run(fork)).rejects.toThrow()
    await second.run(fork)
    expect(otherHandle).toHaveBeenCalledTimes(1)
    expect(second.send.mock.calls).toEqual([[{ request: 1, action: fork }]])
    expect(handle).toHaveBeenCalledTimes(1)
    other.dispose()
  })

  test("does not bind an early connection after disposal or a wrong-window creation", async () => {
    vi.useFakeTimers()
    const { owner, tabs, connect } = setup()
    const early: ReturnType<typeof connect>[] = []
    tabs.create
      .mockImplementationOnce(async () => {
        early.push(connect())
        return { ...tab, windowId: 4 }
      })
      .mockImplementationOnce(async () => {
        early.push(connect())
        owner.dispose()
        return tab
      })
    await expect(owner.open()).rejects.toThrow()
    await expect(owner.open()).rejects.toThrow()
    vi.runAllTimers()
    for (const client of early) expect(client.change.mock.calls).toEqual([[undefined]])
  })

  test("does not acknowledge lookalikes or other frames, tabs, windows or extensions", async () => {
    vi.useFakeTimers()
    const { owner, connect, handle } = setup()
    await owner.open()
    const wrong = [
      connect(sender, "other"),
      ...[
        { id: "other" },
        { frameId: 1 },
        { frameId: undefined },
        { tab: undefined },
        { url: `${panel}?view=settings` },
        { url: `${url}#extra` },
        { url: `${url}&view=settings` },
        { url: "chrome-extension://owner/lookalike.html?view=sessions" },
        { tab: { ...tab, id: 12 } },
        { tab: { ...tab, windowId: 8 } },
        { tab: { ...tab, url: panel } },
      ].map((patch) => connect({ ...sender, ...patch })),
    ]
    const valid = connect()
    vi.runAllTimers()
    for (const client of wrong) {
      client.send({ request: 1, action: resume })
      expect(client.reply).not.toHaveBeenCalled()
      expect(client.change.mock.calls).toEqual([[undefined]])
      await expect(client.run(resume)).rejects.toThrow()
    }
    expect(handle).not.toHaveBeenCalled()
    expect(valid.change.mock.calls).toEqual([["active-1"]])
  })

  test("revokes access when the tab navigates away, moves windows or closes", async () => {
    vi.useFakeTimers()
    const { owner, tabs, connect } = setup()
    for (const revoke of [
      () => tabs.onUpdated.emit(tab.id, { url: panel }),
      () => tabs.onDetached.emit(tab.id),
      () => tabs.onRemoved.emit(tab.id),
    ]) {
      await owner.open()
      const client = connect()
      tabs.onUpdated.emit(tab.id, { url })
      expect(client.change.mock.calls).toEqual([["active-1"]])
      revoke()
      expect(client.change).toHaveBeenLastCalledWith(undefined)
      const reopened = connect()
      vi.runAllTimers()
      expect(reopened.change.mock.calls).toEqual([[undefined]])
    }
  })

  test("returns to the Side Panel's previous tab only while it remains safe", async () => {
    const { owner, connect, tabs } = setup()
    tabs.getCurrent.mockResolvedValue(undefined)
    await owner.open()
    expect(tabs.create).toHaveBeenCalledWith({ url, windowId: 3, openerTabId: 8 })
    const client = connect()
    await client.run({ ...resume, action: "fork" })
    await client.run({ ...resume, action: "delete" })
    expect(tabs.update).not.toHaveBeenCalled()
    tabs.update.mockRejectedValueOnce(new Error("Focus failed after commit"))
    for (const node of ["saved-id", 0, null]) {
      await client.run({ ...resume, action: "tree", target: { node, digest } })
      expect(tabs.update).toHaveBeenCalledWith(8, { active: true })
      tabs.update.mockClear()
    }
    tabs.get.mockResolvedValueOnce({ ...tab, active: false })
    await client.run(resume)
    tabs.onUpdated.emit(8, { url: "https://elsewhere.example" })
    await client.run(resume)
    expect(tabs.update).not.toHaveBeenCalled()
  })
})

describe("Sessions actions", () => {
  test("checks both sides of the wire and permits only bounded action data", async () => {
    const { owner, connect, handle } = setup()
    await owner.open()
    const client = connect()
    for (const patch of [
      { id: "" },
      { id: "a".repeat(129) },
      { id: "https://example.org" },
      { updatedAt: -1 },
      { updatedAt: Number.NaN },
      { action: "clear" },
      { transcript: "private" },
      { target: { node: null, digest } },
      { action: "tree" },
      ...[
        { node: -1, digest },
        { node: 0.5, digest },
        { node: "", digest },
        { node: null, digest: digest.toUpperCase() },
        { node: null, digest: "a" },
        { node: null, digest, text: "private" },
      ].map((target) => ({ action: "tree", target })),
    ]) {
      const action = { ...resume, ...patch } as SessionAction
      client.send.mockClear()
      await expect(client.run(action)).rejects.toThrow()
      expect(client.send).not.toHaveBeenCalled()
      client.send({ request: 1, action })
    }
    client.send.mockClear()
    client.send({ request: 1, action: resume, extra: 1 })
    client.send({ request: 2, action: resume })
    expect(handle).not.toHaveBeenCalled()
    handle.mockRejectedValueOnce(new Error("private details"))
    await expect(client.run(resume)).rejects.toMatchObject({ message: "" })
    expect(client.send).toHaveBeenLastCalledWith({ request: 1, action: resume })
    expect(client.reply).toHaveBeenLastCalledWith({ request: 1, ok: false })
  })

  test("rejects double submits, concurrent tabs and replay after a reload", async () => {
    const { owner, handle, tabs, connect, pauseNextAction } = setup()
    await owner.open()
    const client = connect()
    const secondTab = { ...tab, id: 12 }
    tabs.create.mockResolvedValueOnce(secondTab)
    await owner.open()
    const second = connect({ ...sender, tab: secondTab })
    const finish = pauseNextAction()
    const first = client.run(resume)
    await expect(client.run(resume)).rejects.toThrow()
    await expect(second.run(resume)).rejects.toThrow()
    const replay = { request: 1, action: resume }
    client.send(replay)
    finish()
    await first
    client.send(replay)
    client.dispose()
    const reloaded = connect()
    reloaded.send(replay)
    expect(handle).toHaveBeenCalledTimes(1)
    await reloaded.run(resume)
    expect(reloaded.send).toHaveBeenLastCalledWith({ request: 2, action: resume })
    expect(handle).toHaveBeenCalledTimes(2)
  })

  test("disconnect rejects pending work despite malformed replies and never resends it", async () => {
    const { owner, handle, tabs, connect, runtime, pauseNextAction } = setup()
    await owner.open()
    const client = connect()
    const finish = pauseNextAction()
    const pending = client.run(resume)
    const check = handle.mock.calls[0]?.[1]
    expect(check).not.toThrow()
    client.reply({ request: 1, ok: true, details: "unexpected" })
    client.reply({ request: 2, ok: true })
    owner.dispose()
    await expect(pending).rejects.toThrow()
    expect(check).toThrow()
    finish()
    await expect(client.run(resume)).rejects.toThrow()
    expect(client.change).toHaveBeenLastCalledWith(undefined)
    expect(client.send).toHaveBeenCalledTimes(1)
    expect(tabs.update).not.toHaveBeenCalled()
    expect(runtime.connect).toHaveBeenCalledTimes(1)
  })
})
