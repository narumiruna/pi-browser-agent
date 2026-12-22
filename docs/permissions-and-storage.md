# Permissions and data storage

## Manifest permissions

| Permission     | Purpose                                                                                 |
| -------------- | --------------------------------------------------------------------------------------- |
| `activeTab`    | Temporary page access after the user invokes the extension.                             |
| `contextMenus` | Send the current selection to the Side Panel.                                           |
| `scripting`    | Run fixed bounded operation functions in the current page.                              |
| `sidePanel`    | Host the agent and user interface.                                                      |
| `storage`      | Store settings, credentials, installed skills, and undelivered context-menu selections. |
| `tabs`         | Identify the active tab and its URL when the user switches tabs or windows.             |

## Optional host permissions

Chrome host permission and Pi Browser Agent's approval are separate. Chrome can satisfy a narrower request from an existing all-sites grant without showing a new prompt. Ordinary access therefore requires app approval for the specific scheme and hostname as well. Chrome host patterns do not distinguish ports or paths. An independently granted Chrome permission for a specific host can carry over to the app's approval list.

New host grants require an explicit action. OpenAI Codex account login requests both OpenAI authentication hosts. Static API-key entry does not request model access. Radius needs access to `radius.pi.dev` for its catalog. **Send** requests access to the selected model endpoint and, when using page context, the current site. Use **Allow current site** to retry. Cross-origin navigation requires destination access.

The extension permits HTTP(S) connections for user-selected providers, not remote scripts. It has no required host grant. Chrome's temporary `activeTab` access can expire, after which `captureVisibleTab()` requires optional `<all_urls>` access. Chrome describes this as access to all sites. Request it only from screenshot confirmation. It does not grant app approval for sites or providers.

Screenshot tools capture only the active visible HTTP(S) viewport. The image goes to the selected model provider and the saved session. Editing a completed screenshot and attaching the result are local and require no additional Chrome access. Canceling the edit leaves the original unchanged and sends nothing. Only **Send** shares the edited copy.

## Page drawing permissions and memory

[Live-page drawing](page-annotation.md) requires current-site approval. Starting and editing do not capture the page or contact a provider. Only **Send** captures the visible page, with screenshot consent. The PNG includes the marks, a slight shield tint, and any sensitive visible content. Drawing settings, strokes, and live controls stay in memory and cannot be restored from the PNG.

