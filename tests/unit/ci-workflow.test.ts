import { readFile } from "node:fs/promises"
import { expect, test } from "vitest"
import { parse } from "yaml"
import playwright from "../../playwright.config.js"

const { jobs } = parse(await readFile(".github/workflows/ci.yml", "utf8"))

test("CI pins a Playwright image that matches the locked browser version", async () => {
  const lockfile = JSON.parse(await readFile("package-lock.json", "utf8"))
  const version = lockfile.packages["node_modules/playwright-core"].version

  expect(jobs.e2e.container.image.split("@")).toEqual([
    `mcr.microsoft.com/playwright:v${version}-noble`,
    expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
  ])
})

test("CI runs each Playwright shard once and requires both jobs", () => {
  const { project, shard } = jobs.e2e.strategy.matrix
  expect(project).toEqual(playwright.projects?.map(({ name }) => name))
  expect(shard).toEqual(["1/2", "2/2"])
  expect(jobs.ci.needs).toEqual(["checks", "e2e"])
})
