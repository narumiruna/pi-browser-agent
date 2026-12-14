/** A normalized hostname, or null for multiple hosts. Absent means no observation. */
export type SessionDomain = string | null

function pageHostname(url: string): string | undefined {
  let page: URL
  try {
    page = new URL(url)
  } catch {
    return undefined
  }
  if (page.protocol !== "https:" && page.protocol !== "http:") return undefined
  const host = page.hostname.replace(/\.$/, "")
  // URL validates and canonicalizes bracketed IPv6 literals, but permits non-DNS labels.
  if (host.startsWith("[")) return host
  if (
    host.length > 253 ||
    host.split(".").some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    return undefined
  }
  return host
}

export function validDomain(value: unknown): SessionDomain | undefined {
  if (value === null) return null
  if (typeof value !== "string" || value.length > 253) return undefined
  return pageHostname(`https://${value}`) === value ? value : undefined
}

export function mergeDomain(
  previous: SessionDomain | undefined,
  url: string,
): SessionDomain | undefined {
  if (previous === null) return null
  const host = pageHostname(url)
  if (!host) return previous
  return previous === undefined || previous === host ? host : null
}
