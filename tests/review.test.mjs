import assert from "node:assert/strict";
import { parseTestLog } from "../src/lib/csvParser.js";
import { checkMeasurements } from "../src/lib/specChecker.js";

// 1. Excel-style empty rows (",,") are ignored, not reported as errors
const p = parseTestLog("board_id,test_name,value\r\nPCB-1,VCC,3.3\r\n,,\r\n,,\r\n");
assert.equal(p.rows.length, 1);
assert.equal(p.errors.length, 0);

// 2. Settings limits saved as text (like a form would) still work
const rows = parseTestLog("board_id,test_name,value,unit\nPCB-1,VCC,3.52,V\nPCB-2,VCC,3.30,V\n").rows;
const r = checkMeasurements(rows, { VCC: { low: "3.135", high: "3.465", unit: "V" } });
assert.equal(r.results[0].status, "FAIL");
assert.equal(r.results[1].status, "PASS");

// 3. A blank limit means "no limit", NOT zero
const r2 = checkMeasurements(parseTestLog("board_id,test_name,value\nPCB-1,CUR,-5\n").rows, { CUR: { low: "", high: "10" } });
assert.equal(r2.results[0].status, "PASS");

// 4. If the log has no unit, the reason uses the spec's unit
const r3 = checkMeasurements(parseTestLog("board_id,test_name,value\nPCB-1,VCC,3.52\n").rows, { VCC: { low: 3.135, high: 3.465, unit: "V" } });
assert.equal(r3.results[0].reason, "3.52 V is above high limit 3.465 V");

console.log("Review tests passed (4)");