# SpecCheck: Devpost write-up (draft)

> Draft for the Codegeist 2026 submission form. Edit it into your own voice before submitting. The official rules (checked Dec 22, 2026) don't ask for an AI-assistance disclosure; if the form itself has a question about it, answer it truthfully.

**Tagline (under 200 characters):**
Paste or attach a hardware test log in Jira: SpecCheck checks every measurement against spec limits, tickets each failure without duplicates, and tells you which tests fail most.

**Category:** Apps for Specialized Industries
**Bonus prize:** Best Agents - Rovo/Assignable agents

---

## Inspiration

Hardware teams test every board they build: supply voltages, idle current, clock frequency, ripple. The test station spits out a CSV, and then a person opens it in a spreadsheet, compares each number against a spec sheet, and types a Jira ticket for anything out of range. It is slow, easy to get wrong, and the history ends up scattered across files, so nobody notices that the *same* test keeps failing on board after board.

The engineering work already lives in Jira. I wanted the test results to live there too.

## What it does

SpecCheck is a Jira app that turns test logs into tracked work:

- **Check a log:** paste a CSV log into the SpecCheck tab of any Jira space and get a PASS / FAIL table instantly. Every row says *why* it failed ("3.52 V is above high limit 3.465 V").
- **Tickets for failures, without duplicates:** one click creates a Jira ticket per failure. If board PCB-002 already has an open ticket for VCC_3V3, SpecCheck links to it instead of creating another.
- **Auto-check attached logs:** attach a `.csv` test log to any Jira ticket. SpecCheck checks it in the background, creates tickets for the failures, and replies on that ticket with a comment summarising the results. No copy-paste at all.
- **Spec limits per space:** an editable table of low / high limits and units, validated row by row and stored per Jira space. Logs can also carry their own limits.
- **Insights:** charts and tables of which tests and boards fail most across every log ever checked.
- **SpecCheck Analyst, a Rovo agent:** ask "Which tests fail most?" or "Which boards failed most in the last 7 days?" and get an answer based on real data, including the relevant spec limits and a suggested next step.

## How I built it

SpecCheck is a Forge app written in JavaScript that runs entirely on Atlassian's infrastructure, with no external servers or APIs.

- **UI Kit** (`jira:projectPage`) for the three tabs: Check log, Spec limits, Insights (with UI Kit bar and line charts).
- **Resolvers** for the backend: a CSV parser written from scratch (RFC 4180 quoting, Excel BOMs, column-name aliases such as `serial`, `lsl`, `usl`, line-numbered errors) and a spec checker shared by every feature.
- **Jira REST API** for tickets. Duplicate protection uses a hidden per board + test label and a JQL search for an open ticket with that label.
- **Forge Key-Value Storage** for spec limits and check history. Each checked log is stored under a SHA-256 fingerprint of its text, so re-checking the same log never double-counts.
- **Forge trigger** (`avi:jira:created:attachment`) for the auto-check: the event gives the file and the ticket it was attached to.
- **Rovo agent + action:** the agent's action reuses the same history-summary code as the Insights tab. It verifies the user can see the requested Jira space before returning any data, because the AI chooses the inputs.

## Challenges I ran into

- **Rovo on a free site.** My development site didn't include Rovo, so I provisioned a Forge demo site to build and test the agent. I also made sure every insight the agent gives is visible in the Insights tab, so the app is fully usable without Rovo.
- **Choosing the right event for the auto-check.** My first version listened to "issue updated" events and looked for new attachments in the changelog. Testing the production build on a fresh site showed that this never fired for uploaded files, so I switched to Jira's "attachment created" event, which includes the ID of the ticket the file belongs to. Testing the exact path a judge takes caught a bug that development testing had missed.
- **Trusting AI inputs.** The agent's action receives a space key chosen by the AI. Because Forge storage has no per-user permissions, the action asks Jira *as the user* whether they can see that space before returning anything.
- **Not counting twice.** Engineers re-check the same log constantly. Fingerprinting each log keeps the statistics honest.

## Accomplishments that I'm proud of

- A complete workflow, from raw CSV to tracked Jira work to trend analysis, built solo.
- The auto-check: dropping a file on a ticket and watching SpecCheck reply with results and ticket links.
- One shared core (parser, checker, history summary) behind the tab, the trigger and the Rovo agent, covered by unit tests.

## What I learned

