import { hasApprovedHostPermission } from "../permissions.js"
import { restrictLocalStorageToTrustedContexts } from "../storage.js"
import { withExclusiveStorageWrite } from "../storage-lock.js"
import { isStoredMcpEndpoint, MCP_LIMITS, McpConfigurationError, mcpEndpoint } from "./policy.js"

export const MCP_SERVERS_KEY = "piBrowserAgentMcpServersV1"
export const MCP_TOKENS_KEY = "piBrowserAgentMcpTokensV1"
const LOCK = "pi-browser-agent-mcp-write"

export interface McpServer {
  id: string
  revision: string
  name: string
  endpoint: string
  enabled: boolean
  approved: boolean
  hasToken: boolean
}
interface TokenRecord {
  endpoint: string
  revision: string
  token: string
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/

function serversFrom(value: unknown): McpServer[] {
  try {
    const record = value as { version: number; servers: McpServer[] }
    if (record?.version !== 1 || !Array.isArray(record.servers)) return []
    if (record.servers.length > MCP_LIMITS.servers) return []
    const ids = new Set<string>()
    for (const server of record.servers) {
      if (
        !server ||
        !uuid.test(server.id) ||
        !uuid.test(server.revision) ||
        ids.has(server.id) ||
        typeof server.name !== "string" ||
        !server.name.trim() ||
        server.name.length > 80 ||
        typeof server.enabled !== "boolean" ||
        typeof server.approved !== "boolean" ||
        typeof server.hasToken !== "boolean" ||
        !isStoredMcpEndpoint(server.endpoint, !server.enabled && !server.approved)
      )
        return []
      ids.add(server.id)
    }
    return record.servers.map(({ id, revision, name, endpoint, enabled, approved, hasToken }) => ({
      id,
      revision,
      name,
      endpoint,
      enabled,
      approved,
      hasToken,
    }))
  } catch {
    return []
  }
}

function writableServers(value: unknown): McpServer[] {
  const servers = serversFrom(value)
  const record = value as { version?: unknown; servers?: unknown[] } | undefined
  if (
    value !== undefined &&
    (record?.version !== 1 ||
      !Array.isArray(record.servers) ||
      record.servers.length !== servers.length)
  ) {
    throw new McpConfigurationError("Saved MCP configuration is invalid; no records were changed")
  }
  return servers
}

function tokensFrom(value: unknown): Record<string, TokenRecord> {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== 1) return {}
  const tokens = (value as { tokens?: unknown }).tokens
  if (!tokens || typeof tokens !== "object" || Array.isArray(tokens)) return {}
  return Object.fromEntries(
    Object.entries(tokens).filter(([id, entry]) => {
      const item = entry as TokenRecord
      return (
        uuid.test(id) &&
        item &&
        typeof item.endpoint === "string" &&
        uuid.test(item.revision) &&
        typeof item.token === "string" &&
        validToken(item.token)
      )
    }),
  )
}

function writableTokens(value: unknown): Record<string, unknown> {
  if (value === undefined) return {}
  const record = value as { version?: unknown; tokens?: unknown } | null
  if (
    record?.version !== 1 ||
    !record.tokens ||
    typeof record.tokens !== "object" ||
    Array.isArray(record.tokens)
  ) {
    throw new McpConfigurationError("Saved MCP token storage is invalid; no records were changed")
  }
  return { ...record.tokens }
}

function validToken(token: string): boolean {
  return (
    token.length >= MCP_LIMITS.tokenMinLength &&
    token.length <= 4096 &&
    /^[A-Za-z0-9._~+/-]+=*$/.test(token)
  )
}

export async function listMcpServers(): Promise<McpServer[]> {
  return serversFrom((await chrome.storage.local.get(MCP_SERVERS_KEY))[MCP_SERVERS_KEY])
}

/** Empty token removes authentication. Tokens are never returned to the settings UI. */
export async function saveMcpServer(input: {
  id?: string
  revision?: string
  name: string
  endpoint: string
  token?: string
}): Promise<McpServer> {
  const endpoint = mcpEndpoint(input.endpoint)
  const name = input.name.trim()
  if (!name || name.length > 80)
    throw new McpConfigurationError("Enter an MCP server name of at most 80 characters")
  if (input.token && !validToken(input.token))
    throw new McpConfigurationError(
      "Enter an MCP bearer token of 16 to 4096 characters without spaces",
    )
  await restrictLocalStorageToTrustedContexts()
  return withExclusiveStorageWrite(LOCK, async () => {
    const stored = await chrome.storage.local.get([MCP_SERVERS_KEY, MCP_TOKENS_KEY])
    const servers = writableServers(stored[MCP_SERVERS_KEY])
    const previous = servers.find((server) => server.id === input.id)
    if (input.id && !previous) throw new McpConfigurationError("MCP server no longer exists")
    if (previous && previous.revision !== input.revision) {
      throw new McpConfigurationError(
        "MCP server changed. Reload Settings before saving this edit.",
      )
    }
    if (!previous && servers.length >= MCP_LIMITS.servers)
      throw new McpConfigurationError("MCP server limit reached")
    const server: McpServer = {
      id: previous?.id ?? crypto.randomUUID(),
      revision: crypto.randomUUID(),
      name,
      endpoint,
      enabled: false,
      approved: false,
      hasToken: false,
    }
    const tokens = writableTokens(stored[MCP_TOKENS_KEY])
    const previousToken = tokensFrom(stored[MCP_TOKENS_KEY])[server.id]
    if (
      input.token === undefined &&
      previous?.endpoint === endpoint &&
      (previous.hasToken !== Boolean(previousToken) ||
        (previousToken &&
          (previousToken.revision !== previous.revision || previousToken.endpoint !== endpoint)))
    ) {
      throw new McpConfigurationError("Replace or remove the invalid MCP token explicitly")
    }
    const token =
      input.token ?? (previous?.endpoint === endpoint ? previousToken?.token : undefined)
    server.hasToken = Boolean(token)
    delete tokens[server.id]
    if (token) tokens[server.id] = { endpoint, revision: server.revision, token }
    await chrome.storage.local.set({
      [MCP_SERVERS_KEY]: {
        version: 1,
        servers: [...servers.filter((s) => s.id !== server.id), server],
      },
      [MCP_TOKENS_KEY]: { version: 1, tokens },
    })
    return server
  })
}

