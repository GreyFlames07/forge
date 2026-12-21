import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cachedModel, rememberModel } from "./model-cache";
import { loadSnapshot } from "./snapshot-provider";
import { useDataViewTransition } from "./use-data-view-transition";
import { useHeaderTransition } from "./use-header-transition";
import { HeaderActions } from "./header-actions";
import { useIsMobile } from "./hooks/use-mobile";
import { pages } from "./pages";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("session cache and snapshot boundaries", () => {
  it("stores the current model and clears it on a new session", () => {
    const value = { schema_version: "1.1.0", model: {}, links: [], findings: [], locations: {}, source: {}, freshness: {}, sources:{}, source_errors:{} };
    rememberModel(value); expect(cachedModel()).toBe(value);
    window.dispatchEvent(new Event("forge-session")); expect(cachedModel()).toBeNull();
  });
  it("validates fetched snapshots and rejects failed responses and unsupported versions", async () => {
    const snapshot = { schema_version: "1.1.0", model: {}, links: [], findings: [], locations: {}, source: {}, freshness: {} };
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot });
    vi.stubGlobal("fetch", fetcher); expect(await loadSnapshot()).toEqual(snapshot);
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("forge-model.json"), expect.objectContaining({redirect: "error", cache: "no-store"}));
    fetcher.mockResolvedValue({ ok: false }); await expect(loadSnapshot()).rejects.toThrow("Model unavailable");
    fetcher.mockResolvedValue({ ok: true, json: async () => ({ schema_version: "999", model: {} }) });
    await expect(loadSnapshot()).rejects.toThrow();
  });
});
describe("navigation transition interruption", () => {
  it("commits requested views and cancels obsolete data and header timers", () => {
    vi.useFakeTimers();
    const data = renderHook(({ view }) => useDataViewTransition(view), { initialProps: { view: "table" } });
    data.rerender({view: "graph"}); expect(data.result.current.phase).toBe("out");
    data.rerender({view: "table"}); act(() => vi.runAllTimers()); expect(data.result.current.view).toBe("table");
    const header = renderHook(({ page }) => useHeaderTransition(page), { initialProps: { page: "Containers" } });
    header.rerender({page: "Data"}); expect(header.result.current.exiting).toBe(true);
    header.rerender({page: "Requirements"}); act(() => vi.runAllTimers()); expect(header.result.current.page).toBe("Requirements");
  });
  it("hosts header content without manufacturing controls for an unknown page", () => {
    const host = vi.fn(); const { rerender } = render(<HeaderActions requestedPage="Data" onHost={host}><button>Inspect</button></HeaderActions>);
    expect(screen.getByText("Inspect")).toBeVisible(); expect(host).toHaveBeenCalled();
    rerender(<HeaderActions requestedPage="Unknown" onHost={host}/>); expect(screen.queryByText("Inspect")).not.toBeInTheDocument();
  });
  it("reads the viewport media state without adding factory navigation", () => {
    const { result } = renderHook(() => useIsMobile()); expect(result.current).toBe(false);
    expect(JSON.stringify(pages)).not.toMatch(/Test results|Deployments|Work queue/);
  });
});
// @forge:test_case
// id: coverage_apps_dashboard_src_session_controls_test
// name: session-controls.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:declare_dashboard_navigation
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:cache_dashboard_snapshot
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:load_verified_snapshot
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:transition_data_views
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:transition_header_controls
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:animate_header_actions
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:detect_mobile_viewport
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:dashboard_test_environment
//   types:
//   - unit.happy
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
