# Chrome Web Store Listing — Pi Browser Agent

Last updated: 2026-12-22

Status: draft. This file does not establish store readiness or a prior store submission.

## Store listing

- Extension name: Pi Browser Agent.
- Short description: A Chrome-native AI assistant for the page you are viewing.
- Category: Productivity (proposed; publisher approval required).
- Single purpose: Help users ask questions about the page they are viewing and complete approved browser tasks.
- Primary language: English, with 18 bundled interface languages.

### Detailed description draft

Ask questions about the page you are viewing and complete browser tasks with an AI provider you select.

Read page text, point to an element, attach images, capture a visible region, or draw on a page before sending it. Review protected browser actions before they run. Optional bookmark access lets the assistant find matching or recent bookmarks. You can also add AGENTS-style instructions after the built-in instructions, configure remote tools, or import reviewed text skills.

In supported code editors, ask Pi to paste text at the cursor or replace your selection. Review the full text before you confirm each paste. Check the result in the editor. This action does not read or change your clipboard.

Open the Side Panel, choose a provider and model, add a credential, and send a prompt. View Mermaid diagrams, inline and multiline LaTeX equations, and highlighted code in your sent messages and the assistant's answers.

Choose Session actions next to the session title to start, rename, or delete a session. Select Manage sessions to search by title or domain and preview the last exchange before switching sessions. Resume a session, make an independent copy, or explore its branches. Sessions remain in your Chrome profile until removed. Close other Side Panels before clearing all session data.

Prompts, approved page content, images, and tool results can be sent to your selected provider. Optional remote tools receive confirmed arguments. Page-text reads exclude form controls and editable drafts; separately approved screenshots can still contain sensitive visible pixels. Escape rejects an open action confirmation and cancels device login. Cancellation cannot undo an operation already sent.

Support: https://github.com/narumiruna/pi-browser-agent/issues

## Graphics and assets

| Asset | Dimensions | Status | File |
| --- | --- | --- | --- |
| Store icon | 128 × 128 PNG | File and dimensions verified | `icons/icon-128.png` |
| Screenshot 1 | 1280 × 800 PNG | File and dimensions verified; publisher must review current UI accuracy | `store-assets/pi-browser-agent-screenshot-1.png` |
| Additional screenshots | Not supplied | Optional | None |
| Small promotional tile | Not supplied | Optional | None |
| Marquee promotional tile | Not supplied | Optional | None |

Before submission, check that Screenshot 1 shows the new Session actions button. Consider a screenshot that shows a diagram, an equation, and highlighted code in a sent message. Show the shared sidebar with **Sessions** above the fixed **Settings** heading. For the Sessions screenshot, open **Manage sessions** and use sample sessions and hostnames. For the Model screenshot, open **Settings** and keep the same window size and font. If a screenshot shows a paste confirmation, update it to show the full text preview with sample code. Make sure screenshots show no credentials or private content.

## Permissions justification

The production manifest has no required host permission.

| Permission or pattern | Declaration | User-facing purpose |
| --- | --- | --- |
| `activeTab` | Required API permission | Temporarily access the page after the user invokes the extension. |
| `contextMenus` | Required API permission | Send selected page text to the Side Panel from the context menu. |
| `scripting` | Required API permission | Read bounded page information and perform fixed approved actions on the current page. |
| `sidePanel` | Required API permission | Display the assistant beside the current page. |
| `storage` | Required API permission | Keep settings, credentials, reviewed skills, and pending selected text in the Chrome profile. |
| `tabs` | Required API permission | Identify the active page and follow tab or window changes without reading background page content. |
| `bookmarks` | Optional API permission | Search matching bookmarks or read a bounded recent list after approval. No bookmark editing tool is exposed. |
| `https://auth.openai.com/*` | Optional host permission | Complete and refresh an explicitly selected OpenAI Codex account login. |
| `https://chatgpt.com/*` | Optional host permission | Use the selected Codex account and separately confirmed image generation. |
| `http://*/*` | Optional host permission | Support user-selected HTTP pages and provider endpoints after exact-site approval. |
| `https://*/*` | Optional host permission | Support user-selected HTTPS pages, providers, public remote tools, and explicit GitHub skill reads after approval. |
| `<all_urls>` | Optional host permission | Meet Chrome's visible-tab screenshot requirement after temporary access expires. Requested only from screenshot confirmation; runtime checks still limit capture to the active visible supported page. |

