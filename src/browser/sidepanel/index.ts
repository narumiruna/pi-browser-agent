import "./styles.css"
import { safeErrorMessage } from "../auth/redaction.js"
import { initializeDocumentLanguage } from "../i18n/dom.js"

const params = new URLSearchParams(window.location.search)
const view = params.get("view")

async function initialize(): Promise<void> {
  await initializeDocumentLanguage(document)
  if (view === "microphone") {
    const { initializeMicrophonePage } = await import("./microphone-page.js")
    await initializeMicrophonePage()
    return
  }
  if (view === "sessions" || view === "settings") {
    const { initializeFullPage } = await import("./full-page.js")
    initializeFullPage(params)
    return
  }
  const { initializeConversationPage } = await import("./conversation-page.js")
  await initializeConversationPage(params)
}

void initialize().catch((error) => {
  const outputId = view === "microphone" ? "microphone-access-status" : "error"
  const output = document.getElementById(outputId)
  if (output) output.textContent = safeErrorMessage(error)
})
