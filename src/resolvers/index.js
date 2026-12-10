import Resolver from '@forge/resolver';
import { parseTestLog } from '../lib/csvParser.js';
import { checkMeasurements } from '../lib/specChecker.js';
import { DEFAULT_SPECS } from '../lib/defaultSpecs.js';

const resolver = new Resolver();

// Old template function: keep it for now so the current page doesn't break
resolver.define('getText', (req) => {
  return `Backend received: ${req.payload.example}`;
});

// NEW: frontend sends CSV text → we send back PASS/FAIL results
resolver.define('checkLog', (req) => {
  try {
    const csvText = req.payload?.csvText;

    if (typeof csvText !== 'string' || csvText.trim() === '') {
      return { ok: false, error: 'Please paste a CSV test log first.' };
    }

    const parsed = parseTestLog(csvText);
    if (parsed.fatal) {
      return { ok: false, error: parsed.fatal };
    }

    const { results, summary } = checkMeasurements(parsed.rows, DEFAULT_SPECS);

    return { ok: true, results, summary, parseErrors: parsed.errors };
  } catch (err) {
    console.error('checkLog failed:', err);
    return { ok: false, error: 'Something went wrong while checking the log.' };
  }
});

export const handler = resolver.getDefinitions();