import { expect, test } from "@playwright/test"
import { configureMockCodex, launchExtensionHarness } from "./support/extension-harness.js"
import { CODEX_RESPONSES_URL, finalTextResponse } from "./support/mock-codex.js"

test("renders local diagrams, equations and highlighted code in saved prompts and answers", async () => {
  const harness = await launchExtensionHarness()
  try {
    await configureMockCodex(harness)
    const { controller, context } = harness
    await controller.setViewportSize({ width: 320, height: 720 })
    await controller.emulateMedia({ colorScheme: "dark" })
    const remoteRequests: string[] = []
    await context.route("https://render-probe.invalid/**", async (route) => {
      remoteRequests.push(route.request().url())
      await route.abort()
    })
    const answer = [
      "Inline $x^2$ and a fraction:",
      String.raw`$$
\frac{1}{2}
+ b
$$`,
      '```ts\nconst text = "<tag>"\n```',
      "```mermaid\nflowchart LR\n  accTitle: Sample flowchart\n  A --> B\n```",
      "```mermaid\nsequenceDiagram\n  Alice->>Bob: Hello\n```",
      '```mermaid\nflowchart LR\n  A@{ img: "https://render-probe.invalid/shape.png" }\n```',
      "```mermaid\n%%{init: {}}%%\nflowchart LR\n  A --> B\n```",
      "```mermaid\nnot a diagram\n```",
      "![remote](https://render-probe.invalid/pixel)",
    ].join("\n\n")
    await context.route(CODEX_RESPONSES_URL, (route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: finalTextResponse(1, answer),
      }),
    )
    const prompt = [
      "Show me $x^2$",
      String.raw`Equation:
\[
x = a
+ b
\]

- Actual list item`,
      "```ts\nlet path = '/home/user/.local/bin/pi'\n```",
      "| A | B |\n| - | - |\n| one | two |",
      "```mermaid\nflowchart LR\n  Start --> End\n```",
      "![remote](https://render-probe.invalid/prompt)",
    ].join("\n\n")
    await controller.locator("#prompt").fill(prompt)
    await controller.locator("#send").click()

    async function verifyTranscript() {
      const transcript = controller.locator("#transcript")
      const user = transcript.locator(".message.user")
      const assistant = transcript.locator(".message.assistant")
      await expect(user.locator("math msup")).toBeVisible()
      await expect(user.locator('math[display="block"]')).toBeVisible()
      await expect(user.locator("li")).toHaveText(["Actual list item"])
      await expect(user.locator(".hljs-keyword")).toHaveText("let")
      await expect(user.locator(".table-scroll td")).toHaveText(["one", "two"])
      await expect(user.locator(".mermaid-diagram.rendered")).toBeVisible()
      await expect(assistant.locator("math")).toHaveCount(2)
      await expect(assistant.locator('math[display="block"] mfrac')).toBeVisible()
      await expect(assistant.locator('math[display="block"] mo')).toHaveText("+")
      await expect(assistant.locator("li")).toHaveCount(0)
      await expect(assistant.locator(".hljs-keyword")).toHaveText("const")
      const diagrams = assistant.locator("iframe.mermaid-diagram.rendered")
      await expect(diagrams).toHaveCount(2)
      for (const frame of await transcript.locator("iframe.mermaid-diagram.rendered").all()) {
        await expect(frame).toBeVisible()
        await expect(frame).toHaveAttribute("sandbox", "allow-scripts")
        const image = frame.contentFrame().locator("img")
        await expect(image).toHaveAttribute("src", /^data:image\/svg\+xml;/)
        expect(
          await image.evaluate((node) =>
            node instanceof HTMLImageElement ? node.naturalWidth : 0,
          ),
        ).toBeGreaterThan(0)
        expect(await image.evaluate(() => globalThis.chrome?.runtime)).toBeUndefined()
      }
      await expect(diagrams.first().contentFrame().getByRole("img")).toHaveAttribute(
        "alt",
        "Sample flowchart",
      )
      const fallback = transcript.locator("pre.mermaid-source:visible")
      await expect(fallback).toHaveCount(3)
      await expect(fallback.last()).toHaveText("not a diagram")
      await expect(transcript.locator("img, svg:not([aria-hidden])")).toHaveCount(0)
      expect(await transcript.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0)
    }
    await verifyTranscript()
    await controller.reload({ waitUntil: "domcontentloaded" })
    await verifyTranscript()
    expect(remoteRequests).toEqual([])
    expect(harness.pageErrors).toEqual([])
  } finally {
    await harness.close()
  }
})
