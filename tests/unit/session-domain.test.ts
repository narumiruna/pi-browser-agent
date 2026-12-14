import { describe, expect, test } from "vitest"
import { mergeDomain, validDomain } from "../../src/browser/sessions/session-domain.js"

describe("session domain", () => {
  test("retains only a normalized hostname and deduplicates the same host", () => {
    const domain = mergeDomain(undefined, "https://user:pass@Docs.Example.test.:8443/p?q=secret#x")
    expect(domain).toBe("docs.example.test")
    expect(mergeDomain(domain, "http://docs.example.test/other")).toBe(domain)
  })

  test("keeps subdomains distinct and never expands the multiple-host marker", () => {
    const multiple = mergeDomain("docs.example.test", "https://example.test/")
    expect(multiple).toBeNull()
    expect(mergeDomain(multiple, "https://third.test/")).toBeNull()
    expect(validDomain(multiple)).toBeNull()
  })

  test.each([
    ["https://Bücher.test", "xn--bcher-kva.test"],
    ["http://localhost:9000", "localhost"],
    ["https://127.0.0.1/", "127.0.0.1"],
    ["http://[2001:db8:0:0::1]:8080/", "[2001:db8::1]"],
  ])("round-trips the canonical hostname for %s", (url, host) => {
    expect(mergeDomain(undefined, url)).toBe(host)
    expect(validDomain(host)).toBe(host)
  })

  test.each([
    "not a URL",
    "example.test",
    "https://",
    "file:///private",
    "chrome://settings/",
    "blob:https://example.test/id",
    "https://invalid..test",
    "https://*.test",
    `https://${"x".repeat(64)}.test/`,
  ])("ignores invalid or unsupported observations: %s", (url) => {
    expect(mergeDomain(undefined, url)).toBeUndefined()
    expect(mergeDomain("example.test", url)).toBe("example.test")
  })

  test.each([
    undefined,
    false,
    [],
    { url: "example.test" },
    "",
    "EXAMPLE.test",
    "example.test.",
    "https://example.test",
    "user:pass@example.test",
    "example.test:443",
    "example.test/path",
    "example.test?query",
    "example.test#fragment",
    "<img>",
    "[::1]:80",
    "example..test",
    "-example.test",
    `${"x".repeat(63)}.`.repeat(4),
  ])("rejects noncanonical stored metadata: %j", (value) => {
    expect(validDomain(value)).toBeUndefined()
  })
})
