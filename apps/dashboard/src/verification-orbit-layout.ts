import type { TraceGraph } from './verification-levels';
import { layoutVerificationTree, type TreeCard, type TreeEdge } from './verification-tree-layout';

type Point = {x: number; y: number};
// @forge:code
// id: layout_verification_orbit
// name: Layout Verification Orbit
// component: component:dashboard_testing_view
// description: Place peer containers inside one system core and arrange their component trees around
//   its four sides with orthogonal connectors.
// symbol: layoutVerificationOrbit
// verification:
//   required: []
// @forge:end
/** Arrange container-owned trees around a shared bounded core. */
export function layoutVerificationOrbit(graph: TraceGraph) {
  const containers = graph.nodes.filter(node => node.ref.startsWith('container:'));
  const groups = containers.map((container, index) => {
    const visible = new Set([container.id]);
    const pending = [container.id];
    while (pending.length) {
      const id = pending.pop();
      for (const edge of graph.edges) if (edge.source === id && !visible.has(edge.target)) { visible.add(edge.target); pending.push(edge.target); }
    }
    const tree = layoutVerificationTree({nodes: graph.nodes.filter(node => visible.has(node.id)), edges: graph.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target))});
    const root = tree.nodes.find(node => node.ref === container.ref)!;
    const side = index % 4; // right, bottom, left, top
    const transform = (point: Point): Point => {
      const x = point.x - (root.position.x + 100), y = point.y - (root.position.y + 50);
      return side === 0 ? {x, y} : side === 2 ? {x: -x, y} : {x: y * 1.7, y: x * .65 * (side === 1 ? 1 : -1)};
    };
    const nodes = tree.nodes.map(node => {
      const center = transform({x: node.position.x + 100, y: node.position.y + 50});
      return {...node, id: `${container.id}/${node.id}`, position: {x: center.x - 100, y: center.y - 50}};
    });
    const edges = tree.edges.map(edge => {
      const source = tree.nodes.find(node => node.id === edge.source)!, target = tree.nodes.find(node => node.id === edge.target)!;
      const start = {x: source.position.x + 200, y: source.position.y + 50};
      const end = {x: target.position.x, y: target.position.y + 50};
      const middle = (start.x + end.x) / 2;
      const route = (edge.route ?? [start, {x: middle, y: start.y}, {x: middle, y: end.y}, end]).map(transform);
      const from = nodes.find(node => node.id === `${container.id}/${edge.source}`)!.position;
      const to = nodes.find(node => node.id === `${container.id}/${edge.target}`)!.position;
      route[0] = side === 0 ? {x: from.x + 200, y: from.y + 50} : side === 2 ? {x: from.x, y: from.y + 50} : {x: from.x + 100, y: from.y + (side === 1 ? 100 : 0)};
      route[route.length - 1] = side === 0 ? {x: to.x, y: to.y + 50} : side === 2 ? {x: to.x + 200, y: to.y + 50} : {x: to.x + 100, y: to.y + (side === 1 ? 0 : 100)};
      return {...edge, source: `${container.id}/${edge.source}`, target: `${container.id}/${edge.target}`, route};
    });
    const horizontal = side % 2 === 1;
    const min = Math.min(...nodes.map(node => horizontal ? node.position.x : node.position.y));
    const max = Math.max(...nodes.map(node => horizontal ? node.position.x + 200 : node.position.y + 100));
    return {nodes, edges, side, min, span: max - min};
  });
  const sides = [0, 1, 2, 3].map(side => groups.filter(group => group.side === side));
  const length = (side: number) => sides[side].reduce((sum, group) => sum + group.span, 0) + Math.max(0, sides[side].length - 1) * 80;
  // The shaded core fits containers only; descendant breadth belongs outside it.
  const width = Math.max(640, Math.max(sides[1].length, sides[3].length) * 240 + 280);
  const height = Math.max(480, Math.max(sides[0].length, sides[2].length) * 140 + 240);
  const outerWidth = Math.max(width, length(1) + 480, length(3) + 480);
  const outerHeight = Math.max(height, length(0) + 480, length(2) + 480);
  const nodes: TreeCard[] = [], edges: TreeEdge[] = [];
  for (const [side, entries] of sides.entries()) {
    let cursor = -length(side) / 2;
    for (const [index, group] of entries.entries()) {
      const along = cursor - group.min;
      const dx = side === 0 ? outerWidth / 2 - 120 : side === 2 ? -outerWidth / 2 + 120 : along;
      const dy = side === 1 ? outerHeight / 2 - 70 : side === 3 ? -outerHeight / 2 + 70 : along;
      const root = group.nodes.find(node => node.ref.startsWith('container:'))!;
      const alongRoot = (index - (entries.length - 1) / 2) * (side % 2 ? 240 : 140);
      const center = {x: side === 0 ? width / 2 - 120 : side === 2 ? -width / 2 + 120 : alongRoot,
        y: side === 1 ? height / 2 - 70 : side === 3 ? -height / 2 + 70 : alongRoot};
      nodes.push(...group.nodes.map(node => ({...node, position: node.id === root.id
        ? {x: center.x - 100, y: center.y - 50}
        : {x: node.position.x + dx, y: node.position.y + dy}})));
      edges.push(...group.edges.map(edge => {
        let route = edge.route.map(point => ({x: point.x + dx, y: point.y + dy}));
        if (edge.source === root.id) {
          const start = side === 0 ? {x: center.x + 100, y: center.y}
            : side === 2 ? {x: center.x - 100, y: center.y}
            : {x: center.x, y: center.y + (side === 1 ? 50 : -50)};
          const oldStart = route[0];
          const bend = side % 2 ? {x: start.x, y: oldStart.y} : {x: oldStart.x, y: start.y};
          route = [start, bend, ...route];
        }
        return {...edge, route};
      }));
      cursor += group.span + 80;
    }
  }
  // Snap floating-point transforms to a shared grid so orthogonal joins remain exact.
  const snap = (point: Point) => ({x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10});
  nodes.forEach(node => { node.position = snap(node.position); });
  edges.forEach(edge => { edge.route = edge.route?.map(snap); });
  return {nodes, edges, boundary: {x: -width / 2, y: -height / 2, width, height}};
}
