# Pi Browser Agent

Pi Browser Agent is a Chrome-native AI assistant. The Side Panel runs `pi-agent-core` and the browser-compatible built-in provider/model catalog from `pi-ai`. Chat works on any tab; bounded page tools work only on the active, accessible HTTP(S) tab in the focused Chrome window. With separate approval, Pi can also search or inspect recent Chrome bookmarks without a web page.

No local agent process, native host, shell, general filesystem access, pairing secret, or loopback connection is required. Skill import reads a selected local file or a selected public GitHub `SKILL.md` after explicit repository fetch and host approval.

## Requirements

- Node.js 26 for builds and tests. CI uses this version.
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
2. Select **Add credential** in the top-right menu or in **Settings → Model**. Settings shows **Update credential** when configured. Choose **Sign in with an account** or **Sign in with an API key**, then choose a provider from the filtered list. OpenAI Codex account login asks for access to `auth.openai.com` and `chatgpt.com` before starting its device flow; OpenAI API keys use the separate OpenAI provider.
3. Enter a prompt from any tab. Pi Browser Agent requests the selected provider endpoint; on an accessible HTTP(S) page it also asks for current-site access when needed. It follows the visible web tab automatically, but never reads a protected page.
4. Check **Current page** above the prompt and send your request. For questions about the page or with an unclear subject, such as “Is there a better way?”, the default prompt tells the agent to use the current page as its first source of context when it is accessible. It skips the page for self-contained questions. The agent can answer without a page, list web tabs and suggest switching to one, or open an HTTP(S) URL when your task needs it. Switching tabs or opening a website requires your confirmation (or a matching prior approval in Balanced/Convenient) and site access; a search query is sent to the search provider only after its exact destination URL is approved. On an ordinary web page, Send still preflights current-site access before the model decides whether to use page tools.
5. To include an image, paste it into the composer, review the preview, and send it with optional text. Choose a model marked **Image input**.
6. To point out a page element, select the cursor-and-dashed-box button beside the microphone, hover the page highlight, and select the target. Review or remove the resulting chip before sending. Selection supports top-frame light DOM and does not activate the target.
7. To let Pi inspect the visible page, ask it to capture the screen and confirm the first screenshot request. Chrome asks for optional all-sites access because its screenshot API requires `<all_urls>` after the temporary `activeTab` grant ends; Pi Browser Agent still captures only the current visible HTTP(S) viewport. A completed screenshot result has an **Annotate screenshot** action; draw locally, attach the rendered image, then select **Send**.
8. To dictate a prompt, select the microphone. The first use opens a full Pi Browser Agent tab where Chrome can request microphone access; approve it, close that tab, select the microphone again, and speak. Select it once more before reviewing and sending the transcript.
9. When Pi requests a bookmark read, review and confirm the search or recent-item limit when the dialog appears. Balanced/Convenient can reuse an identical approval; Chrome asks for the optional bookmark permission the first time.

**Draw on the live page:** While idle, select **Draw on page** to reveal a compact tool strip beside the pen. The drawing-tool menu offers **Freehand** (default), **Arrow**, and **Rectangle**. Drag an arrow toward its tip or outline a rectangle in any direction. Each drag adds one mark; Undo removes the complete mark. The color button opens six color squares. The width button opens a vertical slider; its final value applies when you release it. Use Undo or Clear, and select the pen again to stop drawing. All controls stay in the Side Panel. Select **Send** to capture one annotated visible-viewport image with optional text. Live content can move beneath marks; marks do not track elements. Capture includes the slight shield tint. Missing screenshot access uses the existing explicit optional all-sites confirmation. Safe capture failure keeps editable marks; later submission failure keeps the PNG preview and text for manual retry without recapture. Cleanup must finish before the agent starts. See [page drawing, limits, recovery, and verification](docs/page-annotation.md).

