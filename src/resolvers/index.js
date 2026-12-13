import Resolver from '@forge/resolver';
import { parseTestLog } from '../lib/csvParser.js';
import { checkMeasurements } from '../lib/specChecker.js';
import { DEFAULT_SPECS } from '../lib/defaultSpecs.js';
import { createTicketsForFailures } from '../lib/jiraTickets.js';

const resolver = new Resolver();

/** Parse + check a CSV. Shared by both resolvers below. */
function runCheck(csvText) {
  if (typeof csvText !== 'string' || csvText.trim() === '') {
    return { ok: false, error: 'Please paste a CSV test log first.' };
  }
  const parsed = parseTestLog(csvText);
  if (parsed.fatal) {
    return { ok: false, error: parsed.fatal };
  }
  const { results, summary } = checkMeasurements(parsed.rows, DEFAULT_SPECS);
  return { ok: true, results, summary, parseErrors: parsed.errors };
}

// Frontend sends CSV text → we send back PASS/FAIL results
resolver.define('checkLog', (req) => {
  try {
    return runCheck(req.payload?.csvText);
  } catch (err) {
    console.error('checkLog failed:', err);
    return { ok: false, error: 'Something went wrong while checking the log.' };
  }
});

// Frontend sends the SAME CSV text → we re-check it and create tickets for the FAILs
resolver.define('createTickets', async (req) => {
  const projectKey = req.context?.extension?.project?.key;
  if (!projectKey) {
    return { ok: false, error: 'Open SpecCheck from a Jira space to create tickets.' };
  }

  const check = runCheck(req.payload?.csvText);
  if (!check.ok) {
    return check;
  }

  // No try/catch here on purpose: Forge needs to see "allow access" errors.
  // Errors for single tickets are caught inside createTicketsForFailures.
  const { outcomes, skippedOverLimit } = await createTicketsForFailures(check.results, projectKey);
  return { ok: true, outcomes, skippedOverLimit };
});

export const handler = resolver.getDefinitions();