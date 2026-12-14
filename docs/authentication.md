# Authentication

## Provider setup

1. Select **Add credential** in the top-right menu or in **Settings → Model**. For a configured provider, select **Update credential** in Settings.
2. Choose **Sign in with an account** or **Sign in with an API key**.
3. Choose a provider and follow the prompts.

Completing setup replaces that provider's saved credential. Cancel the prompt to keep the previous one. Choose your model separately.

- For an OpenAI API key, choose **OpenAI**. For a ChatGPT Plus/Pro account, choose **OpenAI Codex**.
- For Cloudflare, have your account ID ready. Cloudflare AI Gateway also requires a gateway ID.
- Azure OpenAI requires a base URL. The API version and model-to-deployment map are optional.
- Allow access to `radius.pi.dev` to load the Radius model catalog.
- Use an API key for Google Vertex AI. The browser cannot use file-based Application Default Credentials or service account files.

The extension avoids `pi-ai` login flows that require Node.js callback servers or cryptography modules. Amazon Bedrock is unavailable because its adapter requires the Node.js AWS SDK.

## Settings status and model choices

A configured credential does not guarantee a successful model request. Credentials save separately from general settings. **Cancel** in Settings does not undo a credential change.

If a model change requires a different thinking level, choose a supported level before saving. If the control says **Not applicable**, you can save the model change without losing your previous thinking preference.

## OpenAI Codex device flow

1. Choose **Sign in with an account → OpenAI Codex**.
2. Allow access to `auth.openai.com` and `chatgpt.com`.
3. Open the verification page and enter the displayed code. To stop login, select **Cancel** or press Escape.

## Request authorization and refresh

Entering a static API key does not grant access to the model host. Review the permission request when you send a prompt. Keep API keys out of permission patterns, status text, runtime and model messages, and diagnostics.

If an account refresh fails, select **Refresh credential** in the top-right menu to retry, or sign in again.

## Image generation authentication

For [image generation](image-generation.md), sign in to **OpenAI Codex** in the extension, even if you use another chat provider. An OpenAI API key or a Codex CLI login is not sufficient. A saved login does not guarantee image access.

## Remote MCP authentication

In **Settings → MCP**, use a public HTTPS endpoint and an optional bearer token, not a model provider credential. After saving edits, check the endpoint, including its port and path, before you select **Test and enable**.

Leave the token field blank to keep the saved token at the same endpoint. Saving a different endpoint clears the old token. To delete the token without changing the endpoint, select **Remove existing token** and save. Disabling the server or revoking Chrome access does not delete the token. See [remote MCP](mcp.md) for limits and recovery.

## Credential removal and revocation

Select **Remove credential** in the top-right menu for the active provider. This stops active model work. Remove credentials and MCP servers individually, and clear conversation history separately.

Revoke page and provider access in Chrome's extension settings. Revoking host access is not a substitute for removing an API key.