**Capture a region:** While idle, select **Capture region**, drag a rectangle, and release to attach the crop automatically to the existing composer image previews. There is no coordinate panel or separate crop-preview dialog. Arrow keys move, Shift+Arrow resizes, and Alt uses 1 px steps; press and release Enter to attach a keyboard selection. Escape or the active icon cancels before attachment. Review or remove the ordinary image, then select **Send** separately. Chrome temporarily captures the full viewport in worker memory; only the inward-rounded crop reaches the panel. Text, selected elements, history, and approved page reads can still include other content. See [region capture, limits, and recovery](docs/region-capture.md).

**Element selection shortcut:** Press **Cmd+Shift+E** on macOS or **Ctrl+Shift+E** on Windows/Linux to open Pi Browser Agent and start selecting a page element. Press it again, or press **Esc**, to cancel selection without closing the panel. If site access is missing, select the picker button when prompted to authorize the site. The shortcut never sends a message. Change its assignment at `chrome://extensions/shortcuts`; another extension or Chrome can leave the suggested key unassigned. The picker tooltip shows the assigned key, refreshed when the panel receives focus. A command waiting for panel startup expires after 10 seconds; page/tab/window changes and worker restart discard it. Retry the shortcut if startup takes longer.

**Generate an image:** Choose **Add credential → Sign in with an account → OpenAI Codex — Account**. Complete login, then ask Pi to generate an image. The `codex_imagegen` tool requires fresh confirmation for each quota-consuming request and displays the result in the conversation. It also works with another chat provider or without a readable page. Request an explicit size, such as `512x512`, to reduce output dimensions; omission keeps automatic sizing. Static PNG, JPEG, and WebP results are limited to 3 MB; larger results fail without retry. See [image generation, limits, and account requirements](docs/image-generation.md).

**Browser action confirmations:** Settings offers **Strict** (confirm every protected action), **Balanced** (default on new installations; remember an approved matching action until Chrome restarts), and **Convenient** (remember it across restarts until cleared). Existing installations start in Strict until a mode is selected. Approvals match the action and target: changed WebMCP arguments, bookmark queries, or destination URLs ask again. Submits, downloads, native option selections, actual checkbox/radio state changes, and clicks without a stable target always ask; the same WebMCP call may still have side effects. Use **Clear remembered approvals** in Settings or switch modes to revoke shortcuts. Escape rejects an open action confirmation, including after an earlier approval. Chrome's own permission prompts and runtime access checks remain separate.

Voice input uses Chrome's Web Speech service in the browser language. Spoken audio may be processed by the browser's speech provider; only the resulting editable transcript is submitted to Pi when you select **Send**. The model transport is always SSE. Closing the Side Panel aborts the active run and marks the session interrupted; reopening never automatically repeats a browser mutation.

Pi Browser Agent registers the browser-compatible built-in `pi-ai` providers and their tool-capable chat model catalogs. Credential setup first selects an authentication method and then shows only providers that support that method in Chrome. API-key authentication is available for browser-compatible providers; OpenAI Codex is currently the only account-login choice and uses the browser device flow. Adding a credential does not change the selected model. Radius models load after configuration. Amazon Bedrock is excluded because its `pi-ai` adapter intentionally loads a Node-only AWS SDK module. Other provider OAuth implementations are Node-only, so Pi Browser Agent exposes only their API-key path. The image-generation provider catalog is not exposed. The separate `codex_imagegen` account tool uses the fixed Codex image endpoint and the existing Codex OAuth login.

## Settings

Settings opens in an independent full browser tab with a centered shell at most 1080 px wide. Its six panels remain mounted: **Model**, **Tools**, **MCP**, **Skills**, **Appearance**, and **Instructions**. At widths of 800 px or more, section navigation is vertical; use Up/Down Arrow. Below 800 px, tabs scroll horizontally; use Left/Right Arrow. Home/End selects the first/last section in either layout.

Switching sections keeps drafts. **Save general settings** saves changed general fields and explicit model/thinking selections. Untouched preferences saved by another Settings tab remain unchanged. A persistent footer identifies general changes, unsaved MCP edits, and unimported skill reviews separately. Save is disabled when there are no general changes or explicit model/thinking apply intent. Pending credential, approval, MCP, or Skills operations block general Save, Back, and Cancel.

