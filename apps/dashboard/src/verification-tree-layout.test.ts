import { expect, it } from 'vitest';
import { layoutVerificationTree } from './verification-tree-layout';
import type { TraceGraph } from './verification-levels';
// @forge:test_case
// description: Verify contiguous sibling branches, one-parent presentation instances for shared
//   tests, canonical references, and safe cyclic input.
// id: verification_tree_routing
// name: Verification tree routing
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:layout_verification_tree
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
it('keeps sibling subtrees separate and repeats shared tests under their actual parent', () => {
  const graph: TraceGraph = {
    nodes: ['container', 'a', 'b', 'a1', 'a2', 'b1', 'test'].map(id => ({id, ref: id, label: id, detail: ''})),
    edges: [['container','a'], ['container','b'], ['a','a1'], ['a','a2'], ['b','b1'], ['a1','test'], ['b1','test']].map(([source,target]) => ({source,target})),
  };
  const tree = layoutVerificationTree(graph);
  const find = (id: string) => tree.nodes.find(node => node.id === id)!;
  expect(tree.nodes.filter(node => node.ref === 'test')).toHaveLength(2);
  expect(find('a2').position.y + 100).toBeLessThan(find('b1').position.y);
  expect(find('a').position.y).toBe((find('a1').position.y + find('a2').position.y) / 2);
  for (const edge of tree.edges) {
    expect(find(edge.target).position.x - find(edge.source).position.x).toBe(300);
    expect(tree.edges.filter(other => other.target === edge.target)).toHaveLength(1);
    // Direct arrows stay in the 100px gutter between adjacent columns.
    const start = find(edge.source), end = find(edge.target);
    for (const node of tree.nodes.filter(node => node.id !== start.id && node.id !== end.id)) {
      expect(node.position.x >= end.position.x || node.position.x + 200 <= start.position.x + 200).toBe(true);
    }
  }
  expect(tree.edges.filter(edge => find(edge.target).ref === 'test').map(edge => find(edge.source).ref)).toEqual(['a1', 'b1']);
});
it('keeps disconnected and cyclic records inspectable without recursive loops', () => {
  const tree = layoutVerificationTree({nodes: ['a', 'b', 'isolated'].map(id => ({id,ref:id,label:id,detail:''})), edges:[{source:'a',target:'b'},{source:'b',target:'a'}]});
  expect(tree.nodes.map(node => node.ref).sort()).toEqual(['a','b','isolated']);
  expect(tree.edges).toHaveLength(1);
});
it('wraps large code groups into columns and routes later columns around earlier cards', () => {
  const ids = ['component:service', ...Array.from({length: 14}, (_, index) => `code:c${index}`)];
  const tree = layoutVerificationTree({nodes: ids.map(id => ({id,ref:id,label:id,detail:''})), edges: ids.slice(1).map(target => ({source: ids[0], target}))});
  const code = tree.nodes.filter(node => node.ref.startsWith('code:'));
  expect(new Set(code.map(node => node.position.x)).size).toBe(3);
  expect(Math.max(...code.map(node => node.position.y))).toBe(5 * 148);
  expect(code.map(node => node.ref)).toEqual(ids.slice(1));
  for (const edge of tree.edges.filter(edge => edge.route)) {
    const route = edge.route!;
    for (let index = 1; index < route.length; index++) {
      const a = route[index - 1], b = route[index];
      expect(a.x === b.x || a.y === b.y).toBe(true);
      for (const node of tree.nodes.filter(node => ![edge.source, edge.target].includes(node.id))) {
        const {x, y} = node.position;
        const crosses = a.x === b.x
          ? a.x > x && a.x < x + 200 && Math.max(a.y, b.y) > y && Math.min(a.y, b.y) < y + 100
          : a.y > y && a.y < y + 100 && Math.max(a.x, b.x) > x && Math.min(a.x, b.x) < x + 200;
        expect(crosses, `${edge.target} crosses ${node.id}`).toBe(false);
      }
    }
  }
  expect(tree.edges.filter(edge => edge.route)).toHaveLength(8);
});
it('aligns peer containers in one column and keeps their component grids separate', () => {
  const nodes: TraceGraph['nodes'] = [], edges: TraceGraph['edges'] = [];
  for (let group = 0; group < 6; group++) {
    const id = `container:c${group}`;
    nodes.push({id,ref:id,label:id,detail:''});
    for (let index = 0; index < 7; index++) {
      const child = `component:c${group}_${index}`;
      nodes.push({id:child,ref:child,label:child,detail:''});
      edges.push({source:id,target:child});
    }
  }
  const tree = layoutVerificationTree({nodes,edges});
  expect(tree.nodes).toHaveLength(48);
  expect(new Set(tree.nodes.filter(node => node.ref.startsWith('container:')).map(node => node.position.x)).size).toBe(1);
  const first = tree.nodes.filter(node => node.ref.startsWith('component:c0_'));
  expect(new Set(first.map(node => node.position.x)).size).toBe(3);
  expect(Math.max(...first.map(node => node.position.y)) - Math.min(...first.map(node => node.position.y))).toBe(2 * 148);
  for (const [index, a] of tree.nodes.entries()) for (const b of tree.nodes.slice(index + 1)) {
    expect(a.position.x + 200 <= b.position.x || b.position.x + 200 <= a.position.x || a.position.y + 100 <= b.position.y || b.position.y + 100 <= a.position.y).toBe(true);
  }
  for (const edge of tree.edges) expect(tree.nodes.some(node => node.id === edge.source) && tree.nodes.some(node => node.id === edge.target)).toBe(true);
});
