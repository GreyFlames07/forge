import { expect, it } from 'vitest';
import { layoutVerificationOrbit } from './verification-orbit-layout';
import type { TraceGraph } from './verification-levels';
// @forge:test_case
// description: Keep peer containers inside one system boundary, place component branches outside
//   on every side, and preserve orthogonal routes and nonoverlapping cards.
// id: verification_orbit_layout
// name: Verification orbit layout
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:layout_verification_orbit
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
it('bounds the container core and sends component trees outward without overlapping cards', () => {
  const nodes: TraceGraph['nodes'] = [], edges: TraceGraph['edges'] = [];
  for (let group = 0; group < 9; group++) {
    const id = `container:c${group}`;
    nodes.push({id,ref:id,label:id,detail:''});
    for (let index = 0; index < 7; index++) {
      const child = `component:c${group}_${index}`;
      nodes.push({id:child,ref:child,label:child,detail:''});
      edges.push({source:id,target:child});
    }
  }
  const layout = layoutVerificationOrbit({nodes,edges});
  const box = layout.boundary;
  expect(layout.nodes).toHaveLength(nodes.length);
  expect(new Set(layout.nodes.map(node => node.ref)).size).toBe(nodes.length);
  const sides = new Set<string>();
  for (const node of layout.nodes) {
    const {x,y} = node.position;
    if (node.ref.startsWith('container:')) {
      expect(x >= box.x && x + 200 <= box.x + box.width && y >= box.y && y + 100 <= box.y + box.height).toBe(true);
    } else {
      const side = x + 200 <= box.x ? 'left' : x >= box.x + box.width ? 'right' : y + 100 <= box.y ? 'top' : y >= box.y + box.height ? 'bottom' : '';
      expect(side, node.ref).not.toBe(''); sides.add(side);
    }
  }
  expect(sides.size).toBe(4);
  for (const [index,a] of layout.nodes.entries()) for (const b of layout.nodes.slice(index + 1)) {
    expect(a.position.x + 200 <= b.position.x || b.position.x + 200 <= a.position.x || a.position.y + 100 <= b.position.y || b.position.y + 100 <= a.position.y, `${a.ref} overlaps ${b.ref}`).toBe(true);
  }
  for (const edge of layout.edges) {
    const route = edge.route!;
    for (let index = 1; index < route.length; index++) expect(route[index].x === route[index-1].x || route[index].y === route[index-1].y, JSON.stringify([edge.source,edge.target,route[index-1],route[index]])).toBe(true);
  }
});

it('sizes the shaded core by container count rather than component branch breadth', () => {
  const makeGraph = (children: number): TraceGraph => {
    const nodes: TraceGraph['nodes'] = [], edges: TraceGraph['edges'] = [];
    for (let index = 0; index < 9; index++) {
      const id = `container:${index}`;
      nodes.push({id,ref:id,label:id,detail:''});
      for (let child = 0; child < children; child++) {
        const ref = `component:${index}-${child}`;
        nodes.push({id:ref,ref,label:ref,detail:''});
        edges.push({source:id,target:ref});
      }
    }
    return {nodes,edges};
  };
  expect(layoutVerificationOrbit(makeGraph(15)).boundary).toEqual(layoutVerificationOrbit(makeGraph(1)).boundary);
  expect(layoutVerificationOrbit(makeGraph(15)).boundary.width).toBeLessThan(800);
  expect(layoutVerificationOrbit(makeGraph(15)).boundary.height).toBeLessThan(800);
});
