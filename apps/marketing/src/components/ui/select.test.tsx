import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { Select } from "./select";

function Example() {
  const [value, setValue] = useState("");
  return (
    <>
      <Select
        label="Access"
        value={value}
        onValueChange={setValue}
        options={[
          { value: "", label: "Organisation" },
          { value: "project", label: "Example Project" },
        ]}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}
it("selects a project and restores the empty organisation value", async () => {
  render(<Example />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Access" }));
  await user.click(screen.getByRole("option", { name: "Example Project" }));
  expect(screen.getByTestId("value")).toHaveTextContent("project");
  await user.click(screen.getByRole("combobox", { name: "Access" }));
  await user.click(screen.getByRole("option", { name: "Organisation" }));
  expect(screen.getByTestId("value")).toBeEmptyDOMElement();
});
it("opens by keyboard and dismisses with Escape without changing selection", async () => {
  render(<Example />);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("listbox")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Access" })).toHaveFocus();
  expect(screen.getByTestId("value")).toBeEmptyDOMElement();
});
it("disables the control while loading", () => {
  render(
    <Select
      label="Workspace"
      value=""
      disabled
      onValueChange={() => {}}
      options={[]}
      placeholder="Loading workspaces…"
    />,
  );
  expect(screen.getByRole("combobox", { name: "Workspace" })).toBeDisabled();
  expect(screen.getByText("Loading workspaces…")).toBeVisible();
});
// @forge:test_case
// component: component:commercial_site
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: selects a project and restores
//   the empty organisation value; opens by keyboard and dismisses with Escape without changing selection;
//   disables the control while loading.'
// id: suite_apps_marketing_src_components_ui_select_test_tsx
// name: select.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:commercial_ui_primitives_select
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
