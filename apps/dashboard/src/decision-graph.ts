import dagre from "@dagrejs/dagre";
import type { Item } from "./data";
import type { DecisionLink } from "./decision-model";

export interface Point { x: number; y: number }
export interface RecordPort { id: string; type: "source" | "target"; side: "left" | "right" | "top" | "bottom"; offset: number }
export interface InfluenceRecord { id: string; ref: string; item?: Item; label: string; kind: string; x: number; y: number; width: number; height: number; ports: RecordPort[] }

/** Preserve historical identity separately; current records have one node across all decisions. */
function recordKey(link: DecisionLink, side: "from" | "to") {
  return link.supersededBy.length ? `history:${link.item.id}:${link[side]}` : link[side];
}
// @forge:code
// id: layout_decision_influences
// name: Layout Decision Influences
// description: Deduplicate current endpoint records and route declared decision edges with labels,
//   parallel links and self loops.
// component: component:dashboard_decisions_view
// symbol: layoutDecisions
// verification:
//   required: []
// @forge:end
export function layoutDecisions(links: DecisionLink[]) {
  const records = new Map<string, InfluenceRecord>();
  for (const link of links) for (const side of ["from", "to"] as const) {
    const id = recordKey(link, side);
    const item = side === "from" ? link.source : link.target;
    if (!records.has(id)) records.set(id, { id, ref: link[side], item, label: item?.name ?? link[side], kind: item?.kind ?? (link.supersededBy.length ? "Historical reference" : "Unresolved reference"), x: 0, y: 0, width: 220, height: 100, ports: [] });
  }
  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: "LR", nodesep: 56, ranksep: 80, edgesep: 36, marginx: 32, marginy: 32 });
  for (const record of records.values()) {
    const degree = links.filter((link) => recordKey(link, "from") === record.id || recordKey(link, "to") === record.id).length;
    record.height = Math.max(100, degree * 28 + 24);
    graph.setNode(record.id, { width: record.width, height: record.height });
  }
  for (const link of links) graph.setEdge(recordKey(link, "from"), recordKey(link, "to"), { width: 180, height: 32, labelpos: "c" }, link.item.id);
  dagre.layout(graph);
  for (const record of records.values()) {
    const node = graph.node(record.id);
    record.x = node.x - record.width / 2;
    record.y = node.y - record.height / 2;
  }
  function port(record: InfluenceRecord, point: Point, id: string, type: "source" | "target") {
    const distances = [Math.abs(point.x - record.x), Math.abs(point.x - record.x - record.width), Math.abs(point.y - record.y), Math.abs(point.y - record.y - record.height)];
    const side = (["left", "right", "top", "bottom"] as const)[distances.indexOf(Math.min(...distances))];
    const offset = side === "left" || side === "right" ? (point.y - record.y) / record.height : (point.x - record.x) / record.width;
    record.ports.push({ id, type, side, offset });
  }
  const edges = links.map((link) => {
    const source = recordKey(link, "from"), target = recordKey(link, "to");
    const routed = graph.edge({ v: source, w: target, name: link.item.id });
    const points = routed.points as Point[];
    port(records.get(source)!, points[0], `${link.item.id}:out`, "source");
    port(records.get(target)!, points[points.length - 1], `${link.item.id}:in`, "target");
    return { id: link.item.id, source, target, sourceHandle: `${link.item.id}:out`, targetHandle: `${link.item.id}:in`, points, labelX: routed.x!, labelY: routed.y!, link };
  });
  return { records: [...records.values()], edges, bounds: { x: 0, y: 0, width: graph.graph().width ?? 1, height: graph.graph().height ?? 1 } };
}

/** Rounded orthogonal/polyline corners retain the layout engine's obstacle routing. */
export function influencePath(points: Point[]) {
  if (!points.length) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1], current = points[i], next = points[i + 1];
    const before = Math.hypot(current.x - previous.x, current.y - previous.y);
    const after = Math.hypot(next.x - current.x, next.y - current.y);
    const radius = Math.min(12, before / 2, after / 2);
    if (!radius) { path += ` L ${current.x} ${current.y}`; continue; }
    const start = { x: current.x + (previous.x - current.x) * radius / before, y: current.y + (previous.y - current.y) * radius / before };
    const end = { x: current.x + (next.x - current.x) * radius / after, y: current.y + (next.y - current.y) * radius / after };
    path += ` L ${start.x} ${start.y} Q ${current.x} ${current.y} ${end.x} ${end.y}`;
  }
  return path + ` L ${points[points.length - 1].x} ${points[points.length - 1].y}`;
}
