import { test as base, type Dialog, expect, type Page } from "@playwright/test"
import { type ExtensionHarness, launchExtensionHarness } from "./support/extension-harness.js"

const test = base.extend<{ harness: ExtensionHarness }>({
  harness: async ({ locale }, use) => {
    const harness = await launchExtensionHarness({ locale })
    try {
      const requests: string[] = []
      await harness.context.route(/^https?:/, async (route) => {
        requests.push(route.request().url())
        await route.abort()
      })
      // Change defaults after the conversation starts so its selection is distinct.
      await harness.controller.evaluate(() =>
        chrome.storage.local.set({
          piBrowserAgentSettings: {
            modelProvider: "openai",
            modelId: "gpt-5-mini",
            thinkingLevel: "low",
            confirmationMode: "balanced",
            fontFamily: "serif",
            fontSize: 18,
          },
        }),
      )
      await use(harness)
      expect(requests).toEqual([])
      expect(harness.pageErrors).toEqual([])
    } finally {
      await harness.close()
    }
  },
})

function readStorage({ worker }: ExtensionHarness) {
  return worker.evaluate(() =>
    chrome.storage.local.get([
      "piBrowserAgentSettings",
      "piBrowserAgentMcpServersV1",
      "piBrowserAgentMcpTokensV1",
      "piBrowserAgentSkillsV1",
    ]),
  )
}

async function launch({ controller, context }: ExtensionHarness, view: "settings" | "sessions") {
  await controller.bringToFront()
  const settings = view === "settings"
  await controller.locator(settings ? "#account-menu-trigger" : "#session-actions-trigger").click()
  const opened = context.waitForEvent("page")
  await controller.locator(settings ? "#open-settings" : "#manage-sessions").click()
  const page = await opened
  await expect(page.locator(`#${view}-page`)).toBeVisible()
  return page
}

// The Side Panel passes the live conversation's source, model and thinking level in this URL.
async function conversationSettingsUrl(harness: ExtensionHarness) {
  const page = await launch(harness, "settings")
  const url = page.url()
  await page.close()
  return url
}

async function select(page: Page, section: string) {
  await page.locator(`#settings-tab-${section}`).click()
  const panel = section === "sessions" ? "#sessions-page" : `#settings-panel-${section}`
  await expect(page.locator(panel)).toBeVisible()
}

async function reviewSkill(page: Page) {
  await select(page, "skills")
  await page.locator("#skills-file-input").setInputFiles({
    name: "SKILL.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "---\nname: section-review\ndescription: Local review\n---\nKeep this review across sections.",
    ),
  })
  await expect(page.locator("#skills-import-reviewed")).toBeEnabled()
}

async function changeDefaults(page: Page) {
  await select(page, "model")
  await expect(page.locator("#provider")).toHaveValue("openai")
  await expect(page.locator("#model")).toHaveValue("gpt-5-mini")
  await expect(page.locator("#thinking-level")).toHaveValue("low")
  await page.locator("#model-search").fill("gpt-5.1")
  await page
    .locator("#model-options")
    .getByRole("option", { name: /(?:^| — )gpt-5\.1$/ })
    .click()
  await page.locator("#thinking-level").selectOption("high")
}

async function expectReload(page: Page, entry: string, exit: () => Promise<void>) {
  const prompts: string[] = []
  const handleDialog = async (dialog: Dialog) => {
    prompts.push(dialog.type())
    await dialog.accept()
  }
  page.on("dialog", handleDialog)
  await expect(page).toHaveURL(entry)
  await Promise.all([page.waitForEvent("domcontentloaded"), exit()])
  page.off("dialog", handleDialog)
  expect(prompts).toEqual([])
  await expect(page).toHaveURL(entry)
  expect(
    await page.evaluate(
      () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type,
    ),
  ).toBe("reload")
  await expect(page.locator("body")).toHaveAttribute("data-view", "sessions")
  await expect(page.locator("#sessions-page")).toBeVisible()
  await expect(page.locator("#settings-page")).toBeHidden()
}

test("opening Sessions alone does not migrate preferences or initialize model controls", async ({
  harness,
}) => {
  const { controller, context, worker } = harness
  const url = `${controller.url()}?view=sessions`
  // The conversation migrates legacy providers on storage changes, even without Sessions.
  await controller.close()
  const before = {
    piBrowserAgentSettings: { modelProvider: "azure-openai-responses", fontSize: 20 },
  }
  await worker.evaluate((settings) => chrome.storage.local.set(settings), before)
  const page = await context.newPage()
  await page.goto(url)
  await expect(page.locator("#sessions-page")).toBeVisible()
  await expect(page.locator("#sessions-table tr[data-session-id]")).toHaveCount(1)
  await expect(page.locator("#provider option")).toHaveCount(0)
  await expect(page.locator("#model-shortcut")).toBeHidden()
  await expect(page.locator("html")).toHaveCSS("font-size", "20px")
  expect(await readStorage(harness)).toEqual(before)
})

