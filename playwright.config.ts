import { defineConfig } from "@playwright/test"

// These long-running files use a fresh browser profile per test and can split across shards.
const slowSpecs = "**/{i18n,page-annotation,settings-design}.spec.ts"

export default defineConfig({
  testDir: "tests/e2e",
  projects: [
    { name: "standard", testIgnore: slowSpecs },
    { name: "slow", testMatch: slowSpecs, fullyParallel: true },
  ],
  retries: 0,
  timeout: 30_000,
  use: {
    trace: "retain-on-failure",
  },
})
