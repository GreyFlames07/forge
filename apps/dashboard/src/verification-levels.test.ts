import { expect, it } from 'vitest';
import { verificationLevelsModel } from './verification-levels';
import type { Snapshot } from './data';
const snapshot = {
  schema_version: '1.1.0', model: {
    system: { id: 's', name: 'System' },
    container: [{ id: 'app', name: 'Application', system: 'system:s' }],
    component: [{ id: 'policy', name: 'Policy', container: 'container:app' }],
    code: [{ id: 'check', name: 'Check', component: 'component:policy' }],
    flow: [{ id: 'cross', name: 'Cross runtime', level: 'container', scope: 'system:s', steps: [{ id: 'run', performs: 'container:app' }] }, { id: 'local', name: 'Local', level: 'component', scope: 'container:app', expands: { flow: 'flow:cross', step: 'run' }, steps: [{ id: 'check', performs: 'component:policy' }] }],
    specification: [{ id: 'spec', applies_to: ['component:policy'], requirements: [{ id: 'req', name: 'Protect data', acceptance_criteria: [{ id: 'criterion', description: 'Reject foreign data' }, { id: 'gap', description: 'Audit rejection' }] }] }],
    test_case: [{ id: 'unit', name: 'Policy test', component: 'component:policy', verifies: [{ criterion: 'criterion:criterion', description: 'Foreign ID rejection' }] }, { id: 'unowned', name: 'Acceptance test', verifies: [{ criterion: 'criterion:criterion', description: 'Request boundary' }] }],
  }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
} as Snapshot;
it('resolves explicit flow expansions and ownership without inventing code coverage', () => {
  const model = verificationLevelsModel(snapshot);
  expect(model.expansions(model.flows[0]).map(item => item.id)).toEqual(['flow:local']);
  expect(model.codeFor(model.flows[0], model.localFlows[0]).map(item => item.id)).toContain('code:check');
  expect(model.testsForScope('code:check')).toEqual([]);
  expect(model.testsForScope('component:policy')).toHaveLength(2);
  expect(model.acceptanceGraph(model.requirements[0]).nodes.find(item => item.id === 'criterion:gap')?.detail).toBe('No test mapped');
});
it('honours requirement scope overrides and exact step scope', () => {
  const copy = structuredClone(snapshot);
  (copy.model.specification as { requirements: { applies_to?: string[] }[] }[])[0].requirements[0].applies_to = ['flow:cross/step:run'];
  const model = verificationLevelsModel(copy);
  expect(model.testsForScope('flow:cross')).toHaveLength(2);
  expect(model.testsForScope('flow:cross/step:run')).toHaveLength(2);
  expect(model.testsForScope('component:policy')).toHaveLength(0);
  expect(model.belongs('flow:cross/step:run', 'system:s')).toBe(true);
});

it('maps every requirement and preserves shared tests without duplication', () => {
  const model = verificationLevelsModel(snapshot);
  const graph = model.systemGraph(model.requirements);
  expect(graph.nodes.find(node => node.id === 'requirement:req')?.detail).toBe('2 criteria · 2 tests');
  expect(graph.nodes.filter(node => node.id === 'test_case:unit')).toHaveLength(1);
  expect(graph.edges).toContainEqual({source: 'criterion:criterion', target: 'test_case:unit', verification: true});
  expect(graph.edges.some(edge => edge.source === 'criterion:gap' && edge.verification)).toBe(false);
});
it('shows the full implementation ownership tree without inferring test coverage', () => {
  const model = verificationLevelsModel(snapshot);
  const graph = model.codeTree(model.byId.get('system:s'));
  expect(graph.edges).toContainEqual({source: 'container:app', target: 'component:policy'});
  expect(graph.edges).toContainEqual({source: 'component:policy', target: 'code:check'});
  expect(graph.nodes.find(node => node.id === 'code:check')?.detail).toBe('0 mapped tests');
  expect(graph.edges.some(edge => edge.source === 'code:check' && edge.verification)).toBe(false);
  expect(graph.edges).toContainEqual({source: 'component:policy', target: 'test_case:unit', verification: true});
  expect(graph.edges).toContainEqual({source: 'component:policy', target: 'test_case:unowned', verification: true});
  expect(graph.nodes.find(node => node.id === 'component:policy')?.detail).toBe('2 mapped tests');
});

