/**
 * data/profiles.js
 * ─────────────────────────────────────────────────────────────
 * Profile manager: create, load, update, and persist player
 * profiles to disk.  Each profile tracks XP, completed
 * challenges, realm progress, and session history.
 *
 * Storage format: data/profiles.json  (path from PERSISTENCE)
 * Schema version: 2.0
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const { PERSISTENCE, SCORING, MESSAGES, color, ANSI } = require('../ui/constants');

// Resolve profiles file relative to the project root
const PROFILES_PATH = path.resolve(
  path.dirname(__dirname),
  'workflow-quest',
  PERSISTENCE.PROFILES_FILE
);

// ── Helpers ──────────────────────────────────────────────────

function _now() {
  return new Date().toISOString();
}

function _ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function _readStore() {
  try {
    if (fs.existsSync(PROFILES_PATH)) {
      const raw = fs.readFileSync(PROFILES_PATH, 'utf8');
      return JSON.parse(raw);
    }
  } catch (_) { /* corrupt file — start fresh */ }
  return { schemaVersion: PERSISTENCE.SCHEMA_VERSION, profiles: {} };
}

function _writeStore(store) {
  _ensureDir(PROFILES_PATH);
  fs.writeFileSync(PROFILES_PATH, JSON.stringify(store, null, 2), 'utf8');
}

// ── Profile factory ──────────────────────────────────────────

/**
 * Create a blank profile object.
 * @param {string} name  Display name for the player.
 * @returns {object}
 */
function createProfile(name) {
  return {
    name,
    createdAt:  _now(),
    lastSeenAt: _now(),
    schemaVersion: PERSISTENCE.SCHEMA_VERSION,

    // Progression
    xp:     0,
    level:  1,
    streak: 0,
    longestStreak: 0,

    // Realm-level tracking: realmId → { completed: [], skipped: [], score: n }
    realms: {},

    // Flat set of all completed challenge IDs
    completedChallenges: [],

    // Session history (last 50 sessions)
    sessions: [],

    // Earned badges / achievements
    badges: [],

    // Preferences (persisted per-profile)
    preferences: {
      showHints:     true,
      colorEnabled:  true,
      defaultMode:   'quest',
    },
  };
}

// ── XP / levelling ───────────────────────────────────────────

/**
 * XP required to reach a given level (quadratic curve).
 * @param {number} level
 * @returns {number}
 */
function xpForLevel(level) {
  return Math.floor(50 * Math.pow(level, 1.8));
}

/**
 * Recalculate level from raw XP total.
 * @param {number} xp
 * @returns {number}
 */
function levelFromXp(xp) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

/**
 * Add XP to a profile, updating level and returning the delta.
 * @param {object} profile
 * @param {number} points  Raw game score points.
 * @returns {{ xpGained: number, leveledUp: boolean, newLevel: number }}
 */
function addXp(profile, points) {
  const xpGained  = points * SCORING.XP_PER_POINT;
  const prevLevel = profile.level;
  profile.xp     += xpGained;
  profile.level   = levelFromXp(profile.xp);
  return {
    xpGained,
    leveledUp: profile.level > prevLevel,
    newLevel:  profile.level,
  };
}

// ── Realm tracking ───────────────────────────────────────────

/**
 * Ensure realm bucket exists on profile.
 * @param {object} profile
 * @param {string} realmId
 */
function _ensureRealm(profile, realmId) {
  if (!profile.realms[realmId]) {
    profile.realms[realmId] = { completed: [], skipped: [], score: 0, perfectRun: false };
  }
}

/**
 * Record a completed challenge against a realm.
 * @param {object} profile
 * @param {string} realmId
 * @param {string} challengeId
 * @param {number} score
 */
function markChallengeComplete(profile, realmId, challengeId, score) {
  _ensureRealm(profile, realmId);
  const realm = profile.realms[realmId];

  if (!realm.completed.includes(challengeId)) {
    realm.completed.push(challengeId);
  }
  if (!profile.completedChallenges.includes(challengeId)) {
    profile.completedChallenges.push(challengeId);
  }

  realm.score = (realm.score || 0) + score;
  profile.streak++;
  if (profile.streak > profile.longestStreak) {
    profile.longestStreak = profile.streak;
  }
}

/**
 * Record a skipped challenge.
 * @param {object} profile
 * @param {string} realmId
 * @param {string} challengeId
 */
function markChallengeSkipped(profile, realmId, challengeId) {
  _ensureRealm(profile, realmId);
  const realm = profile.realms[realmId];
  if (!realm.skipped.includes(challengeId)) {
    realm.skipped.push(challengeId);
  }
  profile.streak = 0;
}

/**
 * Mark a realm as perfectly completed (all challenges, no skips).
 * @param {object} profile
 * @param {string} realmId
 */
