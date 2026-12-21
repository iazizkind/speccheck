import assert from "node:assert/strict";
import { buildResultComment, attachmentFromEvent, isCsvFile } from "../src/lib/resultComment.js";
import { parseTestLog } from "../src/lib/csvParser.js";
import { checkMeasurements } from "../src/lib/specChecker.js";
import { DEFAULT_SPECS } from "../src/lib/defaultSpecs.js";

// 1. The file is read from an "attachment created" event (same shape as Forge's docs example)
const event = {
  eventType: "avi:jira:created:attachment",
  attachment: {
    id: "10042",
    issueId: "10001",
    fileName: "board_test.CSV",
    createDate: "2026-12-21 07:53:12.189",
    size: "10587",
    mimeType: "text/csv",
  },
};
assert.deepEqual(attachmentFromEvent(event), { id: "10042", issueId: "10001", filename: "board_test.CSV", size: 10587 });
assert.equal(attachmentFromEvent({}), null);
assert.equal(attachmentFromEvent(null), null);
// No ticket (issueId) means nothing to comment on
assert.equal(attachmentFromEvent({ attachment: { id: "7", fileName: "a.csv" } }), null);
// Missing name or size don't crash
assert.deepEqual(attachmentFromEvent({ attachment: { id: 7, issueId: 9 } }), { id: "7", issueId: "9", filename: "", size: null });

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
