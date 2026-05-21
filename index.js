/**
 * index.js
 * ─────────────────────────────────────────────────────────────
 * Workflow Quest v2 — entry point.
 *
 * Usage:
 *   node index.js                  → quest mode (default)
 *   node index.js --mode quest     → quest mode
 *   node index.js --mode micro     → micro-game mode
 *   node index.js --mode blueprint → generate blueprint doc
 *   node index.js --validate       → validate all challenges
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const { launch } = require('./ui/cli');
const { MODES }  = require('./ui/constants');
const { preWarm } = require('./challenges/loader');

// ── Realm descriptors ─────────────────────────────────────────
// Each realm module exports a BaseRealm instance.
// Register new realms here by adding to this array.
const REALMS = [
  require('./realms/git'),
  require('./realms/ci-cd'),
  require('./realms/code-review'),
  require('./realms/docs'),
  require('./realms/testing'),
];

// ── Parse CLI args ────────────────────────────────────────────
function parseArgs(argv) {
  const args   = argv.slice(2);
  const opts   = { mode: MODES.QUEST, validate: false };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--validate' || a === '-v')       { opts.validate = true; }
    else if ((a === '--mode' || a === '-m') && args[i + 1]) {
      opts.mode = args[++i];
    } else if (a.startsWith('--mode=')) {
      opts.mode = a.split('=')[1];
    }
  }

  return opts;
}

// ── Build realm descriptor list for CLI ───────────────────────
function buildRealmList(realms) {
  return realms.map(r => {
    const desc = r.toDescriptor();
    // Annotate with total challenge count from the JSON file
    try {
      const { loadChallenges } = require('./challenges/loader');
      const ch = loadChallenges(r.realmId, r.challengeOrder);
      desc.totalChallenges = ch.length;
    } catch (_) {
      desc.totalChallenges = 0;
    }
    return desc;
  });
}

// ── Boot ──────────────────────────────────────────────────────
async function main() {
  const opts      = parseArgs(process.argv);
  const realmList = buildRealmList(REALMS);

  // Pre-warm challenge cache for all realms
  preWarm(realmList.map(r => r.realmId));

  await launch(opts, realmList);
}

main().catch(err => {
  console.error('\n  [Fatal]', err.message || err);
  process.exit(1);
});
