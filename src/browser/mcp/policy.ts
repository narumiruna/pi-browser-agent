export const MCP_LIMITS = {
  servers: 8,
  endpoint: 2048,
  tools: 32,
  pages: 4,
  schemaBytes: 16 * 1024,
  schemaDepth: 8,
  declarationBytes: 64 * 1024,
  requestBytes: 16 * 1024,
  responseBytes: 256 * 1024,
  resultBytes: 48 * 1024,
  timeoutMs: 15_000,
  cleanupTimeoutMs: 2000,
  tokenMinLength: 16,
} as const

/** Messages contain fixed local text only. Never construct this error from server data. */
export class McpConfigurationError extends Error {}

export function byteLength(value: unknown): number {
  return new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value))
    .byteLength
}

export function mcpEndpoint(value: string): string {
  if (value.length > MCP_LIMITS.endpoint)
    throw new McpConfigurationError("MCP endpoint is too long")
  const endpoint = normalizeEndpoint(value)
  if (endpoint.length > MCP_LIMITS.endpoint)
    throw new McpConfigurationError("MCP endpoint is too long")
  return endpoint
}

export function isStoredMcpEndpoint(value: string, disconnected: boolean): boolean {
  // Older saves could percent-encode one UTF-16 unit as three escaped UTF-8 bytes.
  // Keep those disconnected records editable and removable, never usable for a connection.
  const limit = disconnected ? MCP_LIMITS.endpoint * 9 : MCP_LIMITS.endpoint
  return typeof value === "string" && value.length <= limit && normalizeEndpoint(value) === value
}

function normalizeEndpoint(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new McpConfigurationError("Enter a public HTTPS MCP endpoint")
  }
  const host = url.hostname
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href.includes("#") ||
    url.href.includes("?") ||
    host.length > 253 ||
    !host.includes(".") ||
    !/^[a-z0-9.-]+$/.test(host) ||
    host.split(".").some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    /^[\d.]+$/.test(host) ||
    /(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid|example|onion)$/.test(host) ||
    /(?:^|\.)(?:localhost|localdomain|home\.arpa)$/.test(host)
  ) {
    throw new McpConfigurationError(
      "Use a public HTTPS hostname without credentials, query, or fragment",
    )
  }
  return url.href
}

export const MCP_FAILURE =
  "MCP request failed or was interrupted. Remote execution may be unknown. Review the server before making a new call; no call was retried."
