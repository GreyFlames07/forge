import { describe, expect, it } from "vitest";
import { highlightedScrollTop } from "./flow-step-scroll";

describe("handoff visibility", () => {
  it("reveals the destination when the source is already visible", () => {
    expect(highlightedScrollTop(0, 500, { top: 350, bottom: 430 }, { top: 450, bottom: 570 })).toBe(86);
  });
  it("reveals earlier destinations for backward handoffs", () => {
    expect(highlightedScrollTop(400, 500, { top: 600, bottom: 680 }, { top: 300, bottom: 380 })).toBe(284);
  });
  it("does not move an already visible pair", () => {
    expect(highlightedScrollTop(200, 500, { top: 250, bottom: 330 }, { top: 400, bottom: 480 })).toBe(200);
  });
  it("shows a single ending and keeps oversized handoffs anchored to their source", () => {
    expect(highlightedScrollTop(0, 500, { top: 600, bottom: 680 })).toBe(196);
    expect(highlightedScrollTop(0, 500, { top: 600, bottom: 680 }, { top: 1300, bottom: 1380 })).toBe(584);
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: reveals the destination when the
//   source is already visible; reveals earlier destinations for backward handoffs; does not move
//   an already visible pair; shows a single ending and keeps oversized handoffs anchored to their
//   source.'
// id: suite_apps_dashboard_src_flow_step_scroll_test_ts
// name: flow-step-scroll.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:scroll_flow_inspector
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
