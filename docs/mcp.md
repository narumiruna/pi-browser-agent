# Remote MCP

## Setup and use

Use remote MCP for tools on a configured server. For tools supplied by a web page, see [WebMCP](webmcp.md).

1. In **Settings → MCP**, enter the server's public HTTPS Streamable HTTP endpoint. Do not put credentials in the URL. The endpoint must fit within 2,048 UTF-16 units both as entered and after URL encoding.
2. If the server requires a bearer token, use a dedicated token with the minimum permissions needed. The server receives the token and can misuse it or encode it in a response. Replace or remove older tokens that fall below the [minimum length](../src/browser/mcp/policy.ts).
3. Select **Save disconnected**, then check the exact endpoint before selecting **Test and enable**. Chrome host permissions do not distinguish ports or endpoint paths. An all-sites screenshot grant is not consent to connect.
4. Before confirming each call, review the endpoint, tool name, and complete arguments.

## Server compatibility

A public hostname can resolve to a private address. Servers must validate extension origins and protect against DNS rebinding. Some servers reject extension-origin requests even with Chrome permission.

Servers must finish each response within the [operation deadline and byte limit](../src/browser/mcp/policy.ts). They must expire sessions that the client cannot terminate. See the [protocol and tool checks](../src/browser/mcp/client.ts) and [supported JSON Schema subset](../src/browser/mcp/schema.ts).

## Failure and recovery

If URL encoding makes the endpoint too long, Pi rejects the save without changing any servers or tokens. For an oversized disconnected endpoint saved by an older version, enter a shorter endpoint and save again, or remove the server. You cannot test or enable it until you correct it. Changing the endpoint clears its saved token.

Cancellation cannot undo remote side effects. Review server state before requesting another call. Disable an unavailable server to continue ordinary chat without it.

Remove servers individually before downgrading to a build without MCP controls. Uninstalling the extension removes extension storage. Deleting local records cannot delete data already held by a remote server or model provider.

## Compatibility evidence

The first implementation passed the complete suite on Chrome 153. The default Chromium 156 run exposed an older WebMCP argument-format failure, also reproduced on base commit `6e6c22f`.

See the [PR review ledger](reviews/pr-98-review.md) for validation of the fix on both browser versions and checks of the remote MCP boundaries. Stable-Chrome Side Panel layout, native permission dialogs, and external production MCP services were not manually tested.

Protocol references used for implementation:

- [Official Streamable HTTP specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [Official lifecycle specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)
- [Official TypeScript SDK transport](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/src/client/streamableHttp.ts)
