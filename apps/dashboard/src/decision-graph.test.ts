import { expect, it } from "vitest";
import { layoutDecisions, influencePath } from "./decision-graph";
import { decisionLinks } from "./decision-model";
import type { Snapshot } from "./data";
const snapshot: Snapshot = { schema_version: "1.1.0", model: {
  container: [{ id: "a" }, { id: "b" }, { id: "c" }],
  decision: [
    { id: "one", from: "container:a", to: "container:b" },
    { id: "two", from: "container:a", to: "container:b" },
    { id: "three", from: "container:b", to: "container:c" },
    { id: "cycle", from: "container:c", to: "container:a" },
    { id: "self", from: "container:b", to: "container:b" },
  ],
}, links: [], findings: [], locations: {}, freshness: {}, sources: {}, source_errors: {}, source: {} };
it("deduplicates shared records while retaining every decision and directed endpoint", () => {
  const graph = layoutDecisions(decisionLinks(snapshot));
  expect(graph.records.map((record) => record.id).sort()).toEqual(["container:a", "container:b", "container:c"]);
  expect(graph.edges).toHaveLength(5);
  expect(graph.edges[2]).toMatchObject({ source: "container:b", target: "container:c" });
  expect(new Set(graph.edges.map((edge) => influencePath(edge.points))).size).toBe(5);
});
it("routes cycles and self references with finite labels, unique ports and nonoverlapping cards", () => {
  const graph = layoutDecisions(decisionLinks(snapshot));
  for (const edge of graph.edges) {
    expect(Number.isFinite(edge.labelX) && Number.isFinite(edge.labelY)).toBe(true);
    expect(edge.points.length).toBeGreaterThan(1);
    expect(influencePath(edge.points)).not.toContain("NaN");
  }
  for (const record of graph.records) {
    expect(new Set(record.ports.map((port) => port.id)).size).toBe(record.ports.length);
    for (const other of graph.records.filter((entry) => entry !== record)) {
      expect(record.x + record.width <= other.x || other.x + other.width <= record.x || record.y + record.height <= other.y || other.y + other.height <= record.y).toBe(true);
    }
  }
});
it("does not merge historical endpoints into the live graph", () => {
  const historical = structuredClone(snapshot);
  (historical.model.decision as Record<string, unknown>[])[1].supersedes = ["decision:one"];
  const graph = layoutDecisions(decisionLinks(historical));
  expect(graph.records).toHaveLength(5);
  expect(graph.records.filter((record) => record.kind === "Historical reference")).toHaveLength(2);
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: deduplicates shared records while
//   retaining every decision and directed endpoint; routes cycles and self references with finite
//   labels, unique ports and nonoverlapping cards; does not merge historical endpoints into the
//   live graph.'
// id: suite_apps_dashboard_src_decision_graph_test_ts
// name: decision-graph.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:layout_decision_influences
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
