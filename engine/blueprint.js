/**
 * engine/blueprint.js
 * ─────────────────────────────────────────────────────────────
 * Blueprint generator for Workflow Quest.
 * Produces a versioned, structured document (Markdown, JSON, or
 * plain text) that describes every realm and its challenges.
 * Useful for offline review, onboarding packs, and audits.
 *
 * Schema version: 2.0
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const { BLUEPRINT, DIFFICULTY, color, ANSI } = require('../ui/constants');

// ── Internal helpers ─────────────────────────────────────────

function _now() {
  return new Date().toISOString();
}

function _ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function _slug(str) {
  return (str || 'blueprint')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function _diffStars(difficulty) {
  switch ((difficulty || 'medium').toLowerCase()) {
    case 'easy': return '⭐';
    case 'hard': return '⭐⭐⭐';
    default:     return '⭐⭐';
  }
}

// ── Stats aggregation ─────────────────────────────────────────

/**
 * Aggregate stats for a single realm's challenges.
 * @param {object[]} challenges
 * @returns {{ total: number, easy: number, medium: number, hard: number, avgTime: string }}
 */
function realmStats(challenges) {
  const counts = { easy: 0, medium: 0, hard: 0 };
  let totalMinutes = 0;
  let timedCount = 0;

  for (const c of challenges) {
    const d = (c.difficulty || 'medium').toLowerCase();
    if (counts[d] !== undefined) counts[d]++;
    else counts.medium++;

    const t = parseInt(c.estimatedTime, 10);
    if (!isNaN(t)) { totalMinutes += t; timedCount++; }
  }

  const avgTime = timedCount > 0
    ? `~${Math.round(totalMinutes / timedCount)} min`
    : 'n/a';

  return { total: challenges.length, ...counts, avgTime };
}

/**
 * Aggregate stats across all realms.
 * @param {object} allChallenges  { realmId: challenge[] }
 * @returns {object}
 */
function globalStats(allChallenges) {
  let total = 0, easy = 0, medium = 0, hard = 0;
  for (const ch of Object.values(allChallenges)) {
    const s = realmStats(ch);
    total  += s.total;
    easy   += s.easy;
    medium += s.medium;
    hard   += s.hard;
  }
  return { total, easy, medium, hard, realms: Object.keys(allChallenges).length };
}

// ── Summary block ────────────────────────────────────────────

/**
 * Build a plain-text one-paragraph summary of the entire blueprint.
 * @param {object[]} allRealms
 * @param {object}   allChallenges
 * @returns {string}
 */
function buildSummary(allRealms, allChallenges) {
  const g = globalStats(allChallenges);
  const realmNames = allRealms.map(r => r.label).join(', ');
  return (
    `Workflow Quest v2 spans ${g.realms} realm${g.realms !== 1 ? 's' : ''} ` +
    `(${realmNames}) with a total of ${g.total} challenge${g.total !== 1 ? 's' : ''}: ` +
    `${g.easy} easy, ${g.medium} medium, and ${g.hard} hard. ` +
    `Players progress through each realm sequentially, earning XP, streaks, and ` +
    `badges. Every challenge carries a version tag and an estimated completion time ` +
    `to support structured learning paths and curriculum planning.`
  );
}

// ── Markdown renderer ─────────────────────────────────────────

function _mdChallenge(ch, index) {
  const diff    = _diffStars(ch.difficulty);
  const time    = ch.estimatedTime ? `⏱ ${ch.estimatedTime} min` : '';
  const version = ch.version ? `\`v${ch.version}\`` : '';
  const tags    = [diff, time, version].filter(Boolean).join('  ');

  const lines = [
    `### ${index}. ${ch.title || ch.id}`,
    '',
    tags ? `> ${tags}` : '',
    '',
  ];

  if (ch.description) lines.push(ch.description, '');
  lines.push(`**Prompt:** ${ch.prompt}`, '');
  if (ch.hint)        lines.push(`**Hint:** _${ch.hint}_`, '');
  if (ch.explanation) lines.push(`**Explanation:** ${ch.explanation}`, '');

  // Answer shown as spoiler-style block
  const answers = Array.isArray(ch.answer) ? ch.answer.join(' / ') : ch.answer;
  lines.push('<details><summary>Answer</summary>', '', `\`${answers}\``, '', '</details>', '');

  return lines.filter(l => l !== null).join('\n');
}

function _mdRealm(realm, challenges) {
  const stats = realmStats(challenges);
  const lines = [
    `## ${realm.label}`,
    '',
    `**Realm ID:** \`${realm.realmId}\`  `,
    `**Challenges:** ${stats.total}  (⭐ ${stats.easy} easy · ⭐⭐ ${stats.medium} medium · ⭐⭐⭐ ${stats.hard} hard)  `,
    `**Avg. time:** ${stats.avgTime}`,
    '',
  ];

  if (realm.description) lines.push(realm.description, '');
  lines.push('---', '');

  challenges.forEach((c, i) => lines.push(_mdChallenge(c, i + 1)));

  return lines.join('\n');
}