## Privacy and data use

The extension handles user data and can transmit it off-device. It has no developer-operated backend, advertising, or analytics. The publisher must confirm the final dashboard disclosures against `PRIVACY.md` before submission.

| Data type | Handling and transmission | Purpose |
| --- | --- | --- |
| Authentication information | Provider credentials remain in trusted local storage and authenticate only to the associated provider. Remote-tool tokens authenticate only to their configured endpoint. | User-selected authentication. |
| Personal communications and website content | Prompts, responses, approved page reads, images, bookmark results, and tool results can reach the selected provider and local session history. | Answer questions and complete requested tasks. |
| Browsing information | Current-page URLs, bounded current-window tab metadata, and optional bookmark results can be shared for a requested task. A session can keep one hostname or a multiple-domain label locally from a successful page operation or submitted, verified page content. There is no continuous history collection. | Identify and use the intended page or bookmark. Find and group saved sessions. |
| User activity | Confirmed browser actions and tool arguments can reach the current site or configured remote server. | Complete approved tasks. |
| Identifying, health, financial, or location information | May occur in user-supplied prompts, approved website content, screenshots, or tool results. No separate background collection is implemented. | Only the task for which that content is shared. |

Data-use statements from `PRIVACY.md`: data is not sold, used for advertising or creditworthiness, or used for purposes unrelated to the extension. The publisher must complete the store certification.

Full-page and scoped text reads exclude form controls and editable subtrees. Selecting a non-editable child does not bypass an editable ancestor.

Session previews stay local. Deleting a session removes its domain label, branches, and images, but not independent copies. Another open session blocks clearing all session data. Deleting local data cannot retract provider-held data.

## Privacy policy

Repository policy: `PRIVACY.md`.

Proposed public URL: https://github.com/narumiruna/pi-browser-agent/blob/main/PRIVACY.md

Public availability and suitability for the store form have not been verified in this work. The publisher must verify the live URL before submission.

## Distribution and developer information

- Visibility and regions: publisher decision required.
- Publisher name and public contact email: publisher input required.
- Support URL: https://github.com/narumiruna/pi-browser-agent/issues
- Homepage: https://github.com/narumiruna/pi-browser-agent

## Store submission

Complete the listing and privacy details in the Developer Dashboard before you merge the release pull request. The API cannot create a store item. For an existing item, the [Release workflow](README.md#publish-a-release-to-the-chrome-web-store) submits the package for review automatically. Check the Developer Dashboard for review and publication status.

## Version history

| Version | Date | Changes | Status |
| --- | --- | --- | --- |
| Next release | 2026-12-22 | Review the full text before you confirm a paste into a supported code editor. Use the Session actions menu to open the Sessions tab and manage saved sessions. Render Mermaid diagrams, LaTeX equations, and highlighted code in sent messages and answers. Keep leading plus and minus signs in multiline equations. Keep one editable instructions field and append its text after the built-in instructions. Use a shared sidebar and wider layout for Sessions and Settings. | Draft; not submitted |
| 0.12.1 | 2026-11-13 | Fix confirmation dismissal, page-text privacy, context invalidation, cancellation, conversation clearing, selected-text delivery, and credential flows. | Store status not verified |

## Review notes

Rebuild with the repository's locked dependencies. Local production verification used Node.js 26.10.0, npm 11.19.1, and Extension.js 4.1.39.

The declared Chrome 116 minimum has an unresolved startup limitation recorded in `docs/manual-acceptance.md`. Newer Chromium tests do not establish minimum-version acceptance. Native permission prompts, physical devices, and real provider authentication remain owner acceptance checks. Do not weaken trusted-storage restrictions to bypass the limitation.

No store rejection or publication history was verified.
