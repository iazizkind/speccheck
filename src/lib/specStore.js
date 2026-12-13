import { kvs } from '@forge/kvs';
import { DEFAULT_SPECS } from './defaultSpecs.js';

/*
 * Saves and loads each Jira space's spec limits using Forge Key-Value Storage (KVS).
 *
 * KVS is a small database that Atlassian runs for every Forge app. It works like a
 * JavaScript Map that survives restarts: kvs.set(key, value) / kvs.get(key).
 * The data never leaves Atlassian, which keeps the app "Runs on Atlassian" eligible.
 *
 * KVS can only be used from backend code (resolvers), never from the frontend.
 * It needs the `storage:app` scope in manifest.yml.
 */

/**
 * One storage key per Jira space. We use the space's numeric ID rather than its key
 * ("KAN"), because an admin can rename the key but the ID never changes.
 */
const storageKey = (projectId) => `specs:project:${projectId}`;

/**
 * Load the saved limits for a space.
 * If the space has never saved any, return the example limits from defaultSpecs.js.
 *
 * @param {string} projectId
 * @returns {Promise<{ specs: object, isDefault: boolean }>}
 */
export async function loadSpecs(projectId) {
  const saved = await kvs.get(storageKey(projectId));
  if (saved === undefined) {
    return { specs: DEFAULT_SPECS, isDefault: true };
  }
  return { specs: saved, isDefault: false };
}

/**
 * Save limits for a space. `specs` must already be checked by rowsToSpecs().
 *
 * @param {string} projectId
 * @param {object} specs
 */
export async function saveSpecs(projectId, specs) {
  await kvs.set(storageKey(projectId), specs);
}
