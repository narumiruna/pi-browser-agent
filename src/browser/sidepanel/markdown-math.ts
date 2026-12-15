import katex from "katex"
import type { TokenizerAndRendererExtension } from "marked"

const delimiters = [
  { display: true, pattern: /^\$\$((?:\\[\s\S]|[^\\$]){1,2048})\$\$(?!\$)/ },
  { display: true, pattern: /^\\\[([\s\S]{0,2048}?)\\\]/ },
  { display: false, pattern: /^\\\(([^\n]{1,2048}?)\\\)/ },
  { display: false, pattern: /^\$(?![\s$])((?:\\[^\n]|[^\\$`\n]){1,2048})\$(?![\d$])/ },
]

function tokenizeMath(source: string) {
  for (const { display, pattern } of delimiters) {
    const match = pattern.exec(source)
    const text = match?.[1]
    if (match && text?.trim() && (display || text === text.trim())) {
      return { type: "math", raw: match[0], text, display }
    }
  }
}

export function mathExtensions(
  escapeText: (text: string) => string,
): TokenizerAndRendererExtension[] {
  return [
    {
      name: "math",
      level: "block",
      start(source) {
        const line = /\n {0,3}(?:\$\$|\\\[)/.exec(source)
        if (line) return line.index + 1
      },
      tokenizer(source) {
        const indent = source.match(/^ {0,3}/)?.[0] ?? ""
        const token = tokenizeMath(source.slice(indent.length))
        if (!token?.display) return
        const raw = indent + token.raw
        if (/^[ \t]*(?:\n|$)/.test(source.slice(raw.length))) return { ...token, raw }
      },
    },
    {
      name: "math",
      level: "inline",
      start: (source) => source.search(/\$|\\[([]/),
      tokenizer: tokenizeMath,
    },
    {
      name: "math",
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
    },
  ]
}