it('uses singular and plural test counts in graph summaries', () => {
  for (const count of [0, 1, 2]) {
    const copy = structuredClone(snapshot);
    copy.model.test_case = (copy.model.test_case as unknown[]).slice(0, count);
    const model = verificationLevelsModel(copy);
    const graph = model.systemGraph(model.requirements);
    expect(graph.nodes.find(node => node.id === 'criterion:criterion')?.detail).toBe(
      count === 1 ? '1 mapped test' : `${count} mapped tests`,
    );
    expect(graph.nodes.find(node => node.id === 'requirement:req')?.detail).toBe(
      count === 1 ? '2 criteria · 1 test' : `2 criteria · ${count} tests`,
    );
  }
});

it('orders requirement groups consistently without alphabetizing authored steps or criteria', () => {
  const copy = structuredClone(snapshot);
  (copy.model.specification as any[])[0].requirements = [
    {id: 'z', name: 'Zulu', acceptance_criteria: []},
    {id: 'a', name: 'Alpha', acceptance_criteria: [
      {id: 'second', description: 'Zulu criterion'},
      {id: 'first', description: 'Alpha criterion'},
    ]},
  ];
  (copy.model.flow as any[])[0].steps = [
    {id: 'z', name: 'Submit', performs: 'container:app'},
    {id: 'a', name: 'Acknowledge', performs: 'container:app'},
  ];
  const model = verificationLevelsModel(copy);
  expect(model.requirements.map(item => item.name)).toEqual(['Alpha', 'Zulu']);
  const graph = model.systemGraph([...model.requirements].reverse());
  expect(graph.nodes.filter(item => item.id.startsWith('requirement:')).map(item => item.label)).toEqual(['Alpha', 'Zulu']);
  expect(graph.nodes.filter(item => item.id.startsWith('criterion:')).map(item => item.label)).toEqual(['Zulu criterion', 'Alpha criterion']);
  expect(model.steps(model.flows[0]).map(item => item.name)).toEqual(['Submit', 'Acknowledge']);
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: resolves explicit flow expansions
//   and ownership without inventing code coverage; honours requirement scope overrides and exact
//   step scope; maps every requirement and preserves shared tests without duplication; shows the
//   full implementation ownership tree without inferring test coverage; uses singular and plural
//   test counts in graph summaries; orders requirement groups consistently without alphabetizing
//   authored steps or criteria.'
// id: suite_apps_dashboard_src_verification_levels_test_ts
// name: verification-levels.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:derive_verification_levels
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end


it('distinguishes component ownership from explicit coverage', () => {
  const copy = structuredClone(snapshot);
  (copy.model.test_case as any[]).push({id: 'owned_only', name: 'Owned only', component: 'component:policy', verifies: []});
  const graph = verificationLevelsModel(copy).codeTree();
  expect(graph.nodes.find(node => node.id === 'component:policy')?.detail).toBe('2 mapped tests · 1 owned');
  expect(graph.edges.some(edge => edge.target === 'test_case:owned_only')).toBe(false);
});

it('includes explicit obligation coverage with exact scope and deduplicates criterion links', () => {
  const copy = structuredClone(snapshot);
  const cases = copy.model.test_case as any[];
  cases[0].covers = [null, 'malformed', {subject: 7},
    {subject: 'component:policy', types: ['unit.happy']},
    {subject: 'flow:cross/step:run', types: ['system.happy']},
  ];
  cases.push({id: 'direct_flow', name: 'Direct flow', verifies: [], covers: [
    {subject: 'flow:cross', types: ['system.negative']},
  ]});
  const model = verificationLevelsModel(copy);
  expect(model.testsForScope('flow:cross').map(item => item.id).sort()).toEqual([
    'test_case:direct_flow', 'test_case:unit',
  ]);
  expect(model.testsForScope('flow:cross/step:run').map(item => item.id)).toEqual(['test_case:unit']);
  expect(model.testsForScope('component:policy')).toHaveLength(2);
  expect(model.testsForScope('code:check')).toEqual([]);
  expect(model.testsForScope('flow:local')).toEqual([]);
});
