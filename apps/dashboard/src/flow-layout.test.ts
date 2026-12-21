import { describe, expect, it } from "vitest";
import type { Edge } from "@xyflow/react";
import type { ContextNode } from "./c1-model";
import { layoutFlow, type RoutePoint } from "./flow-layout";

function fixture(pairs: [number, number][]) {
  const nodes = Array.from({ length: 8 }, (_, i) => ({
    id: String(i), type: "context", position: { x: 0, y: 0 },
    parentId: i < 6 ? "boundary" : undefined,
    data: { item: { id: String(i), name: String(i), kind: "Container", description: "", file: "", source: "", links: [], freshness: "", record: {} }, active: false, inspect: () => {} },
  })) as ContextNode[];
  nodes.unshift({ id: "boundary", type: "boundary", position: { x: 0, y: 0 }, data: nodes[0].data });
  const edges: Edge[] = pairs.map(([a, b], i) => ({ id: String(i), source: String(a), target: String(b), data: { stepNumbers: [i + 1] } }));
  layoutFlow(nodes, edges);
  return { nodes, edges };
}
describe("flow routing", () => {
  it("centres badges halfway along both straight and multi-turn arrows", () => {
    const edges = [[0, 1], [0, 6], [6, 0], [0, 4], [3, 7]].flatMap(([a, b]) => fixture([[a, b]]).edges);
    for (const edge of edges) {
      const route = edge.data!.route as RoutePoint[];
      const label = edge.data!.labelPoint as RoutePoint;
      const lengths = route.slice(1).map((point, i) => Math.hypot(point.x - route[i].x, point.y - route[i].y));
      const half = lengths.reduce((sum, length) => sum + length, 0) / 2;
      let travelled = 0;
      const centred = lengths.some((length, i) => {
        const toLabel = Math.hypot(label.x - route[i].x, label.y - route[i].y);
        const fromLabel = Math.hypot(label.x - route[i + 1].x, label.y - route[i + 1].y);
        const matches = Math.abs(toLabel + fromLabel - length) < 0.001 &&
          Math.abs(travelled + toLabel - half) < 0.001;
        travelled += length;
        return matches;
      });
      expect(centred).toBe(true);
    }
  });

  it("keeps centred badges clear of other badges, arrows and cards", () => {
    const { nodes, edges } = fixture([[0, 1], [1, 2], [2, 1], [1, 0], [1, 6], [6, 1]]);
    for (const edge of edges) {
      const p = edge.data!.labelPoint as RoutePoint;
      const halfWidth = Number(edge.data!.labelWidth) / 2;
      for (const other of edges.filter((entry) => entry !== edge)) {
        const q = other.data!.labelPoint as RoutePoint;
        expect(Math.abs(p.x - q.x) >= halfWidth + Number(other.data!.labelWidth) / 2 + 8 ||
          Math.abs(p.y - q.y) >= 32).toBe(true);
        const route = other.data!.route as RoutePoint[];
        route.slice(1).forEach((b, i) => {
          const a = route[i];
          const touches = a.y === b.y
            ? a.y > p.y - 20 && a.y < p.y + 20 && Math.max(a.x, b.x) > p.x - halfWidth - 8 && Math.min(a.x, b.x) < p.x + halfWidth + 8
            : a.x > p.x - halfWidth - 8 && a.x < p.x + halfWidth + 8 && Math.max(a.y, b.y) > p.y - 20 && Math.min(a.y, b.y) < p.y + 20;
          expect(touches).toBe(false);
        });
      }
      for (const node of nodes.filter((entry) => entry.type === "context")) {
        expect(p.x + halfWidth + 8 <= node.position.x || p.x - halfWidth - 8 >= node.position.x + Number(node.style!.width) ||
          p.y + 20 <= node.position.y || p.y - 20 >= node.position.y + Number(node.style!.height)).toBe(true);
      }
    }
  });
  it("keeps unrelated rows and routing channels compact", () => {
    const sparse = fixture([[0, 1]]);
    const dense = fixture(Array.from({ length: 12 }, (_, i) => i % 2 ? [1, 0] : [0, 1]));
    const record = (graph: ReturnType<typeof fixture>, id: string) => graph.nodes.find((node) => node.id === id)!;
    expect(record(dense, "2").style?.height).toBe(88);
    expect(record(dense, "4").position.y - record(dense, "2").position.y).toBe(152);
    const externalGap = (graph: ReturnType<typeof fixture>) =>
      record(graph, "6").position.x - record(graph, "1").position.x - Number(record(graph, "1").style?.width);
    expect(externalGap(dense)).toBe(externalGap(sparse));
    expect(externalGap(dense)).toBe(80);
  });

  it("expands both axes and allocates distinct ports for dense repeated handoffs", () => {
    const sparse = fixture([[0, 1]]);
    const dense = fixture(Array.from({ length: 12 }, (_, i) => i % 2 ? [1, 0] : [0, 1]));
    expect(dense.nodes[2].position.x).toBeGreaterThan(sparse.nodes[2].position.x);
    expect(dense.nodes[3].position.y).toBeGreaterThan(sparse.nodes[3].position.y);
    expect(new Set(dense.edges.map((edge) => edge.sourceHandle)).size).toBe(12);
    expect(new Set(dense.edges.map((edge) => edge.data?.path)).size).toBe(12);
    for (const id of ["0", "1"]) {
      const endpoints = dense.edges.map((edge) => {
        const route = edge.data!.route as RoutePoint[];
        return edge.source === id ? route[0] : route[route.length - 1];
      }).sort((a, b) => a.y - b.y);
      expect(new Set(endpoints.map((point) => point.y)).size).toBe(12);
      endpoints.slice(1).forEach((point, i) => expect(point.y - endpoints[i].y).toBeGreaterThanOrEqual(31.99));
    }
  });
  it("routes across rows and columns without entering cards or sharing line segments", () => {
    const { nodes, edges } = fixture([[0, 1], [1, 0], [1, 0], [0, 4], [4, 0], [0, 6], [6, 0], [3, 7], [7, 3], [2, 5]]);
    const segments = edges.flatMap((edge) => {
      const route = edge.data!.route as RoutePoint[];
      return route.slice(1).map((b, i) => ({ a: route[i], b, edge: edge.id }));
    }).filter(({ a, b }) => a.x !== b.x || a.y !== b.y);
    for (const { a, b } of segments) {
      for (const node of nodes.filter((node) => node.type === "context")) {
        const { x, y } = node.position;
        const right = x + Number(node.style!.width), bottom = y + Number(node.style!.height);
        const enters = a.y === b.y
          ? a.y > y && a.y < bottom && Math.max(a.x, b.x) > x && Math.min(a.x, b.x) < right
          : a.x > x && a.x < right && Math.max(a.y, b.y) > y && Math.min(a.y, b.y) < bottom;
        expect(enters, `route enters card ${node.id}`).toBe(false);
      }
    }
    for (let i = 0; i < segments.length; i++) {
      for (const other of segments.slice(i + 1)) {
        const line = segments[i];
        if (line.edge === other.edge) continue;
        const horizontal = line.a.y === line.b.y && other.a.y === other.b.y && line.a.y === other.a.y;
        const vertical = line.a.x === line.b.x && other.a.x === other.b.x && line.a.x === other.a.x;
        const overlap = (a: number, b: number, c: number, d: number) => Math.min(Math.max(a, b), Math.max(c, d)) > Math.max(Math.min(a, b), Math.min(c, d));
        expect(horizontal && overlap(line.a.x, line.b.x, other.a.x, other.b.x) || vertical && overlap(line.a.y, line.b.y, other.a.y, other.b.y), JSON.stringify({line, other})).toBe(false);
      }
    }
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: centres badges halfway along both
//   straight and multi-turn arrows; keeps centred badges clear of other badges, arrows and cards;
//   keeps unrelated rows and routing channels compact; expands both axes and allocates distinct
//   ports for dense repeated handoffs; routes across rows and columns without entering cards or
//   sharing line segments.'
// id: suite_apps_dashboard_src_flow_layout_test_ts
// name: flow-layout.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:layout_container_flow
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