function markRealmPerfect(profile, realmId) {
  _ensureRealm(profile, realmId);
  profile.realms[realmId].perfectRun = true;
  if (!profile.badges.includes(`perfect:${realmId}`)) {
    profile.badges.push(`perfect:${realmId}`);
  }
}

// ── Session history ──────────────────────────────────────────

/**
 * Append a session summary to the profile's history.
 * @param {object} profile
 * @param {{ mode: string, realmId: string|null, score: number, rounds: number }} sessionData
 */
function recordSession(profile, sessionData) {
  profile.sessions.unshift({
    ...sessionData,
    timestamp: _now(),
  });
  // Cap history at 50 entries
  if (profile.sessions.length > 50) profile.sessions.length = 50;
  profile.lastSeenAt = _now();
}

// ── Badges ───────────────────────────────────────────────────

const BADGE_DEFINITIONS = [
  { id: 'first_complete', label: '🎯 First Blood',    condition: p => p.completedChallenges.length >= 1  },
  { id: 'streak_3',       label: '🔥 On Fire',        condition: p => p.longestStreak >= 3              },
  { id: 'streak_10',      label: '🌋 Unstoppable',    condition: p => p.longestStreak >= 10             },
  { id: 'level_5',        label: '⭐ Rising Star',    condition: p => p.level >= 5                      },
  { id: 'level_10',       label: '🏆 Quest Master',   condition: p => p.level >= 10                     },
  { id: 'xp_1000',        label: '💎 Diamond Hands',  condition: p => p.xp >= 1000                      },
];

/**
 * Evaluate badge conditions and award any newly earned badges.
 * Returns array of newly awarded badge labels.
 * @param {object} profile
 * @returns {string[]}
 */
function evaluateBadges(profile) {
  const newBadges = [];
  for (const def of BADGE_DEFINITIONS) {
    if (!profile.badges.includes(def.id) && def.condition(profile)) {
      profile.badges.push(def.id);
      newBadges.push(def.label);
    }
  }
  return newBadges;
}

// ── CRUD ─────────────────────────────────────────────────────

/**
 * List all saved profile names.
 * @returns {string[]}
 */
function listProfiles() {
  const store = _readStore();
  return Object.keys(store.profiles);
}

/**
 * Load a profile by name.  Returns null if not found.
 * @param {string} name
 * @returns {object|null}
 */
function loadProfile(name) {
  const store = _readStore();
  return store.profiles[name] || null;
}

/**
 * Save (create or overwrite) a profile.
 * @param {object} profile
 */
function saveProfile(profile) {
  const store = _readStore();
  store.profiles[profile.name] = profile;
  _writeStore(store);
}

/**
 * Delete a profile by name.
 * @param {string} name
 * @returns {boolean}  true if deleted, false if not found.
 */
function deleteProfile(name) {
  const store = _readStore();
  if (!store.profiles[name]) return false;
  delete store.profiles[name];
  _writeStore(store);
  return true;
}

/**
 * Load or create a profile interactively-ish (used by CLI).
 * Returns the profile object and whether it was newly created.
 * @param {string} name
 * @returns {{ profile: object, isNew: boolean }}
 */
function getOrCreateProfile(name) {
  let profile = loadProfile(name);
  if (profile) {
    profile.lastSeenAt = _now();
    return { profile, isNew: false };
  }
  profile = createProfile(name);
  saveProfile(profile);
  return { profile, isNew: true };
}

// ── Summary ──────────────────────────────────────────────────

/**
 * Return a human-readable summary string for a profile.
 * @param {object} profile
 * @returns {string}
 */
function profileSummary(profile) {
  const realmCount = Object.keys(profile.realms).length;
  const nextLevel  = xpForLevel(profile.level + 1);
  const xpToNext   = Math.max(0, nextLevel - profile.xp);

  return [
    `${color(ANSI.brightCyan, profile.name)}  •  Level ${color(ANSI.brightYellow, profile.level)}`,
    `  XP: ${profile.xp}  (${xpToNext} to next level)`,
    `  Challenges completed: ${profile.completedChallenges.length}`,
    `  Realms explored: ${realmCount}`,
    `  Longest streak: ${profile.longestStreak}`,
    `  Badges: ${profile.badges.length === 0 ? color(ANSI.grey, 'none yet') : profile.badges.join(' ')}`,
  ].join('\n');
}

module.exports = {
  // Factory / CRUD
  createProfile,
  loadProfile,
  saveProfile,
  deleteProfile,
  getOrCreateProfile,
  listProfiles,

  // Progression helpers
  addXp,
  xpForLevel,
  levelFromXp,
  markChallengeComplete,
  markChallengeSkipped,
  markRealmPerfect,
  recordSession,
  evaluateBadges,

  // Display
  profileSummary,

  // Constants exposed for testing
  BADGE_DEFINITIONS,
};
