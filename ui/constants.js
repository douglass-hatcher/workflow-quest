/**
 * ui/constants.js
 * ─────────────────────────────────────────────────────────────
 * Central registry for all UI strings, ANSI colour codes, game
 * configuration values, and scoring constants.  Importing from
 * this file means that changing a label or threshold only ever
 * requires editing one place.
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

// ── ANSI colour helpers ──────────────────────────────────────
const ANSI = {
  reset:     '\x1b[0m',
  bold:      '\x1b[1m',
  dim:       '\x1b[2m',
  underline: '\x1b[4m',

  // foreground
  black:   '\x1b[30m',
  red:     '\x1b[31m',
  green:   '\x1b[32m',
  yellow:  '\x1b[33m',
  blue:    '\x1b[34m',
  magenta: '\x1b[35m',
  cyan:    '\x1b[36m',
  white:   '\x1b[37m',
  grey:    '\x1b[90m',

  // bright foreground
  brightRed:     '\x1b[91m',
  brightGreen:   '\x1b[92m',
  brightYellow:  '\x1b[93m',
  brightBlue:    '\x1b[94m',
  brightMagenta: '\x1b[95m',
  brightCyan:    '\x1b[96m',
  brightWhite:   '\x1b[97m',

  // background
  bgRed:    '\x1b[41m',
  bgGreen:  '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue:   '\x1b[44m',
};

/** Wrap text in an ANSI sequence and auto-reset. */
function color(ansiCode, text) {
  return `${ansiCode}${text}${ANSI.reset}`;
}

// ── Display labels ───────────────────────────────────────────
const LABELS = {
  // navigation
  PROMPT:       '❯ ',
  SEPARATOR:    '─'.repeat(60),
  THIN_SEP:     '·'.repeat(60),
  SECTION_MARK: '▸',

  // status
  PASS:    color(ANSI.brightGreen,   '✔ PASS'),
  FAIL:    color(ANSI.brightRed,     '✘ FAIL'),
  SKIP:    color(ANSI.yellow,        '↷ SKIP'),
  HINT:    color(ANSI.brightCyan,    '💡 Hint'),
  INFO:    color(ANSI.brightBlue,    'ℹ'),
  WARN:    color(ANSI.brightYellow,  '⚠'),
  ERROR:   color(ANSI.brightRed,     '✘ Error'),
  TROPHY:  color(ANSI.brightYellow,  '🏆'),
  STAR:    color(ANSI.brightYellow,  '★'),
  LOCK:    color(ANSI.grey,          '🔒'),
  UNLOCK:  color(ANSI.brightGreen,   '🔓'),
  QUEST:   color(ANSI.brightMagenta, '⚔  Quest'),
  MICRO:   color(ANSI.brightCyan,    '⚡ Micro'),

  // realm badges
  REALM_GIT:     color(ANSI.brightOrange || ANSI.yellow, '🌿 Git'),
  REALM_CI:      color(ANSI.brightBlue,                  '🔄 CI/CD'),
  REALM_REVIEW:  color(ANSI.brightMagenta,               '🔍 Code Review'),
  REALM_DOCS:    color(ANSI.cyan,                        '📄 Docs'),
  REALM_TESTING: color(ANSI.brightGreen,                 '🧪 Testing'),

  // difficulty
  DIFF_EASY:   color(ANSI.brightGreen,  '★☆☆'),
  DIFF_MEDIUM: color(ANSI.brightYellow, '★★☆'),
  DIFF_HARD:   color(ANSI.brightRed,    '★★★'),
};

// ── Game-mode settings ───────────────────────────────────────
const MODES = {
  QUEST:     'quest',
  MICRO:     'micro',
  BLUEPRINT: 'blueprint',
  VALIDATE:  'validate',
};

// ── Scoring constants ────────────────────────────────────────
const SCORING = {
  BASE_CORRECT:       10,
  HINT_PENALTY:        3,
  STREAK_BONUS_AT:     3,   // streaks start counting at 3-in-a-row
  STREAK_BONUS_PTS:    5,
  TIME_BONUS_SECONDS: 30,   // complete in under N seconds for bonus
  TIME_BONUS_PTS:      5,
  PERFECT_REALM_MULT: 1.5,  // multiplier for 100% realm completion
  XP_PER_POINT:        2,
};

// ── Micro-game defaults ──────────────────────────────────────
const MICRO = {
  DEFAULT_ROUNDS:       5,
  MAX_ROUNDS:          20,
  COUNTDOWN_SECONDS:   20,
  SHOW_EXPLANATION:  true,
};

// ── Persistence ──────────────────────────────────────────────
const PERSISTENCE = {
  PROFILES_FILE:  'data/profiles.json',
  SAVE_DEBOUNCE:   500,   // ms — debounce rapid successive saves
  SCHEMA_VERSION: '2.0',
};

// ── Blueprint output ─────────────────────────────────────────
const BLUEPRINT = {
  DEFAULT_OUTPUT_DIR: 'blueprints',
  SCHEMA_VERSION:     '2.0',
  SUPPORTED_FORMATS:  ['markdown', 'json', 'txt'],
  DEFAULT_FORMAT:     'markdown',
};

// ── CLI messages ─────────────────────────────────────────────
const MESSAGES = {
  WELCOME: [
    '',
    color(ANSI.brightCyan + ANSI.bold, '  ╔══════════════════════════════╗'),
    color(ANSI.brightCyan + ANSI.bold, '  ║     WORKFLOW  QUEST  v2      ║'),
    color(ANSI.brightCyan + ANSI.bold, '  ╚══════════════════════════════╝'),
    '',
    color(ANSI.grey, '  Master modern dev workflows, one challenge at a time.'),
    '',
  ].join('\n'),

  FAREWELL: color(ANSI.brightCyan, '\n  Thanks for playing Workflow Quest! Keep shipping. 🚀\n'),

  MODE_QUEST:     '  Running in Quest mode — full campaign, progress saved.',
  MODE_MICRO:     '  Running in Micro mode — quick-fire rounds, no save required.',
  MODE_BLUEPRINT: '  Generating blueprint document...',
  MODE_VALIDATE:  '  Validating project integrity...',

  NO_CHALLENGES: color(ANSI.brightRed, '  No challenges found for this realm.'),
  CACHE_CLEARED: color(ANSI.brightGreen, '  Challenge cache cleared and refreshed.'),
  PROFILE_NEW:   color(ANSI.brightGreen, '  New profile created.'),
  PROFILE_LOAD:  color(ANSI.brightBlue,  '  Profile loaded.'),
  SAVE_OK:       color(ANSI.grey,        '  Progress saved.'),
};

// ── Difficulty helpers ───────────────────────────────────────
const DIFFICULTY = {
  EASY:   'easy',
  MEDIUM: 'medium',
  HARD:   'hard',

  label(d) {
    switch ((d || '').toLowerCase()) {
      case 'easy':   return LABELS.DIFF_EASY;
      case 'hard':   return LABELS.DIFF_HARD;
      default:       return LABELS.DIFF_MEDIUM;
    }
  },

  sortOrder: { easy: 0, medium: 1, hard: 2 },
};

module.exports = {
  ANSI,
  color,
  LABELS,
  MODES,
  SCORING,
  MICRO,
  PERSISTENCE,
  BLUEPRINT,
  MESSAGES,
  DIFFICULTY,
};
