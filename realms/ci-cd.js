/**
 * realms/ci-cd.js
 * CI/CD Pipelines realm descriptor.
 */

'use strict';

const { BaseRealm } = require('./_base');

class CiCdRealm extends BaseRealm {
  get realmId()     { return 'ci-cd'; }
  get label()       { return '🔄 CI/CD Pipelines'; }
  get icon()        { return '🔄'; }
  get description() {
    return 'Master GitHub Actions: triggers, caching, secrets, matrix builds, environments, and reusable workflows.';
  }
  get challengeOrder() {
    return [
      'cicd-001', 'cicd-002', 'cicd-003', 'cicd-004',
      'cicd-005', 'cicd-006', 'cicd-007', 'cicd-008',
    ];
  }
}

module.exports = new CiCdRealm();
