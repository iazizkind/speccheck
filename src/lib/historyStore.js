import { createHash } from 'crypto';
import { kvs, WhereConditions } from '@forge/kvs';

/*
 * Saves and loads check history in Forge Key-Value Storage (same storage as the spec limits).
 *
 * Each checked log gets its OWN storage key:
 *   run:project:<space id>:<fingerprint of the log text>
 *
 * The "fingerprint" is a SHA-256 hash: a short code that is always the same for the same text.
 * So if someone clicks "Check log" twice on the same log, the second save simply replaces the
 * first one instead of counting those failures twice.
 */

/** Never read more than this many saved checks at once (keeps the function fast). */
const MAX_RUNS_TO_READ = 500;

const runPrefix = (projectId) => `run:project:${projectId}:`;

/** Same text -> same fingerprint. Line endings and outer spaces don't count as "different". */
export function logFingerprint(csvText) {
  const normalized = csvText.replace(/\r\n?/g, '\n').trim();
  return createHash('sha256').update(normalized).digest('hex').slice(0, 40);
}

/**
 * Save (or replace) the record for one checked log.
 * @param {string} projectId
 * @param {string} csvText - the log that was checked
 * @param {object} record - from buildRunRecord()
 */
export async function saveRun(projectId, csvText, record) {
  await kvs.set(runPrefix(projectId) + logFingerprint(csvText), record);
}

/**
 * Load the saved check records for one space.
 * KVS hands results back in pages of up to 100, so we keep asking for the next page.
 * @param {string} projectId
 * @returns {Promise<object[]>}
 */
export async function loadRuns(projectId) {
  const runs = [];
  let cursor;

  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith(runPrefix(projectId))).limit(100);
    if (cursor) query = query.cursor(cursor);

    const page = await query.getMany();
    for (const item of page.results) runs.push(item.value);
    cursor = page.nextCursor;
  } while (cursor && runs.length < MAX_RUNS_TO_READ);

  return runs;
}