General Save asks before discarding pending MCP or Skills drafts; it does not save them. Back, Escape, and **Cancel** also protect drafts. Browser reload and close use Chrome's unsaved-change warning. Resource actions, credential changes, and **Clear remembered approvals** take effect separately; Cancel does not undo them.

Model shows credential missing/configured status and **Account** or **API key**, not a live model-request test. Thinking choices depend on the selected model. A model without a supported stored level shows disabled **Not applicable** and retains the saved preference. Unsupported explicit choices require correction; unrelated saves do not rewrite the preference.

Tools uses native confirmation radio cards and groups tools under **Read**, **Interact**, **Navigate**, **Bookmarks**, and **WebMCP**, with visible descriptions and optional technical names. Approval rules remain unchanged. Appearance includes a static conversation sample; font changes preview immediately without an Agent, session data, network request, permission request, or storage write. Confirmed discard restores the saved appearance.

## Remote MCP

Open **Settings → MCP** to add a public HTTPS Streamable HTTP endpoint and an optional bearer token. Select **Save disconnected** to save edits with the server disabled. Then select **Test and enable** to approve the exact endpoint and test the connection. A successful test enables its tools for new runs and shows a plain-text preview. Server actions save separately from **Save general settings**; **Cancel** does not undo saved server changes.

The saved-server list shows each name, endpoint, and **Enabled**/**Disabled** state beside a selected-server editor. Enabled means available for new runs, not a live connection. Configure up to 8 servers; select **New server** explicitly to add another. A run supports up to 32 tools across all enabled servers.

MCP tools also work without a readable page. Every call requires fresh confirmation in every confirmation mode. Arguments go to the configured server; tool metadata and results can go to the selected model provider and saved session. Cookies, redirects, OAuth, stdio, local bridges, resources, and non-text result blocks are not supported. Closing the panel or changing server settings cancels local work; interrupted calls are never replayed automatically. Cancellation cannot undo server-side effects.

Use **Disable** to stop a server, or **Remove server and token** to confirm deletion of its configuration and token. See [remote MCP support and limits](docs/mcp.md). Remote MCP is separate from page-provided WebMCP.

## Browser skills

Open **Settings → Skills**. The installed list shows names, descriptions, and enabled state before import/review. Choose a UTF-8 file named exactly `SKILL.md`, or enter `owner/repo` or an HTTPS `github.com` repository-root URL. Select **Find GitHub skills** and approve `https://api.github.com/*`, then select one candidate path and choose **Review selected GitHub skill**. Discovery includes root `SKILL.md` and `skills/**/SKILL.md`, including dot-directories. It does not install plugins or search their nested skill containers.

Review the complete original source, parsed fields, and compatibility warnings as plain text. GitHub reviews also show the repository, full path, commit SHA, and a source link. Only name, description, and body are saved; source identity and optional frontmatter fields are review-only. Replacement requires an explicitly selected installed target. Imports and replacements start disabled. Enable a reviewed skill, then ask for it by name in chat. These Settings actions send no model request; a submitted run shares enabled metadata, and the model can request the body with `skills_load({id})`.

Skills provide untrusted, user-authorized task guidance. They cannot grant permissions or bypass browser confirmations. This is partial Agent Skills text support, not full skill execution: scripts, supporting files, local tools, and local directory discovery are unavailable. GitHub reads use its public API without cookies or credentials; installed records have no update tracking, and runtime loading makes no GitHub request. Changes apply to the next run. Disabling or deleting blocks future loads, but previous content remains in saved conversations; deleting sessions does not delete skills. See [format, network limits, and recovery](docs/skills.md).

## Browser safety

The agent can read visible text and selection, discover visible controls and scroll containers, scroll the viewport or a container, inspect element details, select native options, capture the visible viewport, click or type using discovered element references or CSS selectors, navigate, and use page WebMCP tools when available. `browser_read_page` accepts optional `selector` (first rendered HTML match, such as `main` or `article`) and `offset` (UTF-16 text index, starting at 0). Without a selector it reads the page body. A long read returns `nextOffset` when truncated; pass it back with the same selector to continue. Invalid, missing, or non-rendered selectors fail rather than falling back to the full page. This reads rendered DOM text, including text outside the viewport, not raw HTML, form field contents, editable drafts, or iframe/Shadow DOM contents. Full-page and scoped reads exclude form controls and editable subtrees. A scope inside an editable ancestor is denied, even if the selected child is marked non-editable. A document in editing mode is also denied. To use WebMCP, enable `chrome://flags/#enable-webmcp-testing`, relaunch Chrome, and reload the page; the page must provide WebMCP tools. See [WebMCP status](docs/webmcp.md) for details.

