/**
 * ui/cli.js
 * ─────────────────────────────────────────────────────────────
 * Main CLI runner for Workflow Quest.
 * Supports three modes:
 *   quest    – full campaign with realm selection, persistence
 *   micro    – quick-fire multi-round mini-game, optional save
 *   blueprint– generate a Markdown / JSON blueprint document
 *
 * Dependencies: readline (stdlib), ui/constants, data/profiles,
 *               challenges/loader, engine/blueprint
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const readline = require('readline');

const {
  ANSI, color,
  LABELS, MODES, SCORING, MICRO: MICRO_CFG,
  MESSAGES, DIFFICULTY,
} = require('./constants');

const {
  getOrCreateProfile,
  saveProfile,
  addXp,
  markChallengeComplete,
  markChallengeSkipped,
  markRealmPerfect,
  recordSession,
  evaluateBadges,
  profileSummary,
  listProfiles,
} = require('../data/profiles');

const { loadChallenges, refreshCache } = require('../challenges/loader');
const { generateBlueprint }            = require('../engine/blueprint');

// ── readline helpers ─────────────────────────────────────────

let _rl = null;

function _rl_instance() {
  if (!_rl) {
    _rl = readline.createInterface({
      input:  process.stdin,
      output: process.stdout,
    });
    _rl.on('close', () => process.exit(0));
  }
  return _rl;
}

function ask(prompt) {
  return new Promise(resolve => {
    _rl_instance().question(`${LABELS.PROMPT}${prompt} `, ans => resolve((ans || '').trim()));
  });
}

function close() {
  if (_rl) { _rl.close(); _rl = null; }
}

// ── Pretty printers ──────────────────────────────────────────

function banner(msg) {
  console.log(`\n${color(ANSI.bold, msg)}`);
}

function sep() {
  console.log(color(ANSI.grey, LABELS.SEPARATOR));
}

function thinSep() {
  console.log(color(ANSI.grey, LABELS.THIN_SEP));
}

function printChallenge(ch, index, total) {
  sep();
  const tag  = `[${index}/${total}]`;
  const diff = DIFFICULTY.label(ch.difficulty);
  const time = ch.estimatedTime ? color(ANSI.grey, `~${ch.estimatedTime}`) : '';
  console.log(
    `${color(ANSI.brightCyan, tag)}  ${color(ANSI.bold, ch.title)}  ${diff}  ${time}`
  );
  if (ch.description) console.log(color(ANSI.grey, `\n  ${ch.description}\n`));
  console.log(color(ANSI.brightWhite, `  ${ch.prompt}`));
  if (ch.hint) console.log(`\n  ${LABELS.HINT}: ${color(ANSI.dim, ch.hint)}`);
}

function printResult(correct, explanation, scoreEarned) {
  const tag    = correct ? LABELS.PASS : LABELS.FAIL;
  const pts    = correct ? color(ANSI.brightGreen, `+${scoreEarned} pts`) : '';
  console.log(`\n  ${tag}  ${pts}`);
  if (explanation) console.log(color(ANSI.grey, `  ${explanation}`));
}

function printBadges(newBadges) {
  if (newBadges.length === 0) return;
  console.log('\n' + color(ANSI.brightYellow, '  🏅 Badge unlocked: ') + newBadges.join('  '));
}

function printLevelUp(result) {
  if (!result.leveledUp) return;
  console.log(
    '\n' +
    color(ANSI.brightMagenta + ANSI.bold,
      `  🆙 LEVEL UP!  You are now Level ${result.newLevel}!`)
  );
}

// ── Scoring helpers ──────────────────────────────────────────

function calculateScore({ correct, hintsUsed, elapsedMs }) {
  if (!correct) return 0;
  let score = SCORING.BASE_CORRECT;
  score    -= hintsUsed * SCORING.HINT_PENALTY;
  if (elapsedMs !== undefined && elapsedMs < SCORING.TIME_BONUS_SECONDS * 1000) {
    score += SCORING.TIME_BONUS_PTS;
  }
  return Math.max(1, score);
}

// ── Profile selection / creation ─────────────────────────────

async function selectProfile() {
  const names = listProfiles();

  if (names.length > 0) {
    console.log('\n  Saved profiles:');
    names.forEach((n, i) => console.log(`    ${color(ANSI.brightCyan, i + 1 + '.')} ${n}`));
    console.log(`    ${color(ANSI.brightCyan, 'n.')} Create new profile`);

    const choice = await ask('Select a profile (number or "n"):');
    const idx    = parseInt(choice, 10) - 1;

    if (!isNaN(idx) && idx >= 0 && idx < names.length) {
      const { profile } = getOrCreateProfile(names[idx]);
      console.log(MESSAGES.PROFILE_LOAD);
      return profile;
    }
  }

  let name = '';
  while (!name) {
    name = await ask('Enter your player name:');
  }
  const { profile, isNew } = getOrCreateProfile(name);
  console.log(isNew ? MESSAGES.PROFILE_NEW : MESSAGES.PROFILE_LOAD);
  return profile;
}

// ── Realm selection ──────────────────────────────────────────

async function selectRealm(realms) {
  banner('  Choose a Realm:');
  realms.forEach((r, i) => {
    const done  = r.totalChallenges > 0 ? `${r.completedCount}/${r.totalChallenges}` : '?/?';
    const badge = r.perfect ? LABELS.TROPHY : '';
    console.log(`    ${color(ANSI.brightCyan, (i + 1) + '.')} ${r.label}  ${color(ANSI.grey, done)}  ${badge}`);
  });
  console.log(`    ${color(ANSI.grey, '0.')} Exit`);

  const choice = await ask('Select realm:');
  const idx    = parseInt(choice, 10) - 1;
  if (idx === -1) return null;
  return (idx >= 0 && idx < realms.length) ? realms[idx] : null;
}

// ── Answer evaluation ────────────────────────────────────────

function evaluate(userAnswer, challenge) {
  const ua = userAnswer.toLowerCase().trim();

  // Support both single answer and array of accepted answers
  const accepted = Array.isArray(challenge.answer)
    ? challenge.answer.map(a => a.toLowerCase().trim())
    : [challenge.answer.toLowerCase().trim()];

  return accepted.some(a => ua === a || ua.replace(/\s+/g, '') === a.replace(/\s+/g, ''));
}

// ── Single-challenge runner ──────────────────────────────────

async function runChallenge(challenge, index, total, { allowHint = true } = {}) {
  let hintsUsed = 0;
  const startMs = Date.now();

  printChallenge(challenge, index, total);

  while (true) {
    const raw = await ask('Your answer (or "hint" / "skip"):');

    if (raw.toLowerCase() === 'skip') {
      console.log(`  ${LABELS.SKIP}`);
      return { result: 'skip', score: 0, hintsUsed };
    }

    if (raw.toLowerCase() === 'hint') {
      if (!allowHint || !challenge.hint) {
        console.log(color(ANSI.grey, '  No hint available.'));
      } else {
        hintsUsed++;
        console.log(`  ${LABELS.HINT}: ${challenge.hint}`);
      }
      continue;
    }

    const correct    = evaluate(raw, challenge);
    const elapsedMs  = Date.now() - startMs;
    const score      = calculateScore({ correct, hintsUsed, elapsedMs });

    printResult(correct, challenge.explanation, score);

    if (!correct) {
      const retry = await ask('Try again? (y/n)');
      if (retry.toLowerCase().startsWith('y')) continue;
      return { result: 'fail', score: 0, hintsUsed };
    }

    return { result: 'pass', score, hintsUsed };
  }
}

// ═══════════════════════════════════════════════════════════════
//  MODE: QUEST
// ═══════════════════════════════════════════════════════════════

async function runQuestMode(profile, allRealms) {
  console.log(color(ANSI.grey, MESSAGES.MODE_QUEST));
  let totalSessionScore = 0;
  let totalRounds = 0;

  // Decorate realms with progress info from profile
  const realmList = allRealms.map(r => ({
    ...r,
    completedCount: (profile.realms[r.realmId]?.completed || []).length,
    perfect:        profile.realms[r.realmId]?.perfectRun || false,
  }));

  while (true) {
    const realm = await selectRealm(realmList);
    if (!realm) break;

    const challenges = loadChallenges(realm.realmId);
    if (!challenges || challenges.length === 0) {
      console.log(MESSAGES.NO_CHALLENGES);
      continue;
    }

    const realmProgress   = profile.realms[realm.realmId] || { completed: [] };
    const pending         = challenges.filter(c => !realmProgress.completed.includes(c.id));
    const sessionScore    = { points: 0, passed: 0, failed: 0, skipped: 0 };

    banner(`  ⚔  Realm: ${realm.label}  (${pending.length} challenges remaining)`);

    for (let i = 0; i < pending.length; i++) {
      const ch              = pending[i];
      const { result, score } = await runChallenge(ch, i + 1, pending.length);

      if (result === 'pass') {
        sessionScore.passed++;
        sessionScore.points += score;
        markChallengeComplete(profile, realm.realmId, ch.id, score);

        const xpResult  = addXp(profile, score);
        const newBadges = evaluateBadges(profile);
        printLevelUp(xpResult);
        printBadges(newBadges);

      } else if (result === 'skip') {
        sessionScore.skipped++;
        markChallengeSkipped(profile, realm.realmId, ch.id);
      } else {
        sessionScore.failed++;
        profile.streak = 0;
      }

      saveProfile(profile);
      console.log(MESSAGES.SAVE_OK);
    }

    // Check perfect realm
    const completedAll = challenges.every(c =>
      (profile.realms[realm.realmId]?.completed || []).includes(c.id)
    );
    if (completedAll && (profile.realms[realm.realmId]?.skipped || []).length === 0) {
      markRealmPerfect(profile, realm.realmId);
      const perfectScore = Math.floor(sessionScore.points * SCORING.PERFECT_REALM_MULT);
      const extra        = perfectScore - sessionScore.points;
      sessionScore.points = perfectScore;
      console.log(
        `\n  ${LABELS.TROPHY} ${color(ANSI.brightYellow, 'Perfect Realm!')} +${extra} bonus pts`
      );
    }

    totalSessionScore += sessionScore.points;
    totalRounds       += pending.length;

    // Realm summary
    thinSep();
    console.log(`  Realm done  •  Score: ${color(ANSI.brightGreen, sessionScore.points)}  ` +
      `✔ ${sessionScore.passed}  ✘ ${sessionScore.failed}  ↷ ${sessionScore.skipped}`);
  }

  recordSession(profile, {
    mode:    MODES.QUEST,
    realmId: null,
    score:   totalSessionScore,
    rounds:  totalRounds,
  });
  saveProfile(profile);
  return totalSessionScore;
}

// ═══════════════════════════════════════════════════════════════
//  MODE: MICRO
// ═══════════════════════════════════════════════════════════════

async function runMicroMode(profile, allRealms) {
  console.log(color(ANSI.grey, MESSAGES.MODE_MICRO));

  // Build pool of all challenges across all realms
  const pool = [];
  for (const r of allRealms) {
    const challenges = loadChallenges(r.realmId);
    for (const ch of (challenges || [])) {
      pool.push({ ...ch, realmId: r.realmId });
    }
  }

  if (pool.length === 0) {
    console.log(MESSAGES.NO_CHALLENGES);
    return 0;
  }

  // How many rounds?
  const roundsInput = await ask(
    `How many rounds? (1–${MICRO_CFG.MAX_ROUNDS}, default ${MICRO_CFG.DEFAULT_ROUNDS}):`
  );
  const rounds = Math.min(
    MICRO_CFG.MAX_ROUNDS,
    Math.max(1, parseInt(roundsInput, 10) || MICRO_CFG.DEFAULT_ROUNDS)
  );

  // Difficulty filter
  console.log('  Filter by difficulty? (easy / medium / hard / all)');
  const diffInput = await ask('Difficulty:');
  const diffFilter = ['easy', 'medium', 'hard'].includes(diffInput.toLowerCase())
    ? diffInput.toLowerCase() : null;

  let deck = diffFilter
    ? pool.filter(c => (c.difficulty || 'medium').toLowerCase() === diffFilter)
    : pool;

  if (deck.length === 0) {
    console.log(color(ANSI.brightRed, `  No challenges at difficulty "${diffFilter}". Using all.`));
    deck = pool;
  }

  // Shuffle
  deck = deck.slice().sort(() => Math.random() - 0.5);

  banner(`  ⚡ Micro Game  •  ${rounds} rounds${diffFilter ? `  •  ${diffFilter}` : ''}`);
  sep();

  const stats = { score: 0, passed: 0, failed: 0, skipped: 0, streak: 0, maxStreak: 0 };

  for (let i = 0; i < rounds; i++) {
    const ch              = deck[i % deck.length];
    const { result, score } = await runChallenge(ch, i + 1, rounds, { allowHint: true });

    if (result === 'pass') {
      stats.score  += score;
      stats.passed++;
      stats.streak++;
      if (stats.streak >= SCORING.STREAK_BONUS_AT) {
        const bonus = SCORING.STREAK_BONUS_PTS;
        stats.score += bonus;
        console.log(color(ANSI.brightYellow, `  🔥 Streak bonus! +${bonus} pts`));
      }
      if (stats.streak > stats.maxStreak) stats.maxStreak = stats.streak;
    } else {
      stats.failed += (result === 'fail') ? 1 : 0;
      stats.skipped += (result === 'skip') ? 1 : 0;
      stats.streak = 0;
    }

    thinSep();
  }

  // Micro summary
  sep();
  banner('  ⚡ Micro Game Complete!');
  console.log(`  Score: ${color(ANSI.brightGreen, stats.score)}  •  ` +
    `✔ ${stats.passed}  ✘ ${stats.failed}  ↷ ${stats.skipped}  🔥 best streak: ${stats.maxStreak}`);

  // Optionally save to profile
  if (profile) {
    const save = await ask('Save score to your profile? (y/n)');
    if (save.toLowerCase().startsWith('y')) {
      addXp(profile, stats.score);
      const newBadges = evaluateBadges(profile);
      recordSession(profile, {
        mode: MODES.MICRO, realmId: null, score: stats.score, rounds,
      });
      saveProfile(profile);
      printBadges(newBadges);
      console.log(MESSAGES.SAVE_OK);
    }
  }

  return stats.score;
}

// ═══════════════════════════════════════════════════════════════
//  MODE: BLUEPRINT
// ═══════════════════════════════════════════════════════════════

async function runBlueprintMode(allRealms) {
  console.log(color(ANSI.grey, MESSAGES.MODE_BLUEPRINT));

  const formatInput = await ask('Output format (markdown / json / txt, default markdown):');
  const format = ['json', 'txt'].includes(formatInput.toLowerCase())
    ? formatInput.toLowerCase() : 'markdown';

  const outputInput = await ask('Output directory (default: blueprints):');
  const outputDir   = outputInput || 'blueprints';

  const allChallenges = {};
  for (const r of allRealms) {
    allChallenges[r.realmId] = loadChallenges(r.realmId) || [];
  }

  const filePath = generateBlueprint({ allRealms, allChallenges, format, outputDir });
  console.log(`\n  ${LABELS.PASS}  Blueprint written to: ${color(ANSI.brightCyan, filePath)}`);
}

// ═══════════════════════════════════════════════════════════════
//  MAIN ENTRY POINT
// ═══════════════════════════════════════════════════════════════

/**
 * Launch the CLI.
 * @param {{ mode?: string, validate?: boolean }} opts
 * @param {object[]} allRealms  Array of realm descriptor objects from realms/
 */
