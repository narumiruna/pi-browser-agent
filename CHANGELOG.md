# pi-browser-agent

## 0.15.0

### Minor Changes

- [#189](https://github.com/narumiruna/pi-browser-agent/pull/189) [`ccb19a8`](https://github.com/narumiruna/pi-browser-agent/commit/ccb19a822f7a3b6c44f081ec86379b8528a1c17b) Thanks [@narumiruna](https://github.com/narumiruna)! - Paste plain text at the cursor or replace selected text in supported Monaco editors, including Lean Playground. Each paste requires confirmation and leaves the system clipboard unchanged.

### Patch Changes

- [#191](https://github.com/narumiruna/pi-browser-agent/pull/191) [`057eebe`](https://github.com/narumiruna/pi-browser-agent/commit/057eebeda2e317198a856f4ed64b6129e4deefa2) Thanks [@narumiruna](https://github.com/narumiruna)! - Review the full text in the confirmation dialog before Pi pastes it into a Monaco editor.

## 0.14.1

### Patch Changes

- 502997c: Keep lines that start with a plus or minus sign inside multiline LaTeX equations instead of turning them into Markdown lists.

## 0.14.0

### Minor Changes

- f3833a9: Switch between Sessions and the six Settings sections without losing drafts or filters. Open Manage sessions from the Side Panel to resume, fork, or delete sessions.
- 848eb26: Add a Sessions tab to find saved conversations by title or domain, preview the last exchange, and resume, fork, inspect branches, or delete a session.
- 9f4db12: Render Markdown, syntax-highlighted code, LaTeX math, and Mermaid diagrams in sent user messages and restored conversations.

### Patch Changes

- cfe64dc: Keep saved MCP servers accessible when a URL expands during encoding, reserve space for session recovery, and treat overlong tab URLs as unavailable for page tools. Report read-only controls consistently and offer option selection only on supported controls.
- e036175: Group session actions beside the Side Panel title and use consistent session labels across the interface. Select **Session actions → Manage sessions** to open the Sessions tab.
- f3833a9: Match the width of Settings to Sessions so the form has more room on wide screens.

## 0.13.2

### Patch Changes

- e010e0c: Keep AGENTS-style instructions as the only editable part of the system prompt. Append them after the built-in instructions and Skills catalog, and preserve any custom text from the former System prompt field.
- 31377f5: Use the current page as the first source of context for page-related or ambiguous requests. Skip page reads when the request is self-contained.
- 3b80ee3: Give the model short summaries of enabled page inspection tools before the Skills catalog. Keep AGENTS-style instructions last and leave tool declarations and permissions unchanged.

## 0.13.1

### Patch Changes

- 32c7453: Update DOMPurify, Marked, and Mermaid, which sanitize and render assistant responses.

## 0.13.0

### Minor Changes

- 948574d: Render Mermaid diagrams, LaTeX math, and syntax-highlighted code in assistant answers. All rendering runs locally without extra permissions.

### Patch Changes

- 12e6100: Update the Pi runtime, HTML sanitizer, Markdown parser, and schema validation dependencies.

## 0.12.1

### Patch Changes

- 649f80e: Fix confirmation dismissal, editable-page text privacy (including non-editable scopes inside editable ancestors), stale browser contexts, and cancellation before navigation or WebMCP execution. Prevent deleted sessions from being restored by another open conversation, preserve concurrent context-menu selections, and correct manual OAuth refresh and device-login cancellation.

## 0.12.0

### Minor Changes

- 5dbce18: Add the codex_imagegen tool with existing Codex account login, fresh per-call confirmation, bounded browser image validation, and conversation image results. Generation uses one fixed-endpoint JSON request with cancellation and no automatic retry.
- 7a12a0c: Add an optional output size to `codex_imagegen`, with bounded pixel dimensions, size confirmation, and unchanged response byte limits and no-retry rules.

### Patch Changes

- 8c967e9: Bind image-generation confirmation to the original Codex account, permit same-account OAuth refresh, and accept EXIF-transposed JPEG dimensions. Correct the OAuth refresh and session-compaction disclosures.
- 3bf8744: Clarify image-generation cancellation: same-account credential changes can continue before authentication resolves, while later access-token changes cancel local work.
- 7975e27: Update Pi runtime packages, Markdown parsing, schema validation, and development dependencies. Align authentication tests and documentation with the SDK's OpenAI Codex label.

## 0.11.1

### Patch Changes

- 9c12895: Use the repository PAT_TOKEN secret for Changesets authentication so release pull request CI can run without manual workflow approval.

## 0.11.0

### Minor Changes

- 6e9c98d: Add Arrow and Rectangle tools to live-page drawing with one accessible tool menu, bounded previews, and whole-mark Undo. Preserve protected screenshot capture, freehand defaults, and manual draft recovery.
- 707815a: Add protected viewport-region selection and worker-local inward PNG cropping on the existing drawing and element-picker foundation. A trusted completed selection attaches one crop to the ordinary composer previews after confirmed cleanup. Only an explicit later Send shares it; Chrome's temporary full-viewport capture and other conversation context remain separate privacy limits.

### Patch Changes

- d4a947b: Replace the region coordinate panel and separate crop-preview dialog with trusted-selection auto-attachment to existing image previews. Keep one capture icon, keyboard selection, explicit same-icon cleanup/attachment retry, and separate Send. Validate completed revisions independently, prevent duplicate capture attempts, and require confirmation-key release before capture or consent.

## 0.10.0

### Minor Changes

- f26a87e: Add idle-only colored freehand drawing on the live page with a compact Side Panel tool strip and explicit Send of one annotated viewport image. Use color-only swatches, a vertical width popup with uninterrupted dragging, Undo, Clear, and the pen toggle to stop. Preserve editable marks after safe capture failures and keep the captured preview for manual retry after later submission failures. Keep raw strokes in memory and reuse existing screenshot permission, image limits, and session storage.

## 0.9.0

### Minor Changes

- 9e20eb2: Add 18 interface languages with English as the default and fallback, separate Portuguese variants, and an opt-in browser-language preference. Localize controls, action confirmations, and Chrome labels while preserving saved conversations and browser security checks. Layouts remain left-to-right.

### Patch Changes

- 130b663: Clarify Settings wording for MCP test-and-enable actions, explicit server saves, multiple-server limits, confirmation approval reuse, and model defaults.
- 0013e5a: Add reviewed public GitHub SKILL.md text import with explicit API host approval, bounded commit/tree/blob reads, and shared YAML validation for standard optional fields. Keep imports disabled, source metadata review-only, and existing local storage and runtime disclosure unchanged.
- 0c01873: Group Settings into accessible tabs with keyboard navigation and a horizontally scrolling tab bar on narrow windows. Keep unsaved edits across tabs and preserve the existing general, MCP, and Skills save behavior.
- ba2ba82: Protect unsaved Settings and MCP drafts, retain typed tokens after failed saves, and confirm server/token deletion. Clarify the general-save action, put primary controls before detailed help, and preview both font family and size.
- ad30a05: Rename the Browser settings tab to Tools to match its browser-tool and action-confirmation controls.
- 1b6b3bc: Improve the full-tab Settings layout, light/dark control colors, responsive keyboard navigation, and persistent save-scope feedback. Show configured credential status and model-supported thinking choices, separate MCP and Skills resource lists from editing and review, group browser tools, use native confirmation radio cards, and add a static font preview. Preserve independent save actions, draft protection, permissions, credential boundaries, and no-replay rules.
- 6b53a60: Preserve untouched general preferences when another Settings tab saves, and keep unimported skill reviews after deleting an installed skill.

## 0.8.1

### Patch Changes

- 7b6e574: Keep element-picker results and errors when they arrive after an inactive startup response.
- 2154b25: Update browser runtime dependencies and development tools. Resolve Biome findings without changing rendered-text behavior, and preserve changeset YAML headers during formatting.

## 0.8.0

### Minor Changes

- 409c6a6: Add bounded viewport and container scrolling, safe element details, and confirmed native option selection through discovered references. Invalidate element snapshots after scroll and selection, with permission, schema, and browser-layout tests.
- 1ab2115: Add filtered element discovery, bounded literal text search and condition waits, label-only native select option reads, and confirmed checkbox/radio state changes. Preserve active-tab access checks, reference lifetime, and no-replay behavior without new permissions or dependencies.
- 089d41e: Add reviewed, opt-in browser skills imported from text-only `SKILL.md` files. Keep enabled discovery metadata separate from model-requested bodies, enforce fixed parsing/storage/run limits, and preserve browser authorization boundaries. Provide explicit replacement, disablement, and deletion with saved-history retention disclosures.
- 830afb3: Add local Side Panel slash commands for sessions, settings, and credential setup, with keyboard and pointer completion. Commands run only while idle and do not send command text or attached context to the model.
- 3e82879: Add `/tree` for persistent conversation branches. Restore earlier user messages as editable drafts, switch between completed response paths without replaying tools, and retain inactive branches across restarts. Preserve legacy sessions and reject oversized tree writes without pruning branch history.

### Patch Changes

- d1f0973: Enable newly added browser tools by default after updates. Save explicit disabled-tool choices while keeping an enabled snapshot for older builds. Preserve original-tool opt-outs from legacy settings and enable later additions once; confirmations and Chrome permissions are unchanged.
- 42dddc3: Fix element-picker startup during unrelated tab navigation and selection over page modals and iframes. Protect the viewport shield from page CSS, preserve legacy Chrome zoom geometry and forced-colors support, report protection failures, and prevent stale startup cleanup from stopping a replacement picker. Iframe contents and shadow-owned controls remain unsupported; permissions and storage are unchanged.

## 0.7.0

### Minor Changes

- f8e0f3f: Add user-configured remote MCP tools over HTTPS Streamable HTTP, with separate bearer-token storage, bounded discovery and results, fresh confirmation for every call, and cancellation without automatic replay.

### Patch Changes

- e3d9092: Keep MCP discovery, confirmation, calls, and previews active when an unrelated permission is removed. Recheck endpoint access for origin removals. Cancel current connections if access is lost or cannot be checked.
- 912ef23: Reject stale MCP server removals before changing settings or tokens. Keep servers disabled during preview and allow preview access only for discovery and session cleanup. Enable tools only after preview succeeds with the same saved revision.
- bd91a7c: Preserve drafts on failed MCP discovery, show safe local validation errors, reject short tokens and stale settings edits, and terminate authorized idle server sessions. Restore native WebMCP calls on current Chromium without retrying execution.

## 0.6.0

### Minor Changes

- 066261c: Add Cmd+Shift+E on macOS and Ctrl+Shift+E on Windows/Linux to open Pi Browser Agent and toggle page-element selection. Keep site authorization explicit, cancel stale startup requests, and show the assigned shortcut in the picker tooltip.

### Patch Changes

- 4848afc: Update the pi SDK and adapt browser Azure configuration to the renamed provider. Migrate saved Azure credentials, model settings, and session selections so existing users retain authentication and can restore conversations after upgrading.
- dcfa381: Simplify browser injection failure handling, confirmation permission checks, and activity-only transcript rendering without changing authorization or visible behavior. Reuse the shared Codex response fixtures and expand regression coverage.

## 0.5.1

### Patch Changes

- 6aca1d6: Upgrade the Pi SDK to 1.0.0 and refresh development dependencies.

## 0.5.0

### Minor Changes

- b1cc8a6: Allow the browser agent to read a page section by CSS selector and continue long reads with an offset, while keeping tool output within the existing size limit.

### Patch Changes

- 4aec0a9: Upgrade the Pi SDK to 0.99.1 and refresh development dependencies. Keep authentication tests and UI documentation aligned with the SDK's OpenAI Codex (legacy) label.

## 0.4.1

### Patch Changes

- addf047: Keep selected page elements attachable when their optional metadata exceeds the context limit, and show an error instead of silently dropping rejected selections.

## 0.4.0

### Minor Changes

- f210f71: Replace manual page-context choices with agent-driven tab selection and confirmed website opening, while keeping context-free replies available.
- 190befc: Allow context-free chat on protected pages, add explicit web-tab choices, and keep page tools disabled for no-page turns.

## 0.3.0

### Minor Changes

- e54cb51: Add a Thinking level setting that persists across restarts and applies to the active conversation and new sessions.

## 0.2.1

### Patch Changes

- a99d5de: Redesign the Side Panel session picker with an aligned custom menu, softer selection states, clearer session hierarchy, and truncated titles with tooltips.
- 9790c25: Start page-element selection with a fresh tab context after Chrome's site-access prompt changes browser focus.
- 270fb7c: Reject selected-element context after the active page changes, and accept valid HTML tag names containing punctuation.
- 485ff2b: Stabilize active-page detection during Chrome window switches and stop retrying other browser tools after no HTTP(S) tab is available.
- 196f56f: Keep the primary composer action right-aligned when switching between Send and Add instruction.

## 0.2.0

### Minor Changes

- 269cec9: Add bounded visible-element discovery with snapshot-scoped click/type references, and safe Markdown answers with persistent streaming disclosures and clearly scoped, labeled copy controls. Simplify the Side Panel header and composer while preserving existing permissions, selector compatibility, and mutation confirmation requirements.
- 7f1a986: Group each Pi turn into one readable response card, replace internal tool names and production payloads with human-readable activity labels, and add distinct controls for steering or queueing instructions while a run is active.
- c60be66: Add a safe page-element picker with structured agent context and a local screenshot annotation editor that attaches bounded rendered images through the existing composer flow.

### Patch Changes

- c0a1de1: Add Changesets-based release management for the private package.
