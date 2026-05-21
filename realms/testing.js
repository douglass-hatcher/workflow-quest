/**
 * realms/testing.js
 * Testing realm descriptor.
 */

'use strict';

const { BaseRealm } = require('./_base');

class TestingRealm extends BaseRealm {
  get realmId()     { return 'testing'; }
  get label()       { return '🧪 Testing Craft'; }
  get icon()        { return '🧪'; }
  get description() {
    return 'Build quality software: testing pyramid, AAA pattern, mocks/stubs, coverage, TDD, snapshots, and property-based testing.';
  }
  get challengeOrder() {
    return [
      'test-001', 'test-002', 'test-003',
      'test-004', 'test-005', 'test-006', 'test-007',
    ];
  }
}

module.exports = new TestingRealm();