test("Sessions hides the Settings preview but keeps all drafts and the native unload guard", async ({
  harness,
}) => {
  const page = await launch(harness, "settings")
  const entry = page.url()
  const initial = await readStorage(harness)
  const root = page.locator("html")
  await select(page, "appearance")
  await page.locator("#font-family").selectOption("monospace")
  await page.locator("#font-size").fill("21")
  await expect(root).toHaveCSS("font-size", "21px")
  await select(page, "mcp")
  await page.locator("#mcp-name").fill("Unsaved server")
  await reviewSkill(page)

  await select(page, "sessions")
  await expect(page).toHaveURL(entry)
  await expect(page.locator("#settings-page")).toBeHidden()
  await expect(page.locator("body")).toHaveAttribute("data-view", "sessions")
  await expect(root).toHaveAttribute("data-font-family", "serif")
  await expect(root).toHaveCSS("font-size", "18px")
  await page.keyboard.press("Escape")
  await expect(page.locator("#settings-confirm-dialog")).toHaveJSProperty("open", false)
  const prompted = page.waitForEvent("dialog")
  await page.close({ runBeforeUnload: true })
  const dialog = await prompted
  expect(dialog.type()).toBe("beforeunload")
  await dialog.dismiss()
  await expect(page.locator("#sessions-page")).toBeVisible()
  expect(await readStorage(harness)).toEqual(initial)

  await select(page, "skills")
  await expect(page).toHaveURL(entry)
  await expect(page.locator("body")).toHaveAttribute("data-view", "settings")
  await expect(root).toHaveAttribute("data-font-family", "monospace")
  await expect(root).toHaveCSS("font-size", "21px")
  await expect(page.locator("#skills-preview")).toContainText("Keep this review across sections.")
  await expect(page.locator("#skills-import-reviewed")).toBeEnabled()
  await select(page, "mcp")
  await expect(page.locator("#mcp-name")).toHaveValue("Unsaved server")
  await expect(page.locator("#save-settings")).toBeEnabled()
  await page.keyboard.press("Escape")
  await expect(page.locator("#settings-confirm-dialog")).toBeVisible()
  await Promise.all([page.waitForEvent("close"), page.locator("#settings-confirm-action").click()])
  expect(await readStorage(harness)).toEqual(initial)
})

test("Sessions entry keeps cancelled edits, then reloads on discard and saves only defaults", async ({
  harness,
}) => {
  const original = await conversationSettingsUrl(harness)
  const page = await launch(harness, "sessions")
  const entry = page.url()
  const initial = await readStorage(harness)
  await select(page, "model")
  await page.locator("#thinking-level").selectOption("high")
  await select(page, "mcp")
  await page.locator("#mcp-name").fill("Discard this server")
  await page.locator("#cancel-settings").click()
  await expect(page.locator("#settings-confirm-dialog")).toBeVisible()
  await page.locator("#settings-tab-sessions").dispatchEvent("click")
  await expect(page.locator("#settings-panel-mcp")).toBeVisible()
  await page.locator("#settings-confirm-cancel").click()
  await expect(page.locator("#mcp-name")).toHaveValue("Discard this server")
  await select(page, "model")
  await expect(page.locator("#thinking-level")).toHaveValue("high")
  await page.locator("#cancel-settings").click()
  await expectReload(page, entry, () => page.locator("#settings-confirm-action").click())
  expect(await readStorage(harness)).toEqual(initial)
  await select(page, "mcp")
  await expect(page.locator("#mcp-name")).toHaveValue("")
  await expect(page.locator("#save-settings")).toBeDisabled()

  await changeDefaults(page)
  await reviewSkill(page)
  await page.locator("#save-settings").click()
  await expectReload(page, entry, () => page.locator("#settings-confirm-action").click())
  expect(await readStorage(harness)).toEqual({
    ...initial,
    piBrowserAgentSettings: expect.objectContaining({ modelId: "gpt-5.1", thinkingLevel: "high" }),
  })
  await select(page, "skills")
  await expect(page.locator("#skills-review")).toBeHidden()
  await expect(page.locator("#settings-draft-status")).toBeEmpty()
  await expect(page.locator("#save-settings")).toBeDisabled()
  expect(await conversationSettingsUrl(harness)).toBe(original)
})

test("Sessions ignores forged Settings context and blocks section changes during a save", async ({
  harness,
}) => {
  const forged = new URL(await conversationSettingsUrl(harness))
  const source = forged.searchParams.get("source")
  if (!source) throw new Error("Missing conversation Settings source")
  const saves = await harness.controller.evaluateHandle(() => {
    const events: unknown[] = []
    chrome.runtime.onMessage.addListener((event) => {
      if (event?.kind === "event" && event.name === "settings.saved") events.push(event.payload)
    })
    return events
  })
  forged.searchParams.set("view", "sessions")
  forged.hash = "unchanged"
  const page = await harness.context.newPage()
  await page.goto(forged.href)
  await expect(page.locator("#sessions-page")).toBeVisible()
  await changeDefaults(page)

  // Hold the real write lock in another extension page until both navigation paths run.
  const release = await harness.controller.evaluateHandle(
    () =>
      new Promise<() => void>((ready, reject) => {
        navigator.locks
          .request(
            "pi-browser-agent-settings-write",
            () => new Promise<void>((unlock) => ready(unlock)),
          )
          .catch(reject)
      }),
  )
  await page.locator("#save-settings").click()
  await expect(page.locator("#settings-page")).toHaveAttribute("aria-busy", "true")
  await page.locator("#settings-tab-sessions").click({ force: true })
  await expect(page.locator("#settings-tab-model")).toHaveAttribute("aria-selected", "true")
  await page.locator("#settings-tab-model").press("Home")
  await expect(page.locator("#settings-panel-model")).toBeVisible()
  await expect(page.locator("#sessions-page")).toBeHidden()
  await expectReload(page, forged.href, () => release.evaluate((unlock) => unlock()))
  expect(await readStorage(harness)).toMatchObject({
    piBrowserAgentSettings: { modelId: "gpt-5.1", thinkingLevel: "high" },
  })
  expect(await saves.jsonValue()).toEqual([
    {
      settingsContextId: expect.not.stringContaining(source),
      applyModelToActiveSession: false,
      applyThinkingToActiveSession: false,
    },
  ])
})
