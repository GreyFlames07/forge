import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FlowPicker } from "./flow-picker";

describe("Flow picker", () => {
  it("distinguishes an unselected flow from an empty model", () => {
    const { rerender } = render(<FlowPicker flows={[]} onChange={() => {}} />);
    const trigger = screen.getByRole("combobox", { name: "Container flow" });
    expect(trigger).toHaveTextContent("No flows documented");
    expect(trigger).toBeDisabled();
    rerender(<FlowPicker flows={[{ id: "flow:read", name: "Read" }]} onChange={() => {}} />);
    expect(trigger).toHaveTextContent("No flow selected");
    expect(trigger).toBeEnabled();
  });
  it("searches hundreds of flows, reports no results, and selects with the keyboard", async () => {
    const flows = Array.from({ length: 300 }, (_, i) => ({ id: `flow:${i}`, name: `Workflow ${String(i).padStart(3, "0")}` }));
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<FlowPicker flows={flows} value="flow:0" onChange={onChange} />);
    const trigger = screen.getByRole("combobox", { name: "Container flow" });
    await user.click(trigger);
    const search = screen.getByRole("combobox", { name: "Search flows" });
    expect(search).toHaveFocus();
    await user.type(search, "Workflow 299");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("flow:299");
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    await user.type(screen.getByRole("combobox", { name: "Search flows" }), "no such flow");
    expect(screen.getByText("No flows found.")).toBeVisible();
    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "No flow" }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: distinguishes an unselected flow
//   from an empty model; searches hundreds of flows, reports no results, and selects with the keyboard.'
// id: suite_apps_dashboard_src_flow_picker_test_tsx
// name: flow-picker.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:select_container_flow
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
