// @vitest-environment jsdom

import { beforeEach, describe, expect, test, vi } from "vitest"
import { executePageOperation } from "../../src/browser/content/page-operations.js"
import type { JsonObject } from "../../src/browser/runtime/types.js"
import { executeWebMcpOperation } from "../../src/browser/webmcp/adapter.js"

function makeVisible(element: HTMLElement): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    bottom: 10,
    height: 10,
    left: 0,
    right: 10,
    top: 0,
    width: 10,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
}

function makeRendered(element: HTMLElement, text?: string): void {
  makeVisible(element)
  vi.spyOn(element, "getClientRects").mockReturnValue([
    element.getBoundingClientRect(),
  ] as unknown as DOMRectList)
  if (text !== undefined)
    Object.defineProperty(element, "innerText", { configurable: true, value: text })
}

describe("page operations", () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ""
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: undefined,
      writable: true,
    })
    Object.defineProperty(navigator, "modelContext", {
      configurable: true,
      value: undefined,
      writable: true,
    })
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: undefined,
      writable: true,
    })
  })

  test("reads visible text without collecting input values", async () => {
    document.body.innerHTML = '<main>Hello browser</main><input value="private value">'
    makeRendered(document.body)
    makeRendered(document.querySelector<HTMLElement>("main") as HTMLElement, "Hello browser")

    const result = await executePageOperation("getVisibleText", {}, false)
    expect(result).toMatchObject({ ok: true, result: { text: "Hello browser" } })
    expect(JSON.stringify(result)).not.toContain("private value")
  })

  test("excludes Monaco's rendered draft without excluding the surrounding app", async () => {
    document.body.innerHTML = `<div class="app monaco-editor"><p>Public</p><div class="monaco-editor"><div class="overflow-guard">
        <textarea class="inputarea" role="textbox">Private input</textarea>
        <div class="view-lines"><span>Private draft</span></div>
      </div></div></div>`
    for (const element of document.querySelectorAll<HTMLElement>("body, div, p, span, textarea"))
      makeRendered(element, element.textContent ?? "")
    const page = await executePageOperation("getVisibleText", {}, false)
    expect(page).toMatchObject({ ok: true, result: { text: expect.stringContaining("Public") } })
    expect(JSON.stringify(page)).not.toContain("Private")
    for (const operation of ["getVisibleText", "findText"] as const)
      expect(
        await executePageOperation(
          operation,
          { selector: ".view-lines span", query: "Private" },
          false,
        ),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    expect(
      await executePageOperation("type", { selector: "textarea", text: "replacement" }, true),
    ).toMatchObject({ ok: false, error: { code: "NOT_SUPPORTED" } })
    expect(document.querySelector("textarea")?.value).toBe("Private input")
  })

  test("does not downgrade a paste or unknown mode to an ordinary selector write", async () => {
    document.body.innerHTML = "<textarea>unchanged</textarea>"
    const area = document.querySelector("textarea") as HTMLTextAreaElement
    makeVisible(area)
    for (const mode of ["paste", "bad", null])
      expect(
        await executePageOperation("type", { selector: "textarea", mode, text: "changed" }, true),
      ).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
    expect(area.value).toBe("unchanged")
  })

  test("excludes editable and form subtrees from full-page and scoped reads", async () => {
    document.body.innerHTML = `<main><p id="before">Public before</p><div contenteditable="true"><span id="draft">Private draft</span></div><textarea>Private textarea</textarea><select><option>Private option</option></select><p id="after">Public after</p></main>`
    const main = document.querySelector<HTMLElement>("main") as HTMLElement
    const editor = document.querySelector<HTMLElement>("[contenteditable]") as HTMLElement
    const draft = document.querySelector<HTMLElement>("#draft") as HTMLElement
    for (const element of [document.body, main]) makeRendered(element)
    for (const element of [editor, draft])
      Object.defineProperty(element, "isContentEditable", { configurable: true, value: true })
    for (const [id, text] of [
      ["before", "Public before"],
      ["after", "Public after"],
    ] as const)
      makeRendered(document.getElementById(id) as HTMLElement, text)
    const readPrivate = vi.fn(() => {
      throw new Error("Private text must not be read")
    })
    Object.defineProperty(editor, "innerText", { configurable: true, get: readPrivate })
    const scopes: JsonObject[] = [{}, { selector: "main" }]
    for (const params of scopes) {
      const result = await executePageOperation("getVisibleText", params, false)
      expect(result).toMatchObject({
        ok: true,
        result: { text: expect.stringContaining("Public before") },
      })
      expect(JSON.stringify(result)).toContain("Public after")
      expect(JSON.stringify(result)).not.toContain("Private")
    }
    for (const selector of ["[contenteditable]", "#draft", "textarea", "select", "option"])
      expect(await executePageOperation("getVisibleText", { selector }, false)).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      })
    expect(readPrivate).not.toHaveBeenCalled()
  })

  test.each(["#non-editable", "#draft"])(
    "rejects non-editable scope %s inside an excluded editable ancestor",
    async (selector) => {
      document.body.innerHTML = `<div id="editor" contenteditable="true"><span id="non-editable" contenteditable="false"><b id="draft">Private draft</b></span></div>`
      const editor = document.getElementById("editor") as HTMLElement
      Object.defineProperty(editor, "isContentEditable", { configurable: true, value: true })
      const readPrivate = vi.fn(() => {
        throw new Error("Private text must not be read")
      })
      for (const id of ["non-editable", "draft"]) {
        const element = document.getElementById(id) as HTMLElement
        makeRendered(element)
        Object.defineProperty(element, "isContentEditable", { configurable: true, value: false })
        Object.defineProperty(element, "innerText", { configurable: true, get: readPrivate })
      }

      expect(await executePageOperation("getVisibleText", { selector }, false)).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      })
      expect(readPrivate).not.toHaveBeenCalled()
    },
  )

  test("allows standalone non-editable text outside an editable ancestor", async () => {
    document.body.innerHTML = '<p id="preview" contenteditable="false">Public preview</p>'
    const preview = document.getElementById("preview") as HTMLElement
    makeRendered(preview, "Public preview")
    Object.defineProperty(preview, "isContentEditable", { configurable: true, value: false })

    expect(
      await executePageOperation("getVisibleText", { selector: "#preview" }, false),
    ).toMatchObject({ ok: true, result: { text: "Public preview" } })
  })

  test("preserves paragraph boundaries when an excluded field requires filtered text", async () => {
    document.body.innerHTML = '<p id="alpha">Alpha</p><p id="beta">Beta</p><input type="hidden">'
    makeRendered(document.body)
    makeRendered(document.getElementById("alpha") as HTMLElement, "Alpha")
    makeRendered(document.getElementById("beta") as HTMLElement, "Beta")
    expect(await executePageOperation("getVisibleText", {}, false)).toMatchObject({
      ok: true,
      result: { text: "Alpha\n\nBeta" },
    })
  })

  test("rejects page text when document designMode makes the page editable", async () => {
    Object.defineProperty(document, "designMode", { configurable: true, value: "on" })
    try {
      expect(await executePageOperation("getVisibleText", {}, false)).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      })
    } finally {
      Object.defineProperty(document, "designMode", { configurable: true, value: "off" })
    }
  })

  test("reads one rendered CSS scope with an offset and preserves page metadata", async () => {
    document.body.innerHTML =
      '<main><article id="story">First page 😀 next</article><aside>Other text</aside></main>'
    const article = document.querySelector<HTMLElement>("#story") as HTMLElement
    makeVisible(article)
    vi.spyOn(article, "getClientRects").mockReturnValue([
      article.getBoundingClientRect(),
    ] as unknown as DOMRectList)
    Object.defineProperty(article, "innerText", {
      configurable: true,
      value: "First page 😀 next",
    })

    const result = await executePageOperation(
      "getVisibleText",
      { selector: "#story", offset: 12 },
      false,
    )
    expect(result).toMatchObject({
      ok: true,
      result: { text: "😀 next", offset: 11, url: location.href, title: document.title },
    })
    expect(JSON.stringify(result)).not.toContain("Other text")
  })

  test("does not fall back to the full page for invalid, missing, or non-rendered scopes", async () => {
    document.body.innerHTML =
      '<main>Public<aside hidden>Private</aside><textarea id="draft">Secret draft</textarea></main>'
    const main = document.querySelector<HTMLElement>("main") as HTMLElement
    makeVisible(main)
    Object.defineProperty(document.body, "innerText", { configurable: true, value: "Public" })
    for (const [selector, message] of [
      ["[", "Invalid CSS selector"],
      ["#absent", "No element matches"],
      ["[hidden]", "not rendered"],
      ["script", "No element matches"],
    ] as const) {
      await expect(
        executePageOperation("getVisibleText", { selector }, false),
      ).resolves.toMatchObject({
        ok: false,
        error: { code: "INVALID_REQUEST", message: expect.stringContaining(message) },
      })
    }
    await expect(
      executePageOperation("getVisibleText", { selector: "#draft" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    await expect(
      executePageOperation("getVisibleText", { selector: "main", offset: 100 }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
  })

  test("rejects mutations when the injected page is no longer visible", async () => {
    document.body.innerHTML = '<button id="target" type="button">Click</button>'
    const button = document.querySelector<HTMLButtonElement>("#target") as HTMLButtonElement
    makeVisible(button)
    const click = vi.spyOn(button, "click").mockImplementation(() => undefined)
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    })

    await expect(
      executePageOperation("click", { selector: "#target" }, false, null, {
        tabId: 1,
        url: location.href,
        epoch: 0,
      }),
    ).resolves.toMatchObject({ ok: false, error: { code: "STALE_CONTEXT" } })
    expect(click).not.toHaveBeenCalled()
  })

  test("requires confirmation before submit controls", async () => {
    document.body.innerHTML = '<form><button id="submit">Submit</button></form>'
    const button = document.querySelector<HTMLButtonElement>("#submit") as HTMLButtonElement
    makeVisible(button)
    const click = vi.spyOn(button, "click").mockImplementation(() => undefined)

    const blocked = await executePageOperation("click", { selector: "#submit" }, false)
    expect(blocked).toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    expect(click).not.toHaveBeenCalled()

    const allowed = await executePageOperation("click", { selector: "#submit" }, true)
    expect(allowed).toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("requires confirmation and trusted navigation for cross-origin links", async () => {
    document.body.innerHTML = '<a id="external" href="https://example.test/file">File</a>'
    const link = document.querySelector<HTMLAnchorElement>("#external") as HTMLAnchorElement
    makeVisible(link)
    const click = vi.fn()
    link.addEventListener("click", click)

    const inspection = await executePageOperation("inspectClick", { selector: "#external" }, false)
    expect(inspection).toMatchObject({
      ok: true,
      result: { download: false, targetUrl: link.href },
    })

    const blocked = await executePageOperation("click", { selector: "#external" }, false)
    expect(blocked).toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    await expect(
      executePageOperation("click", { selector: "#external" }, true),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    await expect(
      executePageOperation("click", { selector: "#external" }, true, "https://other.test/file"),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    const trustedTarget = link.href
    link.href = "/same-origin"
    await expect(
      executePageOperation("click", { selector: "#external" }, true, trustedTarget),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    expect(click).not.toHaveBeenCalled()

    link.href = trustedTarget
    await expect(
      executePageOperation("click", { selector: "#external" }, true, trustedTarget),
    ).resolves.toMatchObject({ ok: true, result: { navigationAllowed: true } })
    expect(click).not.toHaveBeenCalled()
  })

  test("allows confirmed non-HTTP download targets without treating them as navigation", async () => {
    document.body.innerHTML = '<a id="download" href="data:text/plain,hello" download>File</a>'
    const link = document.querySelector<HTMLAnchorElement>("#download") as HTMLAnchorElement
    makeVisible(link)
    const click = vi.spyOn(link, "click").mockImplementation(() => undefined)

    await expect(
      executePageOperation("click", { selector: "#download" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    await expect(
      executePageOperation("click", { selector: "#download" }, true, link.href),
    ).resolves.toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("detects submit controls when the selector targets a nested element", async () => {
    document.body.innerHTML =
      '<form><button id="submit"><span id="label">Submit</span></button></form>'
    const label = document.querySelector<HTMLElement>("#label") as HTMLElement
    makeVisible(label)
    const button = document.querySelector<HTMLButtonElement>("#submit") as HTMLButtonElement
    const click = vi.spyOn(label, "click").mockImplementation(() => undefined)
    vi.spyOn(button, "click").mockImplementation(() => undefined)

    const blocked = await executePageOperation("click", { selector: "#label" }, false)
    expect(blocked).toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    expect(click).not.toHaveBeenCalled()
  })

  test("requires confirmation for a label associated with a submit control", async () => {
    document.body.innerHTML =
      '<form><button id="submit" type="submit">Submit</button><label id="label" for="submit">Go</label></form>'
    const label = document.querySelector<HTMLLabelElement>("#label") as HTMLLabelElement
    makeVisible(label)
    const click = vi.spyOn(label, "click").mockImplementation(() => undefined)

    const blocked = await executePageOperation("click", { selector: "#label" }, false)

    expect(blocked).toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    expect(click).not.toHaveBeenCalled()
  })

  test("rejects elements hidden by ancestors, outside the viewport, or covered", async () => {
    document.body.innerHTML =
      '<div id="hidden" style="opacity: 0"><button id="inside">Inside</button></div><button id="outside">Outside</button><button id="covered">Covered</button><div id="overlay"></div>'
    const inside = document.querySelector<HTMLButtonElement>("#inside") as HTMLButtonElement
    const outside = document.querySelector<HTMLButtonElement>("#outside") as HTMLButtonElement
    const covered = document.querySelector<HTMLButtonElement>("#covered") as HTMLButtonElement
    const overlay = document.querySelector<HTMLDivElement>("#overlay") as HTMLDivElement
    makeVisible(inside)
    vi.spyOn(outside, "getBoundingClientRect").mockReturnValue({
      bottom: -10,
      height: 10,
      left: 0,
      right: 10,
      top: -20,
      width: 10,
      x: 0,
      y: -20,
      toJSON: () => ({}),
    })
    makeVisible(covered)

    await expect(
      executePageOperation("click", { selector: "#inside" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
    await expect(
      executePageOperation("click", { selector: "#outside" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })

    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn(() => overlay),
    })
    await expect(
      executePageOperation("click", { selector: "#covered" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
  })

  test("allows a visible descendant to override an ancestor's hidden visibility", async () => {
    document.body.innerHTML =
      '<div style="visibility: hidden"><button id="visible" type="button" style="visibility: visible">Visible</button></div>'
    const button = document.querySelector<HTMLButtonElement>("#visible") as HTMLButtonElement
    makeVisible(button)
    const click = vi.spyOn(button, "click").mockImplementation(() => undefined)

    await expect(
      executePageOperation("click", { selector: "#visible" }, false),
    ).resolves.toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("accepts a selected child when hit testing finds its clickable ancestor", async () => {
    document.body.innerHTML =
      '<button id="button" type="button"><span id="label">Go</span></button>'
    const button = document.querySelector<HTMLButtonElement>("#button") as HTMLButtonElement
    const label = document.querySelector<HTMLSpanElement>("#label") as HTMLSpanElement
    makeVisible(label)
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn(() => button),
    })
    const click = vi.fn()
    button.addEventListener("click", click)

    await expect(
      executePageOperation("click", { selector: "#label" }, false),
    ).resolves.toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("accepts an element when its center is covered but another point is clickable", async () => {
    document.body.innerHTML =
      '<button id="target" type="button">Go</button><div id="overlay"></div>'
    const target = document.querySelector<HTMLButtonElement>("#target") as HTMLButtonElement
    const overlay = document.querySelector<HTMLDivElement>("#overlay") as HTMLDivElement
    makeVisible(target)
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn((x: number, y: number) => (x === 5 && y === 5 ? overlay : target)),
    })
    const click = vi.spyOn(target, "click").mockImplementation(() => undefined)

    await expect(
      executePageOperation("click", { selector: "#target" }, false),
    ).resolves.toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("checks each visible client rectangle for wrapped elements", async () => {
    document.body.innerHTML = '<span id="target">Wrapped target</span><div id="overlay"></div>'
    const target = document.querySelector<HTMLSpanElement>("#target") as HTMLSpanElement
    const overlay = document.querySelector<HTMLDivElement>("#overlay") as HTMLDivElement
    const rect = (left: number, right: number): DOMRect => ({
      bottom: 10,
      height: 10,
      left,
      right,
      top: 0,
      width: right - left,
      x: left,
      y: 0,
      toJSON: () => ({}),
    })
    vi.spyOn(target, "getClientRects").mockReturnValue([
      rect(0, 10),
      rect(20, 30),
    ] as unknown as DOMRectList)
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: vi.fn((x: number) => (x >= 20 ? target : overlay)),
    })
    const click = vi.spyOn(target, "click").mockImplementation(() => undefined)

    await expect(
      executePageOperation("click", { selector: "#target" }, false),
    ).resolves.toMatchObject({ ok: true })
    expect(click).toHaveBeenCalledOnce()
  })

  test("never types into password, file, or hidden inputs", async () => {
    document.body.innerHTML =
      '<input id="password" type="password"><input id="file" type="file"><input id="hidden" type="hidden">'

    await expect(
      executePageOperation("type", { selector: "#password", text: "secret" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    await expect(
      executePageOperation("type", { selector: "#file", text: "path" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } })
    await expect(
      executePageOperation("type", { selector: "#hidden", text: "secret" }, false),
    ).resolves.toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
  })

  test("types into ordinary text inputs and dispatches input", async () => {
    document.body.innerHTML = '<input id="title" type="text">'
    const input = document.querySelector<HTMLInputElement>("#title") as HTMLInputElement
    makeVisible(input)
    const listener = vi.fn()
    input.addEventListener("input", listener)

    const result = await executePageOperation(
      "type",
      { selector: "#title", text: "new title" },
      false,
    )
    expect(result).toMatchObject({ ok: true })
    expect(input.value).toBe("new title")
    expect(listener).toHaveBeenCalledOnce()
  })

  test("uses the native value setter for framework-controlled inputs", async () => {
    document.body.innerHTML = '<input id="controlled" type="text">'
    const input = document.querySelector<HTMLInputElement>("#controlled") as HTMLInputElement
    makeVisible(input)
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")
    if (!descriptor?.get) throw new Error("Native input value getter unavailable")
    const trackedSetter = vi.fn()
    Object.defineProperty(input, "value", {
      configurable: true,
      get: () => descriptor.get?.call(input),
      set: trackedSetter,
    })
    const listener = vi.fn()
    input.addEventListener("input", listener)

    await expect(
      executePageOperation("type", { selector: "#controlled", text: "updated" }, false),
    ).resolves.toMatchObject({ ok: true })
    expect(trackedSetter).not.toHaveBeenCalled()
    expect(input.value).toBe("updated")
    expect(listener).toHaveBeenCalledOnce()
  })

  test("feature-detects WebMCP and keeps the DOM fallback available", async () => {
    await expect(executeWebMcpOperation("webmcp.listTools", {}, false)).resolves.toMatchObject({
      ok: false,
      error: { code: "CONFIRMATION_REQUIRED" },
    })
    await expect(executeWebMcpOperation("webmcp.listTools", {}, true)).resolves.toMatchObject({
      ok: false,
      error: { code: "NOT_SUPPORTED" },
    })

    const executeTool = vi.fn().mockResolvedValue({ content: [{ type: "text", text: "done" }] })
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: {
        getTools: async () => [
          { name: "add-todo", description: "Add one todo", inputSchema: { type: "object" } },
        ],
        executeTool,
      },
    })

    await expect(executeWebMcpOperation("webmcp.listTools", {}, true)).resolves.toMatchObject({
      ok: true,
      result: [{ name: "add-todo" }],
    })
    await expect(
      executeWebMcpOperation(
        "webmcp.callTool",
        { name: "add-todo", arguments: { text: "Ship extension" } },
        false,
      ),
    ).resolves.toMatchObject({ ok: false, error: { code: "CONFIRMATION_REQUIRED" } })
    await expect(
      executeWebMcpOperation(
        "webmcp.callTool",
        { name: "add-todo", arguments: { text: "Ship extension" } },
        true,
      ),
    ).resolves.toMatchObject({ ok: true })
    expect(executeTool).toHaveBeenCalledWith(expect.objectContaining({ name: "add-todo" }), {
      text: "Ship extension",
    })
  })

  test.each([
    { inputSchema: '{"type":"object"}', expected: '{"text":"value"}' },
    { inputSchema: { type: "object" }, expected: { text: "value" } },
    { inputSchema: undefined, expected: '{"text":"value"}' },
  ])(
    "selects WebMCP arguments from schema shape without retrying: %j",
    async ({ inputSchema, expected }) => {
      const executeTool = vi.fn().mockRejectedValue(new Error("Tool failed"))
      Object.defineProperty(document, "modelContext", {
        configurable: true,
        value: { getTools: async () => [{ name: "fixture", inputSchema }], executeTool },
      })
      await expect(
        executeWebMcpOperation(
          "webmcp.callTool",
          { name: "fixture", arguments: { text: "value" } },
          true,
        ),
      ).resolves.toMatchObject({ ok: false })
      expect(executeTool).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ name: "fixture" }),
        expected,
      )
    },
  )

  test("uses object input for a schema-free current WebMCP tool", async () => {
    const executeTool = vi.fn().mockResolvedValue("done")
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { ontoolactivated: null, getTools: async () => [{ name: "fixture" }], executeTool },
    })
    await expect(
      executeWebMcpOperation("webmcp.callTool", { name: "fixture", arguments: {} }, true),
    ).resolves.toMatchObject({ ok: true })
    expect(executeTool).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: "fixture" }),
      {},
    )
  })

  test("rechecks the focused mutation target immediately before calling a WebMCP tool", async () => {
    const getTools = vi.fn(async () => [{ name: "mutate-page", inputSchema: {} }])
    const executeTool = vi.fn(async () => ({ changed: true }))
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    })
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: { getTools, executeTool },
    })
    const sendMessage = vi.fn(async () => ({
      ok: false,
      error: { code: "STALE_CONTEXT", message: "The browser window lost focus" },
    }))
    vi.stubGlobal("chrome", { runtime: { sendMessage } })
    const expectedContext = { tabId: 7, url: location.href, epoch: 3 }

    await expect(
      executeWebMcpOperation(
        "webmcp.callTool",
        { name: "mutate-page", arguments: {} },
        true,
        expectedContext,
      ),
    ).resolves.toMatchObject({ ok: false, error: { code: "STALE_CONTEXT" } })
    expect(getTools).toHaveBeenCalledOnce()
    expect(sendMessage).toHaveBeenCalledWith({
      kind: "assert-current-mutation-target",
      tabContext: expectedContext,
    })
    expect(executeTool).not.toHaveBeenCalled()
  })

  test("lists the current WebMCP registry after toolchange without caching", async () => {
    let tools = [{ name: "first", description: "First tool", inputSchema: {} }]
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: {
        getTools: async () => tools,
      },
    })

    await expect(executeWebMcpOperation("webmcp.listTools", {}, true)).resolves.toMatchObject({
      result: [{ name: "first" }],
    })
    tools = [{ name: "second", description: "Second tool", inputSchema: {} }]
    document.dispatchEvent(new Event("toolchange"))
    await expect(executeWebMcpOperation("webmcp.listTools", {}, true)).resolves.toMatchObject({
      result: [{ name: "second" }],
    })
  })

  test("supports the legacy navigator.modelContext shape", async () => {
    Object.defineProperty(navigator, "modelContext", {
      configurable: true,
      value: { getTools: async () => [{ name: "legacy", inputSchema: {} }] },
    })

    await expect(executeWebMcpOperation("webmcp.listTools", {}, true)).resolves.toMatchObject({
      result: [{ name: "legacy" }],
    })
  })
})
