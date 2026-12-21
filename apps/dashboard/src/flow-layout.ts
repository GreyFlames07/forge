import type { Edge } from "@xyflow/react";
import type { ContextNode } from "./c1-model";

export type RoutePoint = { x: number; y: number };
type Side = "left" | "right" | "top" | "bottom";
export type FlowPort = { id: string; type: "source" | "target"; side: Side; offset: number };

/** Reserve node ports and routing channels before drawing any flow handoffs. */
// @forge:code
// id: layout_container_flow
// name: Layout Container Flow
// description: Reserve ports and routing lanes, expand diagram bounds, and distinguish route crossings.
// component: component:dashboard_system_context
// symbol: layoutFlow
// verification:
//   required: []
// @forge:end
export function layoutFlow(nodes: ContextNode[], edges: Edge[], clearance = 1): void {
  const boundary = nodes.find((node) => node.type === "boundary");
  const records = nodes.filter((node) => node.type === "context");
  const owned = records.filter((node) => node.parentId);
  const external = records.filter((node) => !node.parentId);
  const cells = new Map(records.map((node) => {
    const index = node.parentId ? owned.indexOf(node) : external.indexOf(node);
    return [node.id, { col: node.parentId ? index % 2 : 2, row: node.parentId ? Math.floor(index / 2) : index }];
  }));
  const ports = new Map<string, FlowPort[]>(records.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    const a = cells.get(edge.source)!;
    const b = cells.get(edge.target)!;
    const skipsRows = a.col === b.col && Math.abs(a.row - b.row) > 1;
    const horizontal = a.col !== b.col;
    const side: Side = skipsRows ? "right" : horizontal ? (a.col < b.col ? "right" : "left") : (a.row < b.row ? "bottom" : "top");
    const opposite: Record<Side, Side> = { left: "right", right: "left", top: "bottom", bottom: "top" };
    edge.sourceHandle = edge.id + ":source";
    edge.targetHandle = edge.id + ":target";
    ports.get(edge.source)!.push({ id: edge.sourceHandle, type: "source", side, offset: 0 });
    ports.get(edge.target)!.push({ id: edge.targetHandle, type: "target", side: skipsRows ? "right" : opposite[side], offset: 0 });
  });
  const rowCount = Math.max(0, ...[...cells.values()].map((cell) => cell.row)) + 1;
  const rowEdges = Array.from({ length: rowCount }, (_, row) => edges.filter((edge) =>
    [edge.source, edge.target].some((id) => cells.get(id)!.row === row &&
      ports.get(id)!.some((port) => (port.id === edge.sourceHandle || port.id === edge.targetHandle) &&
        (port.side === "left" || port.side === "right")))));
  for (const [id, list] of ports) {
    for (const port of list) {
      const peers = port.side === "left" || port.side === "right" ? rowEdges[cells.get(id)!.row] : edges;
      const index = peers.findIndex((edge) => edge.sourceHandle === port.id || edge.targetHandle === port.id);
      port.offset = (index + 1) / (peers.length + 1);
    }
  }
  // Reserve lanes only in channels an edge actually traverses.
  const columnLanes: Edge[][] = [[], [], []];
  const rowLanes: Edge[][] = Array.from({ length: rowCount }, () => []);
  const topLanes: Edge[] = [];
  edges.forEach((edge) => {
    const a = cells.get(edge.source)!;
    const b = cells.get(edge.target)!;
    if (a.col === b.col) {
      if (Math.abs(a.row - b.row) > 1) columnLanes[a.col].push(edge);
      else rowLanes[Math.min(a.row, b.row)].push(edge);
    } else {
      for (let col = Math.min(a.col, b.col); col < Math.max(a.col, b.col); col++) columnLanes[col].push(edge);
      if (Math.abs(a.col - b.col) > 1) topLanes.push(edge);
    }
  });
  const hasVerticalPorts = [...ports.values()].flat().some((port) => port.side === "top" || port.side === "bottom");
  const nodeWidth = Math.max(240, hasVerticalPorts ? (edges.length + 1) * 32 : 240);
  const heights = rowEdges.map((list, row) => Math.max(88, (list.length + 1) * 32,
    ...records.filter((node) => cells.get(node.id)!.row === row).map((node) =>
      node.data.endings?.length ? 72 + node.data.endings.length * 28 : 88)));
  const columnGaps = columnLanes.map((list) => 80 + list.length * 32 * clearance);
  const rowGaps = rowLanes.map((list) => 64 + list.length * 32 * clearance);
  const top = 64 + topLanes.length * 32 * clearance;
  const xs = [40, 40 + nodeWidth + columnGaps[0], 40 + nodeWidth * 2 + columnGaps[0] + columnGaps[1]];
  const ys = [top];
  for (let row = 1; row < rowCount; row++) ys.push(ys[row - 1] + heights[row - 1] + rowGaps[row - 1]);
  records.forEach((node) => {
    const cell = cells.get(node.id)!;
    node.position = { x: xs[cell.col], y: ys[cell.row] };
    node.style = { width: nodeWidth, height: heights[cell.row] };
    node.data.ports = ports.get(node.id);
  });
  if (boundary) {
    const lastRow = Math.max(0, Math.ceil(owned.length / 2) - 1);
    boundary.position = { x: 0, y: 0 };
    boundary.style = {
      width: xs[1] + nodeWidth + 40,
      height: ys[lastRow] + heights[lastRow] + 40,
    };
  }
  const endpoint = (id: string, handle: string): RoutePoint => {
    const node = records.find((entry) => entry.id === id)!;
    const port = ports.get(id)!.find((entry) => entry.id === handle)!;
    return {
      x: node.position.x + (port.side === "left" ? 0 : port.side === "right" ? nodeWidth : port.offset * nodeWidth),
      y: node.position.y + (port.side === "top" ? 0 : port.side === "bottom" ? Number(node.style!.height) : port.offset * Number(node.style!.height)),
    };
  };
  edges.forEach((edge) => {
    const a = cells.get(edge.source)!;
    const b = cells.get(edge.target)!;
    const source = endpoint(edge.source, edge.sourceHandle!);
    const target = endpoint(edge.target, edge.targetHandle!);
    let route: RoutePoint[];
    const columnOffset = (col: number) => 40 + columnLanes[col].indexOf(edge) * 32 * clearance;
    if (a.col === b.col && Math.abs(a.row - b.row) > 1) {
      const x = source.x + columnOffset(a.col);
      route = [source, { x, y: source.y }, { x, y: target.y }, target];
    } else if (a.col === b.col) {
      const y = ys[Math.min(a.row, b.row)] + heights[Math.min(a.row, b.row)] + 32 + rowLanes[Math.min(a.row, b.row)].indexOf(edge) * 32 * clearance;
      route = [source, { x: source.x, y }, { x: target.x, y }, target];
    } else if (Math.abs(a.col - b.col) === 1) {
      const x = xs[Math.min(a.col, b.col)] + nodeWidth + columnOffset(Math.min(a.col, b.col));
      route = [source, { x, y: source.y }, { x, y: target.y }, target];
    } else {
      const left = a.col < b.col;
      const first = xs[0] + nodeWidth + columnOffset(0);
      const second = xs[1] + nodeWidth + columnOffset(1);
      const x1 = left ? first : second;
      const x2 = left ? second : first;
      const y = 32 + topLanes.indexOf(edge) * 32 * clearance;
      route = [source, { x: x1, y: source.y }, { x: x1, y }, { x: x2, y }, { x: x2, y: target.y }, target];
    }
    // Centre the badge by distance travelled along the complete routed arrow.
    const lengths = route.slice(1).map((point, i) =>
      Math.hypot(point.x - route[i].x, point.y - route[i].y));
    let remaining = lengths.reduce((sum, length) => sum + length, 0) / 2;
    let labelPoint = source;
    for (let i = 0; i < lengths.length; i++) {
      if (remaining <= lengths[i] && lengths[i] > 0) {
        const fraction = remaining / lengths[i];
        labelPoint = {
          x: route[i].x + (route[i + 1].x - route[i].x) * fraction,
          y: route[i].y + (route[i + 1].y - route[i].y) * fraction,
        };
        break;
      }
      remaining -= lengths[i];
    }
    edge.data = { ...edge.data, route, labelPoint };
  });
  // Try the true midpoint first, then the nearest clear position along the path.
  // Use the same fixed badge dimensions as the renderer, plus an 8px safety gap.
  const placed: { x: number; y: number; width: number }[] = [];
  for (const edge of edges) {
    const route = edge.data!.route as RoutePoint[];
    const lengths = route.slice(1).map((point, i) => Math.hypot(point.x - route[i].x, point.y - route[i].y));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const width = Math.max(54, String(edge.data?.transitionLabel ?? edge.label ?? "").length * 7 + 16);
    const pointAt = (distance: number): RoutePoint => {
      for (let i = 0; i < lengths.length; i++) {
        if (distance <= lengths[i] && lengths[i] > 0) {
          const t = distance / lengths[i];
          return { x: route[i].x + (route[i + 1].x - route[i].x) * t, y: route[i].y + (route[i + 1].y - route[i].y) * t };
        }
        distance -= lengths[i];
      }
      return route[route.length - 1];
    };
    const clear = (p: RoutePoint) => {
      const left = p.x - width / 2 - 8, right = p.x + width / 2 + 8;
      const top = p.y - 20, bottom = p.y + 20;
      return placed.every((other) => Math.abs(p.x - other.x) >= (width + other.width) / 2 + 8 || Math.abs(p.y - other.y) >= 32) &&
        records.every((node) => right <= node.position.x || left >= node.position.x + Number(node.style!.width) ||
          bottom <= node.position.y || top >= node.position.y + Number(node.style!.height)) &&
        edges.every((other) => other === edge || (other.data!.route as RoutePoint[]).slice(1).every((b, i) => {
          const a = (other.data!.route as RoutePoint[])[i];
          return a.y === b.y
            ? a.y <= top || a.y >= bottom || Math.max(a.x, b.x) <= left || Math.min(a.x, b.x) >= right
            : a.x <= left || a.x >= right || Math.max(a.y, b.y) <= top || Math.min(a.y, b.y) >= bottom;
        }));
    };
    let point: RoutePoint | undefined;
    for (let offset = 0; offset <= total / 2 && !point; offset += 4) {
      point = [total / 2 - offset, total / 2 + offset].map(pointAt).find(clear);
    }
    if (!point && clearance < 8) {
      layoutFlow(nodes, edges, clearance + 1);
      return;
    }
    point ??= edge.data!.labelPoint as RoutePoint;
    edge.data = { ...edge.data, labelPoint: point, labelWidth: width };
    placed.push({ ...point, width });
  }
  // Break a crossing route instead of drawing a false junction. No shared arrow segments.
  edges.forEach((edge, index) => {
    const route = edge.data!.route as RoutePoint[];
    let path = `M ${route[0].x},${route[0].y}`;
    route.slice(1).forEach((b, segmentIndex) => {
      const a = route[segmentIndex];
      const horizontal = a.y === b.y;
      const crossings: RoutePoint[] = [];
      for (const prior of edges.slice(0, index)) {
        const other = prior.data!.route as RoutePoint[];
        other.slice(1).forEach((d, i) => {
          const c = other[i];
          if (horizontal === (c.y === d.y)) return;
          const point = horizontal ? { x: c.x, y: a.y } : { x: a.x, y: c.y };
          const inside = (v: number, first: number, last: number) => v > Math.min(first, last) + 8 && v < Math.max(first, last) - 8;
          if (horizontal ? inside(point.x, a.x, b.x) && inside(point.y, c.y, d.y) : inside(point.y, a.y, b.y) && inside(point.x, c.x, d.x)) crossings.push(point);
        });
      }
      crossings.sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
      const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
      for (const point of crossings) path += ` L ${point.x - dx * 6},${point.y - dy * 6} M ${point.x + dx * 6},${point.y + dy * 6}`;
      path += ` L ${b.x},${b.y}`;
    });
    edge.data = { ...edge.data, path };
  });
}