- How Forge fits together: manifests, UI Kit, resolvers, scopes, triggers, storage, and Rovo agents and actions.
- The difference between acting *as the user* and *as the app*, and when each is right.
- How to write action descriptions and prompts that make an agent call real data instead of guessing.

## What's next for SpecCheck

- An agent action that *acts*: "create tickets for every RIPPLE_3V3 failure this week".
- Restricting spec-limit editing to space admins, with an audit trail of limit changes.
- Spec limits per product revision, and Cpk / process-capability statistics.
- Direct import from common test-station formats beyond CSV.

## Built with

`atlassian-forge` · `forge-ui-kit` · `rovo` · `jira-rest-api` · `forge-storage` · `javascript` · `node.js`

## How SpecCheck meets the technical requirements

- **Built on Atlassian Forge:** every part of SpecCheck is a Forge module in one app: a UI Kit `jira:projectPage`, resolver functions, a product-event `trigger`, Forge Key-Value Storage, and a `rovo:agent` with an `action`.
- **Runs on Atlassian:** SpecCheck makes no external network calls and declares no egress. All data stays in Jira and Forge storage. The Forge CLI confirms the production deployment is *"eligible for the Runs on Atlassian program."*
- **Minimal permissions:** only three scopes: `read:jira-work`, `write:jira-work` and `storage:app`.
- **Safe for any site:** it works in any Jira space, chooses the Bug or Task issue type automatically, and starts with example limits, so it needs no setup or existing data.

## Bonus prize: Best Agents (Rovo)

**SpecCheck Analyst** is a Rovo agent for hardware test teams. It answers questions such as "Which tests fail most?" or "Which boards failed most in the last 7 days?" by calling a Forge action, `get-failure-stats`, that returns real statistics from the space's check history. It never guesses numbers.

- **Grounded:** the action reuses the same summary code as the Insights tab, so the agent and the UI always agree.
- **Secure:** the AI picks the space key, so the action first asks Jira *as the user* whether they can see that space. If they can't, it returns nothing.
- **Useful answers:** the agent gets the spec limits of failing tests, so it can say *why* a test fails and suggest a next step, such as investigating a board that keeps failing or reviewing a limit that many boards miss.
- **Handles missing context:** if the user isn't in a space and doesn't name one, the agent asks which space they mean.

## Testing instructions for judges

No configuration, external account or existing data is needed.

1. Open the installation link below, click **Get app** and choose a Jira site.
2. Open any Jira space. Click the **+** at the end of the space tabs, scroll to **Apps**, choose **SpecCheck** and click **Add to navigation**. (The tab may appear under **More**.)
3. **Check a log:** on the SpecCheck tab, click **Load sample data**, then **Check log**. 3 of the 9 measurements fail.
4. **Create tickets:** click **Create Jira tickets for 3 failures**. If Jira asks you to allow access, approve it and click again. Check the log again and click the button once more: the tickets are reported as already open, not duplicated.
5. **Auto-check:** download `samples/demo/attach-me-board-bringup.csv` from the GitHub repository and attach it to any ticket in that space. Refresh after about a minute: SpecCheck has commented with the results (30 measurements, 2 out of spec) and linked a ticket for each failure. Jira can occasionally take a few minutes to deliver the event.
6. **Insights:** open the **Insights** tab to see which tests and boards fail most.
7. **Rovo agent (needs a site with Rovo):** in Ask Rovo, open the agent picker, browse agents and enable **SpecCheck Analyst**. From the same space, ask "Which tests fail most?" Without Rovo, the Insights tab shows the same numbers.

## Try it

- **Installation link:** [Install SpecCheck on your Jira site](https://developer.atlassian.com/console/install/0f0b0838-8ced-43cb-a4ec-1c8d2f212c3a?signature=AYABeKLCJyQk38PxN%2BfFZaSQ6R8AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAAHJgHFD0rn3600eVwBgwhMX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ5X9PnZ6dAStMbm62JNtKsUkLOhaqw3ik3Os8RC1TW1F7o2qGFCVUo%2F47HQWaqZ1q1xcmpmAKMEjokpN31cKNPikQ%3D&product=jira)
- **Demo video:** https://youtu.be/gG0V7QqgNOs
- **Source code:** https://github.com/iazizkind/speccheck
- **App ID:** `ari:cloud:ecosystem::app/0f0b0838-8ced-43cb-a4ec-1c8d2f212c3a`
- **Test files:** `samples/demo/` in the repository. The README has step-by-step judge instructions.