`browser_list_elements` returns up to 50 controls and vertical scroll containers from the current top-frame viewport, with bounded names, types, supported actions, and a snapshot ID. Optional exact `role`/`type` filters, a case-sensitive literal `name` substring, and a matching-result `offset` (0–2,000) refine discovery. `hasMore`/`nextOffset` describe pagination separately from `scanTruncated`; each result page replaces the previous snapshot. The agent passes that snapshot ID and a short reference such as `e1` to click/type tools instead of guessing a selector. References expire after five minutes, another discovery, a successful scroll or option selection, an actual checked-state activation, navigation, tab/focus changes, or worker restart. Rediscover after every scroll, including at a boundary. Removed/replaced controls or changed action metadata require fresh discovery; failed mutations are never automatically replayed. Discovery inspects at most 2,000 DOM elements, reports truncation, excludes password/file targets and field values, and does not enumerate controls inside iframes or Shadow DOM. Controls with zero-opacity CSS filters or computed filter strings exceeding 4,096 UTF-16 units on themselves or filtering ancestors are excluded. For slotted light-DOM controls, filter checks follow exposed assigned slots and shadow hosts, ignoring filters on boxless (`display: contents`) ancestors. Checks include an active modal, popover, or fullscreen root but stop before its outside filtering ancestors; reference mutations recheck these limits. Closed-root slot assignments are not exposed by the standard DOM API.

`browser_scroll` moves up/down by a page, half-page, or 1–10,000 pixels without action confirmation. `browser_get_element_details` returns bounded names, roles, state, geometry, and scrollability without field values. `browser_select_option` uses a discovered native single-select reference and an exact value or label; every change requires fresh confirmation because page handlers can submit or navigate. `browser_get_select_options` reads only native option labels, indices, disabled flags, and label-truncation flags, never raw values or selected-state data; it returns at most 50 entries without invalidating references and rejects catalogs above 2,000 options. This label-only catalog is a narrow exception to the form-content exclusion; hidden options and hidden groups remain excluded. Option pagination uses native indices, not returned-entry counts. `browser_set_checked` supports native checkboxes and radio activation (`true` only). Each actual change requires fresh confirmation in all modes and invalidates references; a no-op sends no events and needs no confirmation. If handlers remove the target or navigate, the final state can be unverified: inspect current state and never replay automatically.

`browser_find_text` accepts a literal case-sensitive query (at most 256 Unicode code points), optional selector, and match-ordinal offset. It returns bounded snippets, source UTF-16 offsets, and optional geometry, never mutation references. It does not scroll. Search collapses whitespace within each Text node, does not match across nodes, and scans at most 2,000 nodes/100,000 source UTF-16 units, including excluded text. Source offsets are not stable after DOM changes. New string inputs use JSON Schema code-point counts; source offsets and bounded snippets use UTF-16 units. Search conservatively excludes masked, rounded-overflow-clipped, rotated, skewed, flipped, and 3D-transformed text; it does not interpret arbitrary visual effects. `browser_wait_for` accepts either a selector state or literal text in an optional selector scope, never both. It defaults to 5,000 ms, caps at 10,000 ms, and polls every 250 ms. Waits remain in the current document; context changes/cancellation fail closed and `TIMEOUT` is distinct from access denial. Neither read renews or replaces references. No code or regular expressions are accepted. See [browser interaction schemas and agent examples](docs/browser-interactions.md). Native key presses and hover are not exposed by the current DOM-only bridge.

