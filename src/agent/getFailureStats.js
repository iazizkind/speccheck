import api, { route } from '@forge/api';
import { summarizeHistory } from '../lib/history.js';
import { loadRuns } from '../lib/historyStore.js';
import { loadSpecs } from '../lib/specStore.js';

/*
 * The Rovo agent's action: "get-failure-stats" in manifest.yml.
 *
 * When someone asks the SpecCheck Analyst "which tests fail most?", Rovo's AI decides to call
 * this function. We return real numbers (as JSON), and the AI turns them into a written answer.
 * It reuses summarizeHistory() — the same code that powers the Insights tab.
 *
 * `payload` holds the inputs the AI filled in (projectKey, days) plus `payload.context`,
 * which tells us which Jira space the user is looking at (if any).
 */

/** How many tests to send back. The AI doesn't need hundreds of rows to answer well. */
const MAX_TESTS_RETURNED = 15;

/** "7", 7, 7.0 -> 7. Anything else (empty, "abc", -3) -> undefined, meaning "all time". */
function toDays(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 3650 ? n : undefined;
}

/**
 * Find the Jira space AND make sure the person chatting is allowed to see it.
 *
 * The AI fills in projectKey, so it could be wrong or made up. Asking Jira *as the user*
 * gives us a built-in permission check: if they can't see the space, Jira says 404 and
 * we return nothing. (Our stored history itself has no permissions, so this check matters.)
 */
async function findProjectForUser(projectIdOrKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${projectIdOrKey}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const project = await res.json();
  return { id: project.id, key: project.key, name: project.name };
}

export async function getFailureStats(payload) {
  // 1. Which space? Prefer one the user named; otherwise the space they're currently in.
  const named = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  const fromPage = payload?.context?.jira?.projectId ?? payload?.context?.jira?.projectKey;
  const wanted = named || fromPage;

  if (!wanted) {
    return {
      error: 'NEED_SPACE',
      message: 'I need to know which Jira space to look at. Ask the user for the space key (for example KAN).',
    };
  }

  // Space keys are letters/numbers/underscores; IDs are numbers. Reject anything else early.
  if (!/^[A-Z0-9_]{1,50}$/i.test(String(wanted))) {
    return { error: 'BAD_SPACE', message: `"${wanted}" is not a valid Jira space key.` };
  }

  const project = await findProjectForUser(String(wanted));
  if (!project) {
    return {
      error: 'SPACE_NOT_FOUND',
      message: `No Jira space "${wanted}" was found, or the user does not have permission to see it.`,
    };
  }

  // 2. Load the saved history + limits for that space and add it up
  const days = toDays(payload?.days);
  const [runs, { specs }] = await Promise.all([loadRuns(project.id), loadSpecs(project.id)]);
  const insights = summarizeHistory(runs, { days });

  // 3. Spec limits for the tests that failed, so the AI can mention them
  const specByName = new Map(Object.entries(specs).map(([name, spec]) => [name.toUpperCase(), spec]));
  const failingSpecLimits = {};
  for (const t of insights.tests) {
    if (t.failed > 0 && specByName.has(t.testName)) failingSpecLimits[t.testName] = specByName.get(t.testName);
  }

  return {
    space: `${project.name} (${project.key})`,
    period: insights.period,
    logsChecked: insights.logsChecked,
    firstCheck: insights.firstCheck,
    lastCheck: insights.lastCheck,
    measurementsChecked: insights.measurementsChecked,
    measurementsFailed: insights.measurementsFailed,
    failRatePercent: insights.failRatePercent,
    tests: insights.tests.slice(0, MAX_TESTS_RETURNED),
    moreTestsNotShown: Math.max(0, insights.tests.length - MAX_TESTS_RETURNED),
    boardsWithMostFailures: insights.boards,
    recentChecks: insights.recentChecks,
    failingSpecLimits,
  };
}
