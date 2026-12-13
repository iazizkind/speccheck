/*
 * Check history: what we remember about each log that was checked, and how we add it up.
 *
 * Every time someone clicks "Check log", we save ONE small "run record" (not the whole log):
 *   {
 *     checkedAt: '2026-12-13T16:05:00.000Z',
 *     total: 9, pass: 6, fail: 3, invalid: 0, noSpec: 0, boardsTested: 3, boardsFailed: 2,
 *     tests:  { VCC_3V3: { checked: 3, failed: 1 }, ... },   // per test
 *     failedBoards: { 'PCB-002': 2, 'PCB-003': 1 },          // only boards that failed something
 *   }
 *
 * summarizeHistory() then adds many run records together to answer questions like
 * "which tests fail most?" — used by the Insights tab and by the Rovo agent.
 *
 * No Forge imports here, so the tests in /tests can run this with plain Node.
 */

/** Limits that keep one saved record small, even for a 5000-row log. */
const MAX_TESTS_PER_RUN = 200;
const MAX_BOARDS_PER_RUN = 100;

/** Keep only the `max` entries with the biggest `score`. */
function keepTop(object, max, score) {
  const entries = Object.entries(object);
  if (entries.length <= max) return object;
  entries.sort((a, b) => score(b[1]) - score(a[1]));
  return Object.fromEntries(entries.slice(0, max));
}

/**
 * Turn the results of one check into a small record worth saving.
 *
 * @param {object[]} results - from checkMeasurements()
 * @param {object} summary - from checkMeasurements()
 * @param {string} checkedAt - ISO date string
 */
export function buildRunRecord(results, summary, checkedAt) {
  const tests = {};
  const failedBoards = {};

  for (const r of results) {
    // Only PASS and FAIL count as "checked": INVALID / NO_SPEC rows weren't really tested
    if (r.status !== 'PASS' && r.status !== 'FAIL') continue;

    // Test names match case-insensitively everywhere in SpecCheck, so group them in UPPERCASE
    const testName = r.testName.toUpperCase();
    tests[testName] ??= { checked: 0, failed: 0 };
    tests[testName].checked++;

    if (r.status === 'FAIL') {
      tests[testName].failed++;
      failedBoards[r.boardId] = (failedBoards[r.boardId] ?? 0) + 1;
    }
  }

  return {
    checkedAt,
    total: summary.total,
    pass: summary.pass,
    fail: summary.fail,
    invalid: summary.invalid,
    noSpec: summary.noSpec,
    boardsTested: summary.boardsTested,
    boardsFailed: summary.boardsFailed,
    tests: keepTop(tests, MAX_TESTS_PER_RUN, (t) => t.failed * 1e6 + t.checked),
    failedBoards: keepTop(failedBoards, MAX_BOARDS_PER_RUN, (n) => n),
  };
}

/** 0.0567 -> 5.7 (a percentage with one decimal). */
const percent = (part, whole) => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);

/**
 * Add up many run records.
 *
 * @param {object[]} runs - saved run records (any order)
 * @param {{ days?: number, now?: Date, topN?: number }} [options]
 *   days: only count checks from the last N days (leave out for "all time")
 *   now:  "today" (the tests pass a fixed date; normally it's the real time)
 *   topN: how many boards to list
 */
export function summarizeHistory(runs, { days, now = new Date(), topN = 10 } = {}) {
  let selected = Array.isArray(runs) ? runs.filter((r) => r && typeof r.checkedAt === 'string') : [];

  if (Number.isFinite(days) && days > 0) {
    const since = now.getTime() - days * 24 * 60 * 60 * 1000;
    selected = selected.filter((r) => Date.parse(r.checkedAt) >= since);
  }

  // Oldest first, so "recentChecks" below can take the end of the list
  selected.sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));

  const testTotals = {};
  const boardTotals = {};
  let checked = 0;
  let failed = 0;

  for (const run of selected) {
    for (const [testName, t] of Object.entries(run.tests ?? {})) {
      testTotals[testName] ??= { testName, checked: 0, failed: 0, logsWithFailures: 0 };
      testTotals[testName].checked += t.checked;
      testTotals[testName].failed += t.failed;
      if (t.failed > 0) testTotals[testName].logsWithFailures++;
      checked += t.checked;
      failed += t.failed;
    }
    for (const [boardId, n] of Object.entries(run.failedBoards ?? {})) {
      boardTotals[boardId] = (boardTotals[boardId] ?? 0) + n;
    }
  }

  // Most failures first; if two tests tie, the one with the higher fail rate wins
  const tests = Object.values(testTotals)
    .map((t) => ({ ...t, failRatePercent: percent(t.failed, t.checked) }))
    .sort((a, b) => b.failed - a.failed || b.failRatePercent - a.failRatePercent || a.testName.localeCompare(b.testName));

  const boards = Object.entries(boardTotals)
    .map(([boardId, failures]) => ({ boardId, failures }))
    .sort((a, b) => b.failures - a.failures || a.boardId.localeCompare(b.boardId))
    .slice(0, topN);

  const recentChecks = selected
    .slice(-10)
    .reverse()
    .map((r) => ({ checkedAt: r.checkedAt, total: r.total, fail: r.fail, boardsFailed: r.boardsFailed }));

  return {
    period: Number.isFinite(days) && days > 0 ? `last ${days} days` : 'all time',
    logsChecked: selected.length,
    firstCheck: selected[0]?.checkedAt ?? null,
    lastCheck: selected.at(-1)?.checkedAt ?? null,
    measurementsChecked: checked,
    measurementsFailed: failed,
    failRatePercent: percent(failed, checked),
    tests,
    boards,
    recentChecks,
  };
}