- Password and file inputs are denied.
- Form submissions and downloads always prompt; cross-origin links/navigation and WebMCP calls require either fresh confirmation or a matching approval in the selected confirmation mode. No cached approval replays a failed mutation.
- A request created before navigation or a visible-tab change is rejected as stale. Chat and approved bookmark reads do not require a supported page; a no-page turn cannot use page tools even after a tab switch.
- Chrome internal pages, Chrome Web Store pages, local files, and PDF viewers cannot be read or operated by page tools. A site whose URL looks like HTTP(S) but denies script injection also becomes unavailable until navigation/reload. General file/PDF import is not supported; the separate, user-selected `SKILL.md` import does not change that page-tool boundary. Enabling Chrome's file-URL access does not change it.
- Visible text and selected text are capped at 50 KB; screenshots are capped at 3 MB.
- The element picker accepts up to five chips and 16 KB of combined context. It includes bounded visible text, accessibility metadata, an allowlist of attributes, viewport geometry, and a best-effort CSS selector; it excludes field values, hidden text, full HTML, credential-bearing URLs, iframe contents, and shadow-owned controls. Selecting over an iframe captures only its top-frame wrapper. Selectors are descriptive hints, not durable mutation authorization.
- Picker mode uses a layout-neutral top-layer shield inside the active top-frame light-DOM modal, or under `html` otherwise. It blocks target activation and keeps keyboard focus in the top frame. `Esc`, a repeated button click, selection, target navigation, tab/window focus change, timeout, or closing the Side Panel cancels the mode. Unrelated background-tab navigation does not cancel startup.
  - A later focus transfer into an iframe, a new modal/popover, fullscreen change, or loss of shield protection stops selection with a local retry/reload error. Normal `Esc`, toggle, and navigation cancellation stay quiet. Cleanup restores prior page focus only if the shield still owns focus.
  - A page-level capture listener installed before the picker may still observe an intercepted event; this is not browser-internal input isolation.
- Screenshot access is optional. Its first confirmation requests Chrome's broad `<all_urls>` capability, but the runtime accepts only the active visible HTTP(S) tab and captures only its viewport.
- Live-page drawing keeps freehand points and two-endpoint shapes only in memory and adds no permission or storage schema. Escape/toggle, page/context changes, scroll/viewport/zoom changes, expiry, disconnect/restart, access revocation, or protection changes discard the surface. Sent PNGs follow normal provider and session retention; drawing does not authorize browser actions.
- Screenshot annotation runs locally, downscales oversized-but-valid captures to a bounded canvas, and limits strokes, points, and output bytes. Attach creates a new normal composer image; only **Send** transmits it. The original result is unchanged, and both images can consume session storage.
- Chrome can treat `<all_urls>` as satisfying narrower host requests. Pi Browser Agent separately records exact origins approved by explicit Send, login, site-access, catalog-load, GitHub-fetch, or cross-origin confirmation actions and requires that approval for ordinary access.
- A message accepts up to four pasted PNG, JPEG, WebP, or GIF images using at most 3 MB in total.
- Page text, selections, selected-element context, screenshot metadata, bookmark data, and WebMCP results are labeled as untrusted model input.
- Bookmark access is optional and absent by default. Each search or recent-bookmark read requires approval. Balanced and Convenient can reuse approval for identical requests. Each read returns at most 50 items and 50 KB. The returned titles and URLs go to the selected model provider as part of the conversation.
- Chrome's bookmark permission covers reads and writes, but Pi Browser Agent exposes only search and recent-read operations; the production artifact audit rejects bookmark mutation calls.
- Credentials stay in trusted extension storage and are never sent to the service worker, content injection, page context, transcript, or diagnostic export.

## Sessions and settings

After you send a message, the Side Panel displays Markdown headings, lists, tables, and links in both your message and Pi's answer. Both support these formats:

