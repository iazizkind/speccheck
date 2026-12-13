/*
 * Builds the Jira comment SpecCheck posts after it auto-checks an attached log.
 *
 * Jira comments are written in "ADF" (Atlassian Document Format): JSON that describes
 * paragraphs, lists, links and coloured panels. These helpers keep that JSON readable.
 *
 * No Forge imports here, so the tests in /tests can run this with plain Node.
 */

/** How many failures to list in the comment before saying "...and N more". */
const MAX_FAILURES_LISTED = 20;

const text = (t, marks) => ({ type: 'text', text: String(t), ...(marks ? { marks } : {}) });
const bold = (t) => text(t, [{ type: 'strong' }]);
const paragraph = (...content) => ({ type: 'paragraph', content });
const bulletList = (items) => ({
  type: 'bulletList',
  content: items.map((content) => ({ type: 'listItem', content: [paragraph(...content)] })),
});

/** A Jira issue key as a clickable link (or plain text if we don't know the site address). */
const issueLink = (issueKey, baseUrl) =>
  baseUrl ? text(issueKey, [{ type: 'link', attrs: { href: `${baseUrl}/browse/${issueKey}` } }]) : text(issueKey);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What happened to the ticket for one failure, as comment text. */
function ticketNote(outcome, baseUrl) {
  if (!outcome) return [];
  if (outcome.action === 'created') return [text(' → new ticket '), issueLink(outcome.issueKey, baseUrl)];
  if (outcome.action === 'existing' || outcome.action === 'duplicate-in-log') {
    return [text(' → already tracked in '), issueLink(outcome.issueKey, baseUrl)];
  }
  if (outcome.action === 'error') return [text(' → could not create a ticket')];
  return [];
}

/**
 * @param {object} p
 * @param {string} p.filename - the attached file's name
 * @param {object} p.summary - from checkMeasurements()
 * @param {object[]} p.results - from checkMeasurements()
 * @param {object[]} p.parseErrors - rows the parser skipped
 * @param {object[]} p.ticketOutcomes - from createTicketsForFailures()
 * @param {number} p.skippedOverLimit - failures that didn't get a ticket this time
 * @param {string|null} p.baseUrl - e.g. "https://huisen.atlassian.net"
 * @returns {object} an ADF document for the comment body
 */
export function buildResultComment({ filename, summary, results, parseErrors = [], ticketOutcomes = [], skippedOverLimit = 0, baseUrl }) {
  const failed = summary.fail > 0;
  const notChecked = summary.invalid + summary.noSpec;

  // ----- Coloured box at the top: green = all passed, yellow = failures -----
  const headline = failed
    ? `${plural(summary.fail, 'measurement')} out of spec on ${plural(summary.boardsFailed, 'board')}`
    : notChecked > 0
      ? `No failures, but ${plural(notChecked, 'measurement')} could not be checked`
      : `All ${plural(summary.total, 'measurement')} passed`;

  const panel = {
    type: 'panel',
    attrs: { panelType: failed ? 'warning' : notChecked > 0 ? 'info' : 'success' },
    content: [
      paragraph(bold(`SpecCheck checked ${filename}: `), text(headline)),
      paragraph(
        text(
          `${summary.total} checked · ${summary.pass} pass · ${summary.fail} fail · ` +
            `${summary.invalid} invalid · ${summary.noSpec} no spec · ${plural(summary.boardsTested, 'board')}`
        )
      ),
    ],
  };

  const content = [panel];

  // ----- List of failures, each with its ticket -----
  if (failed) {
    const outcomeByLine = new Map(ticketOutcomes.map((o) => [o.line, o]));
    const failures = results.filter((r) => r.status === 'FAIL');

    content.push(paragraph(bold('Failures')));
    content.push(
      bulletList(
        failures
          .slice(0, MAX_FAILURES_LISTED)
          .map((r) => [bold(`${r.boardId} / ${r.testName}: `), text(r.reason), ...ticketNote(outcomeByLine.get(r.line), baseUrl)])
      )
    );
    if (failures.length > MAX_FAILURES_LISTED) {
      content.push(paragraph(text(`…and ${failures.length - MAX_FAILURES_LISTED} more. Open the SpecCheck tab to see them all.`)));
    }
    if (skippedOverLimit > 0) {
      content.push(
        paragraph(text(`${plural(skippedOverLimit, 'failure')} did not get a ticket yet. Paste this log on the SpecCheck tab to create the rest.`))
      );
    }
  }

  // ----- Rows we couldn't read -----
  if (parseErrors.length > 0) {
    const first = parseErrors[0];
    content.push(paragraph(text(`${plural(parseErrors.length, 'row')} skipped (for example line ${first.line}: ${first.message}).`)));
  }

  content.push(paragraph(text('These results are also included in SpecCheck Insights and the SpecCheck Analyst agent.', [{ type: 'em' }])));

  return { type: 'doc', version: 1, content };
}

/**
 * Which files were just attached? Jira describes the change in the event's "changelog":
 * one item per changed field. For attachments, `to` is the new attachment's ID and
 * `toString` is its file name. (Removed attachments have an empty `to`, so we skip them.)
 *
 * @param {object} event - the avi:jira:updated:issue event
 * @returns {{ id: string, filename: string }[]}
 */
export function findNewAttachments(event) {
  const items = Array.isArray(event?.changelog?.items) ? event.changelog.items : [];
  return items
    .filter((item) => String(item?.field ?? item?.fieldId ?? '').toLowerCase() === 'attachment' && item.to)
    // (Every JS object has a built-in toString() function, so check it's really Jira's text field)
    .map((item) => ({ id: String(item.to), filename: typeof item.toString === 'string' ? item.toString : '' }));
}

/** Only look at files that end in .csv (any capitalisation). */
export const isCsvFile = (filename) => /\.csv$/i.test(filename ?? '');
