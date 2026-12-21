import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { useURLValue } from "./url-state";

it("restores deep links and browser history without discarding other selections", async () => {
  window.history.replaceState({}, "", "/?page=Containers&record=container%3Adb");
  const { result } = renderHook(() => useURLValue("flow", "", true));
  act(() => result.current[1]("flow:publish"));
  expect(new URLSearchParams(location.search).get("record")).toBe("container:db");
  act(() => result.current[1]("flow:read"));
  expect(result.current[0]).toBe("flow:read");
  act(() => window.history.back());
  await waitFor(() => expect(result.current[0]).toBe("flow:publish"));
  act(() => window.history.forward());
  await waitFor(() => expect(result.current[0]).toBe("flow:read"));
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: restores deep links and browser
//   history without discarding other selections.'
// id: suite_apps_dashboard_src_url_state_test_tsx
// name: url-state.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:persist_dashboard_navigation
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
