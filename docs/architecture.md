# Architecture

Pi Browser Agent has two trusted roles in Chrome: extension pages manage the agent and its configuration, and the Manifest V3 service worker mediates access to page content and bookmarks. There is no local companion process.

```mermaid
flowchart TB
  subgraph Trusted extension pages
    Panel[Side Panel] --> Configuration[BrowserConfiguration]
    Panel <-->|Authorized session actions and results| Sessions[Sessions]
    FullPage[Full tab] --> Sessions
    FullPage --> Settings
    Settings --> Configuration
  end
  Configuration --> Auth[Provider authentication]
  Configuration <--> Credentials[Trusted credential storage]
  Settings -->|approved reads| GitHub[GitHub public REST API]
  Settings -->|reviewed import| Skills[Local skills]
  Skills -->|enabled snapshot| Panel
  Panel <--> Store[IndexedDB sessions]
  Store -->|Read only| Sessions
  Panel --> Models[Selected model provider]
  Panel -->|validated browser requests| Worker[Service worker]
  Worker -->|bounded reads| Bookmarks[Chrome bookmarks]
  Worker --> Injection[Fixed injected operations]
  Injection <--> Page[Active web tab in the focused window]
```

## Ownership

### Side Panel

The Side Panel owns the live conversation, including the model stream, confirmations, queued instructions and unsent attachments. Page access belongs to the turn. If a turn starts without page context, neither a manual tab change nor a queued instruction enables page tools. The agent can gain page context through an approved tab switch or website opening. Listing tab metadata does not read background pages.

Current-page guidance and tool summaries in the system prompt are separate from tool declarations. They cannot initiate a read or grant access. Slash commands invoke local actions before prompt submission. They never enter model messages or queues.

### Full-page navigation

`src/browser/sidepanel/full-page.ts` keeps the launch URL separate from the selected tab. It initializes Sessions and Settings on first use and keeps both mounted. A late load cannot change the selection. Neither view starts an agent. Changing tabs leaves the URL, including its query and fragment, intact.

- `?view=settings` opens Model. Only this entry uses the opening conversation's Settings context. Sessions can read local summaries and previews but does not connect to the action port.
- `?view=sessions` opens Sessions. Only this entry can request the existing port authorization. Model and thinking edits change defaults only. A general save or confirmed exit reloads the original URL, drops transient drafts and filters, and requires fresh port authorization.

Ordinary switches keep the session filters and all three Settings drafts. A hidden Settings form retains its unload guard, but its appearance preview and Escape handler do not apply to Sessions. Hidden Sessions dismisses previews and ignores stale reads. It refreshes the list on return.

### Settings interface

Settings uses `BrowserConfiguration` without creating an agent or claiming a session. Keep three selections distinct: the saved model and thinking level for new sessions, the active conversation's selection, and the Settings draft. An explicit change can also apply to the conversation that opened Settings, after any running response finishes. It does not switch other conversations. Adding a credential does not select a model, and configured status does not prove a live request will succeed.

General settings, MCP servers and skills have separate drafts and save actions. The footer reports their state without owning it. **Save general settings** does not commit server edits or skill reviews. **Cancel** cannot undo independent saves, credential changes or approval clearing.

### Interface localization

Translate the interface, not action identities, model or worker payloads, provider prompts or arbitrary diagnostics. Relabeling must preserve drafts, focus and transcript state. The worker needs only the context-menu titles, not the full interface catalogs or executable tool declarations. Chrome localizes manifest labels independently. See [locale rules and catalog boundaries](i18n.md).

### Sessions tab

The session picker switches between recent sessions. The separate **Session actions** menu uses the same Side Panel handlers as `/new` and `/name`. **Manage sessions** opens `?view=sessions` in a full tab. This view does not start an agent, discover providers, claim a session, change the active ID, or consume pending selections. It reads summaries from IndexedDB and loads the selected record for preview or tree inspection without migrating or saving it.

