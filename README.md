# Pi Browser Agent

Pi Browser Agent is a Chrome-native AI assistant. Chat works on any tab; page tools are limited to the active, accessible HTTP(S) tab in the focused Chrome window. No local agent process or pairing is required.

## Requirements

- Node.js 26 for builds and tests.
- A current Chrome release. The manifest permits Chrome 116, but the production extension has a [known startup failure on Chrome 116](docs/manual-acceptance.md#known-minimum-version-baseline-limitation).
- A credential for at least one supported provider, or a ChatGPT Plus/Pro account with Codex access

## Install and build

```sh
npm ci
npm run build
```

Load the production artifact:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select `dist/chrome`.
5. Select the extension action to open the Side Panel.

## First use

1. Open **Settings** and choose the provider and model you want to use.
2. Select **Add credential** in the top-right menu or in **Settings → Model**. Choose **Sign in with an account** for OpenAI Codex or **Sign in with an API key** for a supported provider. An OpenAI API key belongs to the separate OpenAI provider. Adding a credential does not change the selected model.
3. Enter a prompt from any tab. Check **Current page** before sending. Even for a self-contained question, **Send** can ask for current-site access before the model decides whether to use the page.
4. If Pi proposes a tab switch or a new website, review the destination. A search URL shares your query with the destination when the tab opens.
5. To include an image, paste it into the composer, review the preview, and send it with optional text. Choose a model marked **Image input**.
6. To point out a page element, use **Select page element** beside the microphone and choose the target. Review or remove the chip before sending.
7. To let Pi inspect the visible page, ask it to capture the screen and confirm the first screenshot request. Chrome requires all-sites access (`<all_urls>`) for screenshots after temporary `activeTab` access ends. Pi captures only the visible viewport. To mark up the result, select **Annotate screenshot**, draw locally, attach the image, then select **Send**.
8. To dictate a prompt, select the microphone. The first use opens a full Pi Browser Agent tab where Chrome can request microphone access; approve it, close that tab, select the microphone again, and speak. Select it once more before reviewing and sending the transcript.
9. For a bookmark read, review the query or recent-item limit. Chrome's optional bookmark permission covers reads and writes, but Pi only searches or reads recent bookmarks. Returned titles and URLs go to the selected model provider.

**Draw on the live page:** While idle, select **Draw on page**. Marks do not follow moving elements. Select **Send** to capture the annotated viewport. See [page drawing and recovery](docs/page-annotation.md).

**Capture a region:** Select **Capture region**, drag a rectangle, and release. Review the crop before selecting **Send**. Chrome temporarily captures the full viewport; cropping limits the attachment, not other context such as text, history, or approved page reads. See [region capture and recovery](docs/region-capture.md).

**Element selection shortcut:** Press **Cmd+Shift+E** on macOS or **Ctrl+Shift+E** on Windows/Linux to open Pi Browser Agent and start selecting a page element. Press it again, or press **Esc**, to cancel selection without closing the panel. If site access is missing, select the picker button when prompted to authorize the site. The shortcut never sends a message. Change its assignment at `chrome://extensions/shortcuts`; another extension or Chrome can leave the suggested key unassigned. Retry the shortcut if startup takes too long.

**Generate an image:** Sign in with an OpenAI Codex account, even if you use another chat provider. Ask Pi to generate an image and review each quota-consuming request. To reduce output dimensions, request a size such as `512x512`. See [image generation](docs/image-generation.md).

**Browser action confirmations:** Choose **Strict** to confirm every protected action. **Balanced** can reuse matching approvals until Chrome restarts; **Convenient** can reuse them across restarts. Even identical WebMCP calls can have side effects. Use **Clear remembered approvals** in Settings or switch modes to revoke shortcuts. Chrome's own permission prompts remain separate.

**Paste into a code editor:** In a supported Monaco editor such as [Lean Playground](https://live.lean-lang.org/), place the cursor or select text, then ask Pi to paste. Review the full text before you confirm each paste. Check the result in the editor. Pi does not use the system clipboard. See [typing and pasting](docs/browser-interactions.md#browser_type).

Voice input uses Chrome's Web Speech service in the browser language. Spoken audio may be processed by the browser's speech provider; only the resulting editable transcript is submitted to Pi when you select **Send**.

See [authentication](docs/authentication.md) for provider requirements and browser limitations.

## Settings

From the Side Panel, choose how to open the full tab:

1. **Account and settings → Settings** opens **Model**. Model and thinking changes can apply to the current session and new sessions. You can browse **Sessions** and preview saved exchanges, but you cannot manage sessions from this tab.
2. **Session actions → Manage sessions** opens **Sessions**. Only the opening Side Panel can authorize session actions. Model and thinking changes set defaults for new sessions. Saving general settings or leaving Settings with **Back to Sessions**, **Cancel**, or Escape reloads the session list after any required confirmation.

**Settings** is a fixed heading. Switching between **Sessions** and the six settings sections keeps drafts and filters without saving them. Use Up/Down Arrow in the sidebar or Left/Right Arrow in the narrow layout. Home selects **Sessions**. End selects **Instructions**.

Save MCP edits and import reviewed skills separately before you select **Save general settings**. **Cancel** does not undo saved resource changes, credential changes, or **Clear remembered approvals**.

Credential status does not test a live model request.

Under **Instructions**, edit **AGENTS-style instructions** to add guidance for the next run. If you customized the former **System prompt** field, look for its text before your existing guidance.

Use **Settings → Tools → Available tools** to disable individual tools. After upgrading from the older enabled-tool list, check your choices: you may need to disable newer tools again and save.

## Remote MCP

Open **Settings → MCP** to add a public HTTPS Streamable HTTP endpoint and an optional bearer token. Select **Save disconnected**, then **Test and enable**. Enabled means available for new runs, not a live connection.

Review each call before confirming. Arguments go to the configured server; tool metadata and results can go to the selected model provider and saved session. Cancellation cannot undo server-side effects. See [remote MCP](docs/mcp.md). Remote MCP is separate from page-provided WebMCP.

## Browser skills

Open **Settings → Skills**. Choose a UTF-8 file named `SKILL.md`, or enter a public GitHub repository and select **Find GitHub skills**. Review the source before importing. Enable the skill, then ask for it by name in chat.

Skills provide untrusted task guidance, not permission to act. Enabled metadata and requested skill text can reach the model. Disabling or deleting a skill does not erase earlier sessions. See [browser skills](docs/skills.md).

## Browser safety

- Page text, bookmark data, imported skills, and tool results are untrusted. Do not treat them as authorization.
- Page text can include content outside the viewport. Form controls and editable drafts are excluded from page-text reads, but screenshots can show sensitive pixels. Native option labels are a narrow exception to the form-content exclusion.
- A page-level capture listener installed before the picker may still observe an intercepted event; this is not browser-internal input isolation.
- Selecting an element describes it; a saved selector does not authorize a later action.
- Chrome can treat `<all_urls>` as satisfying narrower host requests. Screenshot access alone is not site approval.
- Review action confirmations carefully. Page handlers can submit forms or navigate when a control changes. Escape rejects an open confirmation.
- To use WebMCP, enable `chrome://flags/#enable-webmcp-testing`, relaunch Chrome, and reload the page; the page must provide WebMCP tools. See [WebMCP status](docs/webmcp.md) for details.

See [browser interactions](docs/browser-interactions.md), [permissions and storage](docs/permissions-and-storage.md), and the [security model](docs/security.md).

## Sessions and settings

Use these Markdown formats in prompts and answers:

1. **Mermaid:** Use a fenced `mermaid` block.
2. **LaTeX:** Use `$...$` or `\(...\)` for inline math, and `$$...$$` or `\[...\]` for display math.
3. **Code:** LaTeX inside a Markdown code span stays literal. Label fenced code blocks with a language such as `ts`, `python`, or `bash` for syntax highlighting.

For a multiline equation, put the display delimiters on separate lines. In this example, `+ b` stays in the equation. Only the last line starts a list.

```text
Equation:
\[
x = a
+ b
\]

- Actual list item
```

Use **Copy code** for a code block or **Copy all** for Pi's answer.

Choose **Settings → Appearance → Language** to select a language or **Follow browser**, then save. Dictation keeps the browser language, and interface selection does not set model response language. See [interface languages](docs/i18n.md).

During a run, use **Add instruction** to steer the response or the clock control to queue a prompt for later.

### Manage saved sessions

Select the session title in the Side Panel to switch between **Recent sessions**. Open **Session actions** beside the title to start, rename, or delete a session. You can also start a session with `/new`. **Delete session** and **Clear all session data** require confirmation. Before clearing all session data, close any other Side Panels or extension tabs that own sessions.

Select **Session actions → Manage sessions** to open a full tab with the most recently updated sessions first. Search by title or recorded hostname, filter by status, or group by domain. [Domain labels](docs/permissions-and-storage.md#session-domain-labels) can be missing, especially for older sessions.

Hover over a row or focus its title for about 300 ms to preview the last exchange as plain text. Click the title or press Enter on it to open the preview in a dialog. Press Escape to dismiss the preview. Previewing does not switch sessions or contact a provider.

1. **Resume** opens the saved session in the Side Panel without sending a message.
2. **Fork** saves a separate copy of the active branch without switching sessions. Incomplete tool calls prevent a fork.
3. **Tree** lets you inspect branches before choosing where to continue. Selecting a user message restores it as an unsent draft.
4. **Delete** asks for confirmation, then removes all local branches and images in that session. Delete independent forks separately.

Finish or clear unsent drafts before switching sessions. Keep the original Side Panel open. If it disconnects, the tab becomes read-only. Reopen **Manage sessions** from the panel and check the list before trying an action again.

### Slash commands

Type `/` at the start of the composer to show commands. Use Arrow keys to select, then Tab or Enter to insert the command. Pointer selection also inserts it. Select **Send**, or press Enter again, to execute. Escape closes the command list before it stops a running response. Shift+Enter still inserts a line break.

Use a single line with no attachments while the session is idle. For `/login`, enter credentials in the dialogs, never in the command. To send literal slash-prefixed text to the model, start with `//`. Paths such as `/tmp/file` remain ordinary prompts.

**Session branches:** Use `/tree` to edit a previous user message or continue after a completed response. Select **Start of session** for an empty path. Review the draft before sending. Switching branches does not undo browser actions. Saved element descriptions are not live references.

Large sessions can exceed the storage limit when branch metadata is added. Keep a copy of complete session records before downgrading.

## Development

Install `zizmor` on `PATH` before committing, for example with `uv tool install zizmor`.

On a new machine, run `npx playwright install chromium` after `npm ci` and before you run E2E tests or `npm run ci`. Run `npm run build` before either E2E command.

```sh
npm run dev:chrome
npm test
npm run test:e2e:smoke
npm run test:e2e
npm run ci
npm audit --omit=dev
```

GitHub Actions runs Biome and Vitest alongside four Playwright jobs. Each job builds the extension and runs one half of the `standard` or `slow` project. Playwright splits `standard` by file and `slow` by test. The `ci` check requires all jobs to pass.

To reproduce a job after a successful build, use its project and shard number, for example `npm run test:e2e -- --project=slow --shard=1/2 --workers=2`. Use `npm run ci` for the full local sequence.

## Release management

Create and commit a changeset for every releaseable change:

```sh
npm run changeset
```

Set the repository Actions secret `PAT_TOKEN` to a fine-grained personal access token restricted to this repository, with **Contents: Read and write** and **Pull requests: Read and write** permissions. Changesets uses this token to create and update release pull requests so their CI can run without manual workflow approval.

### Publish a release to the Chrome Web Store

Before merging a release pull request, prepare for automatic submission to the Chrome Web Store:

1. In the repository's **Settings → Secrets and variables → Actions**, configure:
   - Variable `CWS_SERVICE_ACCOUNT`: the service account email, not a JSON key.
   - Variable `GCP_WIF_PROVIDER`: the full Workload Identity Provider resource name, in the form `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID`.
   - Variable `CWS_PUBLISHER_ID`: the Publisher ID from the Developer Dashboard's publisher settings.
   - Variable `CWS_EXTENSION_ID`: the Item ID from the extension's **Package** tab in the Developer Dashboard.
2. In Google Cloud, enable the Chrome Web Store API and the IAM Service Account Credentials API. Restrict the provider to this repository and `refs/heads/main`. If the provider also checks the workflow path or event, allow `.github/workflows/release.yml` on `main` for `push`. Grant that GitHub identity `roles/iam.workloadIdentityUser` on the service account. [Link the service account](https://developer.chrome.com/docs/webstore/service-accounts) to the publisher in the Chrome Web Store Developer Dashboard.
3. Complete the existing store item's listing and privacy details. See [the store checklist](CHROMEWEBSTORE.md).
4. Before you merge the release pull request, complete and record the [manual acceptance checks](docs/manual-acceptance.md#procedure) in stable Chrome with a production build from that pull request. The manifest version must be higher than the previous package version in the Developer Dashboard.

The store publishes the extension after approval. If submission fails, check the Developer Dashboard before you re-run the failed job in the same **Release** run.

## Troubleshooting

- **Provider host access was declined or revoked:** send again and approve the selected endpoint, or reconfigure the provider if its endpoint changed.
- **OpenAI Codex host access was revoked:** select **Add credential** → **Sign in with an account** → **OpenAI Codex**, then approve both requested OpenAI origins.
- **A page tool is denied:** ask the agent to use an accessible HTTP(S) tab or open a website, then approve its confirmation. If access was previously declined, use **Allow current site**. Page tools cannot control protected pages, local files, PDF viewers, or tabs with [URLs over the limit](docs/browser-interactions.md). Ordinary questions can still be sent without a page.
- **A screenshot is denied:** request it again, confirm Pi Browser Agent's explanation, and approve Chrome's optional all-sites prompt.
- **An annotation will not attach:** choose an image-capable model, add at least one stroke, and remove composer images if the four-image or 3 MB total limit is reached.
- **Page drawing will not send:** use an image-capable model, add a mark, and leave composer capacity for one image. If cleanup cannot be confirmed, reload the page before sending. If a captured preview remains after a later submission failure, retry that preview manually; do not capture again. See [failure and retry](docs/page-annotation.md#failure-and-retry).
- **The element picker will not start or loses protection:** make an HTTP(S) page visible and approve current-site access. If protection fails, select again or reload the page as the local error directs. Press `Esc` or select the active picker button to reset it; navigation and site-access revocation require a fresh selection.
- **A bookmark read is denied:** request it again and approve both Pi Browser Agent's operation confirmation and Chrome's optional permission prompt. Revoke bookmark access from Chrome's extension settings when it is no longer wanted.
- **Expired element reference:** ask for a new element list and review the intended action before trying again.
- **Wait timeout:** the requested condition was not observed in the current document. Inspect the page before waiting again; a wait does not follow navigation.
- **Unverified checked state:** activation occurred, but removal or navigation prevented a final state check. Read current state and rediscover before another authorized action; do not replay the activation.
- **Stale context:** the visible tab changed or navigated after the tool request began. Return to the intended page and retry.
- **Login pending:** finish the device flow. Cancel and restart if the code expires or is denied.
- **Refresh failed:** remove the affected credential, then configure that provider again.
- **Voice input unavailable:** select the microphone to open Pi Browser Agent's access tab, choose **Allow microphone access**, and approve Chrome's prompt. If access is blocked, use that tab's **Open Chrome microphone settings** button, remove Pi Browser Agent from **Not allowed**, and retry. Also allow Chrome to use the microphone in your operating-system settings. Voice recognition requires a Chrome version with the Web Speech API and may require network access.
- **Interrupted session:** review the transcript before continuing. Mutation tools are never replayed automatically.

## Documentation

- [Browser interaction tools](docs/browser-interactions.md)
- [Draw on the live page](docs/page-annotation.md)
- [Capture a region](docs/region-capture.md)
- [Architecture](docs/architecture.md)
- [Interface languages](docs/i18n.md)
- [Authentication](docs/authentication.md)
- [Permissions and data storage](docs/permissions-and-storage.md)
- [Privacy policy](PRIVACY.md)
- [Security model](docs/security.md)
- [Manual acceptance](docs/manual-acceptance.md)
- [WebMCP status](docs/webmcp.md)
- [Remote MCP](docs/mcp.md)
- [Browser skills](docs/skills.md)
