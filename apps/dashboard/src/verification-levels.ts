import type { Item, Snapshot } from './data';
import { testingModel, verificationLinks, isTestSupportCode } from './testing-model';

export const verificationLevels = ['Acceptance criteria', 'E2E flows', 'Component flows', 'Unit testing'] as const;
export interface TraceNode { id: string; label: string; detail: string; ref: string }
export interface TraceEdge { source: string; target: string; label?: string; verification?: boolean }
export interface TraceGraph { nodes: TraceNode[]; edges: TraceEdge[] }
// @forge:code
// id: derive_verification_levels
// name: Derive Verification Levels
// component: component:dashboard_testing_view
// description: Resolve scoped criteria and explicit tests, flow expansions and code ownership for
//   a four-level verification drill-down.
// symbol: verificationLevelsModel
// verification:
//   required: []
// @forge:end
export function verificationLevelsModel(snapshot: Snapshot) {
  const model = testingModel(snapshot);
  const byId = new Map(model.records.map(item => [item.id, item]));
  const scope = (requirement: Item): string[] => {
    const value = requirement.record.applies_to ?? byId.get(requirement.parent ?? '')?.record.applies_to;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  };
  function belongs(id: string, ancestor: string, seen = new Set<string>()): boolean {
    if (id === ancestor) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    const item = byId.get(id);
    const owner = item?.kind === 'Flow' ? item.record.scope : item?.parent ?? item?.record.owner;
    return typeof owner === 'string' && belongs(owner, ancestor, seen);
  }
  // Coverage is exact scope (or a step of a selected flow), never arbitrary graph reachability.
  const requirementsFor = (ref: string) => model.requirements.filter(requirement => scope(requirement).some(target => target === ref || target.startsWith(`${ref}/step:`)));
  const criteriaForScope = (ref: string) => requirementsFor(ref).flatMap(requirement => model.criteriaFor(requirement.id));
  const testsForCriteria = (criteria: Item[]) => model.tests.filter(test => verificationLinks(test).some(link => criteria.some(criterion => criterion.id === link.criterion)));
  const testsForScope = (ref: string) => {
    const criterionTests = new Set(testsForCriteria(criteriaForScope(ref)).map(test => test.id));
    return model.tests.filter(test => criterionTests.has(test.id) || (
      Array.isArray(test.record.covers) && test.record.covers.some((link: { subject?: unknown }) =>
        !!link && typeof link === 'object' && typeof link.subject === 'string' && (link.subject === ref || link.subject.startsWith(`${ref}/step:`))
      )
    ));
  };
  const flows = model.records.filter(item => item.kind === 'Flow' && item.record.level === 'container').sort(model.order);
  const localFlows = model.records.filter(item => item.kind === 'Flow' && item.record.level === 'component').sort(model.order);
  const expansions = (flow?: Item) => localFlows.filter(item => (item.record.expands as { flow?: string } | undefined)?.flow === flow?.id);
  const steps = (flow?: Item) => model.records.filter(item => item.kind === 'step' && item.parent === flow?.id);
  const codeFor = (flow?: Item, local?: Item) => {
    const participants = steps(local ?? flow).map(step => step.record.performs).filter((id): id is string => typeof id === 'string');
    const mapped = new Set(testsForScope((local ?? flow)?.id ?? '').map(test => test.id));
    const explicit = new Set(steps(local ?? flow).flatMap(step => Array.isArray(step.record.code) ? step.record.code : []));
    return model.records.filter(item => ['Code', 'Test case'].includes(item.kind) && (mapped.has(item.id) || explicit.has(item.id) || participants.some(id => belongs(item.id, id))));
  };
  function acceptanceGraph(requirement?: Item, system?: Item): TraceGraph {
    if (!requirement) return { nodes: [], edges: [] };
    const criteria = model.criteriaFor(requirement.id);
    const tests = testsForCriteria(criteria);
    const records = [...(system ? [system] : []), requirement, ...criteria, ...tests];
    const nodes = records.map(item => ({ id: item.id, ref: item.id, label: item.kind === 'Criterion' ? item.description : item.name, detail: item.kind === 'Criterion' && !model.mapped.has(item.id) ? 'No test mapped' : item.kind }));
    const edges: TraceEdge[] = system ? [{ source: system.id, target: requirement.id, label: 'system context' }] : [];
    criteria.forEach(criterion => edges.push({ source: requirement.id, target: criterion.id }));
    tests.forEach(test => verificationLinks(test).filter(link => criteria.some(criterion => criterion.id === link.criterion)).forEach(link => edges.push({ source: link.criterion, target: test.id, label: 'verified by', verification: true })));
    return { nodes, edges };
  }
  function flowGraph(flow?: Item): TraceGraph {
    const records = steps(flow);
    const ids = new Map(records.map(step => [String(step.record.id), step.id]));
    const nodes = records.map(step => ({ id: step.id, ref: step.id, label: step.name, detail: `${byId.get(String(step.record.performs))?.name ?? String(step.record.performs ?? '')} · ${testsForScope(step.id).length} linked test${testsForScope(step.id).length === 1 ? '' : 's'}` }));
    const edges: TraceEdge[] = [];
    for (const step of records) {
      const next = Array.isArray(step.record.next) ? step.record.next : [];
      for (const target of next) if (ids.has(target.step)) edges.push({ source: step.id, target: ids.get(target.step)!, label: typeof target.condition === 'string' ? target.condition : undefined });
      const parallel = step.record.parallel as { branches?: string[] } | undefined;
      for (const branch of parallel?.branches ?? []) if (ids.has(branch)) edges.push({ source: step.id, target: ids.get(branch)!, label: 'parallel' });
    }
    return { nodes, edges };
  }
  function systemGraph(requirements: Item[]): TraceGraph {
    const nodes = new Map<string, TraceNode>();
    const edges: TraceEdge[] = [];
    for (const requirement of [...requirements].sort(model.order)) {
      const criteria = model.criteriaFor(requirement.id);
      nodes.set(requirement.id, { id: requirement.id, ref: requirement.id, label: requirement.name, detail: `${criteria.length} ${criteria.length === 1 ? 'criterion' : 'criteria'} · ${testsForCriteria(criteria).length} test${testsForCriteria(criteria).length === 1 ? '' : 's'}` });
      for (const criterion of criteria) {
        const tests = testsForCriteria([criterion]);
        nodes.set(criterion.id, { id: criterion.id, ref: criterion.id, label: criterion.description, detail: `${tests.length} mapped test${tests.length === 1 ? '' : 's'}` });
        edges.push({ source: requirement.id, target: criterion.id });
        for (const test of tests) {
          nodes.set(test.id, { id: test.id, ref: test.id, label: test.name, detail: 'Test case' });
          edges.push({ source: criterion.id, target: test.id, verification: true });
        }
      }
    }
    return { nodes: [...nodes.values()], edges };
  }
  function codeTree(system?: Item): TraceGraph {
    const items = model.records.filter(item => ['Container', 'Component', 'Code'].includes(item.kind) && (!system || belongs(item.id, system.id))).sort(model.order);
    const nodes: TraceNode[] = items.map(item => {
      const mapped = testsForScope(item.id);
      const owned = item.kind === 'Component' ? model.tests.filter(test => test.parent === item.id && !mapped.some(entry => entry.id === test.id)) : [];
      const detail = isTestSupportCode(item) ? 'Test support' : item.kind === 'Code' || item.kind === 'Component'
        ? `${mapped.length} mapped test${mapped.length === 1 ? '' : 's'}${owned.length ? ` · ${owned.length} owned` : ''}`
        : item.kind;
      return { id: item.id, ref: item.id, label: item.name, detail };
    });
    const ids = new Set(nodes.map(node => node.id));
    const edges: TraceEdge[] = items.flatMap(item => item.parent && ids.has(item.parent) ? [{ source: item.parent, target: item.id }] : []);
    for (const item of items.filter(item => item.kind === 'Code' || item.kind === 'Component')) for (const test of testsForScope(item.id)) {
      if (!ids.has(test.id)) { nodes.push({ id: test.id, ref: test.id, label: test.name, detail: 'Test case' }); ids.add(test.id); }
      edges.push({ source: item.id, target: test.id, verification: true });
    }
    return { nodes, edges };
  }
  return { ...model, systemGraph, codeTree, byId, scope, belongs, requirementsFor, criteriaForScope, testsForCriteria, testsForScope, flows, localFlows, expansions, steps, codeFor, acceptanceGraph, flowGraph };
}
