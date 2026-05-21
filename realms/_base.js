/**
 * realms/_base.js
 * ─────────────────────────────────────────────────────────────
 * Base class for all Workflow Quest realms.
 * Every realm module should extend BaseRealm and implement the
 * required interface methods.
 *
 * Provides:
 *  • realmId getter (enforced abstract)
 *  • label / description getters (with sensible defaults)
 *  • summary()  — human-readable one-liner about the realm
 *  • validate() — check that the realm is properly configured
 *  • toDescriptor() — plain object for use by CLI / blueprint
 * ─────────────────────────────────────────────────────────────
 */

'use strict';

const { color, ANSI, DIFFICULTY } = require('../ui/constants');

class BaseRealm {
  // ── Abstract interface ──────────────────────────────────

  /**
   * Unique, URL-safe realm identifier.  Must be overridden.
   * @returns {string}
   */
  get realmId() {
    throw new Error(
      `[BaseRealm] Subclass "${this.constructor.name}" must implement get realmId().`
    );
  }

  /**
   * Display label shown in menus and headings.
   * Override to provide a custom label.
   * @returns {string}
   */
  get label() {
    // Fallback: title-case the realmId
    return this.realmId
      .split(/[-_]/)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  /**
   * Short description of what this realm covers.
   * @returns {string}
   */
  get description() {
    return `Challenges covering the "${this.realmId}" domain.`;
  }

  /**
   * Ordered list of challenge IDs within this realm.
   * Override to specify a custom order; otherwise challenges
   * are loaded in filesystem order by loader.js.
   * @returns {string[]}
   */
  get challengeOrder() {
    return [];
  }

  /**
   * The realm's icon/emoji for display purposes.
   * @returns {string}
   */
  get icon() {
    return '🗺';
  }

  // ── Concrete methods ────────────────────────────────────

  /**
   * Human-readable one-line summary of the realm.
   * Suitable for blueprint executive summaries and info panels.
   * @returns {string}
   */
  summary() {
    return `${this.icon}  ${color(ANSI.bold, this.label)}: ${this.description}`;
  }

  /**
   * Validate that the realm is correctly configured.
   * Returns an array of issue strings (empty = all good).
   * @returns {string[]}
   */
  validate() {
    const issues = [];
    try {
      const id = this.realmId;
      if (!id || typeof id !== 'string') {
        issues.push('realmId must be a non-empty string');
      } else if (!/^[a-z0-9_-]+$/.test(id)) {
        issues.push(`realmId "${id}" must be lowercase alphanumeric with hyphens/underscores only`);
      }
    } catch (e) {
      issues.push(e.message);
    }

    if (!this.label || typeof this.label !== 'string') {
      issues.push('label must be a non-empty string');
    }

    return issues;
  }

  /**
   * Serialize the realm to a plain descriptor object.
   * Used by CLI realm list, blueprint generator, and tests.
   * @param {number} [completedCount=0]  Challenges completed so far.
   * @param {boolean} [perfect=false]    Whether realm has a perfect run.
   * @returns {object}
   */
  toDescriptor(completedCount = 0, perfect = false) {
    return {
      realmId:        this.realmId,
      label:          this.label,
      description:    this.description,
      icon:           this.icon,
      challengeOrder: this.challengeOrder,
      completedCount,
      totalChallenges: 0,   // filled in by CLI after loading challenges
      perfect,
    };
  }

  /**
   * Convenience: return a colored summary line for terminal output.
   * @returns {string}
   */
  toString() {
    return this.summary();
  }
}

module.exports = { BaseRealm };
