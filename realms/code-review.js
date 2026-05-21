/**
 * realms/code-review.js
 * Code Review realm descriptor.
 */

'use strict';

const { BaseRealm } = require('./_base');

class CodeReviewRealm extends BaseRealm {
  get realmId()     { return 'code-review'; }
  get label()       { return '🔍 Code Review'; }
  get icon()        { return '🔍'; }
  get description() {
    return 'Sharpen your review skills: PR descriptions, CODEOWNERS, merge strategies, draft PRs, and suggested changes.';
  }
  get challengeOrder() {
    return [
      'review-001', 'review-002', 'review-003',
      'review-004', 'review-005', 'review-006', 'review-007',
    ];
  }
}

module.exports = new CodeReviewRealm();
