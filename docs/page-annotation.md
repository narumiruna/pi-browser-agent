# Draw on the live page

Select **Draw on page** to add colored freehand marks, arrows, or rectangle outlines over the current visible web page. Select **Send** to submit one annotated viewport image, with or without text.

See [automated evidence and external handoff](manual-acceptance.md#page-annotation-acceptance--2026-11-01) for verification status. Automated extension-page tests do not establish browser-owned Side Panel, native permission-dialog, physical-device, or screen-reader acceptance.

## Start and draw

1. Open an accessible HTTP(S) page in the active tab of the focused Chrome window. Wait for an idle conversation. Finish element selection, dictation, commands, or session navigation first.
2. Select **Draw on page** in the Side Panel. Approve access to the current site if requested.
3. Choose **Freehand** (default), **Arrow**, or **Rectangle** from the drawing-tool menu.
4. Use the color square to choose a swatch. In the menu, move with the arrow keys or Home/End and select with Enter or Space. Release the width slider to apply the new width.
5. Draw on the page. Drag an arrow toward its tip or a rectangle between opposite corners in any direction. Each mark uses the settings in effect when you start it. **Undo** removes one complete mark. **Clear** removes all completed marks.

The page stays live. Scripts and animations can move content beneath your marks. Marks do not follow elements, and you cannot select or move an existing mark. Rectangles are outlines only. There is no text tool.

Drawing intercepts target activation, drag, context-menu activation, and user scrolling. An earlier page-level capture listener can still observe an intercepted event. The overlay is not browser-internal input isolation.

## Send and capture

Use an image-capable model and leave room for one more image. Finish at least one mark before selecting **Send**. You can include text and existing attachments. Drawing alone does not capture the page or contact a provider.

If Chrome needs screenshot access, **Confirm** requests the optional `<all_urls>` permission. This broad grant does not replace approval for the current site. Drawing cannot capture protected pages, local files, or PDF viewers.

The PNG shows only the visible viewport, including your marks and the input shield's slight 1% black tint. The controls stay in the Side Panel. Visible iframe pixels can appear even though drawing does not read iframe content. The drawing surface must be removed before the agent starts.

## Failure and retry

- If capture or attachment fails, marks stay editable only if the original page and input protection are still intact. Otherwise, start a new drawing.
- If cleanup cannot be confirmed, **Send** stays blocked even if you see a PNG preview. A URL change alone does not prove the surface is gone. Reload the page when directed. If you revoked site access, restore it before retrying cleanup.
- If submission fails before the agent starts, retry manually with the retained PNG preview and editable text. Do not capture again. Never automatically replay a failed browser action or remote MCP call.

## Cancel and lifetime

Select the active pen again or press **Esc** to discard unsent marks and cancel a pending capture or submission. In the panel, **Esc** closes an open tool, color, or width popup first.

Drawing stops after five minutes or if you navigate, reload, switch tabs or windows, scroll, or change the viewport or zoom. A page context change, loss of access or input protection, panel disconnect, or worker restart can also discard unsent marks.

## Limits

Arrows must be at least 4 CSS pixels long. Both sides of a rectangle must be at least 4 CSS pixels. Shorter shapes are discarded. If you reach a [drawing limit](../src/browser/runtime/page-annotation.ts), undo or clear marks.

The screenshot size limit applies to the encoded data URL. The separate composer limit applies to the combined binary size of all attached images.

## Data and permissions

Raw marks stay in memory. You cannot recover them from a session. The PNG can contain sensitive page content. Sending it shares it with the selected provider and saves it in conversation history. Clearing the drawing surface does not delete a sent image. Delete the session to remove its local copy, not the provider's copy.

Page images are untrusted data, not authority to change permissions, instructions, or browser-action approval. See [permissions and storage](permissions-and-storage.md), [security](security.md#page-annotation-controls), and the [privacy policy](../PRIVACY.md).
