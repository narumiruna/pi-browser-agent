import mermaid from "mermaid"

const dark = matchMedia("(prefers-color-scheme: dark)").matches
mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: dark ? "dark" : "default",
  htmlLabels: false,
  suppressErrorRendering: true,
  maxTextSize: 8_000,
  maxEdges: 150,
})

async function displayDiagram(source: unknown): Promise<number> {
  if (
    typeof source !== "string" ||
    !source.trim() ||
    source.length > 8_000 ||
    /^\s*---|%%\s*\{/.test(source)
  ) {
    return 0
  }

  try {
    const { svg } = await mermaid.render("diagram", source)
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement
    const [x, y, width, height] = (root.getAttribute("viewBox") ?? "")
      .trim()
      .split(/\s+/)
      .map(Number)
    if (x === undefined || y === undefined || !width || !height || width <= 0 || height <= 0) {
      return 0
    }
    // SVG in an image cannot execute scripts, navigate, or load external subresources.
    const image = new Image()
    image.alt = root.querySelector("title")?.textContent || "Mermaid"
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await image.decode()
    document.body.style.backgroundColor = dark ? "#202126" : "#ffffff"
    document.body.append(image)
    return width / height
  } catch {
    return 0
  }
}

window.addEventListener("message", async (event: MessageEvent<unknown>) => {
  const port = event.ports[0]
  if (event.source !== parent || event.origin !== location.origin || !port) return
  port.postMessage(await displayDiagram(event.data))
  port.close()
})
