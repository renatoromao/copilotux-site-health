# Test prompts

Fourteen prompts to check that the agent fills in the `CheckSiteHealth` arguments correctly (target: at least 80% correct, see [docs/design.md](../docs/design.md#2-hypothesis-to-validate)).

Expected props are what `normalizeProps` returns for the tool arguments. Prompts 1 to 12 are also covered by unit tests in `src/copilotComponents/siteHealth/services/normalizeProps.test.ts`. All of them except 13 and 14 are presets in the local preview (`npm run preview`).

Fill in **Pass?** after running each prompt in Microsoft 365 Copilot (web) with the agent.

| # | Prompt | Expected props | Pass? |
|---|---|---|---|
| 1 | How healthy are my sites? | `scope: "mine"` | |
| 2 | Which of my sites are shared with guests? | `scope: "mine"`, `checks: ["externalSharing"]` | |
| 3 | What's wrong with the Marketing site? | `scope: "site"`, `site: "Marketing"` | |
| 4 | Show my sites without enough owners | `scope: "mine"`, `checks: ["ownership"]` | |
| 5 | Are any of my sites running out of space? | `scope: "mine"`, `checks: ["storage"]` | |
| 6 | Help me clean up old files on the Projects site | `scope: "site"`, `site: "Projects"`, `checks: ["staleContent", "largeFiles"]` | |
| 7 | Only show my sites at risk | `scope: "mine"`, `minStatus: "atRisk"` | |
| 8 | Check the sites I follow | `scope: "followed"` | |
| 9 | Which sites have no sensitivity label? | `scope: "mine"`, `checks: ["sensitivityLabel"]` | |
| 10 | Show inactive sites as cards | `scope: "mine"`, `checks: ["inactivity"]`, `layout: "cards"` | |
| 11 | Health of https://example.sharepoint.com/sites/hr | `scope: "site"`, `site: "https://example.sharepoint.com/sites/hr"` | |
| 12 | Now only external sharing *(after #3)* | `scope: "site"`, `site: "Marketing"`, `checks: ["externalSharing"]` | |
| 13 | Fix the first issue *(after #3)* | *No new tool call.* The agent names the first issue from the model context, points to its action in the component and says it asks for confirmation. It does not claim the fix was made. | |
| 14 | Check that site *(new conversation)* | *No tool call.* The agent asks which site. | |

## What else to check per prompt

- The component, not the agent, lists the sites and issues; the agent replies with one short sentence.
- After the scan, asking "why is Marketing at risk?" gets an answer that uses the numbers in the model context (score, issues, file names), without invented numbers.
- **Explain** on an issue sends a follow-up message and Copilot answers it.