async function launch(opts = {}, allRealms = []) {
  const { mode = MODES.QUEST, validate = false } = opts;

  console.log(MESSAGES.WELCOME);

  // ── Validate mode ────────────────────────────────────────
  if (validate) {
    console.log(color(ANSI.grey, MESSAGES.MODE_VALIDATE));
    let ok = true;
    for (const r of allRealms) {
      const ch = loadChallenges(r.realmId);
      const issues = [];
      (ch || []).forEach((c, i) => {
        if (!c.id)         issues.push(`[${i}] missing id`);
        if (!c.prompt)     issues.push(`[${i}] missing prompt`);
        if (!c.answer)     issues.push(`[${i}] missing answer`);
        if (!c.version)    issues.push(`[${i}] missing version`);
        if (!c.difficulty) issues.push(`[${i}] missing difficulty`);
      });
      if (issues.length) {
        ok = false;
        console.log(`  ${LABELS.FAIL}  Realm "${r.realmId}": ${issues.join('; ')}`);
      } else {
        console.log(`  ${LABELS.PASS}  Realm "${r.realmId}": ${(ch || []).length} challenges OK`);
      }
    }
    const refreshed = refreshCache();
    console.log(`  ${LABELS.INFO} Cache refreshed: ${refreshed} realms.`);
    console.log(ok
      ? `\n  ${LABELS.TROPHY} All validations passed!`
      : `\n  ${LABELS.WARN} Some validations failed.`);
    close();
    return;
  }

  // ── Blueprint mode (no profile needed) ──────────────────
  if (mode === MODES.BLUEPRINT) {
    await runBlueprintMode(allRealms);
    close();
    return;
  }

  // ── Profile selection for quest / micro ─────────────────
  const profile = await selectProfile();
  sep();
  console.log(profileSummary(profile));
  sep();

  if (mode === MODES.MICRO) {
    const score = await runMicroMode(profile, allRealms);
    console.log(`\n  Final score: ${color(ANSI.brightGreen + ANSI.bold, score)}`);
  } else {
    // Default: quest
    const score = await runQuestMode(profile, allRealms);
    sep();
    console.log(profileSummary(profile));
    sep();
    console.log(`\n  Session score: ${color(ANSI.brightGreen + ANSI.bold, score)}`);
  }

  console.log(MESSAGES.FAREWELL);
  close();
}

module.exports = { launch };
