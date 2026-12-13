import { parseNumber } from './csvParser.js';

/*
 * Spec limits come in two shapes in this app:
 *
 * 1. "Rows" — what the Spec limits tab shows and edits. One object per test,
 *    and every field is TEXT because it comes straight from a text box:
 *      [{ testName: 'VCC_3V3', low: '3.135', high: '3.465', unit: 'V' }, ...]
 *
 * 2. "Specs" — what we save in storage and what specChecker.js reads.
 *    One entry per test name, with real numbers (or null = "no limit"):
 *      { VCC_3V3: { low: 3.135, high: 3.465, unit: 'V' }, ... }
 *
 * This file converts between the two and checks that what the user typed makes sense.
 * It has no Forge imports, so the tests in /tests can run it with plain Node.
 */

/** Most tests one space can have (keeps the saved value small and the table usable). */
export const MAX_SPECS = 200;
export const MAX_TEST_NAME_LENGTH = 100;
export const MAX_UNIT_LENGTH = 20;

/** Safely turn anything into a trimmed string ('' for null/undefined/numbers we don't expect). */
const text = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/**
 * Specs object -> rows for the editor (numbers become text, null becomes '').
 * @param {Record<string, {low: number|null, high: number|null, unit?: string}>} specs
 */
export function specsToRows(specs) {
  return Object.entries(specs ?? {}).map(([testName, spec]) => ({
    testName,
    low: spec?.low === null || spec?.low === undefined ? '' : String(spec.low),
    high: spec?.high === null || spec?.high === undefined ? '' : String(spec.high),
    unit: typeof spec?.unit === 'string' ? spec.unit : '',
  }));
}

/**
 * Check the rows the user typed and, if they're all fine, turn them into a specs object.
 *
 * Rules:
 *  - Completely empty rows are ignored (the user clicked "Add test" but typed nothing).
 *  - Test name is required and must be unique (VCC_3V3 and vcc_3v3 count as the same test,
 *    because the checker matches names case-insensitively).
 *  - Low and high are optional, but at least one is needed. Blank means "no limit".
 *  - Low must not be bigger than high.
 *
 * @param {unknown} rows - whatever the frontend sent (we never trust it blindly)
 * @returns {{ ok: true, specs: object } | { ok: false, errors: {row: number, message: string}[] }}
 *          `row` is 1-based, matching what the user sees in the table.
 */
export function rowsToSpecs(rows) {
  if (!Array.isArray(rows)) {
    return { ok: false, errors: [{ row: 0, message: 'No spec limits were sent.' }] };
  }

  const errors = [];
  const specs = {};
  const seenNames = new Map(); // UPPERCASE name -> row number where we first saw it
  let count = 0;

  rows.forEach((raw, index) => {
    const row = index + 1;
    const testName = text(raw?.testName);
    const lowText = text(raw?.low);
    const highText = text(raw?.high);
    const unit = text(raw?.unit);

    // Skip rows the user left completely blank
    if (!testName && !lowText && !highText && !unit) return;

    const rowErrors = [];

    if (!testName) {
      rowErrors.push('Test name is required.');
    } else if (testName.length > MAX_TEST_NAME_LENGTH) {
      rowErrors.push(`Test name must be ${MAX_TEST_NAME_LENGTH} characters or fewer.`);
    } else {
      const upper = testName.toUpperCase();
      if (seenNames.has(upper)) {
        rowErrors.push(`"${testName}" is already used on row ${seenNames.get(upper)}.`);
      } else {
        seenNames.set(upper, row);
      }
    }

    const low = lowText === '' ? null : parseNumber(lowText);
    const high = highText === '' ? null : parseNumber(highText);
    if (lowText !== '' && low === null) rowErrors.push(`Low limit "${lowText}" is not a number.`);
    if (highText !== '' && high === null) rowErrors.push(`High limit "${highText}" is not a number.`);
    if (lowText === '' && highText === '') rowErrors.push('Enter a low limit, a high limit, or both.');
    if (low !== null && high !== null && low > high) {
      rowErrors.push(`Low limit (${low}) is bigger than high limit (${high}).`);
    }

    if (unit.length > MAX_UNIT_LENGTH) {
      rowErrors.push(`Unit must be ${MAX_UNIT_LENGTH} characters or fewer.`);
    }

    if (rowErrors.length > 0) {
      rowErrors.forEach((message) => errors.push({ row, message }));
      return;
    }

    specs[testName] = { low, high, unit };
    count++;
  });

  if (count > MAX_SPECS) {
    errors.push({ row: 0, message: `Too many tests (${count}). The maximum is ${MAX_SPECS}.` });
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, specs };
}
