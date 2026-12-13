import assert from "node:assert/strict";
import { buildRunRecord, summarizeHistory } from "../src/lib/history.js";
import { parseTestLog } from "../src/lib/csvParser.js";
import { checkMeasurements } from "../src/lib/specChecker.js";
import { DEFAULT_SPECS } from "../src/lib/defaultSpecs.js";

/** Check a CSV with the example specs and turn it into a run record. */
function record(csv, checkedAt) {
  const { results, summary } = checkMeasurements(parseTestLog(csv).rows, DEFAULT_SPECS);
  return buildRunRecord(results, summary, checkedAt);
}

const LOG_A = `board_id,test_name,value,unit
PCB-1,VCC_3V3,3.52,V
PCB-1,IDLE_CURRENT,90,mA
PCB-2,vcc_3v3,3.30,V
PCB-2,IDLE_CURRENT,abc,mA
PCB-3,UNKNOWN_TEST,1,V`;

const LOG_B = `board_id,test_name,value,unit
PCB-4,IDLE_CURRENT,150,mA
PCB-4,VCC_3V3,3.60,V
PCB-5,IDLE_CURRENT,160,mA`;

// 1. One record: INVALID / NO_SPEC rows don't count as checked, names are grouped in UPPERCASE
const a = record(LOG_A, "2026-12-01T10:00:00.000Z");
assert.deepEqual(a.tests, {
  VCC_3V3: { checked: 2, failed: 1 },
  IDLE_CURRENT: { checked: 1, failed: 0 },
});
assert.deepEqual(a.failedBoards, { "PCB-1": 1 });
assert.equal(a.total, 5);
assert.equal(a.fail, 1);

// 2. Adding two records together: most failures first
const b = record(LOG_B, "2026-12-10T10:00:00.000Z");
const all = summarizeHistory([b, a], { now: new Date("2026-12-13T00:00:00Z") });
assert.equal(all.logsChecked, 2);
assert.equal(all.firstCheck, "2026-12-01T10:00:00.000Z");
assert.equal(all.lastCheck, "2026-12-10T10:00:00.000Z");
assert.equal(all.measurementsChecked, 6);
assert.equal(all.measurementsFailed, 4);
assert.equal(all.failRatePercent, 66.7);
assert.deepEqual(all.tests.map((t) => [t.testName, t.failed, t.checked, t.logsWithFailures]), [
  ["IDLE_CURRENT", 2, 3, 1],
  ["VCC_3V3", 2, 3, 2],
]);
assert.deepEqual(all.boards[0], { boardId: "PCB-4", failures: 2 });
assert.equal(all.recentChecks[0].checkedAt, "2026-12-10T10:00:00.000Z"); // newest first

// 3. "Last 5 days" leaves out the older log
const recent = summarizeHistory([a, b], { days: 5, now: new Date("2026-12-13T00:00:00Z") });
assert.equal(recent.logsChecked, 1);
assert.equal(recent.period, "last 5 days");

// 4. Empty or broken history doesn't crash
const none = summarizeHistory([]);
assert.equal(none.logsChecked, 0);
assert.equal(none.failRatePercent, 0);
assert.equal(none.firstCheck, null);
assert.equal(summarizeHistory(null).logsChecked, 0);
assert.equal(summarizeHistory([null, { nope: 1 }]).logsChecked, 0);

console.log("History tests passed (4)");