1. **Mermaid:** Use a fenced `mermaid` block. Diagrams appear after you send your message or Pi finishes the reply.
2. **LaTeX:** Use `$...$` or `\(...\)` for inline math, and `$$...$$` or `\[...\]` for display math.
3. **Code:** Label fenced code blocks with a language such as `ts`, `python`, or `bash` for syntax highlighting.

If a diagram cannot render or a language is not recognized, the source stays visible. If the Markdown sanitizer cannot return content, the message appears as plain text. All rendering runs locally without extra permissions. Raw HTML and Markdown images are not rendered; only explicit HTTP(S) links are clickable.

Select **Copy code** in the top-right corner of a code block to copy its contents. Only Pi's answers have a **Copy all** action at the bottom. Box-drawing visual examples omit the local copy action. Copy labels temporarily change to **Copying…**, **Copied**, or **Copy failed**, with matching icons, tooltips, and screen-reader status updates. Browser selections, attached element data, tool data, and thinking remain plain text.

Each Pi turn groups its activity and final answer in one response card. Production builds replace internal tool names and result payloads with quiet, human-readable activity labels; development builds retain expandable tool diagnostics. Thinking remains expandable, while errors and image results open by default. Manual expansion/collapse and keyboard focus survive streaming updates. The transcript follows new output only while you are near the bottom; when you read older content, one floating button returns to the latest message. Reopening a session restores default disclosure states; it does not change saved messages.

The interface supports 18 languages, with English as the default and fallback. Choose **Settings → Appearance → Language** to select a language or **Follow browser**, then save. Language changes have no preview and wait until active work finishes. Portuguese and Brazilian Portuguese are separate choices; Simplified Chinese and RTL layouts are not supported. Dictation keeps the browser language, and interface selection does not set model response language. See [language selection, catalogs, and limits](docs/i18n.md).

During a run, **Send** becomes **Add instruction**, and a separate clock control queues the prompt for later. The shorter keyboard hint keeps Enter focused on the primary action.

### Slash commands

Type `/` at the start of the composer to show commands. Use Arrow keys to select, then Tab or Enter to insert the command. Pointer selection also inserts it. Select **Send**, or press Enter again, to execute. Escape closes the command list before it stops a running response. Shift+Enter still inserts a line break.

| Command         | Action                                                        |
| --------------- | ------------------------------------------------------------- |
| `/new`          | Start a new session.                                          |
| `/resume`       | Open the saved-session picker.                                |
| `/tree`         | Navigate and create branches in this conversation.            |
| `/name [title]` | Rename this session; omit the title to open the name dialog.  |
| `/settings`     | Open Settings for this session.                               |
| `/login`        | Open credential setup. Enter credentials only in its dialogs. |
| `/logout`       | Remove the selected model provider's credential.              |

Commands run locally, without a model request or current-site access. They require an idle conversation with no attached images or selected elements. They cannot be queued. Unknown commands, unsupported arguments, and multiline command input show a local error and retain the draft. Canceled dialogs also retain it. Only `/name` accepts an argument.

To send literal slash-prefixed text to the model, start with `//`; Pi removes the first slash and applies normal prompt permissions. Paths such as `/tmp/file` and slashes elsewhere in a message remain ordinary prompts. These commands do not load terminal extensions, skills, or templates. Other terminal commands, including `/compact`, are not supported.

**Conversation branches:** `/tree` opens a local tree without contacting a provider or reading the page. Select a user message to restore its text and images for editing; select a completed response or tool-result boundary to continue after it. **Start of conversation** returns to an empty path. Only an explicit **Send** starts a new response. Other branches remain saved and can be selected after restarting Chrome. Unsent edits are not saved until Send. Restored slash-prefixed prompts get an extra `/` escape so Send preserves model text instead of executing a local command. Use Arrow keys, Home/End, Enter, and Escape to navigate or cancel. Incomplete tool-call boundaries cannot be selected.

Only the active path goes to the model. Switching branches does not undo browser actions and never replays a tool. Saved element descriptions remain untrusted text, not live element references. The current model, instructions, and browser permissions still apply. Unsent drafts or attachments block branch changes instead of being overwritten.

