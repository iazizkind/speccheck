# SpecCheck: Devpost write-up (draft)

> Draft for the Codegeist 2026 submission form. Edit it into your own voice before submitting: judges can tell. Check the hackathon rules on disclosing AI coding assistance, and add a line if they require it.

**Tagline (under 200 characters):**
Paste or attach a hardware test log in Jira: SpecCheck checks every measurement against spec limits, tickets each failure without duplicates, and tells you which tests fail most.

**Category:** Specialized Industries
**Also eligible for:** Runs on Atlassian, Best Use of Rovo / Best Agents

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
- **Forge trigger** (`avi:jira:updated:issue`) for the auto-check, reading the attachment from the issue's changelog.
- **Rovo agent + action:** the agent's action reuses the same history-summary code as the Insights tab. It verifies the user can see the requested Jira space before returning any data, because the AI chooses the inputs.

## Challenges I ran into

- **Rovo on a free site.** My development site didn't include Rovo, so I provisioned a Forge demo site to build and test the agent. I also made sure every insight the agent gives is visible in the Insights tab, so the app is fully usable without Rovo.
- **Finding the ticket behind an attachment.** Jira's "attachment created" event doesn't say which issue the file belongs to, so the auto-check listens to issue updates and reads the new attachment from the changelog instead.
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

## Try it

- **Installation link:** *(add after enabling distribution in the Developer Console)*
- **Demo video:** *(YouTube link)*
- **Test files:** `samples/demo/` in the repository. The README has step-by-step judge instructions.
