/**
 * realms/git.js
 * Git Mastery realm descriptor.
 */

'use strict';

const { BaseRealm } = require('./_base');

class GitRealm extends BaseRealm {
  get realmId()     { return 'git'; }
  get label()       { return '🌿 Git Mastery'; }
  get icon()        { return '🌿'; }
  get description() {
    return 'Deepen your Git knowledge: branching, rebasing, stashing, signing, and history rewriting.';
  }
  get challengeOrder() {
    return [
      'git-001', 'git-002', 'git-003', 'git-004',
      'git-005', 'git-006', 'git-007', 'git-008',
    ];
  }
}

module.exports = new GitRealm();
