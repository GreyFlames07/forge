import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MaintenanceSettings } from "./maintenance-panel";

import { useMaintenance } from './maintenance-state';
function MaintenancePanel() { const state=useMaintenance(); return <>{state.error && <p role="alert">{state.error}</p>}{state.data && <MaintenanceSettings data={state.data} busy={state.busy} toggle={state.toggle}/>}</>; }

afterEach(() => vi.unstubAllGlobals());

// @forge:test_case
// id: maintenance_mode_conflict_feedback
// name: Maintenance mode conflict feedback
// description: Return an explicit stale-configuration response to the UI and assert
//   that it retains the original mode and presents the conflict instead of claiming success.
// verifies:
// - criterion: criterion:maintenance_environment_mode
//   description: Conflicting mode changes are visible and never optimistically accepted.
// @forge:end
it("retains the selected mode when the API rejects a stale digest", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, options) =>
      options?.method === "POST"
        ? {
            ok: false,
            json: async () => ({
              error: "Maintenance configuration changed; refresh before saving",
            }),
          }
        : {
            ok: true,
            json: async () => ({
              digest: "old",
              settings: {
                enabled: true,
                verification: { dev: { environment: "dev", mode: "isolated" } },
              },
              runner: { state: "stopped" },
              incidents: [],
              events: [],
            }),
          },
    ),
  );
  render(<MaintenancePanel />);
  const toggle = await screen.findByRole("combobox", {
    name: "dev deployment",
  });
  const user = userEvent.setup();
  await user.click(toggle);
  await user.click(screen.getByRole("option", { name: "Shared environment" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "configuration changed",
    ),
  );
  expect(toggle).toHaveTextContent("Isolated candidate");
});
