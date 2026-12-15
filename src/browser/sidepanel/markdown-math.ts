import katex from "katex"
import { Lexer, type Token, type TokenizerAndRendererExtension } from "marked"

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

function continuesCodeSpan(previous: Token | undefined, source: string): boolean {
  if (previous?.type !== "paragraph" || !previous.raw.includes("`")) return false
  const continuation = Lexer.rules.block.gfm.paragraph.exec(source)?.[0]
  if (!continuation?.includes("`")) return false

  // Marked clips the paragraph at the start hint, before it parses inline code.
  const paragraph = previous.raw + continuation
  let spanEnd = 0
  for (const run of previous.raw.matchAll(/\\.|`+/g)) {
    if (run.index < spanEnd || run[0].startsWith("\\")) continue
    const span = Lexer.rules.inline.gfm.code.exec(paragraph.slice(run.index))
    if (span) spanEnd = run.index + span[0].length
  }
  return spanEnd > previous.raw.length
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
      tokenizer(source, tokens) {
        const indent = source.match(/^ {0,3}/)?.[0] ?? ""
        const token = tokenizeMath(source.slice(indent.length))
        if (!token?.display) return
        const raw = indent + token.raw
        if (!/^[ \t]*(?:\n|$)/.test(source.slice(raw.length))) return
        if (continuesCodeSpan(tokens.at(-1), source)) return
        return { ...token, raw }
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
