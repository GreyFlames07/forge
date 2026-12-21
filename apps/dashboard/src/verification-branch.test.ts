import { expect, it } from 'vitest';
import { componentTreeView, verificationBranch } from './verification-branch';
import type { TraceGraph } from './verification-levels';
// @forge:test_case
// description: Selecting a tree node keeps all outgoing descendants, excludes unrelated parents
//   and siblings, and safely handles shared descendants, cycles and leaf nodes.
// id: verification_branch_selection
// name: Verification branch selection
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:focus_verification_branch
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:expand_selected_component_code
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
it('isolates outgoing branches without following shared descendants back into other branches', () => {
  const graph: TraceGraph = {
    nodes: ['root', 'a', 'b', 'criterion', 'test'].map(id => ({id, ref: id, label: id, detail: ''})),
    edges: [{source: 'root', target: 'a'}, {source: 'root', target: 'b'}, {source: 'a', target: 'criterion'}, {source: 'criterion', target: 'test'}, {source: 'b', target: 'test'}],
  };
  const branch = verificationBranch(graph, 'a');
  expect(branch.nodes.map(node => node.id)).toEqual(['a', 'criterion', 'test']);
  expect(branch.edges).toEqual([{source: 'a', target: 'criterion'}, {source: 'criterion', target: 'test'}]);
  expect(verificationBranch(graph, 'test')).toEqual({nodes: [graph.nodes[4]], edges: []});
  expect(verificationBranch(graph, 'missing')).toBe(graph);
  expect(verificationBranch({...graph, edges: [...graph.edges, {source: 'test', target: 'a'}]}, 'a').nodes).toEqual(branch.nodes);
});

it('reveals code only for an inspected component and keeps it open while inspecting its descendants', () => {
  const graph: TraceGraph = {
    nodes: ['container:app', 'component:a', 'component:b', 'code:a', 'code:b', 'test_case:a'].map(id => ({id,ref:id,label:id,detail:''})),
    edges: [['container:app','component:a'], ['container:app','component:b'], ['component:a','code:a'], ['component:b','code:b'], ['code:a','test_case:a']].map(([source,target]) => ({source,target})),
  };
  const overview = ['container:app', 'component:a', 'component:b'];
  expect(componentTreeView(graph, '').nodes.map(node => node.id)).toEqual(overview);
  expect(componentTreeView(graph, 'container:app').nodes.map(node => node.id)).toEqual(overview);
  for (const selection of ['component:a','code:a','test_case:a']) {
    expect(componentTreeView(graph, selection).nodes.map(node => node.id)).toEqual([...overview, 'code:a', 'test_case:a']);
  }
  expect(componentTreeView(graph, 'component:b').nodes.map(node => node.id)).toEqual([...overview, 'code:b']);
});