function renderMarkdown(allRealms, allChallenges, meta) {
  const summary = buildSummary(allRealms, allChallenges);
  const g       = globalStats(allChallenges);

  const header = [
    `# Workflow Quest — Blueprint`,
    '',
    `> **Schema version:** ${meta.schemaVersion}  `,
    `> **Generated:** ${meta.generatedAt}  `,
    `> **Realms:** ${g.realms}  |  **Total challenges:** ${g.total}`,
    '',
    '## Executive Summary',
    '',
    summary,
    '',
    '## Quick Stats',
    '',
    '| Metric | Value |',
    '|--------|-------|',
    `| Realms | ${g.realms} |`,
    `| Total challenges | ${g.total} |`,
    `| Easy | ${g.easy} |`,
    `| Medium | ${g.medium} |`,
    `| Hard | ${g.hard} |`,
    '',
    '---',
    '',
  ];

  const realmSections = allRealms.map(r =>
    _mdRealm(r, allChallenges[r.realmId] || [])
  );

  const footer = [
    '---',
    '',
    `_Blueprint auto-generated by Workflow Quest engine on ${meta.generatedAt}_`,
    '',
  ];

  return [...header, ...realmSections, ...footer].join('\n');
}

// ── JSON renderer ─────────────────────────────────────────────

function renderJson(allRealms, allChallenges, meta) {
  const summary = buildSummary(allRealms, allChallenges);
  const payload = {
    schemaVersion: meta.schemaVersion,
    generatedAt:   meta.generatedAt,
    summary,
    stats:         globalStats(allChallenges),
    realms: allRealms.map(r => ({
      realmId:     r.realmId,
      label:       r.label,
      description: r.description || '',
      stats:       realmStats(allChallenges[r.realmId] || []),
      challenges:  (allChallenges[r.realmId] || []).map(c => ({
        id:            c.id,
        version:       c.version,
        title:         c.title,
        difficulty:    c.difficulty,
        estimatedTime: c.estimatedTime,
        prompt:        c.prompt,
        answer:        c.answer,
        hint:          c.hint     || null,
        explanation:   c.explanation || null,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

// ── Plain-text renderer ───────────────────────────────────────

function renderTxt(allRealms, allChallenges, meta) {
  const summary = buildSummary(allRealms, allChallenges);
  const sep     = '='.repeat(70);
  const thin    = '-'.repeat(70);

  const lines = [
    sep,
    '  WORKFLOW QUEST — BLUEPRINT',
    `  Schema v${meta.schemaVersion}  |  Generated: ${meta.generatedAt}`,
    sep,
    '',
    'SUMMARY',
    thin,
    summary,
    '',
  ];

  for (const r of allRealms) {
    const challenges = allChallenges[r.realmId] || [];
    const stats      = realmStats(challenges);
    lines.push(sep, `REALM: ${r.label}  (ID: ${r.realmId})`,
      `Challenges: ${stats.total}  Easy: ${stats.easy}  Medium: ${stats.medium}  Hard: ${stats.hard}`,
      thin, '');

    challenges.forEach((c, i) => {
      const answers = Array.isArray(c.answer) ? c.answer.join(' / ') : c.answer;
      lines.push(
        `  ${i + 1}. [${(c.difficulty || 'medium').toUpperCase()}] ${c.title || c.id}`,
        `     Prompt: ${c.prompt}`,
        `     Answer: ${answers}`,
        c.hint ? `     Hint:   ${c.hint}` : '',
        '',
      );
    });
  }

  lines.push(sep);
  return lines.join('\n');
}

// ── Public API ────────────────────────────────────────────────

/**
 * Generate a blueprint document and write it to disk.
 *
 * @param {object} options
 * @param {object[]} options.allRealms       Realm descriptor objects.
 * @param {object}   options.allChallenges   { realmId: challenge[] }
 * @param {string}  [options.format]         'markdown' | 'json' | 'txt'
 * @param {string}  [options.outputDir]      Directory to write output file.
 * @param {string}  [options.filename]       Override output filename (no ext).
 * @returns {string}  Absolute path of the written file.
 */
function generateBlueprint({
  allRealms,
  allChallenges,
  format    = BLUEPRINT.DEFAULT_FORMAT,
  outputDir = BLUEPRINT.DEFAULT_OUTPUT_DIR,
  filename,
} = {}) {
  if (!BLUEPRINT.SUPPORTED_FORMATS.includes(format)) {
    throw new Error(`Unsupported blueprint format: "${format}". ` +
      `Use one of: ${BLUEPRINT.SUPPORTED_FORMATS.join(', ')}`);
  }

  const meta = {
    schemaVersion: BLUEPRINT.SCHEMA_VERSION,
    generatedAt:   _now(),
  };

  let content, ext;
  switch (format) {
    case 'json':
      content = renderJson(allRealms, allChallenges, meta);
      ext = 'json';
      break;
    case 'txt':
      content = renderTxt(allRealms, allChallenges, meta);
      ext = 'txt';
      break;
    default:
      content = renderMarkdown(allRealms, allChallenges, meta);
      ext = 'md';
  }

  const slug    = filename ? _slug(filename) : `blueprint-${_slug(meta.generatedAt)}`;
  const absDir  = path.resolve(outputDir);
  _ensureDir(absDir);
  const filePath = path.join(absDir, `${slug}.${ext}`);
  fs.writeFileSync(filePath, content, 'utf8');

  return filePath;
}

/**
 * Return just the in-memory summary string without writing a file.
 * Useful for CLI headers and profile screens.
 *
 * @param {object[]} allRealms
 * @param {object}   allChallenges  { realmId: challenge[] }
 * @returns {string}
 */
function getSummary(allRealms, allChallenges) {
  return buildSummary(allRealms, allChallenges);
}

module.exports = {
  generateBlueprint,
  getSummary,
  realmStats,
  globalStats,
  buildSummary,
  // Renderers exposed for testing / extension
  renderMarkdown,
  renderJson,
  renderTxt,
};
