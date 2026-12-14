import createDOMPurify, { type DOMPurify } from "dompurify"
import highlight from "highlight.js/lib/common"
import { Marked } from "marked"
import { mathExtension } from "./markdown-math.js"

function escapeText(text: string): string {
  return text.replace(/[&<>"']/g, (character) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] ?? ""
  })
}

const parser = new Marked({
  async: false,
  gfm: true,
  renderer: {
    html: ({ text }) => escapeText(text),
    image: ({ text }) => escapeText(text),
    code: ({ text, lang, raw }) => {
      const language = lang?.trim().split(/\s/, 1)[0]?.toLowerCase()
      if (language === "mermaid") {
        const fence = /^\s*(`{3,}|~{3,})/.exec(raw)?.[1]
        const closingLine = raw.trimEnd().split("\n").at(-1)?.trim() ?? ""
        if (fence && closingLine.startsWith(fence) && /^(`+|~+)$/.test(closingLine)) {
          return `<pre class="mermaid-source"><code>${escapeText(text)}</code></pre>`
        }
      } else if (language && text.length <= 20_000 && highlight.getLanguage(language)) {
        const { value } = highlight.highlight(text, { language, ignoreIllegals: true })
        return `<pre><code>${value}</code></pre>`
      }
      return `<pre><code>${escapeText(text)}</code></pre>`
    },
  },
}).use({ extensions: [mathExtension(escapeText)] })

const purifiers = new WeakMap<Document, DOMPurify>()

/** The only HTML parsing boundary for untrusted message prose. */
export function renderMarkdown(text: string, { breaks = false } = {}): DocumentFragment {
  let purifier = purifiers.get(document)
  if (!purifier) {
    if (!document.defaultView) throw new Error("Markdown requires a browser document")
    purifier = createDOMPurify(document.defaultView)
    purifiers.set(document, purifier)
  }
  const fragment = purifier.sanitize(parser.parse(text, { async: false, breaks }), {
    ALLOWED_TAGS: [
      "p",
      "br",
      "hr",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "ul",
      "ol",
      "li",
      "strong",
      "em",
      "del",
      "blockquote",
      "pre",
      "code",
      "a",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "span",
      "math",
      "semantics",
      "annotation",
      "mi",
      "mn",
      "mo",
      "mrow",
      "mtext",
      "mfrac",
      "msqrt",
      "mroot",
      "msup",
      "msub",
      "msubsup",
      "mover",
      "munder",
      "munderover",
      "mtable",
      "mtr",
      "mtd",
      "mstyle",
      "mspace",
      "mpadded",
      "mphantom",
      "menclose",
    ],
    ALLOWED_ATTR: [
      "href",
      "title",
      "start",
      "class",
      "encoding",
      "display",
      "displaystyle",
      "scriptlevel",
      "mathvariant",
      "mathcolor",
      "width",
      "height",
      "depth",
      "lspace",
      "rspace",
      "voffset",
      "stretchy",
      "fence",
      "separator",
      "minsize",
      "maxsize",
      "largeop",
      "accent",
      "accentunder",
      "linethickness",
      "columnalign",
      "columnlines",
      "columnspacing",
      "rowlines",
      "rowspacing",
      "notation",
    ],
    ALLOWED_NAMESPACES: ["http://www.w3.org/1999/xhtml", "http://www.w3.org/1998/Math/MathML"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  if (!fragment) {
    const fallback = document.createDocumentFragment()
    fallback.append(document.createTextNode(text))
    return fallback
  }
  for (const link of fragment.querySelectorAll("a")) {
    const href = link.getAttribute("href") ?? ""
    let safe = false
    try {
      const url = new URL(href)
      safe = /^https?:$/.test(url.protocol) && !url.username && !url.password
    } catch {
      // Relative URLs have no meaningful base in an extension conversation.
    }
    if (!safe) {
      link.replaceWith(...link.childNodes)
      continue
    }
    link.setAttribute("target", "_blank")
    link.setAttribute("rel", "noopener noreferrer")
  }
  return fragment
}
