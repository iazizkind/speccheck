import api, { route } from '@forge/api';

/** Max tickets handled per click (keeps us well under Forge's time limit). */
export const MAX_TICKETS_PER_RUN = 20;

/** "PCB-002" -> "pcb-002", "VCC 3V3" -> "vcc-3v3" (safe for Jira labels) */
const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Hidden "fingerprint" label for one board + test, used to avoid duplicates. */
export const labelFor = (boardId, testName) =>
  `speccheck-${slug(boardId)}__${slug(testName)}`.slice(0, 255);

/** Small helper: call the Jira REST API as the current user, throw on errors. */
async function jira(method, path, body) {
  const res = await api.asUser().requestJira(path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`Jira said ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/** Pick "Bug" if the space has it, else "Task", else the first normal issue type. */
async function pickIssueTypeId(projectKey) {
  const data = await jira('GET', route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  const types = (data.issueTypes ?? data.values ?? []).filter((t) => !t.subtask);
  if (types.length === 0) {
    throw new Error(`No issue types available in space ${projectKey}`);
  }
  const byName = (name) => types.find((t) => t.name.toLowerCase() === name);
  return (byName('bug') ?? byName('task') ?? types[0]).id;
}

/** Return the key of an OPEN ticket with this label, or null. */
async function findOpenTicket(projectKey, label) {
  const jql = `project = "${projectKey}" AND labels = "${label}" AND statusCategory != Done ORDER BY created DESC`;
  const data = await jira('POST', route`/rest/api/3/search/jql`, {
    jql,
    fields: ['summary'],
    maxResults: 1,
  });
  return data.issues?.[0]?.key ?? null;
}

// ---------- Ticket text (Jira uses "ADF" JSON for descriptions) ----------

const formatLimits = (low, high, unit) => {
  const u = unit ? ` ${unit}` : '';
  if (low === null && high === null) return 'none';
  if (low === null) return `≤ ${high}${u}`;
  if (high === null) return `≥ ${low}${u}`;
  return `${low} to ${high}${u}`;
};

const adfText = (t, bold = false) => ({
  type: 'text',
  text: String(t),
  ...(bold ? { marks: [{ type: 'strong' }] } : {}),
});

const adfItem = (label, value) => ({
  type: 'listItem',
  content: [
    {
      type: 'paragraph',
      content: [adfText(`${label}: `, true), adfText(value === '' || value == null ? '—' : value)],
    },
  ],
});

function buildDescription(r) {
  const measured = r.unit ? `${r.value} ${r.unit}` : `${r.value}`;
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [adfText('SpecCheck found a measurement outside its spec limits.')],
      },
      {
        type: 'bulletList',
        content: [
          adfItem('Board', r.boardId),
          adfItem('Test', r.testName),
          adfItem('Measured', measured),
          adfItem('Spec limits', formatLimits(r.low, r.high, r.unit)),
          adfItem('Problem', r.reason),
          adfItem('Limits from', r.limitSource === 'csv' ? 'test log' : 'SpecCheck settings'),
          adfItem('Test log line', r.line),
          adfItem('Timestamp', r.timestamp),
        ],
      },
    ],
  };
}

function buildSummary(r) {
  const measured = r.unit ? `${r.value} ${r.unit}` : `${r.value}`;
  return `[SpecCheck] ${r.boardId} – ${r.testName} out of spec (${measured})`.slice(0, 255);
}

/**
 * Create one Jira ticket per FAIL result, skipping ones that already have an open ticket.
 * @param {object[]} results - from checkMeasurements()
 * @param {string} projectKey - e.g. "KAN"
 */
export async function createTicketsForFailures(results, projectKey) {
  const failures = results.filter((r) => r.status === 'FAIL');
  const toProcess = failures.slice(0, MAX_TICKETS_PER_RUN);

  if (toProcess.length === 0) {
    return { outcomes: [], skippedOverLimit: 0 };
  }

  // Not wrapped in try/catch on purpose: if the user still needs to
  // "Allow access", Forge must see this error to show the consent screen.
  const issueTypeId = await pickIssueTypeId(projectKey);

  const seen = new Map(); // label -> issue key (handles retests inside the same log)
  const outcomes = [];

  for (const r of toProcess) {
    const label = labelFor(r.boardId, r.testName);
    const base = { line: r.line, boardId: r.boardId, testName: r.testName, dedupeKey: r.dedupeKey };

    if (seen.has(label)) {
      outcomes.push({ ...base, action: 'duplicate-in-log', issueKey: seen.get(label) });
      continue;
    }

    try {
      const existingKey = await findOpenTicket(projectKey, label);
      if (existingKey) {
        seen.set(label, existingKey);
        outcomes.push({ ...base, action: 'existing', issueKey: existingKey });
        continue;
      }

      const created = await jira('POST', route`/rest/api/3/issue`, {
        fields: {
          project: { key: projectKey },
          issuetype: { id: issueTypeId },
          summary: buildSummary(r),
          description: buildDescription(r),
          labels: ['speccheck', label],
        },
      });

      seen.set(label, created.key);
      outcomes.push({ ...base, action: 'created', issueKey: created.key });
    } catch (err) {
      console.error(`Ticket for ${r.boardId}/${r.testName} failed:`, err);
      outcomes.push({ ...base, action: 'error', error: err.message });
    }
  }

  return { outcomes, skippedOverLimit: failures.length - toProcess.length };
}