Existing sessions keep their linear history until the first successful tree navigation. All branches and the active transcript projection share the existing 5 MB record limit, with at most 5,000 tree nodes. Large existing records can exceed that limit when tree metadata is added; navigation then fails without changing the saved record. Tree-enabled records do not automatically remove images or old branches to fit. Keep a copy of complete session records before downgrading: older builds can read the active transcript but do not preserve inactive branches when they save.

The Side Panel supports creating, resuming, renaming, and deleting sessions. Complete transcript boundaries, including confirmed bookmark tool results, are stored in versioned IndexedDB records. Storage keeps at most 50 sessions and limits each record to 5 MB. **Clear all session data** removes transcripts and embedded images. Close all other conversation Side Panels or extension tabs before clearing; an open conversation blocks the clear so it cannot restore deleted data.

Open **Account and settings** (the fixed avatar button in the top-right) and choose **Settings** to open settings in a full browser tab. The same structured menu contains credential, site-access, and conversation actions, with credential removal separated at the bottom. The settings page lets you choose a provider, model, supported thinking level, interface language, interface font, and a text size from 12 to 24 px using a slider. Save or close the page to return to the previous tab; the Side Panel conversation remains open. The selected model and thinking level are saved in each session, while the latest selections are used for new sessions. Explicitly changing either in Settings updates the opener's active session after any running response finishes. Settings persist across Side Panel and Chrome restarts.

Under **Instructions**, edit **AGENTS-style instructions** to add your guidance to the end of the next run's system prompt. The built-in instructions are not editable. If you customized the former **System prompt** field, its text appears before your existing guidance in **AGENTS-style instructions**. The extension does not discover instructions from the local filesystem.

All built-in browser tools are enabled by default, including tools added by updates. Use **Settings → Tools → Available tools** to disable individual tools. Saved choices apply to the next run. For a run that starts with page context, the system prompt summarizes selected built-in inspection tools before the Skills catalog if those tools are enabled. The separate tool declarations, confirmations, and Chrome permissions do not change. On upgrade from the older enabled-tool list, the original 14 tools keep their saved choices and later additions are enabled. If you previously disabled one of those later additions, disable it again and save.

## Development

Install `zizmor` on `PATH` before committing, for example with
`uv tool install zizmor`. After `npm ci`, the pre-commit hook migrates the Biome
configuration, formats and checks `src/`, and runs `zizmor --pedantic .`.

On a new machine, run `npx playwright install chromium` after `npm ci` and before you run E2E tests or `npm run ci`.

```sh
npm run dev:chrome
npm test
npm run test:e2e:smoke
npm run test:e2e
npm run ci
npm audit --omit=dev
```

Run `npm run build` before either E2E command. The focused smoke test launches a temporary copy of `dist/chrome`, serves a local fixture, and mocks the model response; the full E2E command runs all browser scenarios. Test setup never edits the production artifact.

`npm run build` runs the isolated browser bundle probe, production extension build, typecheck, and artifact security audit. `npm run pack` creates the Chrome zip without publishing anything.

## Release management

Create and commit a changeset for every releaseable change:

```sh
npm run changeset
```

Pushes to `main` create or update the **chore(release): version packages** pull request. Merging that pull request updates `package.json`, `package-lock.json`, `manifest.json`, and `CHANGELOG.md`, creates the matching `vX.Y.Z` GitHub release, and uploads `pi-browser-agent.zip`.

Set the repository Actions secret `PAT_TOKEN` to a fine-grained personal access token restricted to this repository, with **Contents: Read and write** and **Pull requests: Read and write** permissions. Changesets uses this token to create and update release pull requests so their CI can run without manual workflow approval. The archive check and upload steps keep the built-in `GITHUB_TOKEN`.

### Publish a release to the Chrome Web Store

The **Release** workflow on `main` automatically submits `pi-browser-agent.zip` from a stable GitHub release after it creates the release with the ZIP or adds the missing ZIP. Runs that only update a release pull request or find the ZIP already attached do not submit it.

