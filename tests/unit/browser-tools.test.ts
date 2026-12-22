import { Value } from "typebox/value"
import { afterEach, describe, expect, test, vi } from "vitest"
import { createBrowserTools } from "../../src/browser/agent/browser-tools.js"
import { ConfirmationPolicy } from "../../src/browser/agent/confirmation-policy.js"
import { setLanguagePreference } from "../../src/browser/i18n/index.js"
import { SCREENSHOT_HOST_PERMISSION } from "../../src/browser/permissions.js"
import { parseRuntimeRequest, REQUEST_LIMITS } from "../../src/browser/runtime/messages.js"
import { MAX_TEXT_RESULT_BYTES } from "../../src/browser/runtime/types.js"
import { CONFIRMATION_MODES, type ConfirmationMode } from "../../src/browser/storage.js"

afterEach(() => {
  setLanguagePreference("en")
  vi.unstubAllGlobals()
})

describe("browser_type paste", () => {
  const tabContext = { tabId: 1, url: "https://example.test/", epoch: 1 }
  const reference = { snapshotId: "11111111-1111-1111-1111-111111111111", ref: "e1" }
  const paste = { ...reference, mode: "paste", text: "#check Nat\n-- ∀ α : Type, α → α 😀" }
  const details = { ...reference, action: "paste" }
  const result = {
    ...reference,
    dispatched: true,
    finalStateVerified: false,
    snapshotInvalidated: true,
  }

  test("schema and parser agree on explicit, nonempty, reference-only paste", () => {
    const tools = createBrowserTools(vi.fn())
    const type = tools.find((tool) => tool.name === "browser_type")
    if (!type) throw new Error("Missing type tool")
    const check = (params: object, valid: boolean) => {
      expect(Value.Check(type.parameters, params)).toBe(valid)
      const parse = () =>
        parseRuntimeRequest({ kind: "request", requestId: "1", method: "page.type", params })
      if (valid) {
        expect(parse().params).toEqual(params)
        expect(type.prepareArguments?.(params)).toEqual(params)
      } else {
        expect(parse).toThrow("Malformed")
        expect(() => type.prepareArguments?.(params)).toThrow("Invalid paste")
      }
    }
    for (const params of [
      { selector: "#field", text: "" },
      { ...reference, text: "" },
      paste,
      { ...paste, text: " \n" },
    ])
      check(params, true)
    for (const params of [
      { mode: "paste", selector: "#field", text: "x" },
      { ...paste, selector: "#field" },
      { ...paste, selector: null },
      { ...paste, extra: true },
      { ...paste, mode: "replace" },
      { ...paste, mode: null },
      { ...paste, text: "" },
      { ...paste, text: 42 },
      { ...reference, mode: "paste" },
      { mode: "paste", text: "x", ref: "e1" },
      { mode: "paste", text: "x", snapshotId: reference.snapshotId },
      { ...paste, ref: "e0" },
      { ...paste, snapshotId: "invalid" },
    ])
      check(params, false)
    for (const character of ["x", "😀"]) {
      const text = character.repeat(REQUEST_LIMITS.typedText)
      check({ ...paste, text }, true)
      check({ ...paste, text: text + character }, false)
    }
    const click = tools.find((tool) => tool.name === "browser_click")
    expect(click && Value.Check(click.parameters, { ...reference, mode: "paste" })).toBe(false)
  })

  function setup(mode: ConfirmationMode) {
    const sendMessage = vi.fn(async (request: { method: string; confirmed?: boolean }) => {
      if (request.method === "app.getState") return { ok: true, result: { tabContext } }
      if (!request.confirmed)
        return {
          ok: false,
          error: { code: "CONFIRMATION_REQUIRED", message: "Worker message", details },
        }
      return { ok: true, result }
    })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const show = vi.fn().mockResolvedValue(true)
    const policy = new ConfirmationPolicy(() => mode, show)
    const confirm = vi.fn(policy.confirm.bind(policy))
    const tool = createBrowserTools(confirm).find((item) => item.name === "browser_type")
    if (!tool) throw new Error("Missing type tool")
    return { tool, sendMessage, show, confirm }
  }

  test.each(CONFIRMATION_MODES)("requires fresh paste consent in %s mode", async (mode) => {
    const { tool, sendMessage, show, confirm } = setup(mode)
    for (const id of ["first", "second"]) {
      const response = await tool.execute(id, paste, undefined)
      expect(response.details).toEqual(result)
      expect(response.content).toEqual([{ type: "text", text: JSON.stringify(result, null, 2) }])
      expect(sendMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          method: "page.type",
          params: paste,
          tabContext,
          confirmed: true,
        }),
      )
    }
    expect(sendMessage).toHaveBeenCalledTimes(6)
    expect(show).toHaveBeenCalledTimes(2)
    expect(show).toHaveBeenLastCalledWith("Worker message", details, undefined, {
      message:
        "Paste into this editor? This can replace the current selection and run page actions.",
      pasteText: paste.text,
    })
    for (const args of confirm.mock.calls) expect(args[3]).toBeUndefined()
  })

  test("localizes the trusted warning and never retries a lost paste reply", async () => {
    setLanguagePreference("fr")
    const { tool, sendMessage, show } = setup("balanced")
    show.mockImplementationOnce(async () => {
      sendMessage.mockRejectedValueOnce(new Error("Lost reply"))
      return true
    })
    await expect(tool.execute("id", paste, undefined)).rejects.toThrow("Lost reply")
    expect(show).toHaveBeenCalledExactlyOnceWith("Worker message", details, undefined, {
      message: expect.stringContaining("Coller dans cet éditeur"),
      pasteText: paste.text,
    })
    expect(sendMessage).toHaveBeenCalledTimes(3)
  })

  test.each(CONFIRMATION_MODES)(
    "does not send a declined or cancelled paste in %s mode",
    async (mode) => {
      const { tool, sendMessage, show } = setup(mode)
      show.mockResolvedValueOnce(false)
      await expect(tool.execute("decline", paste, undefined)).rejects.toMatchObject({
        code: "PERMISSION_DENIED",
      })
      const controller = new AbortController()
      show.mockImplementationOnce(async () => {
        controller.abort()
        return true
      })
      await expect(tool.execute("abort", paste, controller.signal)).rejects.toMatchObject({
        code: "REQUEST_CANCELLED",
      })
      expect(show).toHaveBeenCalledTimes(2)
      expect(sendMessage).toHaveBeenCalledTimes(4)
      expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ confirmed: true }))
    },
  )
})

