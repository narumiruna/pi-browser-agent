# Image generation

Signing in to OpenAI Codex does not guarantee that your account can use `codex_imagegen` or that OpenAI accepts requests from a Chrome extension. Account quota and organization policy still apply.

## Use

1. Select **Add credential → Sign in with an account → OpenAI Codex — Account** and complete login.
2. Ask for an image. Include dimensions such as `512x512` if needed. Fewer pixels can reduce the file size but do not guarantee a result within the [image limits](../src/browser/imagegen/image.ts).
3. Before you confirm, check the full prompt, background, size, and endpoint. Make sure the prompt is safe to send to OpenAI and the image is safe to share with your selected chat provider.
4. To keep a copy, open the image result and use Chrome's image context menu to save it. Even valid images can exceed the [session storage limit](../src/browser/sessions/session-store.ts) together or when duplicated in a conversation tree.

A failed or cancelled request may still consume quota, and a new attempt can use more.

## Service compatibility

The [base protocol](../src/browser/imagegen/client.ts) follows `../pi-extensions/packages/pi-codex-imagegen/`. The internal Codex endpoint can change without an extension release. The [OpenAI image API reference](https://developers.openai.com/api/reference/resources/images/methods/generate/) describes the `WIDTHxHEIGHT` format, but the Codex endpoint can reject an explicit size. A request for transparency does not guarantee an alpha channel.

Chrome can apply EXIF orientation to JPEGs, so the displayed width and height can be reversed relative to the file header.

## Verification

Run these offline checks from the repository root. Run E2E only after a successful build:

```sh
npm test -- tests/unit/imagegen.test.ts tests/unit/imagegen-image.test.ts tests/integration/imagegen-runtime.test.ts
npm run check
npm run build
npm run test:e2e -- tests/e2e/imagegen.spec.ts
```

These checks make no real generation request. Live entitlement, acceptance of extension origins and explicit sizes, quota behavior, and transparent output remain unverified. The account owner must check them separately after login and explicit confirmation.