1. In the repository's **Settings → Secrets and variables → Actions**, configure:
   - Variable `CWS_SERVICE_ACCOUNT`: the service account email, not a JSON key.
   - Variable `GCP_WIF_PROVIDER`: the full Workload Identity Provider resource name, in the form `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID`.
   - Variable `CWS_PUBLISHER_ID`: the Publisher ID from the Developer Dashboard's publisher settings.
   - Variable `CWS_EXTENSION_ID`: the Item ID from the extension's **Package** tab in the Developer Dashboard.
2. In Google Cloud, enable the Chrome Web Store API and the IAM Service Account Credentials API. Restrict the provider to this repository and `refs/heads/main`. If the provider also checks the workflow path or event, allow `.github/workflows/release.yml` on `main` for `push`. Grant that GitHub identity `roles/iam.workloadIdentityUser` on the service account. [Link the service account](https://developer.chrome.com/docs/webstore/service-accounts) to the publisher in the Chrome Web Store Developer Dashboard.
3. Complete the existing store item's listing and privacy details. See [the store checklist](CHROMEWEBSTORE.md).
4. Before you merge the release pull request, complete and record the [manual acceptance checks](docs/manual-acceptance.md#procedure) in stable Chrome with a production build from that pull request. The manifest version must be higher than the previous package version in the Developer Dashboard.

The workflow verifies that the ZIP contains a root Manifest V3 file that matches the release tag, uploads the ZIP, and submits it for review. The store publishes it after approval. If submission fails, check the Developer Dashboard before you re-run the failed job in the same **Release** run.

## Troubleshooting

- **Provider host access was declined or revoked:** send again and approve the selected endpoint, or reconfigure the provider if its endpoint changed.
- **OpenAI Codex host access was revoked:** select **Add credential** → **Sign in with an account** → **OpenAI Codex**, then approve both requested OpenAI origins.
- **A page tool is denied:** ask the agent to use an accessible HTTP(S) tab or open a website, then approve its confirmation. If access was previously declined, use **Account and site access → Allow current site**. Protected pages, local files, and PDF viewers cannot be controlled. Ordinary questions can still be sent without a page.
- **A screenshot is denied:** request it again, confirm Pi Browser Agent's explanation, and approve Chrome's optional all-sites prompt. If the grant was revoked, Chrome asks again; ordinary per-site access is not enough for `captureVisibleTab()`.
- **An annotation will not attach:** choose an image-capable model, add at least one stroke, and remove composer images if the four-image or 3 MB total limit is reached. Editing itself requests no permission and sends nothing until **Send**.
- **Page drawing will not send:** use an image-capable model, add a mark, and leave composer capacity for one image. If cleanup cannot be confirmed, reload the page before sending. If a captured preview remains after a later submission failure, retry that preview manually; do not capture again. See [failure and retry](docs/page-annotation.md#failure-and-retry).
- **The element picker will not start or loses protection:** make an HTTP(S) page visible and approve current-site access. If protection fails, select again or reload the page as the local error directs. Press `Esc` or select the active picker button to reset it; navigation and site-access revocation require a fresh selection.
- **A bookmark read is denied:** request it again and approve both Pi Browser Agent's operation confirmation and Chrome's optional permission prompt. Revoke bookmark access from Chrome's extension settings when it is no longer wanted.
- **Expired element reference:** ask for a new element list and review the intended action before trying again. A saved reference is not a current target, and the extension never falls back to another element.
- **Wait timeout:** the requested condition was not observed in the current document. Inspect the page before waiting again; a wait does not follow navigation.
- **Unverified checked state:** activation occurred, but removal or navigation prevented a final state check. Read current state and rediscover before another authorized action; do not replay the activation.
- **Stale context:** the visible tab changed or navigated after the tool request began. Return to the intended page and retry; Pi Browser Agent automatically tracks the visible supported tab.
- **Login pending:** finish the device flow before its 15-minute expiry. Cancel and restart if the code expires or is denied.
- **Refresh failed:** remove the affected credential, then configure that provider again. The extension does not silently fall back to another provider.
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
