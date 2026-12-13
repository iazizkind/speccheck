# SpecCheck: demo video script (target 3:30, hard limit 5:00)

## Before you record

1. Use the **demo site** (one-atlas-nojb.atlassian.net), because it has Rovo. Create a Kanban space called **Hardware Test**.
2. On the SpecCheck tab, check `samples/demo/day1-monday.csv`, `day2-tuesday.csv` and `day3-wednesday.csv` (paste each one and click **Check log**). Create tickets for their failures, so Insights and Rovo have a story: **RIPPLE_3V3 fails most**.
3. Create one ticket called **"Board bring-up: rev B batch"** and keep `samples/demo/attach-me-board-bringup.csv` on your desktop.
4. Enable **SpecCheck Analyst** in Rovo (Ask Rovo → agent picker → Browse agents → Enable).
5. Close other tabs, zoom the browser to about 110%, and hide bookmarks. Record at 1080p.

## Shots

| Time | On screen | What to say (roughly) |
|---|---|---|
| 0:00–0:20 | Title card or the Jira board | "Hardware teams test every board they build. The results land in CSV files, and someone checks them by hand against a spec sheet and types up Jira tickets. SpecCheck does that inside Jira." |
| 0:20–1:00 | SpecCheck tab → **Load sample data** → **Check log** | "Paste a test log and every measurement is checked against its limits. Green passes, red fails, and each failure says why: 3.52 volts is above the 3.465 limit." |
| 1:00–1:35 | **Create Jira tickets** → open one ticket → back → click again | "One click creates a ticket per failure with all the details. Click again and SpecCheck finds the open tickets instead of creating duplicates." |
| 1:35–2:00 | **Spec limits** tab: change a limit, save, re-check | "Each space has its own limits. Change one, and the next check uses it. Invalid values are rejected row by row." |
| 2:00–2:45 | The **Board bring-up** ticket → drag in the CSV → wait → refresh | "The best part: you don't even have to open SpecCheck. Attach a test log to any ticket..." *(cut the wait)* "...and SpecCheck checks it in the background, creates tickets for the failures, and replies with the results." |
| 2:45–3:15 | **Insights** tab (charts) | "Every check is remembered. Insights shows what fails most across all logs. RIPPLE_3V3 stands out, which points at the 3.3-volt rail design rather than one bad board." |
| 3:15–3:50 | **Ask Rovo** → SpecCheck Analyst → "Which tests fail most this week?" | "And with Rovo, you can just ask. The SpecCheck Analyst agent pulls the real numbers and explains them, including the spec limit and what to look at next." |
| 3:50–4:10 | Back to the SpecCheck tab | "SpecCheck runs entirely on Atlassian Forge with no external services, and turns test logs into tracked work. Thanks for watching." |

## Tips

- Cut every wait: the attachment comment can take 10–60 seconds to arrive.
- Rehearse the Rovo question once before recording, so the answer is fresh and you know how long it takes.
- If anything goes wrong on camera, keep recording and re-do just that shot; you can cut it in editing.
