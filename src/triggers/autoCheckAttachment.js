import api, { route } from '@forge/api';
import { parseTestLog } from '../lib/csvParser.js';
import { checkMeasurements } from '../lib/specChecker.js';
import { loadSpecs } from '../lib/specStore.js';
import { buildRunRecord } from '../lib/history.js';
import { saveRun } from '../lib/historyStore.js';
import { callJira, createTicketsForFailures } from '../lib/jiraTickets.js';
import { buildResultComment, findNewAttachments, isCsvFile } from '../lib/resultComment.js';

/*
 * Auto-check: when someone attaches a CSV test log to ANY Jira ticket, SpecCheck
 * checks it in the background, creates tickets for failures, and comments the results.
 *
 * How it's wired up (see manifest.yml):
 *   Jira fires "avi:jira:updated:issue" whenever a ticket changes, including when a file
 *   is attached. Forge calls onIssueUpdated(event) below. No one clicks anything, so every
 *   Jira call here is made "as the app" (asApp: true) rather than as a user.
 *
 * Why the "issue updated" event and not the "attachment created" event? The attachment
 * event doesn't say which ticket the file was attached to; the issue event does.
 */

/** Ignore files bigger than this (a 5000-row log is well under 1 MB). */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** At most this many CSVs handled per event (someone could drop 20 files at once). */
const MAX_FILES_PER_EVENT = 3;

const AS_APP = { asApp: true };

/** Download an attachment's text. redirect=false asks Jira to send the file itself. */
async function downloadAttachment(attachmentId) {
  const res = await api
    .asApp()
    .requestJira(route`/rest/api/3/attachment/content/${attachmentId}?redirect=false`);
  if (!res.ok) {
    throw new Error(`Download failed with status ${res.status}`);
  }
  return res.text();
}

/** The site address (e.g. https://huisen.atlassian.net), used for links in the comment. */
async function getBaseUrl() {
  try {
    const info = await callJira('GET', route`/rest/api/3/serverInfo`, null, AS_APP);
    return info.baseUrl ?? null;
  } catch {
    return null; // links are nice-to-have: plain issue keys work too
  }
}

/** Which space is this ticket in? Usually in the event; otherwise ask Jira. */
async function getProject(issue) {
  const fromEvent = issue?.fields?.project;
  if (fromEvent?.id && fromEvent?.key) return { id: String(fromEvent.id), key: fromEvent.key };

  const data = await callJira('GET', route`/rest/api/3/issue/${issue.id}?fields=project`, null, AS_APP);
  return { id: String(data.fields.project.id), key: data.fields.project.key };
}

/** Check one attached file and comment on the ticket. Quietly skips files that aren't test logs. */
async function checkOneAttachment(attachment, issue, project) {
  // 1. Is it small enough? (metadata first, so we never download something huge)
  const meta = await callJira('GET', route`/rest/api/3/attachment/${attachment.id}`, null, AS_APP);
  if (meta.size > MAX_FILE_BYTES) {
    console.log(`Skipping ${attachment.filename}: ${meta.size} bytes is too big`);
    return;
  }

  // 2. Is it a SpecCheck test log? Any CSV without board_id/test_name/value columns
  //    (a parts list, a spreadsheet export...) is ignored silently: no noisy comments.
  const csvText = await downloadAttachment(attachment.id);
  const parsed = parseTestLog(csvText);
  if (parsed.fatal) {
    console.log(`Skipping ${attachment.filename}: ${parsed.fatal}`);
    return;
  }

  // 3. Check it against this space's spec limits (same code as the SpecCheck tab)
  const { specs } = await loadSpecs(project.id);
  const { results, summary } = checkMeasurements(parsed.rows, specs);
  if (summary.total === 0) return;

  // 4. Remember it for Insights and the Rovo agent (a failure here shouldn't stop the comment)
  try {
    await saveRun(project.id, csvText, buildRunRecord(results, summary, new Date().toISOString()));
  } catch (err) {
    console.error('Could not save check history:', err);
  }

  // 5. Tickets for failures (same duplicate protection as the button)
  let tickets = { outcomes: [], skippedOverLimit: 0 };
  if (summary.fail > 0) {
    tickets = await createTicketsForFailures(results, project.key, {
      asApp: true,
      source: `${attachment.filename} attached to ${issue.key}`,
    });
  }

  // 6. Post the results as a comment on the ticket the file was attached to
  const body = buildResultComment({
    filename: attachment.filename,
    summary,
    results,
    parseErrors: parsed.errors,
    ticketOutcomes: tickets.outcomes,
    skippedOverLimit: tickets.skippedOverLimit,
    baseUrl: await getBaseUrl(),
  });
  await callJira('POST', route`/rest/api/3/issue/${issue.key}/comment`, { body }, AS_APP);

  console.log(`Checked ${attachment.filename} on ${issue.key}: ${summary.fail} failures`);
}

/** Forge calls this for every "issue updated" event (see manifest.yml). */
export async function onIssueUpdated(event) {
  // We never let an error escape: Forge would retry the event and could post duplicate comments.
  try {
    const csvFiles = findNewAttachments(event).filter((a) => isCsvFile(a.filename));
    if (csvFiles.length === 0) return; // most updates aren't new CSV attachments: do nothing

    const issue = event.issue;
    if (!issue?.id || !issue?.key) {
      console.error('Issue event without an issue id/key');
      return;
    }

    const project = await getProject(issue);

    for (const attachment of csvFiles.slice(0, MAX_FILES_PER_EVENT)) {
      try {
        await checkOneAttachment(attachment, issue, project);
      } catch (err) {
        console.error(`Auto-check of ${attachment.filename} on ${issue.key} failed:`, err);
      }
    }
  } catch (err) {
    console.error('Auto-check failed:', err);
  }
}
