import katex from "katex"
import type { TokenizerAndRendererExtension } from "marked"

const delimiters = [
  { display: true, pattern: /^\$\$((?:\\[\s\S]|[^\\$]){1,2048})\$\$(?!\$)/ },
  { display: true, pattern: /^\\\[([\s\S]{1,2048}?)\\\]/ },
  { display: false, pattern: /^\\\(([^\n]{1,2048}?)\\\)/ },
  { display: false, pattern: /^\$(?![\s$])((?:\\[^\n]|[^\\$`\n]){1,2048})\$(?![\d$])/ },
]

export function mathExtension(escapeText: (text: string) => string): TokenizerAndRendererExtension {
  return {
    name: "math",
    level: "inline",
    start: (source) => source.search(/\$|\\[([]/),
    tokenizer(source) {
      for (const { display, pattern } of delimiters) {
        const match = pattern.exec(source)
        const text = match?.[1]
        if (match && text?.trim() && (display || text === text.trim())) {
          return { type: "math", raw: match[0], text, display }
        }
      }
    },
    renderer({ raw, text, display }) {
      try {
        const math = katex.renderToString(text, {
          displayMode: display,
          output: "mathml",
          trust: false,
          strict: "ignore",
          maxExpand: 200,
          maxSize: 24,
        })
        return display ? `<span class="math-display">${math}</span>` : math
      } catch {
        return escapeText(raw)
      }
    },
  }
}