If capture fails, the marks can remain editable only in the original, protected page context. If submission fails after attachment, retry with the retained image and text. Unconfirmed cleanup blocks **Send**. Clearing the drawing does not delete a sent image. See [manual acceptance](manual-acceptance.md#page-annotation-acceptance--2026-11-01).

## Region capture permissions and memory

[Region capture](region-capture.md) requires site approval and screenshot consent. Completing a selection can attach a crop automatically, without provider access or credential setup. Only a later **Send** shares it.

Chrome temporarily captures the full viewport in worker memory. The original is not attached, logged, saved in the transcript, or sent to a provider. The crop includes a slight shield tint but not the selection outline or panel controls. Releasing the source and crop does not guarantee secure erasure.

Selection state and unsent crops stay in memory. A retained crop can survive a tab change after cleanup, not a session change. If cleanup or attachment fails, use the same icon to retry without recapture. Unconfirmed cleanup blocks attachment and **Send**. See [region capture controls](security.md#region-capture-controls) for other disclosure risks.

## Optional API permissions

Chrome grants `bookmarks` as a single capability that includes writes. Pi Browser Agent uses it only to search bookmark titles and URLs or read recent bookmarks. A missing grant requires an explicit **Confirm** gesture. A remembered approval applies only to the same operation, query, and limit. See [bookmark controls](security.md#bookmark-controls).

Revoke bookmark and screenshot access separately in Chrome's extension settings. A protected operation must then fail or ask again, not request access in the background.

## Image generation permissions and storage

[Image generation](image-generation.md) uses the existing OpenAI Codex account. Each generation requires fresh confirmation for `https://chatgpt.com`. Revoking access cancels local work.

OpenAI receives the confirmed prompt and requested output size. The image and metadata become a tool result, available to the selected chat provider on continuation subject to image support. The saved image counts toward the session size limit. Restoring the session does not repeat generation.

## Remote MCP permissions and storage

Only **Test and enable** requests host access for a [remote MCP server](mcp.md). For tool use, approval covers the full HTTPS endpoint, including its port and path, and the approved configuration revision. Chrome host access alone is insufficient.

Trusted local storage keeps server settings and connection approvals separate from bearer tokens. Each token is bound to one server, revision, and endpoint. Remove a server to delete its configuration and token. Do this before downgrading if tokens must not remain in the profile.

Clearing conversations does not delete MCP settings. Removing a server does not erase declarations, arguments, or results from prior transcripts. Delete those sessions separately. Restoring a transcript does not restore a connection or replay a call.

## Skill permissions and storage

The local picker reads only a user-selected UTF-8 `SKILL.md`. It requires no host permission and grants no general filesystem or local-page access.

Only an explicit [GitHub fetch](skills.md#github-import) requests access to `https://api.github.com`. GitHub requests omit cookies and credentials and use no archive or raw-content host. Revocation stops pending and future reads without deleting installed skills or unrelated approvals.

Review and import do not contact a model. Imported and replaced skills start disabled. On submission, the selected provider receives enabled skill IDs, names, and descriptions. It can request a body from that run's enabled skills without another GitHub fetch. Settings changes apply to the next run.

Trusted local storage keeps the imported name, description, and body, including disabled content. Repository identity, path, commit, source link, original file, and optional frontmatter are for review only. Clearing conversations does not delete skills. Disabling, replacing, or deleting a skill does not erase bodies from saved transcripts. Delete affected sessions separately.

For recovery or downgrade cleanup, remove only `piBrowserAgentSkillsV1` from trusted extension storage. Do not clear credentials or unrelated settings. See [skill recovery](skills.md#storage-and-recovery).

## Microphone access

Microphone access is a Chrome content permission for the extension origin, not a manifest permission. Chrome suppresses microphone prompts in Side Panels. If access is missing, use **Allow microphone access** in the packaged extension tab. The temporary permission-check stream stops immediately.

Chrome's speech service may process the audio. Only the editable transcript goes to the selected model provider after **Send**. Revoke access in Chrome's microphone settings. Pi Browser Agent keeps no separate microphone approval.

## Storage

| Store | Data | Lifetime |
| --- | --- | --- |
| `chrome.storage.local` (trusted contexts) | Provider API keys or Codex OAuth credentials, skills, MCP settings and tokens, model and thinking level, interface preferences, instructions, confirmation mode, active session ID, site approvals, Convenient approval fingerprints | Across restarts until changed, removed, or cleared |
| `chrome.storage.session` | Undelivered context-menu selection for each window, Balanced approval fingerprints | Until delivery (selection), clearing, or Chrome restart |
| IndexedDB `pi-browser-agent-sessions` | Complete messages, tool results, model state, names, timestamps, optional domain labels, branches, and embedded images | Until retention removes them or the user deletes them |
| Memory | Live agent, partial streams, confirmations, login state, unsent images and selections, overlays, strokes, temporary region source, and skill reviews | Life of the relevant view, page, or worker at most |

**Strict** asks for each protected operation. **Balanced** (new installations) remembers matching operations and targets or arguments until Chrome restarts. **Convenient** remembers them across restarts. Clearing approvals in Settings or changing modes clears both sets. No mode replaces Chrome permission. Form submissions, downloads, Monaco pastes and protected clicks without a stable target always require fresh confirmation.

Remembered approvals store fingerprints, not raw WebMCP arguments, bookmark queries, or full URLs. This restriction is specific to the approval records, not conversation history.

### Session domain labels

For local search and grouping, a session can store one normalized HTTP(S) hostname, such as `docs.example.com`. A second distinct hostname replaces it with **Multiple domains**, not a list of sites. Subdomains are distinct. The label excludes the scheme, credentials, port, path, query, and fragment.

Pi uses an existing, validated tab context only after a successful page operation or an accepted submission with verified page content, such as a selected element or live-page annotation. Pi ignores tab displays, tab lists, URLs typed into the composer, failed operations, and unsent prompts when setting the label. This requires no additional permission, page read, or browsing-history access. The label is not sent to the model. The transcript can still contain URLs.

**No recorded domain** means the label is absent, not that the session used no pages. Pi does not infer labels from older transcripts. A fork can omit the label when the source has inactive branches. Older builds can drop the label on save.

### General settings updates

Custom legacy `systemPrompt` text precedes the other `agentInstructions`; the former built-in default is excluded. General settings do not change Chrome permissions.

### Interface language preference

Changing the [interface language](i18n.md) does not change dictation, model instructions, or saved conversations. Older compatible builds can drop the preference on save. Recovering English does not require clearing credentials, skills, MCP data, approvals, or conversations.

## Retention and recovery

Confirmed bookmark titles and URLs go to the selected provider and saved transcript. There is no separate bookmark cache. [Browser interaction](browser-interactions.md) results follow the same transcript policy. Element details exclude field values.

Only an explicit paste into the composer reads clipboard images. Unsent images remain in memory. A screenshot and its annotated copy are separate images and can both count toward the session limit.

The element picker requires site access. Unsent selections stay in memory and clear on tab-context or session changes. The selection can include the page URL, visible text, element identifiers, accessibility metadata, selected attributes, geometry, scroll position, and a best-effort selector. It excludes field values, hidden text, full HTML, URL credentials, iframe contents, and shadow trees. **Send** shares the selection with the model provider and saves it in the transcript as untrusted user context.

IndexedDB normally retains the newest 50 sessions. Live sessions and invalid tree records awaiting explicit deletion are protected from automatic removal. Each session has a 5 MiB limit (5,242,880 bytes of UTF-8 JSON). A running session reserves four bytes for the change from `running` to `interrupted`.

- Legacy linear sessions can lose embedded images and then the oldest turns to fit. The Side Panel reports the loss.
- With `/tree`, every branch, image, and copy of the active transcript counts toward the limit. Oversized saves fail rather than discard history. The previous saved record remains intact. Do not treat a malformed tree as a legacy session.
- Switching branches preserves inactive paths locally. Only the active path goes to the provider on a later explicit request. Before downgrading, back up complete IndexedDB records. Avoid writing tree-enabled sessions with an older build if you need inactive branches.

A fork counts as a separate session. Retention protects the source when the fork is created. Deleting a session removes its domain label, branches, and embedded images. It does not delete independent forks or provider-held data.

A session can have only one live owner. Close other conversation Side Panels and extension tabs before clearing all conversations. A refused clear leaves the original conversation intact.

If an older running session has no room for the status change, Pi first tries to omit the optional domain label. If the record still does not fit, Pi reports the limit and restores the session as interrupted in memory without rewriting the saved history.

After interruption, review the completed messages. Partial streams are not saved as complete messages, and mutations are not replayed automatically.
