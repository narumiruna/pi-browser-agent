# Capture a region

Select **Capture region**, drag a rectangle, and release the pointer to attach the crop. Review the image in the composer, then select **Send** separately.

Region capture limits the attached image, not all agent context. Text, selected-element data, prior history, and separately approved page reads can include content outside the crop. See [verification and external limits](manual-acceptance.md#region-capture-acceptance--2026-11-01).

## Select and attach

1. Wait for an idle conversation and open an accessible HTTP(S) page in the active tab of the focused Chrome window. Finish drawing, element selection, dictation, commands, or session navigation first.
2. Select **Capture region**. Approve access to the current site if requested.
3. Drag a rectangle at least 8 CSS pixels wide and high. Release to capture.
   - For keyboard selection, use the arrow keys to move and Shift+Arrow to resize from the top-left corner. The step is 10 CSS pixels, or 1 with Alt. The first arrow key starts a rectangle at the top left and applies that movement or resize.
   - Press and release Enter to confirm. Do not edit the rectangle while holding Enter. The capture icon also activates on Enter release.
4. Use an image-capable model and leave room for one more image. If Chrome needs screenshot access, **Confirm** requests the optional `<all_urls>` permission.
5. After the selection surface is removed, review or remove the image in the composer. To replace it, remove it before capturing again. A new selection does not replace earlier images.
6. Select **Send** when ready. Selection, capture, and attachment are local. They do not contact a provider or start credential setup.

The page stays live, so content can move during selection and capture. The selection surface blocks target activation and user scrolling. An earlier page capture listener can still observe events. This is not browser-internal input isolation. Visible iframe pixels can appear without access to the iframe DOM.

Reset pinch zoom before starting. A pinch-zoomed or panned visual viewport prevents region capture, not ordinary chat. Normal browser zoom, native device-pixel ratios, and CSS zoom are supported. Scrollbar gutters and fractional viewport dimensions alone do not prevent capture.

## What Chrome captures

Chrome temporarily captures the full viewport in worker memory. Only the crop reaches the panel. Edges round inward so the crop contains no extra pixels outside the selection. It retains the input shield's slight 1% black tint, not the selection outline or Side Panel controls.

If cropping fails, the full image is never used as a fallback. The original viewport PNG is not attached, logged, stored in a session, or sent to the provider by this workflow. Releasing the temporary image does not guarantee secure memory erasure.

## Cancel and recover

During selection or capture, select the active capture icon or press Escape to cancel. Live selection and pending capture expire after five minutes. They also stop on navigation, reload, a tab or window change, scrolling, viewport or zoom changes, loss of access or input protection, panel disconnect, or worker restart.

- **Model or image limit:** Correct the problem, then draw again or change the keyboard rectangle and confirm it.
- **Capture or crop failed:** The rectangle remains editable only if the original page and input protection are still intact. Press and release Enter again or draw another rectangle to retry. Each completed selection allows only one capture attempt.
- **Retry region cleanup:** Attachment and **Send** stay blocked until removal is confirmed. A URL change alone is not proof of removal. Restore site access or reload as directed, then select the same icon to attach the retained crop without recapturing. Escape discards the crop but cannot bypass cleanup.
- **Retry region attachment:** Select the same icon to retry with the retained crop, or press Escape to discard it. After cleanup, the static crop can survive a tab change. Replacing the session or closing the panel discards it.
- **Submission failed:** If the image and text remain in the composer, retry **Send** manually. Do not capture again. Never automatically replay a failed browser action or remote MCP call.

## Limits and data

Even a small crop can fail if the full viewport exceeds the [capture limits](../src/browser/runtime/region-capture.ts). The source limit applies to the encoded data URL. The separate composer limit applies to the combined binary size of all attached images. Oversized images are rejected, not resized or converted.

Unsent crops stay in memory. History restores only sent images, not live selections. Delete the session to remove its local copy of a sent crop. This does not remove provider-held data. See [permissions and storage](permissions-and-storage.md), [security](security.md#region-capture-controls), and [privacy](../PRIVACY.md).
