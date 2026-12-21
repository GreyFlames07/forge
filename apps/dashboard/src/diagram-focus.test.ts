import { expect, it } from "vitest";
import { revealCard } from "./diagram-focus";

it("leaves the camera untouched for a fully visible card", () => {
  expect(revealCard({ x: 100, y: 100, width: 240, height: 88 }, { x: 10, y: 20, zoom: 1 }, 800, 600)).toBeNull();
});
it("pans the minimum distance to reveal an off-screen card without changing zoom", () => {
  const next = revealCard({ x: 900, y: 800, width: 240, height: 88 }, { x: 0, y: 0, zoom: 0.8 }, 800, 600)!;
  expect(next.x).toBeCloseTo(-136);
  expect(next.y).toBeCloseTo(-134.4);
  expect(next.zoom).toBe(0.8);
});
it("centres oversized cards instead of alternating between their edges", () => {
  const rect = { x: 0, y: 0, width: 1000, height: 800 };
  const next = revealCard(rect, { x: 0, y: 0, zoom: 1 }, 800, 600)!;
  expect(next).toEqual({ x: -100, y: -100, zoom: 1 });
  expect(revealCard(rect, next, 800, 600)).toBeNull();
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: leaves the camera untouched for
//   a fully visible card; pans the minimum distance to reveal an off-screen card without changing
//   zoom; centres oversized cards instead of alternating between their edges.'
// id: suite_apps_dashboard_src_diagram_focus_test_ts
// name: diagram-focus.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:reveal_diagram_card
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
