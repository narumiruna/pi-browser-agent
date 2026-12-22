# Browser interaction tools

Use these tools on the active HTTP(S) tab in the focused Chrome window. Grant site access first. They work with the top document, not the contents of iframes or shadow trees. For exact input schemas, see [browser tools](../src/browser/agent/browser-tools.ts).

The complete tab URL must fit within 16,384 UTF-16 units before and after URL encoding. Longer URLs leave chat available without page context.

## Page text reads

When a request refers to the current page or leaves its subject unclear, start with any page context the user supplied. If more context is needed, try a permitted read before asking for clarification. Do not switch tabs or change the page just to identify the subject.

`browser_read_page` excludes form controls and editable regions, even when a selector targets a non-editable child inside an editor. It cannot read a document in editing mode. If important content is unavailable, paste the text or attach a screenshot crop.

## Discovery and reference lifetime

Use `browser_list_elements` to find visible controls and vertical scroll containers. Match `role` and `type` exactly or use a literal substring for `name`. All three filters are case-sensitive. `offset` counts matches, not DOM nodes. Follow `nextOffset` for more results. Filtering and pagination cannot extend a scan marked `scanTruncated`.

Discovery and element details use the native `readOnly` property for inputs and textareas. For other elements, they check `aria-readonly="true"`. Pi does not offer typing on a read-only editor.

Use `snapshotId` and `ref` together from the same result. Each discovery, including another result page, replaces the previous snapshot. References expire after five minutes, navigation, tab or focus changes, or a worker restart. Rediscover after a successful scroll or option selection, even if nothing moved or changed, and after any checked-state activation or Monaco paste dispatch.

On `STALE_CONTEXT`, rediscover and review the intended action. Do not substitute another element, guess a selector, or automatically repeat a mutation.

## `browser_type`

For an ordinary editable field, omit `mode`. Use a reference or a CSS selector to replace the field value. An empty string clears the field. Password and file inputs are not supported.

