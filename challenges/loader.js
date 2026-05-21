/**
 * challenges/loader.js
 * ─────────────────────────────────────────────────────────────
 * Loads and caches challenge data for each realm.
 * Challenges are stored as JSON files under:
 *   challenges/<realmId>.json
 *
 * Features:
 *  • In-memory LRU-style cache keyed by realmId
 *  • refreshCache()  — clear and reload all cached realms
 *  • Validates required fields on load (warns, never throws)
 *  • Respects challengeOrder from realm descriptor if provided
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const { MESSAGES, color, ANSI } = require('../ui/constants');

// ── Cache ─────────────────────────────────────────────────────

/** @type {Map<string, object[]>} */
const _cache = new Map();

// Directory where challenge JSON files live (same folder as this file)
const CHALLENGES_DIR = path.resolve(__dirname);

// ── Required fields every challenge must have ─────────────────
const REQUIRED_FIELDS = ['id', 'version', 'title', 'prompt', 'answer', 'difficulty'];

// ── Helpers ───────────────────────────────────────────────────

/**
 * Resolve the path to a realm's JSON file.
 * @param {string} realmId
 * @returns {string}
 */
function _jsonPath(realmId) {
  return path.join(CHALLENGES_DIR, `${realmId}.json`);
}

/**
 * Validate a single challenge object, logging warnings.
 * Returns true if the challenge is usable (has id + prompt + answer).
 * @param {object} challenge
 * @param {string} realmId
 * @param {number} index
 * @returns {boolean}
 */
function _validate(challenge, realmId, index) {
  let usable = true;
  for (const field of REQUIRED_FIELDS) {
    if (challenge[field] === undefined || challenge[field] === null) {
      const severity = ['id', 'prompt', 'answer'].includes(field) ? 'ERROR' : 'WARN';
      console.warn(
        `  ${color(ANSI.brightYellow, `[loader:${severity}]`)} ` +
        `challenges/${realmId}.json[${index}] missing "${field}"`
      );
      if (severity === 'ERROR') usable = false;
    }
  }
  return usable;
}

/**
 * Parse and validate challenges from a JSON file.
 * @param {string} realmId
 * @returns {object[]}  Array of valid challenge objects.
 */
function _parse(realmId) {
  const filePath = _jsonPath(realmId);

  if (!fs.existsSync(filePath)) {
    console.warn(
      `  ${color(ANSI.brightYellow, '[loader:WARN]')} ` +
      `No challenge file found at challenges/${realmId}.json`
    );
    return [];
  }

  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(
      `  ${color(ANSI.brightRed, '[loader:ERROR]')} ` +
      `Failed to parse challenges/${realmId}.json: ${err.message}`
    );
    return [];
  }

  // Support both top-level array and { challenges: [] } envelope
  const list = Array.isArray(raw) ? raw : (raw.challenges || []);

  const valid = [];
  list.forEach((ch, i) => {
    if (_validate(ch, realmId, i)) valid.push(ch);
  });

  return valid;
}

// ── Public API ────────────────────────────────────────────────

/**
 * Load challenges for a given realm, using cache when available.
 *
 * @param {string}   realmId
 * @param {string[]} [challengeOrder]  Optional ordered list of IDs to sort by.
 * @returns {object[]}
 */
function loadChallenges(realmId, challengeOrder = []) {
  if (!_cache.has(realmId)) {
    const challenges = _parse(realmId);
    _cache.set(realmId, challenges);
  }

  let challenges = _cache.get(realmId);

  // Apply custom order if provided
  if (challengeOrder && challengeOrder.length > 0) {
    const orderMap = new Map(challengeOrder.map((id, i) => [id, i]));
    challenges = challenges.slice().sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id) : Infinity;
      const ib = orderMap.has(b.id) ? orderMap.get(b.id) : Infinity;
      return ia - ib;
    });
  }

  return challenges;
}

/**
 * Clear the in-memory cache and optionally reload specified realms.
 * If no realmIds are provided, clears everything.
 *
 * @param {string[]} [realmIds]  Specific realms to evict; omit for full flush.
 * @returns {number}  Number of cache entries cleared.
 */
function refreshCache(realmIds) {
  if (!realmIds || realmIds.length === 0) {
    const count = _cache.size;
    _cache.clear();
    return count;
  }

  let count = 0;
  for (const id of realmIds) {
    if (_cache.delete(id)) count++;
  }
  return count;
}

/**
 * Pre-warm the cache for a list of realm IDs.
 * Useful at startup so the first user interaction is snappy.
 *
 * @param {string[]} realmIds
 */
function preWarm(realmIds) {
  for (const id of realmIds) {
    if (!_cache.has(id)) {
      const challenges = _parse(id);
      _cache.set(id, challenges);
    }
  }
}

/**
 * Return current cache stats (for validate mode / debug).
 * @returns {{ size: number, realmIds: string[] }}
 */
function cacheStats() {
  return { size: _cache.size, realmIds: [..._cache.keys()] };
}

module.exports = {
  loadChallenges,
  refreshCache,
  preWarm,
  cacheStats,
};
