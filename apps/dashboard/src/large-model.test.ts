import { expect, it } from "vitest";
import { createContainerGraph } from "./c1-model";
import type { Snapshot } from "./data";
import type { RoutePoint } from "./flow-layout";

it("keeps 30 records visible while routing one branched flow out of 300", () => {
  const snapshot = {
    schema_version: "1.0.0", model: {
      system: { id: "large", name: "Large model", external_systems: Array.from({ length: 6 }, (_, i) => ({ id: `external${i}`, name: `External ${i}` })) },
      container: Array.from({ length: 24 }, (_, i) => ({ id: `service${i}`, name: `Service ${i}`, system: "system:large", kind: "application" })),
      flow: Array.from({ length: 300 }, (_, i) => ({ id: `flow${i}`, name: `Flow ${i}`, level: "container", scope: "system:large", steps: [
        { id: "start", performs: "container:service0", next: [{ step: "check" }] },
        { id: "check", performs: "container:service3", next: [{ step: "store", condition: "Allowed" }, { step: "reject", condition: "else" }] },
        { id: "store", performs: "container:service8", next: [{ step: "send" }] },
        { id: "send", performs: `external_system:external${i % 6}`, next: [{ step: "finish" }] },
        { id: "finish", performs: "container:service0", next: [] },
        { id: "reject", performs: "container:service0", next: [] },
      ] })),
    }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, source: {}, freshness: {},
  } as Snapshot;
  const graph = createContainerGraph(snapshot, "flow:flow0");
  expect(graph.items).toHaveLength(30);
  expect(graph.edges).toHaveLength(5);
  expect(createContainerGraph(snapshot, "").edges).toHaveLength(0);
  const cards = graph.nodes.filter((node) => node.type === "context");
  for (const edge of graph.edges) {
    const points = edge.data!.route as RoutePoint[];
    expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      for (const card of cards) {
        const { x, y } = card.position;
        const right = x + Number(card.style!.width), bottom = y + Number(card.style!.height);
        const enters = a.y === b.y ? a.y > y && a.y < bottom && Math.max(a.x, b.x) > x && Math.min(a.x, b.x) < right
          : a.x > x && a.x < right && Math.max(a.y, b.y) > y && Math.min(a.y, b.y) < bottom;
        expect(enters, `${edge.id} intersects ${card.id}`).toBe(false);
      }
    }
  }
});

// @forge:test_case
// id: suite_apps_dashboard_src_large_model_test_ts
// name: large-model.test verification
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: keeps 30 records visible while
//   routing one branched flow out of 300.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end
