# SpecCheck

**Check hardware test logs against spec limits, right inside Jira, and turn every failure into a tracked Jira ticket.**

Hardware and electronics teams produce test logs all day: voltages, currents, clock frequencies, ripple, measured on every board. Checking those numbers against spec limits usually means spreadsheets, copy-paste and tickets typed by hand. SpecCheck does it in Jira:

- **Check log tab.** Paste a CSV test log and get an instant PASS / FAIL table.
- **One-click tickets.** Create a Jira ticket for each failure, with no duplicates: the same board + test never gets two open tickets.
- **Auto-check attached logs.** Attach a `.csv` test log to *any* Jira ticket and SpecCheck checks it in the background, creates tickets for failures, and comments the results on that ticket.
- **Spec limits tab.** Edit the low and high limits for each test. Every Jira space keeps its own limits.
- **Insights tab.** Charts and tables of which tests and boards fail most, across every log ever checked.
- **SpecCheck Analyst (Rovo agent).** Ask *"Which tests fail most?"* or *"Which boards failed most in the last 7 days?"* in Rovo Chat and get answers based on real data.

SpecCheck runs entirely on Atlassian Forge (**Runs on Atlassian** eligible). There are no external servers or APIs, and all data stays in Jira and Forge storage.

**[Watch the 2-minute demo video](https://youtu.be/gG0V7QqgNOs)**

---

## For judges: how to test SpecCheck

### 1. Install

Open the **[installation link](https://developer.atlassian.com/console/install/0f0b0838-8ced-43cb-a4ec-1c8d2f212c3a?signature=AYABeKLCJyQk38PxN%2BfFZaSQ6R8AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAAHJgHFD0rn3600eVwBgwhMX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ5X9PnZ6dAStMbm62JNtKsUkLOhaqw3ik3Os8RC1TW1F7o2qGFCVUo%2F47HQWaqZ1q1xcmpmAKMEjokpN31cKNPikQ%3D&product=jira)** (also in the Devpost submission) and choose your Jira site. You need to be a site admin. SpecCheck asks for these permissions:

| Scope | Why |
|---|---|
| `read:jira-work` | Read issue types, search for existing SpecCheck tickets, read attached CSV logs |
| `write:jira-work` | Create tickets for failures and post result comments |
| `storage:app` | Save spec limits and check history (Forge storage, inside Atlassian) |

### 2. Check a log (about 1 minute)

1. Open any Jira **space** (project) and click the **SpecCheck** tab in the space navigation. In a new space it isn't shown yet: click the **+** at the end of the space tabs, scroll down to **Apps**, choose **SpecCheck** and click **Add to navigation**. It then appears in the tabs (or under **More**).
2. Click **Load sample data**, then **Check log**. 3 of the 9 measurements fail.
3. Click **Create Jira tickets for 3 failures**. The first time, Jira may ask you to **Allow access**; approve it and click the button again.
4. Click the button again after re-checking: SpecCheck reports the tickets are **already open** instead of creating duplicates.

### 3. Edit spec limits

1. Open the **Spec limits** tab. Change **VCC_3V3**'s high limit from `3.465` to `3.6` and click **Save limits**.
2. Back on **Check log**, check the sample again: PCB-002's 3.52 V now passes, so 2 failures instead of 3.
3. Typing something invalid (for example `abc` as a limit) shows exactly which row is wrong, and nothing is saved.

### 4. Auto-check an attached log (the "wow" moment)

1. Download [`samples/demo/attach-me-board-bringup.csv`](samples/demo/attach-me-board-bringup.csv).
2. Open (or create) any ticket in the same space and **attach the file**.
3. Within about a minute, refresh the ticket. SpecCheck posts a comment summarising the results (30 measurements, 2 out of spec), with a link to the ticket for each failure.

Jira can take up to a few minutes to deliver attachment events. CSV files that aren't test logs (no `board_id`, `test_name`, `value` columns) are ignored silently.

### 5. Insights

Check the three logs in [`samples/demo/`](samples/demo/) (`day1-monday.csv`, `day2-tuesday.csv`, `day3-wednesday.csv`) on the Check log tab. Then open **Insights**: **RIPPLE_3V3** clearly stands out as the test that fails most, which is the kind of pattern that points at a design problem rather than one bad board.

### 6. Rovo agent (needs Rovo on the site)

Rovo is not available on free Jira sites. To test the agent, use a site with Rovo, for example a Forge demo site (`forge site provision`) or any Standard / Premium site.

1. Click **Ask Rovo**, open the agent picker, choose **Browse agents**, find **SpecCheck Analyst** and click **Enable**.
2. Open SpecCheck in a space where you have checked some logs, then ask: **"Which tests fail most?"** If the agent asks which space, reply with the space key (for example `KAN`).

The **Insights** tab shows the same numbers, so every judge can see the analysis even without Rovo.

---

## CSV format

```csv
board_id,test_name,value,unit,timestamp
PCB-001,VCC_3V3,3.31,V,2026-12-12T10:00:00Z
PCB-002,VCC_3V3,3.52,V,2026-12-12T10:01:00Z
```

- **Required columns:** `board_id`, `test_name`, `value`.
- **Optional columns:** `unit`, `timestamp`, plus `low_limit` and `high_limit` to put limits in the log itself. Limits in the log take priority over the Spec limits tab.
- Common alternative column names work too: `serial`, `sn`, `dut`, `test`, `parameter`, `measured`, `reading`, `min`, `max`, `lsl`, `usl` and others.
- Blank lines and lines starting with `#` are ignored. Quoted fields and Excel exports (with a BOM, or `,,` empty rows) are handled. Up to 5,000 rows per log.

## How it works

| Part | Forge module | Code |
|---|---|---|
| SpecCheck tab (Check log, Spec limits, Insights) | `jira:projectPage`, UI Kit | `src/frontend/index.jsx` |
| Backend for the tab | resolver functions | `src/resolvers/index.js` |
| CSV parsing and PASS / FAIL logic | (plain JavaScript) | `src/lib/csvParser.js`, `src/lib/specChecker.js` |
| Tickets with duplicate protection | Jira REST API | `src/lib/jiraTickets.js` |
| Spec limits and check history | Forge Key-Value Storage | `src/lib/specStore.js`, `src/lib/historyStore.js` |
| Auto-check of attached logs | `trigger` on `avi:jira:created:attachment` | `src/triggers/autoCheckAttachment.js` |
| Rovo agent + action | `rovo:agent`, `action` | `src/agent/` |

Some design choices worth knowing:

- **Duplicate protection.** Each ticket carries a hidden label for its board + test (for example `speccheck-pcb-002__vcc_3v3`). Before creating a ticket, SpecCheck searches for an open one with that label.
- **History without double counting.** Each checked log is stored under a fingerprint (SHA-256) of its text, so checking the same log twice replaces the earlier result.
- **Permissions.** The SpecCheck tab and the ticket button call Jira **as the user**, so Jira's own permissions apply. The Rovo action checks that the user can see the requested space before returning any data. The background auto-check runs as the app, because no user is present.

## Development

```powershell
npm install
npm test                       # unit tests for parsing, checking, validation, history, comments
forge deploy -e development
forge install --site <your-site>.atlassian.net --product jira -e development
```