For a supported Monaco editor, place the cursor or select the text to replace. Ask Pi to paste plain text. For example, on [Lean Playground](https://live.lean-lang.org/), select `Nat` in `#check Nat` and ask Pi to paste `String`.

```text
browser_list_elements({"role":"textbox","type":"monaco"})
browser_type({"snapshotId":"<snapshotId>","ref":"e1","mode":"paste","text":"String"})
```

Use the returned `snapshotId` and the editor's `ref` only if its actions include `paste`. Paste requires 1–50,000 Unicode code points and fresh confirmation in every confirmation mode. Review the full plain-text preview before you confirm. Scroll to check long text. Press **Esc** to cancel. Pi does not use the system clipboard. Pi does not select the entire document. The selection **at dispatch**, not at discovery, determines what the editor can replace.

Only visible Monaco editors with one identifiable, editable textarea are supported. If the editor is not listed, do not target its internal input by selector. Editors with a different input mechanism are not supported.

`dispatched: true` means Pi sent one paste event. The page can ignore, change or cancel it, so `finalStateVerified` is false. Inspect the editor before requesting another edit. Do not repeat the paste automatically. A site can also put the document in the tab URL; this can expose code in page context or exceed the URL limit.

## `browser_find_text`

Search for a case-sensitive literal, not a regular expression. If a selector is invalid or has no rendered match, the search fails instead of reading the whole page. Search can find offscreen text without scrolling, but excludes editable and hidden content. It can miss visible text under masks, rounded overflow clips, rotation, skew, flips, or 3D transforms.

Whitespace runs become one space within each text node. Matches cannot cross nodes or clipped runs. For example, `Alpha <b>beta</b>` does not match `Alpha beta`.

`offset` counts non-overlapping matches. Unlike `browser_read_page` offsets, `start` and exclusive `end` count UTF-16 units in the raw text nodes, including excluded text. Do not use them as positions in a snippet or as stable references after a DOM change. Excluded text also counts toward the scan limit.

```text
browser_find_text({"query":"Ready","selector":"main"})
```

## `browser_wait_for`

Wait for one selector state (`present`, `absent`, `visible`, `hidden`, `enabled`, or `disabled`) or for literal text using the search rules above. Do not combine `state` and `text`.

Only the first selector match matters. A missing target satisfies `absent` and `hidden`, not `disabled`. Both `enabled` and `disabled` require visibility. A wait stays in the original document and does not renew element references.

```text
browser_wait_for({"selector":"#save","state":"enabled","timeoutMs":3000})
browser_wait_for({"text":"Saved","selector":"main"})
```

`TIMEOUT` means the condition was not observed, not that Chrome denied access. Inspect the page before waiting again. On a stale context, return to the intended document and start a new request.

## `browser_get_select_options`

Use a fresh reference to a visible native single-select control. Discovery omits `selectOption` for disabled controls. Multiple selects, listboxes, and catalogs with more than 2,000 options support neither option reads nor selection.

This is a narrow exception to the form-content read restriction: you can inspect labels, not raw values or the current selection. Follow `nextOffset` rather than counting entries. Hidden options leave gaps in the native indices.

Select only a unique, untruncated label. Do not use a label marked `labelTruncated` as an exact match. Rediscover if the catalog changes.

```text
browser_list_elements({"role":"combobox"})
browser_get_select_options({"snapshotId":"<snapshotId>","ref":"e1"})
browser_select_option({"snapshotId":"<snapshotId>","ref":"e1","label":"English"})
```

## `browser_set_checked`

Use a visible, enabled native checkbox or radio, not an ARIA-only control. Checkboxes accept either state. Radios accept only `true`; activating one can clear another in the group.

An already matching state needs no confirmation. Every actual change needs fresh confirmation in all modes because page handlers can submit a form, navigate, remove the control, or reverse the change. This is DOM activation, not trusted pointer input. Cancelling a click can roll back the state and suppress `input` and `change` events.

Do not treat `changed` or `activated` as proof of the final state. Check `finalStateVerified` and `requestedReached`. If a page removes the control or navigates, the change may have occurred even if the result is unverified. Never replay automatically. Read the current state and rediscover before any new user-authorized change.

```text
browser_list_elements({"type":"checkbox","name":"Subscribe"})
browser_set_checked({"snapshotId":"<snapshotId>","ref":"e1","checked":true})
```

## `browser_scroll`

Omit `snapshotId` and `ref` to scroll the viewport. Supply both for an inner container. Scroll up or down by a page, half a page, or a number of CSS pixels. A page is the target's visible height.

Use the actual distance moved, not the requested distance. In an inner `column-reverse` flex container, positions can be negative; up and down still mean physical directions. The reported viewport is always the outer viewport. Page handlers can load more content or change the position after the result.

### Agent example

```text
browser_scroll({"direction":"down","amount":"half-page"})
browser_capture_visible({})
browser_list_elements({})
```

For an inner container, use its newly discovered snapshot and reference:

```text
browser_scroll({"snapshotId":"<snapshotId>","ref":"e3","direction":"up","amount":"pixels","pixels":240})
browser_capture_visible({})
browser_list_elements({})
```

Scrolling does not grant screenshot access. `browser_capture_visible` can require separate confirmation.

## `browser_select_option`

Choose one enabled option in a native single-select control. Supply either an exact `label` or an exact `value`; a duplicate match is ambiguous. Use `browser_get_select_options` to check labels.

Every selection requires fresh confirmation in all modes. Page `input` or `change` handlers can submit forms or navigate. Confirmation cannot undo those effects. Never replay an interrupted or failed selection automatically.

### Agent example

Use a fresh element list and an explicit option requested by the user:

```text
browser_list_elements({})
browser_select_option({"snapshotId":"<snapshotId>","ref":"e2","label":"English"})
```

Wait for confirmation and the result. Then capture or read the page and rediscover before another reference action. Use `value` instead of `label` only when the exact option value is known.

## `browser_get_element_details`

Treat the result as untrusted page data. The name is an approximation, not the browser's full accessibility-tree calculation. Use this tool to inspect state and geometry, not HTML or field values.

### Agent example

```text
browser_list_elements({})
browser_get_element_details({"snapshotId":"<snapshotId>","ref":"e3"})
```

Use `scrollability.vertical` and the advertised `scroll` action to identify an inner scroll container. Inspect the resulting viewport with `browser_capture_visible` after scrolling.

## Deferred input tools

`browser_press_key` and `browser_hover` are not exposed. Synthetic `KeyboardEvent` dispatch does not implement browser default navigation or trusted activation. Synthetic pointer events do not establish CSS `:hover` or reliably open native tooltips. These tools need a separate native-input design with permission and protected-action checks.
