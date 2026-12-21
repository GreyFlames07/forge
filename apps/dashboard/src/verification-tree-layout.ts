import type { TraceGraph, TraceNode, TraceEdge } from './verification-levels';

export interface TreeEdge extends TraceEdge { route?: {x: number; y: number}[] }

export interface TreeCard extends TraceNode { position: {x: number; y: number} }
// @forge:code
// id: layout_verification_tree
// name: Layout Verification Tree
// component: component:dashboard_testing_view
// description: Align peer containers in one system column and arrange component grids with contiguous
//   sibling subtrees and repeat shared records as presentation instances with canonical references,
//   keeping direct arrows out of unrelated branches.
// symbol: layoutVerificationTree
// verification:
//   required: []
// @forge:end
/** Lay out a forest with separate presentation instances for records with multiple parents. */
export function layoutVerificationTree(graph: TraceGraph): {nodes: TreeCard[]; edges: TreeEdge[]} {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const nodes: TreeCard[] = [], edges: TreeEdge[] = [];
  const counts = new Map<string, number>();
  let row = 0;
  function visit(id: string, x: number, ancestors: Set<string>): TreeCard {
    const record = byId.get(id)!;
    const count = counts.get(id) ?? 0;
    counts.set(id, count + 1);
    const card = {...record, id: count ? `${id}:appearance:${count}` : id, position: {x, y: 0}};
    nodes.push(card);
    const path = new Set([...ancestors, id]);
    const children = graph.edges.filter(edge => edge.source === id && byId.has(edge.target) && !path.has(edge.target));
    const startRow = row;
    const componentChildren = children.length > 0 && children.every(edge => byId.get(edge.target)?.ref.startsWith('component:'));
    const rowsPerColumn = componentChildren ? 3 : 6;
    const wrap = children.length > rowsPerColumn && (componentChildren || children.every(edge => byId.get(edge.target)?.ref.startsWith('code:')));
    const placed: TreeCard[] = [];
    let columnX = x + 300, endRow = row;
    for (let offset = 0; offset < children.length; offset += wrap ? rowsPerColumn : children.length) {
      const columnStart = nodes.length;
      if (wrap) row = startRow;
      for (const edge of children.slice(offset, offset + (wrap ? rowsPerColumn : children.length))) {
        const child = visit(edge.target, columnX, path);
        edges.push({...edge, source: card.id, target: child.id});
        placed.push(child);
      }
      endRow = Math.max(endRow, row);
      columnX = Math.max(columnX, ...nodes.slice(columnStart).map(node => node.position.x)) + 300;
    }
    row = endRow;
    card.position.y = placed.length ? (Math.min(...placed.map(child => child.position.y)) + Math.max(...placed.map(child => child.position.y))) / 2 : row++ * 148;
    if (wrap) {
      for (const child of placed.filter(child => child.position.x > x + 300)) {
        const edge = edges.find(edge => edge.source === card.id && edge.target === child.id)!;
        // Travel above earlier columns, then down the destination gutter, never through a card.
        const laneY = startRow * 148 - 24;
        edge.route = [
          {x: x + 200, y: card.position.y + 50}, {x: x + 240, y: card.position.y + 50},
          {x: x + 240, y: laneY}, {x: child.position.x - 40, y: laneY},
          {x: child.position.x - 40, y: child.position.y + 50}, {x: child.position.x, y: child.position.y + 50},
        ];
      }
    }
    return card;
  }
  const targets = new Set(graph.edges.filter(edge => byId.has(edge.source)).map(edge => edge.target));
  for (const root of graph.nodes.filter(node => !targets.has(node.id))) {
    visit(root.id, 0, new Set());
    row++;
  }
  // Malformed cyclic input stays inspectable without recursion loops or hidden records.
  for (const node of graph.nodes) if (!counts.has(node.id)) { visit(node.id, 0, new Set()); row++; }
  return {nodes, edges};
}
