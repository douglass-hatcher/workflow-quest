/**
 * realms/docs.js
 * Documentation realm descriptor.
 */

'use strict';

const { BaseRealm } = require('./_base');

class DocsRealm extends BaseRealm {
  get realmId()     { return 'docs'; }
  get label()       { return '📄 Documentation'; }
  get icon()        { return '📄'; }
  get description() {
    return 'Level up your docs game: README structure, JSDoc, changelogs, ADRs, SemVer, and OpenAPI.';
  }
  get challengeOrder() {
    return [
      'docs-001', 'docs-002', 'docs-003',
      'docs-004', 'docs-005', 'docs-006',
    ];
  }
}

module.exports = new DocsRealm();
