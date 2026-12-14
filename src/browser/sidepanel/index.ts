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
  if (view === "sessions") {
    const { initializeSessionsPage } = await import("./sessions-page.js")
    await initializeSessionsPage()
    return
  }
  if (view === "settings") {
    const { initializeSettingsPage } = await import("./settings-page.js")
    await initializeSettingsPage(params)
    return
  }
  const { initializeConversationPage } = await import("./conversation-page.js")
  await initializeConversationPage(params)
}

void initialize().catch((error) => {
  const outputId =
    view === "sessions"
      ? "sessions-error"
      : view === "settings"
        ? "settings-error"
        : view === "microphone"
          ? "microphone-access-status"
          : "error"
  const output = document.getElementById(outputId)
  if (output) output.textContent = safeErrorMessage(error)
})