The preview uses the last user turn on the saved active path and the final assistant text after that turn. It never pairs an unanswered prompt with an earlier answer. Discard late reads when the target changes or the preview closes.

Only the Side Panel that opened the tab handles actions through a [dedicated extension port](security.md#session-management-controls). It coordinates access with the session lease and checks the saved revision before a change. A fork saves the active transcript, including images and paired tool calls and results, with the model settings under a new ID. It copies neither inactive branches nor pending work.

### Persistent session tree

A session lease protects one session's history from other panels. Claims and clearing must be coordinated so a panel cannot restore a deleted record or clear another panel's live session. Shutdown keeps the lease through a final save attempt even after the end listener runs. This can recover a failed save or record an interruption when closing races with an idle save. Never continue an interrupted run automatically.

Previewing a linear transcript must not migrate it. The first successful navigation saves all branches and the active transcript together. The IndexedDB commit, including retention cleanup, is the point at which the live path can change. Tree records must not silently discard history to fit the storage limit.

Navigation does not call the model, replay tools or restore browser access. Only the selected path supplies history to a later prompt. Before a downgrade, preserve complete records. Older builds can read the active transcript, but saving in an older build risks losing access to inactive branches.

### Message presentation

Rendered markup, disclosure state and clipboard feedback belong to the active view, not the transcript or model context. Keep browser selections, selected-element data, tool payloads and thinking separate from Markdown prose. Mermaid diagrams stay in a sandbox: the panel receives layout information, never generated SVG.

### Remote MCP clients

The Side Panel opens remote MCP connections for one run, independently of page access and browser-tool preferences. Saved history cannot reopen them. Bind credentials to the approved endpoint and configuration revision. Treat server metadata and results as untrusted data, never system instructions. Neither discovery nor a previous approval authorizes a call. See [remote MCP](mcp.md).

### Image generation

The Codex account for [image generation](image-generation.md) is independent of the chat provider. Each generation needs fresh approval for that account. Until authentication resolves, a refresh or replacement for the **same account** is valid. After resolution, a different access token invalidates the operation. Account changes, credential removal, access revocation or cancellation invalidate pending work, including late results.

### Skill import and loading

[GitHub import](skills.md#github-import) belongs to Settings, not the worker or agent. Review the selected file at an immutable revision. Its provenance stays in the review, not the installed skill. Imports and replacements start disabled. A skill is text, not a plugin or a grant of browser access.

A run uses a local snapshot of enabled skills. The catalog discloses metadata; loading a body adds it to model history without another GitHub request. See [skill storage and disclosure](skills.md).

### Service worker

A page label is not proof of access. The worker must validate requests at runtime, regardless of their TypeScript types. A page operation targets the active, readable HTTP(S) document in the focused window. Page classification and runtime messages share the same URL limit. If the full URL does not fit, the worker clears the tab context instead of truncating it. Invalidate the context synchronously on navigation, activation or focus changes. An asynchronous tab lookup can miss a switch away and back, even when the tab ID and URL match. A wait must not succeed in a replacement document.

Chrome permission, exact-origin app approval and action confirmation are separate checks. Chrome's temporary `activeTab` access does not follow tab switches, so screenshots require `<all_urls>`. This broad grant can suppress Chrome's prompt but does not authorize ordinary access to a new destination. Request missing permissions from the corresponding user gesture.

A remembered action approval skips only the app dialog, never permission, freshness or target checks. Bookmark reads are profile-scoped and require their own permission and approval, not a page context. Page and bookmark data remain untrusted after approval.

WebMCP differs from tools that first ask the worker whether confirmation is necessary. The panel resolves approval **before** dispatch. Moving that decision to the worker would change the order of dialogs and progress events.

### Injected operations

Inject only fixed operations, never arbitrary code, credentials or transcripts. The worker tracks snapshot freshness. The isolated world holds the actual DOM nodes and private comparison data, including form and control payloads. A reference must still identify the same action, not just an element that looks the same. Never fall back to a selector when a reference goes stale.

The Side Panel takes the Monaco paste preview from the pending `browser_type` request, not from the page. It clears the preview when the confirmation dialog closes.

For Monaco, the isolated registry binds the textarea to its editor root, overflow guard, rendered lines and available model identity. Discovery and details use the rendered surface for geometry. Only an explicit `page.type` paste with that reference can dispatch a plain-text paste event. Both the registry and worker expire the used snapshot on dispatch.

Distinguish a completed mutation that caused navigation from navigation the worker has yet to perform. The former must not be reported as rejected merely because its snapshot expired. The latter still requires a fresh target. An unverified final state is not permission to retry. Never replay mutations or remote MCP calls automatically. See [browser interaction contracts](browser-interactions.md).

Visibility checks are conservative. A hit on a container does not prove that its text or controls are exposed. Closed shadow roots hide slot assignments, and the checks do not evaluate arbitrary SVG effects or clipping shapes. Bounding filter parsing does not bound Chrome's style computation or serialization. Structured results need room for the untrusted-data wrapper inside the final tool-text budget.

## Data flow

### Element selection

The shortcut conveys intent, not permission. If access is missing, the picker button starts a fresh action on the current page, not a replay of the shortcut. Chrome's permission prompt can change focus and invalidate the previous context. Serialize cleanup with replacement so a late stop cannot remove a new picker.

The picker protects the top frame without changing page layout or dismissing page-owned dialogs. It can select an iframe wrapper, not its contents. Older Chrome versions can report unzoomed DOM rectangles, so the picker must account for CSS zoom when mapping them to the viewport.

Chrome can omit a fully transparent surface from compositor hit testing over an out-of-process iframe. Keep the shield painted with a 1% black tint and allow time for paint before reporting readiness. A selection can arrive during that wait. Deliver it before startup clears the client. This is not browser-level input isolation: an earlier page capture listener can still observe an event.

Selected elements remain local until submitted as untrusted user text. Their selectors and rectangles then describe past state, not authority to act on the page.

### Screenshots

A screenshot tool result goes to the model and transcript. Editing it locally creates a separate, unsent attachment without changing the original. [Live-page annotation](#live-page-annotation) and [region capture](#region-capture) instead use protected page surfaces controlled by the user, not model tools.

Surface notifications cannot authorize capture. The worker must verify the owner, visible document and frozen revision throughout capture. Once startup has been dispatched, a lost reply or a changed URL or epoch does not prove removal. Confirm cleanup on the original target before proceeding.

### Live-page annotation

Marks use viewport coordinates, not DOM anchors. The page can move beneath them. **Send** captures the live page, marks and shield tint as one composer image. Cleanup must finish before the prompt starts. If submission then fails before acceptance, retain the image and draft for manual retry without recapturing. See [live-page drawing](page-annotation.md) and [acceptance checks](manual-acceptance.md#page-annotation-acceptance--2026-11-01).

### Region capture

Completing a selection is distinct from granting screenshot access or sending a message. A held key must not trigger those later actions. Each completed selection permits only one native capture attempt, even if it fails.

Chrome captures the whole viewport. Only the crop leaves the worker, and the panel attaches it after confirmed cleanup. Retry cleanup or attachment with the retained crop, not a new capture. A later **Send** can still share history and separately approved context. The crop limits this attachment, not the agent's entire context. See [region capture](region-capture.md).

## Browser provider seam

Keep Node.js dependencies out of the browser provider catalog. Amazon Bedrock loads a Node-only AWS SDK module, and upstream OAuth flows can require Node.js callback servers or PKCE modules. The extension keeps compatible API-key paths and uses a browser device flow for OpenAI Codex.

The Side Panel and Settings manage authentication independently but share credential storage. Serialize credential writes and request-time refreshes across contexts so a concurrent write cannot overwrite a rotated token.
