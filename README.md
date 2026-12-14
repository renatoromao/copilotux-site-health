<p align="center"><img src="assets/logo-banner.png" alt="Copilot Site Health" width="480"></p>

# Copilot Site Health

A health check for SharePoint sites, right inside Microsoft 365 Copilot, built as a **Copilot UX component (SPFx 1.24)** with a declarative agent. Ask "how healthy are my sites?" or "what's wrong with the Marketing site?" and get a scorecard, the issues behind it and guarded actions to fix them.

Created by **[Renato Romão](https://www.linkedin.com/in/renatoromao/)** · [GitHub](https://github.com/renatoromao) · [renato.romao@hotmail.com](mailto:renato.romao@hotmail.com)

- The **agent** turns the request into structured parameters: which sites, which checks, which view.
- The **component** runs the checks with Microsoft Graph and SharePoint as the signed-in user, scores each site from 0 to 100 and lists the issues.
- The **user** fixes issues from the conversation (add an owner, stop a sharing link), always with an explicit confirmation that shows what will change.

Design document and changes from the initial plan: [docs/design.md](docs/design.md).

<p align="center"><img src="docs/screenshots/inline-portfolio.png" alt="Inline portfolio summary" width="560"></p>

<img src="docs/screenshots/fullscreen-table.png" alt="Full screen sites table">

| | |
|---|---|
| <img src="docs/screenshots/fullscreen-cards.png" alt="Cards layout"> | <img src="docs/screenshots/fullscreen-site.png" alt="One site in full screen"> |
| <img src="docs/screenshots/fullscreen-dark.png" alt="Dark theme"> | <img src="docs/screenshots/inline-site.png" alt="Inline scorecard for one site"> |

## Features

- **Scope:** sites you own (through Microsoft 365 group ownership), sites you follow, or one site named by title or URL. Up to 25 sites per scan, with **Scan more sites**.
- **Seven checks**, each with a weight in the score:

  | Check | Fails when (default) | Weight |
  |---|---|---|
  | Ownership | No owner (warning with only 1) | 20 |
  | External sharing | 10+ files viewable by people outside the organization (warning from 1) | 20 |
  | Sensitivity label | The site's group has no label | 15 |
  | Activity | No file changes in 90 days (warning from 60) | 15 |
  | Storage | 90% of the quota used (warning from 80%) | 10 |
  | Stale content | 50% of files untouched for 24 months (warning from 20%) | 10 |
  | Large files | 3+ files over 1 GB (warning from 1) | 10 |

  **Score** = 100 − Σ(weight × severity), with severity 0 (pass), 0.5 (warning) or 1 (fail), scaled to the checks that ran. **Healthy** ≥ 80, **Needs attention** 50–79, **At risk** < 50. Weights and thresholds live in [`checks/constants.ts`](src/copilotComponents/siteHealth/checks/constants.ts).
- **Inline:** portfolio summary (counts, status bar, the 3 sites with the lowest score, one action each) or a one-site scorecard (score ring, status, top 3 issues). **Open full report** asks for full screen.
- **Full screen:** sortable sites **table** or **cards**, **Issues** view grouped by check, status filter pills, re-scan, and a **site detail** panel with the score breakdown, the files behind each issue and their actions. For one site, the detail is the page.
- **Guarded actions:** **Add owner** (promote a group member) and **Stop sharing** (remove one anonymous link, guest link or guest grant from one file). Each dialog shows the exact change and how to undo it; the site is re-checked afterwards.
- **Read actions:** open site or file, copy link, open site settings, storage metrics or permissions, and **Explain** (a follow-up message to Copilot).
- Tells Copilot what is on screen (`updateModelContextAsync`), so "why is Marketing at risk?" uses the real numbers.
- Results stream in as each check finishes; checks run in parallel with a concurrency limit, are cached per session and retried with backoff on 429/503/504. A failed check shows "couldn't check" instead of failing the site.
- Light and dark themes (Fluent UI v9 tokens; status always with icon and text), keyboard and screen reader support, strings in en-US and pt-BR.

## Requirements

- Node.js 22.14+ or 24 (see `engines` in `package.json`).
- A Microsoft 365 tenant with a **Microsoft 365 Copilot** licence (also needed for the Workbench) and a tenant App Catalog.

## Getting started

```bash
npm install
npm run preview      # local UI with mock data → http://localhost:4402
npm start            # Workbench: https://<tenant>.sharepoint.com/_layouts/15/copilotworkbench.aspx
npm test             # build, lint and unit tests
npm run build        # bumps the version, runs lint and tests, packages the .sppkg
```

## Local UI preview

`npm run preview` serves the UI with fictional data for ten sites with planted issues (one owner, no owner, guest-shared files, old files, large files, no label, nearly full storage, a communication site without a group). The bar at the top switches prompt, inline or full screen, light or dark, en-US or pt-BR, and simulated Graph errors. Add owner and Stop sharing change the mock data, so the re-check shows the result.

`npm run screenshots` (with the preview running) captures the images above at 2x into `docs/screenshots/`, using a headless Chrome or Edge over the DevTools Protocol. Run it whenever the visuals change.

The preview uses port **4402**, so it runs next to Copilot Modern Search (4400) and Copilot Org Chart (4401). Set `PORT` to change it.

## Build, test and deploy

- **Versioning:** `{major}.{yy}.{month}.{build}`; `prebuild` runs `scripts/bump-version.mjs`, which updates `config/package-solution.json`, `package.json` and `copilot/manifest.json`.
- **Stop `npm start` before `npm run build`**, otherwise development files end up in the package.
- **Deploy:**
  1. Upload `sharepoint/solution/copilot-site-health.sppkg` to the App Catalog and select **Enable app**.
  2. SharePoint admin center → **API access**: approve the read permissions. Approve the write permissions only if you want the guarded actions.
  3. Select **Add to Teams** to sync the agent, then use it in Microsoft 365 Copilot (web).

### Permissions (delegated, Microsoft Graph)

| Permission | Used for |
|---|---|
| `Sites.Read.All` | Resolve sites, followed sites, storage quota |
| `Files.Read.All` | Search files, read sharing on a file |
| `GroupMember.Read.All` | Owned groups, owners, members |
| `Group.ReadWrite.All` *(optional)* | **Add owner** |
| `Files.ReadWrite.All` *(optional)* | **Stop sharing** |

Without the write permissions the app works read-only; the actions show "your admin must approve changes for this app". Graph still enforces the user's own rights: only a real owner can add owners or change sharing.

## Component contract

The agent calls the **`CheckSiteHealth`** tool. The schema is defined with Zod in [`SiteHealthCopilotComponentProperties.ts`](src/copilotComponents/siteHealth/SiteHealthCopilotComponentProperties.ts) and exported as JSON Schema.

```ts
{
  scope?: 'mine' | 'followed' | 'site';   // default: mine
  site?: string;                           // title or URL, when scope is "site"
  checks?: Array<'ownership' | 'inactivity' | 'storage' | 'externalSharing'
               | 'staleContent' | 'largeFiles' | 'sensitivityLabel'>;  // default: all
  minStatus?: 'healthy' | 'attention' | 'atRisk';
  layout?: 'table' | 'cards';              // default: table
}
```

[`normalizeProps`](src/copilotComponents/siteHealth/services/normalizeProps.ts) re-validates everything: unknown checks are dropped (common aliases such as `owners` or `guests` are mapped), `scope` falls back to `mine`, a `site` scope without a site becomes `mine`, and quotes are stripped from the site before it reaches KQL or a URL.

Test prompts with expected props: [tests/prompts.md](tests/prompts.md).

## Project structure

```
assets/                    Logo, outline icon, banner and logo concepts
config/                    SPFx config; package-solution.json holds version and Graph permissions
copilot/                   Agent: declarativeAgent.json, instruction.txt, ai-plugin.json, Teams manifest and icons
docs/design.md             Design document
preview/                   Local UI preview with mock data (not packaged)
scripts/bump-version.mjs   Sets {major}.{yy}.{month}.{build}; runs before every build
src/copilotComponents/siteHealth/
  SiteHealthCopilotComponent.tsx           Entry: Graph and SP clients, Copilot bridge, display mode, height
  SiteHealthCopilotComponentProperties.ts  Zod schema for the tool arguments
  checks/      One module per check, registry, weights/thresholds and scoring (with tests)
  services/    GraphService (retry, $batch, search), SiteService, SpRestService, ActionService,
               ScanEngine (parallel, cached), normalizeProps (with tests)
  components/  Inline view, full screen report, sites table and cards, issues, site detail,
               action dialogs, status visuals, scan hook, model context
  models/      Shared types
  loc/         en-us.js, pt-br.js
tests/prompts.md           14 agent test prompts with expected props
```

## Things to check in a real tenant

- `ViewableByExternalUsers` returns results in your search schema. If the query is rejected, the check falls back to reading the sharing of the 10 most recent files and is marked as partial.
- `assignedLabels` is readable with `GroupMember.Read.All` (otherwise the label check shows "couldn't check").
- `spHttpClient` works inside the Copilot UX component; it is used for sites you follow or name (to find their group) and for site admins of sites without a group.
- Write actions with and without the write permissions approved; a user who owns no sites; a site the user can read but not manage.
- Copilot inside Teams currently fails to load Copilot UX components (`BrowserAuthError: popup_window_error`); use Microsoft 365 Copilot on the web. See [pnp/spfx-copilot-components#42](https://github.com/pnp/spfx-copilot-components/issues/42).

## Privacy

Everything runs in the user's browser with the user's own Microsoft 365 permissions. There is no server or external endpoint; no data leaves the tenant except what Copilot itself receives as model context (site names, URLs, scores, issue counts and up to three file names per issue).

## Related samples

[Site Snapshot](https://pnp.github.io/spfx-copilot-components/), *Governance Risk Advisor* and *SP Permissions Explorer* in the PnP gallery cover a single site, tenant-wide governance for admins and deep access reviews. Copilot Site Health focuses on the **portfolio of sites a site owner has**, with a score per site and guarded fixes.

## License

No license has been chosen yet. All rights reserved by the author until one is added.

## Author

**Renato Romão** designed and developed this project.

- LinkedIn: [linkedin.com/in/renatoromao](https://www.linkedin.com/in/renatoromao/)
- GitHub: [github.com/renatoromao](https://github.com/renatoromao)
- Email: [renato.romao@hotmail.com](mailto:renato.romao@hotmail.com)
