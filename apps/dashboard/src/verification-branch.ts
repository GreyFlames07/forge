import type { TraceGraph } from './verification-levels';
// @forge:code
// id: focus_verification_branch
// name: Focus Verification Branch
// component: component:dashboard_testing_view
// description: Retain the selected tree node and its outgoing descendants without pulling in unrelated
//   parents or siblings.
// symbol: verificationBranch
// verification:
//   required: []
// @forge:end
/** Return a selected node's outgoing branch, preserving graph order and shared descendants. */
export function verificationBranch(graph: TraceGraph, selection: string): TraceGraph {
  if (!graph.nodes.some(node => node.id === selection)) return graph;
  const visible = new Set([selection]);
  const pending = [selection];
  while (pending.length) {
    const current = pending.pop();
    for (const edge of graph.edges) {
      if (edge.source === current && !visible.has(edge.target)) {
        visible.add(edge.target);
        pending.push(edge.target);
      }
    }
  }
  return {
    nodes: graph.nodes.filter(node => visible.has(node.id)),
    edges: graph.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target)),
  };
}
// @forge:code
// id: expand_selected_component_code
// name: Expand Selected Component Code
// component: component:dashboard_testing_view
// description: Keep the implementation overview compact by revealing code and mapped tests only
//   for the selected component or the component owning an inspected descendant.
// symbol: componentTreeView
// verification:
//   required: []
// @forge:end
/** Show containers and components, expanding only the selected component's implementation. */
export function componentTreeView(graph: TraceGraph, selection: string): TraceGraph {
  const components = new Set<string>();
  const seen = new Set<string>();
  const pending = [selection];
  while (pending.length) {
    const id = pending.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = graph.nodes.find(node => node.id === id);
    if (node?.ref.startsWith('component:')) components.add(id);
    else graph.edges.filter(edge => edge.target === id).forEach(edge => pending.push(edge.source));
  }
  const visible = new Set(graph.nodes.filter(node => /^(container|component):/.test(node.ref)).map(node => node.id));
  for (const component of components) verificationBranch(graph, component).nodes.forEach(node => visible.add(node.id));
  return {nodes: graph.nodes.filter(node => visible.has(node.id)), edges: graph.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target))};
}
