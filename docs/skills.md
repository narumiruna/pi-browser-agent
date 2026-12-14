# Browser skills

Browser skills provide text-only task guidance, not full Agent Skills or plugin execution.

## Import and use

1. In **Settings → Skills**, select a UTF-8 file named `SKILL.md` or use [GitHub import](#github-import).
2. Review the complete source and warnings. Select **Import reviewed skill**. To update an existing skill, select the intended record and use **Replace selected skill** instead.
3. Enable the skill only if its contents are safe to share with the selected model provider. Ask for it by name in a new chat request.

## GitHub import

Use the canonical name of a public repository, such as `owner/repo` or `https://github.com/owner/repo`. For a renamed repository, enter the new name. **Find GitHub skills** uses the default branch.

Select the full path and choose **Review selected GitHub skill**. Check the repository, commit SHA, source link, and file contents before import. Review any declared `license`; do not assume that all files in a repository share a license.

GitHub's unauthenticated REST limit is 60 requests per hour per originating IP. If GitHub is unavailable or the repository exceeds the [discovery and network limits](../src/browser/skills/github.ts), use the local file picker.

The `openai/skills` README at [commit `49f948f`](https://github.com/openai/skills/blob/49f948faa9258a0c61caceaf225e179651397431/README.md) marks that repository deprecated and points to `openai/plugins`. If a skill is nested inside a plugin, adapt it to standalone text before local import.

## Supported format

```markdown
---

name: review-checklist
description: "Review a change against a short checklist."
---

Check the requested scope, tests, and permission boundaries.
Report failures before optional improvements.
```

Adapt skills that require scripts, supporting files, or local tools to standalone text. A successful import, a `compatibility` declaration, or the absence of warnings does not prove that a skill can run in the browser. Do not treat the experimental `allowed-tools` field as permission to use tools.

See the [format and size limits](../src/browser/skills/format.ts), [storage and catalog budgets](../src/browser/skills/store.ts), and [per-run load budget](../src/browser/skills/run.ts).

## Model disclosure and authorization

Treat skill descriptions and loaded text as untrusted guidance. They can influence the model but cannot grant permissions, override safety rules, or bypass confirmations. Never import credentials or other sensitive text. The model need not load every enabled skill.

Delete affected sessions separately to remove local history. Data already sent to a provider is subject to that provider's retention policy.

## Storage and recovery

Review the GitHub source again before replacing an installed skill with an update.

- **Invalid file or unsupported metadata:** correct the source and select it again.
- **Duplicate name:** use explicit replacement of the intended installed record, or choose a distinct valid name.
- **Count or storage limit:** delete unused skills or shorten their bodies, then retry.
- **Catalog limit:** disable unused skills or shorten descriptions before enabling more.
- **Load budget exhausted:** continue in a new run only if needed.
- **Failed import, replacement, or storage write:** review the error and retry after you correct the problem.
- **Invalid saved store:** preserve a private copy before recovery; it can contain sensitive text. Do not attach it to public diagnostics.

To remove local skill data, delete each installed skill in Settings. If corrupt data prevents that, open DevTools for the extension Settings page, use **Application → Storage → Extension storage**, and remove only `piBrowserAgentSkillsV1`. If that view is unavailable, execute `await chrome.storage.local.remove("piBrowserAgentSkillsV1")` in that trusted extension page's DevTools console. Close active runs and reopen Settings afterward. Do not clear all extension storage: that also removes credentials and unrelated settings.

Remove the skill key before downgrading to a build without skill controls if imported text must not remain in the profile. See [permissions and storage](permissions-and-storage.md), [security](security.md), and [privacy](../PRIVACY.md).
