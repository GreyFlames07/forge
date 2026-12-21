import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import type { Snapshot } from './data';
import { verificationLevelsModel } from './verification-levels';
// @forge:test_case
// id: self_model_flow_coverage
// name: Self-model flow coverage regression
// description: Crawl the actual repository and require explicit criterion-linked cases for every
//   flow and step; removing links must expose a coverage gap.
// verifies: []
// @forge:end
it('maps every self-model flow and step and exposes removed verification links', () => {
  const root = resolve(process.cwd(), '../..');
  const python = process.env.FORGE_PYTHON || `${root}/packages/model/.venv/bin/python`;
  const snapshot = JSON.parse(execFileSync(python, ['-m', 'forge_model', root], {
    cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  })) as Snapshot;
  expect(snapshot.findings.filter(finding => finding.severity === 'error')).toEqual([]);
  const model = verificationLevelsModel(snapshot);
  const flows = [...model.flows, ...model.localFlows];
  expect(flows.map(flow => flow.id)).toEqual(expect.arrayContaining([
    'flow:compile_documentation', 'flow:inspect_system_context',
    'flow:install_open_source_forge', 'flow:compile_model_pipeline',
  ]));
  for (const retired of ['flow:adjust_paid_seats', 'flow:bind_registered_project', 'flow:manage_project_access'])
    expect(flows.map(flow => flow.id)).not.toContain(retired);
  for (const flow of flows) {
    for (const scope of [flow, ...model.steps(flow)]) {
      expect(model.testsForScope(scope.id).length, scope.id).toBeGreaterThan(0);
    }
  }
  // Negative control: broader component ownership must not mask a deleted flow link.
  const removed = structuredClone(snapshot);
  const criteria = new Set(model.criteriaForScope('flow:inspect_system_context').map(item => item.id));
  const cases = removed.model.test_case as { verifies: { criterion: string }[] }[];
  for (const test of cases) {
    test.verifies = test.verifies.filter(link => !criteria.has(link.criterion));
    const record = test as typeof test & {covers?: {subject: string}[]};
    record.covers = record.covers?.filter(link => link.subject !== 'flow:inspect_system_context'
      && !link.subject.startsWith('flow:inspect_system_context/step:'));
  }
  expect(verificationLevelsModel(removed).testsForScope('flow:inspect_system_context')).toEqual([]);
}, 30_000);
