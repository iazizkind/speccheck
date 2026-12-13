import assert from "node:assert/strict";
import { buildResultComment, findNewAttachments, isCsvFile } from "../src/lib/resultComment.js";
import { parseTestLog } from "../src/lib/csvParser.js";
import { checkMeasurements } from "../src/lib/specChecker.js";
import { DEFAULT_SPECS } from "../src/lib/defaultSpecs.js";

// 1. Only NEW attachments are picked up from the changelog (removed ones have no "to")
const event = {
  changelog: {
    items: [
      { field: "status", to: "3", toString: "In Progress" },
      { field: "Attachment", to: "10042", toString: "board_test.CSV" },
      { field: "Attachment", to: null, from: "10001", fromString: "old.csv" },
      { field: "Attachment", to: "10043", toString: "photo.png" },
    ],
  },
};
assert.deepEqual(findNewAttachments(event), [
  { id: "10042", filename: "board_test.CSV" },
  { id: "10043", filename: "photo.png" },
]);
assert.deepEqual(findNewAttachments({}), []);
assert.deepEqual(findNewAttachments(null), []);
// An item without Jira's toString text must not turn into JavaScript's built-in toString function
assert.deepEqual(findNewAttachments({ changelog: { items: [{ field: "attachment", to: "7" }] } }), [{ id: "7", filename: "" }]);

// 2. Only .csv files
assert.equal(isCsvFile("board_test.CSV"), true);
assert.equal(isCsvFile("photo.png"), false);
assert.equal(isCsvFile("log.csv.exe"), false);
assert.equal(isCsvFile(""), false);

// 3. Comment for a log with failures: yellow panel, each failure listed with its ticket as a link
const csv = `board_id,test_name,value,unit
PCB-1,VCC_3V3,3.52,V
PCB-1,IDLE_CURRENT,90,mA
PCB-2,IDLE_CURRENT,150,mA`;
const { results, summary } = checkMeasurements(parseTestLog(csv).rows, DEFAULT_SPECS);
const doc = buildResultComment({
  filename: "board_test.csv",
  summary,
  results,
  ticketOutcomes: [
    { line: 2, action: "created", issueKey: "KAN-9" },
    { line: 4, action: "existing", issueKey: "KAN-3" },
  ],
  baseUrl: "https://example.atlassian.net",
});
assert.equal(doc.type, "doc");
assert.equal(doc.content[0].attrs.panelType, "warning");
const json = JSON.stringify(doc);
assert.match(json, /2 measurements out of spec on 2 boards/);
assert.match(json, /https:\/\/example\.atlassian\.net\/browse\/KAN-9/);
assert.match(json, /already tracked in/);

// 4. All-pass log: green panel, no failure list, and no link needed
const pass = checkMeasurements(parseTestLog("board_id,test_name,value,unit\nPCB-1,VCC_3V3,3.3,V\n").rows, DEFAULT_SPECS);
const passDoc = buildResultComment({ filename: "ok.csv", summary: pass.summary, results: pass.results, baseUrl: null });
assert.equal(passDoc.content[0].attrs.panelType, "success");
assert.match(JSON.stringify(passDoc), /All 1 measurement passed/);
assert.doesNotMatch(JSON.stringify(passDoc), /Failures/);

console.log("Result comment tests passed (4)");