export async function setMcpConnection(
  id: string,
  connect: boolean,
  revision?: string,
): Promise<McpServer> {
  return withExclusiveStorageWrite(LOCK, async () => {
    const stored = await chrome.storage.local.get([MCP_SERVERS_KEY, MCP_TOKENS_KEY])
    const servers = writableServers(stored[MCP_SERVERS_KEY])
    const server = servers.find((item) => item.id === id)
    if (!server) throw new McpConfigurationError("MCP server no longer exists")
    if ((connect || revision !== undefined) && revision !== server.revision)
      throw new McpConfigurationError("MCP server changed before connection approval")
    if (connect) {
      mcpEndpoint(server.endpoint)
      if (!(await hasApprovedHostPermission(server.endpoint))) {
        throw new McpConfigurationError("MCP host access is required")
      }
    }
    server.enabled = connect
    server.approved = connect
    const update: Record<string, unknown> = {}
    if (!connect) {
      // A fresh revision also cancels previews when an already-disabled server is disabled again.
      const previousRevision = server.revision
      server.revision = crypto.randomUUID()
      const tokens = writableTokens(stored[MCP_TOKENS_KEY])
      const token = tokensFrom(stored[MCP_TOKENS_KEY])[id]
      if (token?.revision === previousRevision && token.endpoint === server.endpoint) {
        tokens[id] = { ...token, revision: server.revision }
      }
      update[MCP_TOKENS_KEY] = { version: 1, tokens }
    }
    update[MCP_SERVERS_KEY] = { version: 1, servers }
    await chrome.storage.local.set(update)
    return server
  })
}

export async function removeMcpServer(id: string, revision: string): Promise<void> {
  await withExclusiveStorageWrite(LOCK, async () => {
    const stored = await chrome.storage.local.get([MCP_SERVERS_KEY, MCP_TOKENS_KEY])
    const servers = writableServers(stored[MCP_SERVERS_KEY])
    const server = servers.find((item) => item.id === id)
    if (!server) throw new McpConfigurationError("MCP server no longer exists")
    if (server.revision !== revision) {
      throw new McpConfigurationError("MCP server changed. Reload Settings before removing it.")
    }
    const tokens = writableTokens(stored[MCP_TOKENS_KEY])
    delete tokens[id]
    await chrome.storage.local.set({
      [MCP_SERVERS_KEY]: {
        version: 1,
        servers: servers.filter((s) => s.id !== id),
      },
      [MCP_TOKENS_KEY]: { version: 1, tokens },
    })
  })
}

/** Read only in a trusted MCP client, never in worker messages or model context. */
export async function mcpAccess(
  snapshot: McpServer,
  access: "run" | "preview" = "run",
): Promise<string | undefined> {
  const stored = await chrome.storage.local.get([MCP_SERVERS_KEY, MCP_TOKENS_KEY])
  const current = serversFrom(stored[MCP_SERVERS_KEY]).find((s) => s.id === snapshot.id)
  if (
    !current ||
    current.endpoint.length > MCP_LIMITS.endpoint ||
    (access === "preview"
      ? current.enabled || current.approved
      : !current.enabled || !current.approved) ||
    current.revision !== snapshot.revision ||
    current.endpoint !== snapshot.endpoint ||
    current.hasToken !== snapshot.hasToken ||
    !(await hasApprovedHostPermission(current.endpoint))
  ) {
    throw new McpConfigurationError("MCP connection changed or access was revoked")
  }
  const tokenStore = stored[MCP_TOKENS_KEY] as { version?: unknown; tokens?: unknown } | undefined
  if (
    tokenStore &&
    (tokenStore.version !== 1 ||
      !tokenStore.tokens ||
      typeof tokenStore.tokens !== "object" ||
      Array.isArray(tokenStore.tokens))
  ) {
    throw new Error("MCP authentication configuration is invalid")
  }
  const token = tokensFrom(stored[MCP_TOKENS_KEY])[current.id]
  if (
    current.hasToken !== Boolean(token) ||
    (token && (token.endpoint !== current.endpoint || token.revision !== current.revision))
  ) {
    throw new Error("MCP authentication configuration is invalid")
  }
  // Fail closed if a stored token entry was corrupted instead of sending unauthenticated requests.
  const raw = stored[MCP_TOKENS_KEY] as { tokens?: Record<string, unknown> } | undefined
  if (raw?.tokens && Object.hasOwn(raw.tokens, current.id) && !token) {
    throw new Error("MCP authentication configuration is invalid")
  }
  return token?.token
}
