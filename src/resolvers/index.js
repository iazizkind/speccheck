import Resolver from '@forge/resolver';
import { parseTestLog } from '../lib/csvParser.js';
import { checkMeasurements } from '../lib/specChecker.js';
import { createTicketsForFailures } from '../lib/jiraTickets.js';
import { loadSpecs, saveSpecs } from '../lib/specStore.js';
import { rowsToSpecs, specsToRows } from '../lib/specValidation.js';
import { buildRunRecord, summarizeHistory } from '../lib/history.js';
import { loadRuns, saveRun } from '../lib/historyStore.js';

const resolver = new Resolver();

/**
 * Which Jira space is the user in? Forge fills in `req.context` itself, so the
 * frontend can't fake it: we always use this, never a project sent in the payload.
 */
const projectFrom = (req) => req.context?.extension?.project ?? null;

const NO_PROJECT = { ok: false, error: 'Open SpecCheck from a Jira space.' };

/** Parse + check a CSV against the given spec limits. Shared by checkLog and createTickets. */
function runCheck(csvText, specs) {
  if (typeof csvText !== 'string' || csvText.trim() === '') {
    return { ok: false, error: 'Please paste a CSV test log first.' };
  }
  const parsed = parseTestLog(csvText);
  if (parsed.fatal) {
    return { ok: false, error: parsed.fatal };
  }
  const { results, summary } = checkMeasurements(parsed.rows, specs);
  return { ok: true, results, summary, parseErrors: parsed.errors };
}

// ---------- Check log tab ----------

// Frontend sends CSV text → we load this space's limits, check the log,
// remember a summary of it (for Insights / Rovo), and send back PASS/FAIL results
resolver.define('checkLog', async (req) => {
  const project = projectFrom(req);
  if (!project?.id) return NO_PROJECT;

  let check;
  try {
    const { specs } = await loadSpecs(project.id);
    check = runCheck(req.payload?.csvText, specs);
  } catch (err) {
    console.error('checkLog failed:', err);
    return { ok: false, error: 'Something went wrong while checking the log.' };
  }

  // Saving history is a bonus: if it fails, still show the results
  if (check.ok && check.summary.total > 0) {
    try {
      const record = buildRunRecord(check.results, check.summary, new Date().toISOString());
      await saveRun(project.id, req.payload.csvText, record);
    } catch (err) {
      console.error('Could not save check history:', err);
    }
  }

  return check;
});

// Frontend sends the SAME CSV text → we re-check it and create tickets for the FAILs
resolver.define('createTickets', async (req) => {
  const project = projectFrom(req);
  if (!project?.id || !project?.key) return NO_PROJECT;

  const { specs } = await loadSpecs(project.id);
  const check = runCheck(req.payload?.csvText, specs);
  if (!check.ok) {
    return check;
  }

  // No try/catch here on purpose: Forge needs to see "allow access" errors.
  // Errors for single tickets are caught inside createTicketsForFailures.
  const { outcomes, skippedOverLimit } = await createTicketsForFailures(check.results, project.key);
  return { ok: true, outcomes, skippedOverLimit };
});

// ---------- Spec limits tab ----------

// Send this space's limits to the editor (as text rows, ready for text boxes)
resolver.define('getSpecs', async (req) => {
  const project = projectFrom(req);
  if (!project?.id) return NO_PROJECT;

  try {
    const { specs, isDefault } = await loadSpecs(project.id);
    return { ok: true, rows: specsToRows(specs), isDefault };
  } catch (err) {
    console.error('getSpecs failed:', err);
    return { ok: false, error: 'Could not load the spec limits.' };
  }
});

// Check the rows the user typed; save them only if every row is valid
resolver.define('saveSpecs', async (req) => {
  const project = projectFrom(req);
  if (!project?.id) return NO_PROJECT;

  const checked = rowsToSpecs(req.payload?.rows);
  if (!checked.ok) {
    return { ok: false, errors: checked.errors };
  }

  try {
    await saveSpecs(project.id, checked.specs);
    // Send back the cleaned-up version (trimmed, blank rows removed) so the table matches what's saved
    return { ok: true, rows: specsToRows(checked.specs), isDefault: false };
  } catch (err) {
    console.error('saveSpecs failed:', err);
    return { ok: false, error: 'Could not save the spec limits. Please try again.' };
  }
});

// ---------- Insights tab ----------

// Add up every saved check for this space: which tests and boards fail most
resolver.define('getInsights', async (req) => {
  const project = projectFrom(req);
  if (!project?.id) return NO_PROJECT;

  try {
    const runs = await loadRuns(project.id);
    return { ok: true, insights: summarizeHistory(runs) };
  } catch (err) {
    console.error('getInsights failed:', err);
    return { ok: false, error: 'Could not load the check history.' };
  }
});

export const handler = resolver.getDefinitions();
