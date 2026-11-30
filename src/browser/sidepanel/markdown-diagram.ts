export function renderDiagram(wrapper: HTMLElement, source: HTMLPreElement, text: string): void {
  const page = globalThis.chrome?.runtime?.getManifest?.().sandbox?.pages[0]
  if (!page || !text || text.length > 8_000) return

  const frame = document.createElement("iframe")
  frame.className = "mermaid-diagram"
  frame.title = "Mermaid"
  frame.tabIndex = -1
  frame.sandbox.add("allow-scripts")
  frame.src = chrome.runtime.getURL(page)

  const { port1, port2 } = new MessageChannel()
  const timeout = setTimeout(() => {
    port1.close()
    frame.remove()
  }, 10_000)
  frame.addEventListener(
    "load",
    () => {
      // Only the fixed extension page is loaded. Its sandbox makes its origin opaque.
      frame.contentWindow?.postMessage(text, "*", [port2])
    },
    { once: true },
  )
  port1.onmessage = ({ data }) => {
    port1.close()
    clearTimeout(timeout)
    if (!frame.isConnected || typeof data !== "number" || !Number.isFinite(data) || data <= 0) {
      frame.remove()
      return
    }
    const transcript = wrapper.closest<HTMLElement>("#transcript")
    const nearBottom =
      transcript && transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 48
    frame.style.aspectRatio = String(data)
    frame.classList.add("rendered")
    source.hidden = true
    if (nearBottom) transcript.scrollTop = transcript.scrollHeight
  }
  wrapper.append(frame)
}