describe("browser agent tools", () => {
  test("schemas reject malformed arguments before execution", () => {
    const tools = createBrowserTools(vi.fn().mockResolvedValue(false))
    const read = tools.find((tool) => tool.name === "browser_read_page")
    expect(read && Value.Check(read.parameters, {})).toBe(true)
    expect(read && Value.Check(read.parameters, { selector: "main", offset: 42 })).toBe(true)
    for (const params of [
      { selector: "" },
      { offset: -1 },
      { offset: 1.5 },
      { offset: "1" },
      { extra: true },
    ])
      expect(read && Value.Check(read.parameters, params)).toBe(false)
    const click = tools.find((tool) => tool.name === "browser_click")
    const type = tools.find((tool) => tool.name === "browser_type")
    const navigate = tools.find((tool) => tool.name === "browser_navigate")
    const open = tools.find((tool) => tool.name === "browser_open_website")
    const switchTab = tools.find((tool) => tool.name === "browser_switch_tab")
    expect(open && Value.Check(open.parameters, { url: "chrome://settings/" })).toBe(true)
    expect(open && Value.Check(open.parameters, { url: "" })).toBe(false)
    expect(switchTab && Value.Check(switchTab.parameters, { id: 1 })).toBe(true)
    expect(switchTab && Value.Check(switchTab.parameters, { id: -1 })).toBe(false)
    const bookmarkSearch = tools.find((tool) => tool.name === "browser_search_bookmarks")
    const recentBookmarks = tools.find((tool) => tool.name === "browser_get_recent_bookmarks")
    expect(click && Value.Check(click.parameters, { selector: 42 })).toBe(false)
    expect(click && Value.Check(click.parameters, { selector: "#go", extra: true })).toBe(false)
    expect(type && Value.Check(type.parameters, { selector: "#input", text: "ok" })).toBe(true)
    expect(type && Value.Check(type.parameters, { selector: "#input" })).toBe(false)
    expect(navigate && Value.Check(navigate.parameters, { url: "https://example.test" })).toBe(true)
    expect(bookmarkSearch && Value.Check(bookmarkSearch.parameters, { query: "docs" })).toBe(true)
    expect(bookmarkSearch && Value.Check(bookmarkSearch.parameters, { query: "   " })).toBe(false)
    expect(
      bookmarkSearch && Value.Check(bookmarkSearch.parameters, { query: "docs", limit: 51 }),
    ).toBe(false)
    expect(recentBookmarks && Value.Check(recentBookmarks.parameters, { limit: 1 })).toBe(true)
    expect(recentBookmarks && Value.Check(recentBookmarks.parameters, { limit: 0 })).toBe(false)
  })

  test.each([
    ["browser_read_page", "selector", 2048, {}],
    ["browser_click", "selector", 2048, {}],
    ["browser_type", "selector", 2048, { text: "" }],
    ["browser_type", "text", 50_000, { selector: "#x" }],
    ["browser_navigate", "url", 16_384, {}],
    ["browser_open_website", "url", 16_384, {}],
    ["browser_search_bookmarks", "query", 500, {}],
    ["browser_webmcp", "name", 256, { action: "call" }],
  ] as const)("preserves %s schema bounds for %s", (name, key, limit, rest) => {
    const tool = createBrowserTools(vi.fn()).find((candidate) => candidate.name === name)
    if (!tool) throw new Error(`Missing tool: ${name}`)
    expect(Value.Check(tool.parameters, { ...rest, [key]: "x".repeat(limit) })).toBe(true)
    expect(Value.Check(tool.parameters, { ...rest, [key]: "x".repeat(limit + 1) })).toBe(false)
  })

  test("accepts exactly one bounded element target in tool schemas", () => {
    const tools = createBrowserTools(vi.fn())
    const reference = { snapshotId: "11111111-1111-1111-1111-111111111111", ref: "e1" }
    for (const name of ["browser_click", "browser_type"]) {
      const tool = tools.find((item) => item.name === name)
      if (!tool) throw new Error(name)
      const args = (target: object) => ({
        ...target,
        ...(name === "browser_type" ? { text: "value" } : {}),
      })
      for (const target of [reference, { selector: "#x" }])
        expect(Value.Check(tool.parameters, args(target))).toBe(true)
      for (const target of [
        {},
        { ref: "e1" },
        { snapshotId: reference.snapshotId },
        { ...reference, selector: "#x" },
        { ...reference, extra: true },
        { ...reference, ref: "e0" },
      ])
        expect(Value.Check(tool.parameters, args(target))).toBe(false)
    }
    expect(tools.find((item) => item.name === "browser_list_elements")).toMatchObject({
      executionMode: "sequential",
      replay: "safe",
    })
  })

  test.each(["decline", "abort", "confirm"])(
    "preserves reference and context across confirmation %s",
    async (outcome) => {
      const tabContext = { tabId: 1, url: "https://example.test/", epoch: 1 }
      const target = { snapshotId: "11111111-1111-1111-1111-111111111111", ref: "e1" }
      const signal = new AbortController()
      const sendMessage = vi.fn(async (message: { method: string; confirmed?: boolean }) => {
        if (message.method === "app.getState") return { ok: true, result: { tabContext } }
        if (!message.confirmed)
          return {
            ok: false,
            error: { code: "CONFIRMATION_REQUIRED", message: "Submit?", details: target },
          }
        return { ok: false, error: { code: "STALE_CONTEXT", message: "Target changed" } }
      })
      vi.stubGlobal("chrome", { runtime: { sendMessage } })
      const confirm = vi.fn(async () => {
        if (outcome === "abort") signal.abort()
        return outcome !== "decline"
      })
      const observePage = vi.fn()
      const tool = createBrowserTools(confirm, undefined, undefined, observePage).find(
        (item) => item.name === "browser_click",
      )
      if (!tool) throw new Error("click")
      await expect(tool.execute("call", target, signal.signal)).rejects.toThrow(
        outcome === "confirm" ? "Target changed" : outcome === "abort" ? "cancelled" : "declined",
      )
      expect(observePage).not.toHaveBeenCalled()
      expect(sendMessage).toHaveBeenCalledTimes(outcome === "confirm" ? 3 : 2)
      if (outcome === "confirm")
        expect(sendMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({ params: target, confirmed: true, tabContext }),
        )
    },
  )

  test.each([
    [
      { submit: false, download: false, crossOrigin: true, targetUrl: "https://other.test/next" },
      true,
    ],
    [{ submit: true, download: false, crossOrigin: false }, false],
    [
      { submit: false, download: true, crossOrigin: true, targetUrl: "https://other.test/file" },
      false,
    ],
    [{ submit: false, download: false, crossOrigin: false }, false],
  ] as const)("only reuses cross-origin link confirmation for %j", async (details, reusable) => {
    const tabContext = { tabId: 1, url: "https://example.test/", epoch: 1 }
    const sendMessage = vi.fn(async (message: { method: string; confirmed?: boolean }) => {
      if (message.method === "app.getState") return { ok: true, result: { tabContext } }
      if (!message.confirmed)
        return { ok: false, error: { code: "CONFIRMATION_REQUIRED", message: "Click?", details } }
      return { ok: true, result: { clicked: true } }
    })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const confirm = vi.fn().mockResolvedValue(true)
    const observePage = vi.fn()
    const click = createBrowserTools(confirm, undefined, undefined, observePage).find(
      (tool) => tool.name === "browser_click",
    )
    if (!click) throw new Error("Missing click tool")
    await click.execute("id", { selector: "a" }, undefined)
    expect(observePage).toHaveBeenCalledExactlyOnceWith(tabContext.url)
    const args = confirm.mock.calls[0]
    if (!args) throw new Error("Missing confirmation")
    expect(args).toHaveLength(5)
    expect(args[4]).toEqual({
      message: "This click may submit a form, download a file, or navigate across origins",
    })
    if (!reusable) expect(args[3]).toBeUndefined()
    if (reusable)
      expect(args[3]).toEqual({
        operation: "page.click.link",
        identity: ["https://example.test", "https://other.test/next"],
        permissionUrl: "https://other.test/next",
      })
    expect(sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ confirmed: true, tabContext }),
    )
  })

  test("marks mutating and confirmation-gated tools as never replayable and sequential", () => {
    const tools = createBrowserTools(vi.fn().mockResolvedValue(false))
    for (const name of [
      "browser_switch_tab",
      "browser_open_website",
      "browser_click",
      "browser_type",
      "browser_navigate",
      "browser_webmcp",
      "browser_search_bookmarks",
      "browser_get_recent_bookmarks",
    ]) {
      expect(tools.find((tool) => tool.name === name)).toMatchObject({
        replay: "never",
        executionMode: "sequential",
      })
    }
    expect(tools.find((tool) => tool.name === "browser_capture_visible")).toMatchObject({
      replay: "safe",
      executionMode: "sequential",
    })
  })

  test("lists only bounded web tab metadata and switches only after confirmation", async () => {
    const web = {
      id: 2,
      url: "https://example.test/private?q=secret",
      title: "Example",
      windowId: 1,
      active: false,
    }
    const restricted = { id: 3, url: "chrome://settings/", title: "Settings", windowId: 1 }
    const update = vi.fn(async () => ({ ...web, active: true }))
    vi.stubGlobal("chrome", {
      tabs: { query: vi.fn(async () => [web, restricted]), get: vi.fn(async () => web), update },
      windows: { getCurrent: vi.fn(async () => ({ id: 1 })) },
    })
    const confirm = vi.fn().mockResolvedValue(false)
    const enablePage = vi.fn()
    const observePage = vi.fn()
    const tools = createBrowserTools(confirm, () => false, enablePage, observePage)
    const list = tools.find((tool) => tool.name === "browser_list_tabs")
    const switchTab = tools.find((tool) => tool.name === "browser_switch_tab")
    if (!list || !switchTab) throw new Error("Missing tab tools")
    const metadata = await list.execute("id", {}, undefined)
    expect(metadata.details).toEqual({
      tabs: [{ id: 2, title: "Example", origin: "https://example.test", active: false }],
      truncated: false,
    })
    await expect(switchTab.execute("id", { id: 2 }, undefined)).rejects.toThrow("declined")
    expect(update).not.toHaveBeenCalled()
    expect(enablePage).not.toHaveBeenCalled()
    confirm.mockResolvedValue(true)
    await switchTab.execute("id", { id: 2 }, undefined)
    expect(confirm).toHaveBeenCalledWith(
      expect.any(String),
      { targetUrl: web.url },
      undefined,
      {
        operation: "tabs.switch",
        identity: ["2", web.url],
        permissionUrl: web.url,
      },
      { message: "Use the tab Example?" },
    )
    expect(update).toHaveBeenCalledWith(2, { active: true })
    expect(enablePage).toHaveBeenCalledOnce()
    expect(observePage).not.toHaveBeenCalled()
  })

  test("requires confirmation and a safe URL before opening a website", async () => {
    const create = vi.fn(async () => ({ id: 4 }))
    vi.stubGlobal("chrome", { tabs: { create } })
    const confirm = vi.fn().mockResolvedValue(false)
    const enablePage = vi.fn()
    const observePage = vi.fn()
    const tool = createBrowserTools(confirm, () => false, enablePage, observePage).find(
      (item) => item.name === "browser_open_website",
    )
    if (!tool) throw new Error("Missing website tool")
    for (const url of [
      "chrome://settings/",
      "file:///private",
      "https://user:pass@example.test/",
    ]) {
      await expect(tool.execute("id", { url }, undefined)).rejects.toThrow()
    }
    expect(confirm).not.toHaveBeenCalled()
    await expect(tool.execute("id", { url: "https://example.test/" }, undefined)).rejects.toThrow(
      "declined",
    )
    expect(create).not.toHaveBeenCalled()
    confirm.mockResolvedValue(true)
    await tool.execute("id", { url: "https://example.test/" }, undefined)
    expect(create).toHaveBeenCalledWith({ url: "https://example.test/", active: true })
    expect(enablePage).toHaveBeenCalledOnce()
    expect(observePage).not.toHaveBeenCalled()
  })

  test("confirms optional screenshot access and returns PNG content", async () => {
    const tabContext = { tabId: 1, url: "https://example.test/", epoch: 0 }
    const sendMessage = vi.fn(async (message: { confirmed?: boolean; method: string }) => {
      if (message.method === "app.getState") {
        return { ok: true, result: { tabContext } }
      }
      if (message.method === "page.captureVisible" && !message.confirmed) {
        return {
          ok: false,
          error: {
            code: "CONFIRMATION_REQUIRED",
            message: "Allow screenshots?",
            details: { requiredPermission: SCREENSHOT_HOST_PERMISSION },
          },
        }
      }
      return {
        ok: true,
        result: {
          dataUrl: "data:image/png;base64,iVBORw==",
          mimeType: "image/png",
          tabContext,
        },
      }
    })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "request-id") })
    const confirm = vi.fn().mockResolvedValue(true)
    const observePage = vi.fn()
    const tool = createBrowserTools(confirm, undefined, undefined, observePage).find(
      (candidate) => candidate.name === "browser_capture_visible",
    )
    if (!tool) throw new Error("Missing screenshot tool")

    const result = await tool.execute("tool-id", {}, undefined)

    expect(observePage).toHaveBeenCalledExactlyOnceWith(tabContext.url)
    expect(confirm).toHaveBeenCalledWith(
      "Allow screenshots?",
      { requiredPermission: SCREENSHOT_HOST_PERMISSION },
      undefined,
      undefined,
      { message: expect.stringContaining("Chrome grants access to all sites") },
    )
    expect(sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "page.captureVisible",
        confirmed: true,
        tabContext,
      }),
    )
    expect(result.content).toEqual([
      {
        type: "text",
        text: expect.stringContaining("Untrusted browser screenshot metadata"),
      },
      { type: "image", data: "iVBORw==", mimeType: "image/png" },
    ])
  })

  test.each(["list", "call"] as const)(
    "confirms WebMCP %s before any worker execution, retaining captured context",
    async (action) => {
      const tabContext = { tabId: 1, url: "https://example.test/", epoch: 0 }
      const order: string[] = []
      const sendMessage = vi.fn(async (message: { method: string }) => {
        order.push(message.method)
        if (message.method === "app.getState") return { ok: true, result: { tabContext } }
        // Each worker request emits progress; there must be no unconfirmed preflight request.
        return { ok: false, error: { code: "PERMISSION_DENIED", message: "Missing host access" } }
      })
      vi.stubGlobal("chrome", { runtime: { sendMessage } })
      const controller = new AbortController()
      const confirm = vi.fn(async () => {
        order.push("confirm")
        return true
      })
      const observePage = vi.fn()
      const tool = createBrowserTools(confirm, undefined, undefined, observePage).find(
        (candidate) => candidate.name === "browser_webmcp",
      )
      if (!tool) throw new Error("Missing WebMCP tool")
      const params =
        action === "list" ? { action } : { action, name: "lookup", arguments: { id: 1 } }

      await expect(tool.execute("tool-id", params, controller.signal)).rejects.toThrow(
        "Missing host access",
      )

      expect(observePage).not.toHaveBeenCalled()
      expect(order).toEqual([
        "app.getState",
        "confirm",
        action === "list" ? "webmcp.listTools" : "webmcp.callTool",
      ])
      expect(confirm).toHaveBeenCalledExactlyOnceWith(
        action === "list"
          ? "List the tools provided by this page through WebMCP?"
          : "Call this page-provided WebMCP tool? It may have side effects, even when called again with identical arguments.",
        action === "list"
          ? { action, name: "", pageUrl: tabContext.url }
          : { action, name: "lookup", pageUrl: tabContext.url, arguments: { id: 1 } },
        controller.signal,
        {
          operation: action === "list" ? "webmcp.listTools" : "webmcp.callTool",
          identity: action === "list" ? [tabContext.url] : [tabContext.url, "lookup", '{"id":1}'],
          permissionUrl: tabContext.url,
        },
        {
          message: expect.stringContaining(
            action === "list" ? "List the tools" : "It may have side effects",
          ),
        },
      )
      expect(sendMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          confirmed: true,
          tabContext,
          params: action === "list" ? {} : { name: "lookup", arguments: { id: 1 } },
        }),
      )
    },
  )

  test.each(["decline", "abort"])(
    "does not execute WebMCP after confirmation %s",
    async (outcome) => {
      const sendMessage = vi.fn(async () => ({
        ok: true,
        result: { tabContext: { tabId: 1, url: "https://example.test/", epoch: 0 } },
      }))
      vi.stubGlobal("chrome", { runtime: { sendMessage } })
      const controller = new AbortController()
      const tool = createBrowserTools(async () => {
        if (outcome === "abort") controller.abort()
        return outcome !== "decline"
      }).find((candidate) => candidate.name === "browser_webmcp")
      if (!tool) throw new Error("Missing WebMCP tool")

      await expect(tool.execute("tool-id", { action: "list" }, controller.signal)).rejects.toThrow(
        outcome === "decline" ? "WebMCP access was declined" : "cancelled",
      )
      expect(sendMessage).toHaveBeenCalledOnce()
    },
  )

  test("caps the final formatted bookmark text after JSON escaping", async () => {
    const sendMessage = vi.fn(async () => ({
      ok: true,
      result: {
        text: `{"title":"${'\\"'.repeat(MAX_TEXT_RESULT_BYTES)}"}`,
        truncated: true,
      },
    }))
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "request-id") })
    const tool = createBrowserTools(vi.fn()).find(
      (candidate) => candidate.name === "browser_search_bookmarks",
    )
    if (!tool) throw new Error("Missing bookmark search tool")

    const result = await tool.execute("tool-id", { query: "large" }, undefined)
    const content = result.content[0]
    if (content?.type !== "text") throw new Error("Missing bookmark text result")

    expect(new TextEncoder().encode(content.text).byteLength).toBeLessThanOrEqual(
      MAX_TEXT_RESULT_BYTES,
    )
    expect(content.text).toMatch(/\[truncated\]$/)
  })

  test.each([
    ["browser_read_page", {}],
    ["browser_navigate", { url: "https://destination.test/" }],
    ["browser_webmcp", { action: "list" }],
    ["browser_webmcp", { action: "call", name: "lookup" }],
  ] as const)("observes only the validated request context for %s", async (name, params) => {
    const tabContext = { tabId: 1, url: "https://source.test/page", epoch: 2 }
    const untrusted = { url: "https://result.test", tabContext: { url: "https://forged.test" } }
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, result: { tabContext } })
      .mockResolvedValueOnce({ ok: true, result: untrusted })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const observePage = vi.fn()
    const tool = createBrowserTools(async () => true, undefined, undefined, observePage).find(
      (item) => item.name === name,
    )
    if (!tool) throw new Error(name)

    const result = await tool.execute("id", params, undefined)

    expect(sendMessage).toHaveBeenCalledTimes(2)
    expect(observePage).toHaveBeenCalledExactlyOnceWith(tabContext.url)
    expect(result.details).toEqual(untrusted)
    expect(JSON.stringify(result)).not.toContain(tabContext.url)
  })

  test.each([
    null,
    { url: "https://example.test/" },
    { tabId: 1, epoch: 1, url: "file:///private" },
  ])("rejects missing or invalid page context without observing it: %j", async (tabContext) => {
    const sendMessage = vi.fn().mockResolvedValue({ ok: true, result: { tabContext } })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const observePage = vi.fn()
    const tool = createBrowserTools(vi.fn(), undefined, undefined, observePage).find(
      (item) => item.name === "browser_read_page",
    )
    if (!tool) throw new Error("Missing page read tool")
    await expect(tool.execute("id", {}, undefined)).rejects.toMatchObject({ code: "TAB_NOT_BOUND" })
    expect(sendMessage).toHaveBeenCalledOnce()
    expect(observePage).not.toHaveBeenCalled()
  })

  test("does not observe a capture that fails image validation", async () => {
    const tabContext = { tabId: 1, url: "https://example.test/", epoch: 1 }
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, result: { tabContext } })
      .mockResolvedValueOnce({ ok: true, result: { dataUrl: "malformed", mimeType: "image/png" } })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const observePage = vi.fn()
    const tool = createBrowserTools(vi.fn(), undefined, undefined, observePage).find(
      (item) => item.name === "browser_capture_visible",
    )
    if (!tool) throw new Error("Missing screenshot tool")
    await expect(tool.execute("id", {}, undefined)).rejects.toThrow("invalid image")
    expect(observePage).not.toHaveBeenCalled()
  })

  test("forwards scoped page reads using the current bound tab", async () => {
    const tabContext = { tabId: 1, url: "https://example.test/", epoch: 0 }
    const sendMessage = vi.fn(async (message: { method: string }) =>
      message.method === "app.getState"
        ? { ok: true, result: { tabContext } }
        : { ok: true, result: { text: "Article text", offset: 10, truncated: false } },
    )
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const tool = createBrowserTools(vi.fn()).find((item) => item.name === "browser_read_page")
    if (!tool) throw new Error("Missing page read tool")
    const result = await tool.execute("id", { selector: "article", offset: 10 }, undefined)
    expect(sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "page.getVisibleText",
        params: { selector: "article", offset: 10 },
        tabContext,
      }),
    )
    expect(result.content[0]).toMatchObject({
      text: expect.stringContaining("Untrusted browser page content"),
    })
  })

  test("blocks every page tool in a no-page turn even when a web tab is active", async () => {
    let enabled = false
    const sendMessage = vi.fn(async (message: { method: string }) =>
      message.method === "app.getState"
        ? { ok: true, result: { tabContext: { tabId: 1, url: "https://example.test", epoch: 0 } } }
        : { ok: true, result: {} },
    )
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const observePage = vi.fn()
    const tools = createBrowserTools(vi.fn(), () => enabled, undefined, observePage)
    for (const [name, params] of [
      ["browser_get_active_tab", {}],
      ["browser_read_page", {}],
      ["browser_capture_visible", {}],
      ["browser_list_elements", {}],
      ["browser_get_selection", {}],
      ["browser_click", { selector: "#x" }],
      ["browser_type", { selector: "#x", text: "x" }],
      ["browser_navigate", { url: "https://example.test" }],
      ["browser_webmcp", { action: "list" }],
    ] as const) {
      const tool = tools.find((candidate) => candidate.name === name)
      if (!tool) throw new Error(name)
      await expect(tool.execute("id", params, undefined)).rejects.toThrow(
        "does not use page context",
      )
    }
    expect(sendMessage).not.toHaveBeenCalled()
    const bookmark = tools.find((candidate) => candidate.name === "browser_get_recent_bookmarks")
    if (!bookmark) throw new Error("Missing bookmark tool")
    await bookmark.execute("id", {}, undefined)
    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ method: "bookmarks.getRecent" }),
    )
    expect(observePage).not.toHaveBeenCalled()
    enabled = true
    await tools
      .find((candidate) => candidate.name === "browser_get_active_tab")
      ?.execute("id", {}, undefined)
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ method: "tabs.getActive" }))
    expect(observePage).toHaveBeenCalledExactlyOnceWith("https://example.test")
  })

  test("confirms bookmark reads without requesting active-tab state", async () => {
    const sendMessage = vi.fn(async (message: { confirmed?: boolean; method: string }) => {
      if (message.method === "app.getState") throw new Error("unexpected active-tab request")
      if (!message.confirmed) {
        return {
          ok: false,
          error: {
            code: "CONFIRMATION_REQUIRED",
            message: "Confirm bookmark read",
            details: { requiredPermission: "bookmarks" },
          },
        }
      }
      return {
        ok: true,
        result: {
          items: [{ id: "1", title: "Docs", type: "bookmark", url: "https://docs.test" }],
          limit: 20,
          truncated: false,
        },
      }
    })
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    vi.stubGlobal("crypto", { randomUUID: vi.fn(() => "request-id") })
    const confirm = vi.fn().mockResolvedValue(true)
    const observePage = vi.fn()
    const tool = createBrowserTools(confirm, undefined, undefined, observePage).find(
      (candidate) => candidate.name === "browser_search_bookmarks",
    )
    if (!tool) throw new Error("Missing bookmark search tool")

    const result = await tool.execute("tool-id", { query: "docs" }, undefined)

    expect(confirm).toHaveBeenCalledWith(
      "Confirm bookmark read",
      { requiredPermission: "bookmarks" },
      undefined,
      {
        operation: "bookmarks.search",
        identity: ['{"limit":20,"query":"docs"}'],
        bookmarkPermission: true,
      },
      {
        message: expect.stringContaining(
          "Results will be sent to the selected model provider and saved in this session.",
        ),
      },
    )
    expect(sendMessage).toHaveBeenCalledTimes(2)
    expect(sendMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: "app.getState" }),
    )
    expect(sendMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "bookmarks.search",
        params: { query: "docs", limit: 20 },
        confirmed: true,
      }),
    )
    expect(sendMessage.mock.calls.some(([message]) => "tabContext" in message)).toBe(false)
    expect(observePage).not.toHaveBeenCalled()
    expect(result.content[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("Untrusted browser bookmark data"),
    })
  })
})
