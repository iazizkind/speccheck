/** Maximum number of data rows accepted in a single CSV log. */
export const MAX_ROWS = 5000;

const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

const HEADER_ALIASES = {
  board_id: "board_id",
  board: "board_id",
  serial: "board_id",
  serial_number: "board_id",
  sn: "board_id",
  dut: "board_id",

  test_name: "test_name",
  test: "test_name",
  test_id: "test_name",
  parameter: "test_name",

  value: "value",
  measured: "value",
  measurement: "value",
  reading: "value",
  result: "value",

  unit: "unit",
  units: "unit",

  low_limit: "low_limit",
  low: "low_limit",
  min: "low_limit",
  lsl: "low_limit",
  lower_limit: "low_limit",

  high_limit: "high_limit",
  high: "high_limit",
  max: "high_limit",
  usl: "high_limit",
  upper_limit: "high_limit",

  timestamp: "timestamp",
  time: "timestamp",
  date: "timestamp",
  datetime: "timestamp",
};

const REQUIRED_COLUMNS = ["board_id", "test_name", "value"];

/**
 * @typedef {object} Row
 * @property {number} line - 1-based starting line number in the CSV file.
 * @property {string} boardId - Trimmed board identifier.
 * @property {string} testName - Trimmed test name.
 * @property {number | null} value - Parsed numeric measurement, or null if invalid.
 * @property {string} rawValue - Original trimmed measurement string.
 * @property {string} unit - Trimmed unit string, or "".
 * @property {number | null} low - Parsed low limit, or null if blank.
 * @property {number | null} high - Parsed high limit, or null if blank.
 * @property {string} timestamp - Trimmed timestamp string, or "".
 */

/**
 * @typedef {object} ParseError
 * @property {number} line - 1-based line number where the error occurred.
 * @property {string} message - Human-readable error description.
 */

/**
 * @typedef {object} ParseResult
 * @property {Row[]} rows - Validly parsed measurement rows.
 * @property {ParseError[]} errors - Row-level parsing errors.
 * @property {string | null} fatal - Fatal file-level error, or null if none.
 */

/**
 * Strictly parses a numeric string into a finite number.
 *
 * @param {string} str - Raw string to parse.
 * @returns {number | null} Parsed number, or null if invalid.
 */
export function parseNumber(str) {
  if (typeof str !== "string") {
    return null;
  }
  const trimmed = str.trim();
  if (!NUMBER_PATTERN.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalizes a CSV header name for alias lookup.
 *
 * @param {string} header
 * @returns {string}
 */
function normalizeHeader(header) {
  return header.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/**
 * Parses RFC 4180 CSV text into records while skipping blank and `#` comment lines.
 *
 * @param {string} text
 * @returns {{ line: number, fields: string[] }[]}
 */
function parseCsvRecords(text) {
  const records = [];
  const len = text.length;
  let i = 0;
  let lineNum = 1;

  while (i < len) {
    let lineEnd = i;
    while (lineEnd < len && text[lineEnd] !== "\n" && text[lineEnd] !== "\r") {
      lineEnd++;
    }

    const trimmedStart = text.slice(i, lineEnd).trimStart();
    if (trimmedStart.length === 0 || trimmedStart.startsWith("#")) {
      i = lineEnd;
      if (i < len) {
        i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
        lineNum++;
      }
      continue;
    }

    const recordLine = lineNum;
    const fields = [];

    while (true) {
      let field = "";

      if (i < len && text[i] === '"') {
        i++;
        while (i < len) {
          const ch = text[i];
          if (ch === '"') {
            if (i + 1 < len && text[i + 1] === '"') {
              field += '"';
              i += 2;
            } else {
              i++;
              break;
            }
          } else if (ch === "\r" && text[i + 1] === "\n") {
            field += "\r\n";
            i += 2;
            lineNum++;
          } else if (ch === "\n" || ch === "\r") {
            field += ch;
            i++;
            lineNum++;
          } else {
            field += ch;
            i++;
          }
        }
        while (i < len && text[i] !== "," && text[i] !== "\n" && text[i] !== "\r") {
          field += text[i];
          i++;
        }
      } else {
        while (i < len && text[i] !== "," && text[i] !== "\n" && text[i] !== "\r") {
          field += text[i];
          i++;
        }
      }

      fields.push(field);

      if (i < len && text[i] === ",") {
        i++;
        continue;
      }

      if (i < len) {
        i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
        lineNum++;
      }
      break;
    }

    records.push({ line: recordLine, fields });
  }

  return records;
}

/**
 * Parses a hardware test log CSV into structured measurement rows and errors.
 *
 * @param {string} csvText - Raw CSV file content.
 * @returns {ParseResult}
 */
export function parseTestLog(csvText) {
  if (typeof csvText !== "string" || csvText.length === 0) {
    return { rows: [], errors: [], fatal: "The CSV is empty." };
  }

  const text = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const records = parseCsvRecords(text);

  if (records.length === 0) {
    return { rows: [], errors: [], fatal: "The CSV is empty." };
  }

  const headerFields = records[0].fields;
  const colMap = {};

  for (let idx = 0; idx < headerFields.length; idx++) {
    const canonical = HEADER_ALIASES[normalizeHeader(headerFields[idx])];
    if (canonical && !(canonical in colMap)) {
      colMap[canonical] = idx;
    }
  }

  const missing = REQUIRED_COLUMNS.filter((col) => !(col in colMap));
  if (missing.length > 0) {
    const found = headerFields.map((h) => h.trim()).join(", ");
    return {
      rows: [],
      errors: [],
      fatal: `Missing required column(s): ${missing.join(", ")}. Found columns: ${found}`,
    };
  }

  const dataRecords = records
    .slice(1)
    .filter((record) => record.fields.some((field) => field.trim() !== ""));

  if (dataRecords.length > MAX_ROWS) {
    return {
      rows: [],
      errors: [],
      fatal: `Too many rows (${dataRecords.length}). Maximum is ${MAX_ROWS}.`,
    };
  }

  const rows = [];
  const errors = [];

  for (const record of dataRecords) {
    const { line, fields } = record;
    const cell = (key) => {
      const idx = colMap[key];
      return idx === undefined ? "" : (fields[idx] ?? "").trim();
    };

    const boardId = cell("board_id");
    const testName = cell("test_name");
    const rawValue = cell("value");
    const unit = cell("unit");
    const rawLow = cell("low_limit");
    const rawHigh = cell("high_limit");
    const timestamp = cell("timestamp");

    let hasError = false;

    if (!boardId) {
      errors.push({ line, message: "Missing board_id" });
      hasError = true;
    }

    if (!testName) {
      errors.push({ line, message: "Missing test_name" });
      hasError = true;
    }

    let low = null;
    if (rawLow !== "") {
      low = parseNumber(rawLow);
      if (low === null) {
        errors.push({ line, message: `Invalid low_limit '${rawLow}'` });
        hasError = true;
      }
    }

    let high = null;
    if (rawHigh !== "") {
      high = parseNumber(rawHigh);
      if (high === null) {
        errors.push({ line, message: `Invalid high_limit '${rawHigh}'` });
        hasError = true;
      }
    }

    if (hasError) {
      continue;
    }

    rows.push({
      line,
      boardId,
      testName,
      value: parseNumber(rawValue),
      rawValue,
      unit,
      low,
      high,
      timestamp,
    });
  }

  return { rows, errors, fatal: null };
}