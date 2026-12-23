import {expect, it} from 'vitest';
import {isTestSupportCode} from './testing-model';
import type {Item} from './data';

const code = (file: string, role?: string): Item => ({id:'code:helper', name:'Helper', kind:'Code', description:'Fixture', file, source:'annotation', links:[], freshness:'fresh', record:{file, ...(role ? {role} : {})}});
it('classifies test code without exempting production names or explicit implementations', () => {
  expect(isTestSupportCode(code('test/e2e/support/moderated.ts'))).toBe(true);
  expect(isTestSupportCode(code('tools/moderated.ts', 'test_support'))).toBe(true);
  expect(isTestSupportCode(code('src/widget.spec.ts'))).toBe(true);
  expect(isTestSupportCode(code('checks/test_widget.py'))).toBe(true);
  expect(isTestSupportCode(code('src/testing.ts'))).toBe(false);
  expect(isTestSupportCode(code('tests/shipped.py', 'implementation'))).toBe(false);
  expect(isTestSupportCode({...code('tests/harness.py'),kind:'Component'})).toBe(false);
});
// @forge:test_case
// id: test_support_view_classification
// name: Test-support presentation boundaries
// description: Distinguish test helpers from production code and preserve explicit implementation roles.
// locator: file
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:project_verification_links
//   types: [unit.happy, unit.negative]
//   description: Show test-support applicability without inferring exemptions from production names.
// @forge:end
