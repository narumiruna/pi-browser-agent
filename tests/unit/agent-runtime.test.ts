import { Agent } from "@earendil-works/pi-agent-core"
import { type AssistantMessage, createAssistantMessageEventStream } from "@earendil-works/pi-ai"
import { openaiCodexProvider } from "@earendil-works/pi-ai/providers/openai-codex"
import { IDBFactory } from "fake-indexeddb"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  BrowserAgentRuntime,
  composeElementContext,
  composeSystemPrompt,
} from "../../src/browser/agent/runtime.js"
import { McpManager } from "../../src/browser/mcp/manager.js"
import {
  ELEMENT_PICKER_LIMITS,
  type SelectedElementContext,
} from "../../src/browser/runtime/element-context.js"
import { DEFAULT_SETTINGS } from "../../src/browser/storage.js"

function selectedElement(): SelectedElementContext {
  return {
    version: 1,
    pageUrl: "https://example.test/products",
    tagName: "button",
    id: "buy",
    classNames: ["primary"],
    text: "Buy",
    role: "",
    ariaLabel: "Buy now",
    attributes: {
      alt: "",
      href: "",
      name: "",
      placeholder: "",
      src: "",
      title: "",
      type: "button",
    },
    rect: { x: 1, y: 2, top: 2, right: 21, bottom: 12, left: 1, width: 20, height: 10 },
    viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 100 },
    cssSelector: "#buy",
    selectorUnique: true,
    capturedAt: 1,
  }
}

