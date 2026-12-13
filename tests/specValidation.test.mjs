import assert from "node:assert/strict";
import { rowsToSpecs, specsToRows, MAX_SPECS } from "../src/lib/specValidation.js";
import { DEFAULT_SPECS } from "../src/lib/defaultSpecs.js";
import { parseTestLog } from "../src/lib/csvParser.js";
import { checkMeasurements } from "../src/lib/specChecker.js";

// 1. Round trip: example specs -> editor rows -> specs gives back the same thing
const rows = specsToRows(DEFAULT_SPECS);
assert.deepEqual(rows[2], { testName: "IDLE_CURRENT", low: "", high: "120", unit: "mA" });
const back = rowsToSpecs(rows);
assert.equal(back.ok, true);
assert.deepEqual(back.specs, DEFAULT_SPECS);

// 2. Text is trimmed, blank limits become null, fully blank rows are ignored
const r2 = rowsToSpecs([
  { testName: "  VCC ", low: " 3.1 ", high: "", unit: " V " },
  { testName: "", low: "", high: "", unit: "" },
]);
assert.deepEqual(r2, { ok: true, specs: { VCC: { low: 3.1, high: null, unit: "V" } } });

// 3. Every problem is reported with its row number, and nothing is returned to save
const r3 = rowsToSpecs([
  { testName: "A", low: "abc", high: "1", unit: "" }, // row 1: bad number
  { testName: "", low: "1", high: "2", unit: "" }, // row 2: no name
  { testName: "B", low: "", high: "", unit: "V" }, // row 3: no limits
  { testName: "C", low: "5", high: "1", unit: "" }, // row 4: low > high
  { testName: "a", low: "0", high: "1", unit: "" }, // row 5: same name as row 1
]);
assert.equal(r3.ok, false);
assert.deepEqual(r3.errors.map((e) => e.row), [1, 2, 3, 4, 5]);
assert.match(r3.errors[4].message, /row 1/);

// 4. Garbage input from the frontend is rejected, not crashed on
assert.equal(rowsToSpecs(null).ok, false);
assert.equal(rowsToSpecs("x").ok, false);
assert.equal(rowsToSpecs([null, 5, "x"]).ok, true); // all treated as blank rows

// 5. Too many tests
const many = Array.from({ length: MAX_SPECS + 1 }, (_, i) => ({ testName: `T${i}`, low: "0", high: "1", unit: "" }));
assert.equal(rowsToSpecs(many).ok, false);

// 6. Saved specs work with the checker (lowercase name in log still matches)
const saved = rowsToSpecs([{ testName: "VCC", low: "3.0", high: "3.6", unit: "V" }]).specs;
const result = checkMeasurements(parseTestLog("board_id,test_name,value,unit\nPCB-1,vcc,3.7,V\n").rows, saved);
assert.equal(result.results[0].status, "FAIL");

console.log("Spec validation tests passed (6)");
