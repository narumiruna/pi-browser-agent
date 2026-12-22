# Security model

## Trust boundaries

Trusted extension contexts include the Side Panel, Settings and Sessions tabs, and MV3 service worker. Web pages, injected page results, bookmark titles and URLs, model output, WebMCP definitions, WebMCP results, GitHub repository responses, and imported skill metadata and bodies are untrusted.

Keep provider API keys and OAuth values in trusted extension storage. Never include them in runtime messages, the service worker, injected functions, model messages, tool results, IndexedDB sessions, or logs. Redact credentials from diagnostics.

## Authentication

Provider setup requires an explicit user gesture. Keep credentials scoped to the selected provider, including during refresh and removal. Authentication failure must not silently switch providers or hosts.

## Current-tab controls

- Only target an accessible HTTP(S) page in the active tab of the focused Chrome window. A UI status label, a context-menu selection, or a file selected for skill import does not authorize page tools. Keep restricted pages, local files, and PDFs out of page reads, including PDF viewers without a `.pdf` URL. Do not send protected URLs or local paths to the model by default.
- Chat, authentication, and approved bookmark reads do not require a readable page. A manual tab change or queued instruction alone cannot give a no-page turn access to a page.
- Require both Chrome host permission and app approval for ordinary site access. A screenshot grant is not site approval. Capture only the visible viewport. See [permissions and data storage](permissions-and-storage.md) for Chrome's all-sites warning and the scope of each grant.
- Reject stale requests, including after a same-URL reload or a quick switch away and back. Recheck access, cancellation, and the visible target before acting. Use only fixed operations, never model-provided JavaScript. Deny password and file input targets.
- Require fresh confirmation for submit controls and downloads. For cross-origin links and navigation, tab switching or opening, bookmark reads, and WebMCP, accept only a confirmation or a matching [remembered approval](permissions-and-storage.md#storage). Cross-origin navigation also needs destination access. Approve the full destination URL before sending a search query to a new site.
- Dismissing a confirmation must reject the action. Cancellation cannot undo an operation already dispatched. Never automatically resume interrupted work or replay a failed or uncertain mutation.

### Element selection

Selection supplies context, not permission to act. Accept only a fresh result from the authorized top frame. The picker reads the top document's light DOM, not shadow trees or iframe contents. Selecting an iframe captures only its wrapper. Treat saved selectors and rectangles as untrusted hints.

The input shield must intercept activation without changing page layout or dismissing page-owned dialogs. Keep its 1% black tint: Chrome can omit a fully transparent surface from input routing over out-of-process iframes. Stop selection if the shield loses protection or focus moves into a child document. Do not include page data or raw exceptions in errors.

Isolated picker checks do not establish full-extension compatibility. See the [known minimum-version limitation](manual-acceptance.md#element-picker-reliability--2026-10-23).

### Discovery and actions

An element reference cannot replace site access, action confirmation, or a fresh target check. Check the original node, visibility, and action details again before acting, including after focus handlers run. A changed form, submitter, radio group, or option list can change the effect of an approved action. Keep private form payloads out of tool output and transcripts.

Require fresh confirmation before each Monaco paste. Display the complete proposed text as literal text, separate from the trusted warning. Do not read the editor contents to build the preview. Verify that the editor owns the same rendered input and visible code surface before and after focus. The page can handle the paste and run actions even if it cancels the event. Exclude the rendered editor content from element names and page-text reads. Sites that encode the document in a URL can still expose it through tab metadata.

Visibility checks are conservative. They do not expose closed shadow-root slot assignments or evaluate arbitrary SVG filters and clipping shapes. Limiting filter parsing does not bound the browser's style computation. Search offsets are not stable identities, and a condition wait must not follow navigation.

Scrolling and element details need site access but no separate action confirmation. Option catalogs may expose labels, not raw values or selected state. Require fresh confirmation in every mode for native option selection and each change made with `browser_set_checked`. Page handlers can react to scrolling, submit forms, navigate, remove a target, or reverse a change. An unverified final state does not mean nothing happened. Inspect the current state before a new user-authorized action. See [browser interaction tools](browser-interactions.md).

## Page annotation controls

[Live-page drawing](page-annotation.md) is a user action, not a model tool or mutation approval. Only the trusted top-level conversation view can request it, not Settings or the microphone page. A page notification is not permission to capture or send. Require site approval, screenshot consent, and explicit **Send**. Reject capture if the visible document, viewport, marks, or input protection change.

Keep the input shield active during capture. The marks and slight tint are visible in the image. Live content can move under a mark without detection. See the [capture and iframe acceptance evidence](manual-acceptance.md#page-annotation-acceptance--2026-11-01).

Block submission until removal of the drawing surface is confirmed. A changed URL or failed tab lookup is not proof of removal. Cleanup may remove the extension's surface from the original tab but must not read or capture a stale page.

## Region capture controls

[Region capture](region-capture.md) uses the same trusted conversation and input protection as page drawing. It is not a model tool or a permission grant. Only a trusted completed drag or Enter release can commit a selection. Notifications, synthetic events, and held keys cannot authorize capture or submission. Verify the live selection, site access, and screenshot consent. Allow one capture attempt per selection, even on failure.

Chrome captures the full viewport in worker memory. Keep the source out of responses, logs, messages, and sessions. Crop inward and never return the full image as a fallback. Releasing memory does not guarantee secure erasure.

Require confirmed cleanup before attachment or **Send**. Attaching a crop does not send it. A crop is not a general privacy boundary: text, selected elements, history, and separately approved page reads can disclose other content.

## Image generation controls

Require fresh confirmation for each [image generation](image-generation.md), including the complete prompt, background, size, and fixed ChatGPT endpoint. Both OpenAI authentication and image access must remain approved. Bind consent to the ChatGPT account, not just the presence of a Codex login. Until authentication resolves, refresh or replacement for the same account is permitted. After that, changing the access token cancels local work.

For image requests, use the access token and account ID only in authentication headers. Refresh can also send the refresh token to OpenAI authentication services. Do not send cookies, follow redirects, fetch returned URLs, expose raw upstream errors, or retry automatically. Reject late results after cancellation, credential removal, account change, access revocation, or shutdown. The server may still consume quota. A saved image grants no authority to generate another.

## Remote MCP controls

Restrict [remote MCP](mcp.md) to explicitly configured public HTTPS endpoints. Bind connection approval and any bearer token to the full endpoint, server, and configuration revision. Host permission alone is insufficient. Never send cookies or provider credentials, follow redirects, or pass the client or token to a web page or service worker. Reject known token echoes, including JSON-escaped ones.

Require fresh confirmation of the endpoint, tool, and complete arguments for every call, even if the server labels it read-only. Treat server metadata and results as untrusted data, not instructions or permission to enable tools. Do not execute schema code or regular expressions, fetch references, or follow linked resources.

Configuration changes, access revocation, or panel shutdown cancel local MCP work. A failed or cancelled call can still change remote state. Report uncertainty and never automatically replay a call, including after session expiry.

## Skill controls

Review the complete plain-text source before importing or replacing a [skill](skills.md). Static warnings cannot identify every unsupported dependency. Text import does not imply full Agent Skills or plugin compatibility. Scripts and supporting files are outside the import boundary. Neither `allowed-tools` nor `compatibility` grants access or execution.

For [GitHub import](skills.md#github-import), use only the approved GitHub API, without credentials, cookies, redirects, or response-supplied URLs. Do not retry rate-limited requests automatically, present a partial listing as complete, or let a late response replace a newer review. Import the reviewed snapshot, not a refetched copy. Installed skills have no persistent provenance or update tracking.

Imports and replacements start disabled. Enable only content safe to share with the selected provider. Imported metadata and loaded bodies can influence the model but cannot change system rules, tools, Chrome permissions, or confirmation requirements. A previous result cannot authorize a new load. See [skill disclosure and removal](permissions-and-storage.md#skill-permissions-and-storage).

## Bookmark controls

Chrome's optional bookmarks grant covers writes as well as reads. Pi Browser Agent permits only search and recent-item reads. Request missing access only from a fresh confirmation, never at install, startup, login, or ordinary prompt submission. A remembered approval cannot replace a revoked grant.

Bookmark titles and URLs go to the selected model provider and the saved session. In Balanced or Convenient mode, page content or model output can trigger another read with the same operation, query, and limit without another dialog. An approval is not a guarantee of one-time disclosure. This does not permit automatic replay of interrupted calls.

## Untrusted content and limits

Keep page content, selections, screenshots, tab metadata, bookmarks, and WebMCP results out of system instructions. Exclude form controls and editable subtrees from full-page and scoped text reads. A non-editable descendant must not bypass an editable ancestor. These exclusions do not remove saved content or hide pixels in a separately approved screenshot.

See [permissions and data storage](permissions-and-storage.md) for voice, image, and transcript disclosures.

## Session management controls

Treat saved titles, [domain labels](permissions-and-storage.md#session-domain-labels), and excerpts as untrusted text, not links or approvals. Render previews as plain text without network requests. Exclude tool payloads, thinking, images, selection markers, and structured element context.

Bind the action port to the extension ID, expected Sessions URL, top frame, window, and tab opened by the conversation. Validate messages in both directions. Limit messages to the action, request sequence, session IDs, expected revision, optional branch target and digest, and result status. Keep transcripts, domain labels, images, credentials, and arbitrary URLs off the port.

Reject duplicate requests, stale targets, and conflicts with another live owner. Recheck pending saves and unsent work before replacing a conversation. Verify the selected tree path, not just its timestamp. Require confirmation for deletion. On disconnect, allow local browsing only. Never retry an action automatically after a lost reply.

## Conversation branch controls

`/tree` is a local action, not a model tool. Navigating history must not request access, run tools, contact a provider, or silently replace drafts or attachments. Treat labels and historical results as data, not links, commands, live references, or approvals. Do not continue from incomplete tool calls.

Only the selected path enters a later explicit request. Other branches remain in local storage. Switching paths cannot undo browser or server actions. See [retention and downgrade risks](permissions-and-storage.md#retention-and-recovery).

## Transcript rendering

Treat user and assistant Markdown as untrusted, including partial streams and restored messages. Do not activate raw markup, scripts, forms, or embeds, or load remote resources automatically. Permit only user-activated, absolute HTTP(S) links without credentials. Keep browser selections, selected-element JSON, thinking, and tool text literal. Copy only on a user gesture.

Isolate Mermaid from extension APIs and the network. Show diagrams as inert images, without actions. Rendered HTML and UI state must not enter stored or model messages. Saved results cannot restore live element references.

## Build boundary

Keep production code browser-compatible and bundled locally. Exclude Node-only providers and OAuth callbacks, native processes, shell tools, filesystem discovery, loopback bridges, and remotely loaded code. Keep host permissions optional.

On 2026-09-21, `npm audit --omit=dev` and `npm audit` both reported zero vulnerabilities.

## Residual risks

- Provider APIs and catalogs can change independently of this extension, and an endpoint may decline extension-origin requests even after Chrome grants host access.
- The complete static model catalog and bundled MCP SDK increase the packaged Side Panel size.
- A configured MCP server receives its token and confirmed arguments and can retain or misuse them. A public name can resolve to a private address. Hostname checks cannot prevent DNS rebinding. Use dedicated, least-privilege tokens and validate origins on the server.
- Browser-profile credential storage is less protected than an OS keychain.
- Browser or panel termination can interrupt a stream. Only completed messages are recoverable.
- Confirmation describes an intended action. A page can change between inspection and execution, and a saved selector can match a different node.
- An earlier page-level capture listener can observe intercepted events even when the overlay blocks target activation. Extension overlays do not provide browser-level input isolation.