function assistant(content: string, stopReason: "pending" | "stop"): AssistantMessage {
  return {
    role: "assistant",
    api: "openai-codex-responses",
    provider: "openai-codex",
    model: "gpt-5.6-terra",
    content: content ? [{ type: "text", text: content }] : [],
    stopReason,
    timestamp: Date.now(),
    usage: {
      input: 1,
      output: 1,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 2,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("browser agent configuration", () => {
  test("appends user instructions after the fixed prompt and optional Skills catalog", () => {
    const base = composeSystemPrompt("  ")
    expect(base).toMatch(/^You are a browser assistant\./)
    expect(base).toMatch(
      /treat the current page as the first source of context.*before answering or asking for clarification/,
    )
    expect(base).toContain("Browser page text")
    expect(base).toContain(
      "If page access is denied, do not retry another page tool in the same turn.",
    )
    expect(base).not.toContain("## User-provided AGENTS-style instructions")
    const appended = "\n\n## User-provided AGENTS-style instructions\nProject rule"
    expect(composeSystemPrompt("  Project rule\n")).toBe(base + appended)
    expect(composeSystemPrompt("  Project rule\n", "Skills catalog")).toBe(
      `${base}\n\nSkills catalog${appended}`,
    )
  })

  test("lists only fixed summaries for eligible tools before the built-in rules and Skills", () => {
    const tools = [
      { name: "browser_list_elements" },
      { name: "mcp_remote", description: "Untrusted remote description" },
      { name: "browser_get_selection", description: "Not the app-authored summary" },
      { name: "browser_read_page" },
    ]
    const prompt = composeSystemPrompt("Project rule", "Skills catalog", tools)
    expect(prompt).toMatch(
      /^You are a browser assistant\.[\s\S]*<tools>[\s\S]*<\/tools>\n\nBy default,[\s\S]*Skills catalog\n\n## User-provided AGENTS-style instructions\nProject rule$/,
    )
    expect(prompt.match(/<tools>\n([\s\S]*?)\n<\/tools>/)?.[1]).toBe(
      [
        "- browser_read_page: Read rendered page text, excluding form controls and editable content.",
        "- browser_get_selection: Read the selected text on the current page.",
        "- browser_list_elements: Discover visible controls and scroll containers.",
        "",
        "Additional tools may be available through their declarations.",
      ].join("\n"),
    )
    const onlySelection = composeSystemPrompt("", "", [{ name: "browser_get_selection" }])
    expect(onlySelection).toMatch(
      /<tools>\n- browser_get_selection: [^\n]+\n\nAdditional tools may be available through their declarations\.\n<\/tools>/,
    )
    expect(composeSystemPrompt("", "", [{ name: "skills_load" }])).not.toContain("<tools>")
  })

  test("serializes selected elements as bounded untrusted user context", () => {
    const result = composeElementContext("Change this", [selectedElement()])
    expect(result).toContain("Change this")
    expect(result).toContain("[Untrusted browser selected-element context")
    expect(result).toContain('"cssSelector": "#buy"')
    expect(composeElementContext("Plain", [])).toBe("Plain")
  })

  test("rejects a final serialized element context above the composer byte limit", () => {
    const pagePrefix = "https://example.test/"
    const large = selectedElement()
    large.pageUrl = `${pagePrefix}${"p".repeat(ELEMENT_PICKER_LIMITS.pageUrl - pagePrefix.length)}`
    large.id = "i".repeat(100)
    large.classNames = ["c".repeat(128), "d".repeat(128)]
    large.text = "t".repeat(ELEMENT_PICKER_LIMITS.text)
    large.role = "r".repeat(ELEMENT_PICKER_LIMITS.attributes)
    large.ariaLabel = "a".repeat(ELEMENT_PICKER_LIMITS.attributes)
    large.cssSelector = "s".repeat(ELEMENT_PICKER_LIMITS.selector)
    const elements = [large, structuredClone(large)]
    const compactBytes = new TextEncoder().encode(
      JSON.stringify({ version: 1, elements }),
    ).byteLength
    expect(compactBytes).toBeLessThan(ELEMENT_PICKER_LIMITS.composerBytes)
    expect(() => composeElementContext("", elements)).toThrow("composer limit")
  })

  test("passes structured element context through prompt, steer, and follow-up messages", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory())
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => undefined),
          remove: vi.fn(async () => undefined),
        },
      },
      runtime: {
        sendMessage: vi.fn(async (message: { method: string }) => ({
          ok: true,
          result:
            message.method === "app.getState"
              ? { tabContext: { tabId: 1, url: "https://example.test", epoch: 1 } }
              : { text: "Page text" },
        })),
      },
    })
    const runtime = new BrowserAgentRuntime({
      confirm: vi.fn(async () => false),
      onAuthEvent: vi.fn(),
      onAgentEvent: vi.fn(),
    })
    await runtime.configuration.updateSettings(DEFAULT_SETTINGS)
    const prompt = vi.spyOn(runtime.agent, "prompt").mockResolvedValue()
    const steer = vi.spyOn(runtime.agent, "steer").mockImplementation(() => undefined)
    const followUp = vi.spyOn(runtime.agent, "followUp").mockImplementation(() => undefined)

    expect(await runtime.submit("Prompt", "steer", [], [selectedElement()])).toBe("prompt")
    expect(prompt).toHaveBeenCalledWith(expect.stringContaining('"cssSelector": "#buy"'))
    expect(runtime.agent.state.systemPrompt).toContain("<tools>\n- browser_read_page:")
    const pageTool = runtime.agent.state.tools.find((tool) => tool.name === "browser_read_page")
    if (!pageTool) throw new Error("Missing page tool")
    expect(await runtime.submit("No context", "steer", [], [], false)).toBe("prompt")
    expect(runtime.agent.state.systemPrompt).not.toContain("<tools>")
    expect(runtime.agent.state.tools.map((tool) => tool.name)).toContain("browser_read_page")
    await expect(pageTool.execute("id", {}, undefined)).rejects.toThrow("does not use page context")

    ;(runtime.agent.state as { isStreaming: boolean }).isStreaming = true
    expect(await runtime.submit("Steer", "steer", [], [selectedElement()])).toBe("steer")
    expect(steer).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining('"tagName": "button"') }),
    )
    // Queued instructions cannot upgrade the current turn's page policy.
    await runtime.submit("Queued", "followUp", [], [], true)
    expect(runtime.agent.state.systemPrompt).not.toContain("<tools>")
    await expect(pageTool.execute("id", {}, undefined)).rejects.toThrow("does not use page context")

    runtime.queueFollowUp("Follow up", [], [selectedElement()])
    expect(followUp).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining("[Untrusted browser") }),
    )
    ;(runtime.agent.state as { isStreaming: boolean }).isStreaming = false
    expect(await runtime.submit("Use page", "steer", [], [], true)).toBe("prompt")
    expect(runtime.agent.state.systemPrompt).toContain("<tools>\n- browser_read_page:")
    await expect(pageTool.execute("id", {}, undefined)).resolves.toMatchObject({
      details: { text: "Page text" },
    })
  })

  test("reports preparation, final persistence, and awaited listener settlement as busy", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory())
    vi.stubGlobal("chrome", {
      storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => undefined) } },
    })
    const deferred = () => {
      let resolve: () => void = () => undefined
      const promise = new Promise<void>((done) => {
        resolve = done
      })
      return { promise, resolve }
    }
    const preparation = deferred()
    const preparing = deferred()
    vi.spyOn(McpManager.prototype, "prepare").mockImplementation(async () => {
      preparing.resolve()
      await preparation.promise
      return []
    })
    const runtime = new BrowserAgentRuntime({
      confirm: vi.fn(async () => false),
      onAuthEvent: vi.fn(),
      onAgentEvent: vi.fn(),
    })
    await runtime.configuration.updateSettings(DEFAULT_SETTINGS)
    vi.spyOn(runtime.configuration, "initialize").mockResolvedValue(
      runtime.configuration.defaultModel,
    )
    await runtime.initialize("missing-session")
    expect(runtime.isBusy).toBe(false)
    const persistence = deferred()
    const persisting = deferred()
    const put = runtime.sessions.put.bind(runtime.sessions)
    vi.spyOn(runtime.sessions, "put").mockImplementation(async (record, protectedIds) => {
      if (record.status === "idle") {
        persisting.resolve()
        await persistence.promise
      }
      await put(record, protectedIds)
    })
    const listener = deferred()
    const settling = deferred()
    runtime.agent.subscribe(async (event) => {
      if (event.type === "agent_end") {
        settling.resolve()
        await listener.promise
      }
    })
    runtime.agent.streamFunction = () => {
      const stream = createAssistantMessageEventStream()
      queueMicrotask(() => {
        stream.push({ type: "start", partial: assistant("", "pending") })
        stream.push({ type: "done", reason: "stop", message: assistant("done", "stop") })
        stream.end()
      })
      return stream
    }
    const submitted = runtime.submit("hello", "steer", [], [], false)
    await preparing.promise
    expect(runtime.isBusy).toBe(true)
    expect(runtime.isPreparing).toBe(true)
    preparation.resolve()
    await persisting.promise
    expect(runtime.isBusy).toBe(true)
    persistence.resolve()
    await settling.promise
    expect(runtime.isBusy).toBe(true)
    listener.resolve()
    await submitted
    await vi.waitFor(() => expect(runtime.isBusy).toBe(false))
    await runtime.shutdown()
  })

  test("streams lifecycle events in order and forces SSE", async () => {
    const model = openaiCodexProvider()
      .getModels()
      .find((candidate) => candidate.id === "gpt-5.6-terra")
    if (!model) throw new Error("test model unavailable")
    const streamFn = vi.fn((_model, _context, options) => {
      const stream = createAssistantMessageEventStream()
      queueMicrotask(() => {
        stream.push({ type: "start", partial: assistant("", "pending") })
        const result = assistant("hello", "stop")
        stream.push({ type: "done", reason: "stop", message: result })
        stream.end()
      })
      expect(options?.transport).toBe("sse")
      return stream
    })
    const agent = new Agent({
      initialState: { model, systemPrompt: "test" },
      streamFn,
      transport: "sse",
    })
    const events: string[] = []
    agent.subscribe((event) => {
      events.push(event.type)
    })

    await agent.prompt("hello")

    expect(events).toEqual([
      "agent_start",
      "turn_start",
      "message_start",
      "message_end",
      "message_start",
      "message_end",
      "turn_end",
      "agent_end",
    ])
    expect(streamFn).toHaveBeenCalledOnce()
    expect(agent.state.messages.at(-1)).toMatchObject({ role: "assistant", stopReason: "stop" })
  })
})
