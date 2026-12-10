import { parseNumber } from "./csvParser.js";

/**
 * @typedef {object} SpecLimit
 * @property {number | string | null} [low] - Inclusive lower limit, or null if unbounded.
 * @property {number | string | null} [high] - Inclusive upper limit, or null if unbounded.
 * @property {string} [unit] - Expected unit string, or "".
 */

/**
 * @typedef {object} CheckResult
 * @property {number} line
 * @property {string} boardId
 * @property {string} testName
 * @property {number | null} value
 * @property {string} rawValue
 * @property {string} unit
 * @property {number | null} low
 * @property {number | null} high
 * @property {"csv" | "settings" | null} limitSource
 * @property {"PASS" | "FAIL" | "NO_SPEC" | "INVALID"} status
 * @property {string} reason
 * @property {string} dedupeKey
 * @property {string} timestamp
 */

/**
 * @typedef {object} CheckSummary
 * @property {number} total
 * @property {number} pass
 * @property {number} fail
 * @property {number} noSpec
 * @property {number} invalid
 * @property {number} boardsTested
 * @property {number} boardsFailed
 * @property {Record<string, number>} failsByTest
 */

/**
 * Converts a raw settings limit value into a finite number or null.
 *
 * @param {unknown} v
 * @returns {number | null}
 */
function toLimit(v) {
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v === "string") {
    return parseNumber(v);
  }
  return null;
}

/**
 * Formats a numeric value with an optional unit without extra whitespace.
 *
 * @param {number} num
 * @param {string} unit
 * @returns {string}
 */
function formatWithUnit(num, unit) {
  return unit ? `${num} ${unit}` : `${num}`;
}

/**
 * Evaluates parsed test measurements against CSV or configured specification limits.
 *
 * @param {import("./csvParser.js").Row[]} rows - Parsed measurement rows.
 * @param {Record<string, SpecLimit>} [specs={}] - Configured specification limits keyed by test name.
 * @returns {{ results: CheckResult[], summary: CheckSummary }}
 */
export function checkMeasurements(rows, specs = {}) {
  const normalizedSpecs = new Map();

  if (specs && typeof specs === "object") {
    for (const [name, spec] of Object.entries(specs)) {
      const key = name.trim().toUpperCase();
      if (!normalizedSpecs.has(key) && spec && typeof spec === "object") {
        normalizedSpecs.set(key, {
          low: toLimit(spec.low),
          high: toLimit(spec.high),
          unit: typeof spec.unit === "string" ? spec.unit.trim() : "",
        });
      }
    }
  }

  const results = [];
  const firstSeenTestName = new Map();
  const boardsTestedSet = new Set();
  const boardsFailedSet = new Set();
  const failsByTest = {};

  let pass = 0;
  let fail = 0;
  let noSpec = 0;
  let invalid = 0;

  for (const row of rows) {
    const boardId = typeof row.boardId === "string" ? row.boardId.trim() : "";
    const testName = typeof row.testName === "string" ? row.testName.trim() : "";
    const normTestName = testName.toUpperCase();
    const value = row.value ?? null;
    const rawValue = typeof row.rawValue === "string" ? row.rawValue : "";
    const unit = typeof row.unit === "string" ? row.unit.trim() : "";
    const rowLow = row.low ?? null;
    const rowHigh = row.high ?? null;
    const timestamp = typeof row.timestamp === "string" ? row.timestamp : "";

    if (!firstSeenTestName.has(normTestName)) {
      firstSeenTestName.set(normTestName, testName);
    }

    const spec = normalizedSpecs.get(normTestName) ?? null;

    /** @type {"csv" | "settings" | null} */
    let limitSource = null;
    let low = null;
    let high = null;

    if (rowLow !== null || rowHigh !== null) {
      low = rowLow;
      high = rowHigh;
      limitSource = "csv";
    } else if (spec !== null) {
      low = spec.low;
      high = spec.high;
      limitSource = "settings";
    }

    const displayUnit = unit || (limitSource === "settings" ? spec.unit : "");

    /** @type {"PASS" | "FAIL" | "NO_SPEC" | "INVALID"} */
    let status;
    let reason = "";

    if (value === null) {
      status = "INVALID";
      reason = `Value '${rawValue}' is not a number`;
    } else if (limitSource === null || (low === null && high === null)) {
      status = "NO_SPEC";
      reason = `No spec limits for ${testName}`;
    } else if (low !== null && high !== null && low > high) {
      status = "INVALID";
      reason = `Low limit ${low} is greater than high limit ${high}`;
    } else if (
      limitSource === "settings" &&
      spec.unit !== "" &&
      unit !== "" &&
      unit.toLowerCase() !== spec.unit.toLowerCase()
    ) {
      status = "INVALID";
      reason = `Unit mismatch: log has '${unit}', spec expects '${spec.unit}'`;
    } else if (low !== null && value < low) {
      status = "FAIL";
      reason = `${formatWithUnit(value, displayUnit)} is below low limit ${formatWithUnit(low, displayUnit)}`;
    } else if (high !== null && value > high) {
      status = "FAIL";
      reason = `${formatWithUnit(value, displayUnit)} is above high limit ${formatWithUnit(high, displayUnit)}`;
    } else {
      status = "PASS";
      reason = "";
    }

    boardsTestedSet.add(boardId);

    if (status === "PASS") {
      pass++;
    } else if (status === "FAIL") {
      fail++;
      boardsFailedSet.add(boardId);
      const displayTest = firstSeenTestName.get(normTestName);
      failsByTest[displayTest] = Object.hasOwn(failsByTest, displayTest)
        ? failsByTest[displayTest] + 1
        : 1;
    } else if (status === "NO_SPEC") {
      noSpec++;
    } else if (status === "INVALID") {
      invalid++;
    }

    results.push({
      line: row.line,
      boardId,
      testName,
      value,
      rawValue,
      unit,
      low,
      high,
      limitSource,
      status,
      reason,
      dedupeKey: `${boardId}::${normTestName}`,
      timestamp,
    });
  }

  return {
    results,
    summary: {
      total: results.length,
      pass,
      fail,
      noSpec,
      invalid,
      boardsTested: boardsTestedSet.size,
      boardsFailed: boardsFailedSet.size,
      failsByTest,
    },
  };
}