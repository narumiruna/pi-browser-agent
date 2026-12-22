import type { Page } from "@playwright/test"

// Model only the DOM boundary: the covered input does not own the rendered document.
export async function installMonacoFixture(page: Page) {
  await page.setContent(`<!doctype html><style>
    .overflow-guard { position: relative; width: 480px; height: 160px; }
    .inputarea { position: absolute; top: 8px; left: 8px; width: 1px; height: 1px; padding: 0; border: 0; }
    .view-lines { position: absolute; inset: 0; background: white; white-space: pre; }
  </style>
  <div class="app monaco-editor">
    <div class="monaco-editor" data-uri="file:///private-model.lean">
      <div class="overflow-guard">
        <textarea class="inputarea" role="textbox" aria-label="Editor content">private-proxy</textarea>
        <div class="view-lines"><div class="view-line"></div></div>
      </div>
    </div>
  </div>
  <input id="other" aria-label="Other field" value="untouched">`)

  const model = await page.evaluateHandle(() => {
    const proxy = document.querySelector("textarea") as HTMLTextAreaElement
    const line = document.querySelector(".view-line") as HTMLElement
    let buffer = "#check Nat -- tail"
    const undo: string[] = []
    const start = buffer.indexOf("Nat")
    const state = { start, end: start + 3, ignore: false, events: [] as string[] }
    line.textContent = buffer
    for (const type of ["focus", "paste", "beforeinput", "input", "change"]) {
      proxy.addEventListener(type, () => state.events.push(type))
    }
    document.addEventListener("paste", (event) => {
      if (event.target !== proxy) state.events.push("misdirected paste")
    })
    proxy.addEventListener("paste", (event) => {
      if (
        !(event instanceof ClipboardEvent) ||
        !event.bubbles ||
        !event.cancelable ||
        event.clipboardData?.types.join() !== "text/plain" ||
        document.activeElement !== proxy
      )
        throw new Error("Expected a single plain-text paste on the focused proxy")
      if (state.ignore) return
      event.preventDefault()
      undo.push(buffer)
      const text = event.clipboardData.getData("text/plain")
      buffer = buffer.slice(0, state.start) + text + buffer.slice(state.end)
      line.textContent = buffer
    })
    proxy.addEventListener("keydown", (event) => {
      if (event.ctrlKey && event.key === "z") {
        event.preventDefault()
        buffer = undo.pop() ?? buffer
        line.textContent = buffer
      }
    })
    return state
  })
  return {
    model,
    events: () => model.evaluate((state) => state.events),
    proxy: page.locator(".inputarea"),
    lines: page.locator(".view-lines"),
    other: page.locator("#other"),
  }
}
