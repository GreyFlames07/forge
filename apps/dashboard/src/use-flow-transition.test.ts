import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Edge } from "@xyflow/react";
import { useFlowTransition } from "./use-flow-transition";

afterEach(() => vi.useRealTimers());
it("clears old arrows before expansion and reveals only the latest flow after rapid switching", () => {
  vi.useFakeTimers();
  const a: Edge[] = [{ id: "a", source: "1", target: "2" }];
  const b: Edge[] = [{ id: "b", source: "2", target: "3" }];
  const { result, rerender } = renderHook(({ edges }) => useFlowTransition(edges, edges[0]?.id ?? ""), { initialProps: { edges: a } });
  act(() => vi.advanceTimersByTime(560));
  expect(result.current[0].style?.opacity).toBe(1);
  rerender({ edges: b });
  expect(result.current[0].id).toBe("a");
  expect(result.current[0].style?.opacity).toBe(0);
  act(() => vi.advanceTimersByTime(120));
  expect(result.current[0].id).toBe("b");
  expect(result.current[0].style?.opacity).toBe(0);
  rerender({ edges: [] });
  act(() => vi.advanceTimersByTime(560));
  expect(result.current).toEqual([]);
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: clears old arrows before expansion
//   and reveals only the latest flow after rapid switching.'
// id: suite_apps_dashboard_src_use_flow_transition_test_ts
// name: use-flow-transition.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:transition_flow_connections
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
