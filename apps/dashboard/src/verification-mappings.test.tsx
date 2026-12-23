import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { VerificationMappings } from "./verification-mappings";
import type { Snapshot } from "./data";

const snapshot: Snapshot = {
  schema_version: "1.1.0", model: {
    system: { id: "app", name: "App" },
    container: [{ id: "api", name: "API", system: "system:app" }],
    component: [{ id: "policy", name: "Policy", container: "container:api" }],
    specification: [{ id: "access", name: "Access", applies_to: ["component:policy"], requirements: [
      { id: "isolation", name: "Tenant isolation", statement: "Protect tenant records", acceptance_criteria: [
        { id: "deny", description: "Deny foreign records" }, { id: "allow", description: "Allow own records" },
      ] },
    ] }],
    test_case: [
      { id: "denial", name: "Reject foreign reads", component: "component:policy", file: "tests/access.py", covers: [{subject: "component:policy", types: ["unit.negative"], description: "Reject foreign IDs"}], environment: {mode: "isolated", profile: "isolated"}, execution: {target: "policy"}, verifies: [{ criterion: "criterion:deny", description: "Known foreign document ID" }] },
      { id: "owned", name: "Policy smoke", component: "component:policy", file: "tests/smoke.py", verifies: [] },
    ],
    code: [{ id: "test_dev", name: "Dev tests", component: "component:policy", extensions: { "org.forge.script": { operation: "test", target: "dev", effects: "Runs native development tests" } } }],
  }, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
};
beforeEach(() => window.history.replaceState({}, "", "/"));

it("keeps readable criterion mappings in view while a test opens in the inspector", async () => {
  const user = userEvent.setup(); render(<VerificationMappings snapshot={snapshot}/>);
  const matrix = screen.getByLabelText("Criterion to test mappings");
  expect(within(matrix).getByText("No test mapped")).toBeVisible();
  await user.click(within(matrix).getByRole("button", { name: "Reject foreign reads" }));
  expect(within(screen.getByRole("complementary", { name: "Verification details" })).getByRole("heading", { name: "Reject foreign reads" })).toBeVisible();
  expect(within(matrix).getByText("Allow own records")).toBeVisible();
  expect(screen.getByLabelText("Mapping summary")).toHaveTextContent("1 / 2 criteria have a test link");
});

it("separates implementation scope, mapped criteria and component ownership without inventing test levels", async () => {
  const user = userEvent.setup(); render(<VerificationMappings snapshot={snapshot}/>);
  await user.click(screen.getByRole("tab", { name: /Implementation/ }));
  await user.click(within(screen.getByLabelText("Verification scopes")).getByRole("button", { name: /Policy Component/ }));
  expect(screen.getByRole("heading", { name: "Component-owned tests without a scoped criterion mapping" })).toBeVisible();
  expect(screen.getByText(/Test types and environments below come from explicit declarations/)).toBeVisible();
  await user.type(screen.getByRole("textbox", { name: "Search mappings" }), "nothing matches");
  expect(screen.getByText("No scopes match these filters.")).toBeVisible();
  await user.click(screen.getByRole("tab", { name: /Component flows/ }));
  expect(screen.getByText("No scopes documented at this level.")).toBeVisible();
});

it("shows canonical CLI handoff information without providing execution controls", async () => {
  const user = userEvent.setup(); render(<VerificationMappings snapshot={snapshot}/>);
  await user.click(screen.getByText("Canonical CLI commands (1)"));
  expect(screen.getByText("forge test dev")).toBeVisible();
  expect(screen.getByText("Runs native development tests")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Run tests/ })).not.toBeInTheDocument();
});

it("filters explicit test types and displays the native target and environment", async () => {
  const user = userEvent.setup(); render(<VerificationMappings snapshot={snapshot}/>);
  await user.click(screen.getByRole("button", {name: "Unit 1"}));
  expect(screen.getByText("forge test policy")).toBeVisible();
  expect(screen.getByText(/unit.negative.*isolated/)).toBeVisible();
  await user.click(screen.getByRole("tab", {name: /Implementation/}));
  await user.click(within(screen.getByLabelText("Verification scopes")).getByRole("button", {name: /Policy Component/}));
  expect(screen.getByRole("heading", {name: "Declared verification coverage"})).toBeVisible();
  expect(screen.getByText(/unit.negative → Policy/)).toBeVisible();
});
// @forge:test_case
// id: verification_mapping_browser
// name: Verification mapping browser behavior
// description: Render an isolated synthetic model, trace a criterion to its test without losing
//   scope, inspect empty and filtered states, and show native command information without execution
//   controls.
// component: component:dashboard_testing_view
// locator: file
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_verification_mappings
//   types:
//   - unit.happy
//   - unit.negative
//   description: Exercise mapping selection and CLI information, missing mappings, empty levels
//     and unmatched searches with isolated React projections.
// @forge:end


// @forge:test_case
// id: coverage_apps_dashboard_src_verification_mappings_test
// name: verification-mappings.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_verification_mappings
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end

it('keeps test helpers visible without presenting obsolete unit requirements', async () => {
  const copy=structuredClone(snapshot);
  copy.model.code=[{id:'answers',name:'Moderated answers',component:'component:policy',file:'test/e2e/support/answers.ts',verification:{required:[{type:'unit.happy',environment:'isolated'},{type:'unit.negative',environment:'isolated'}]}}];
  const user=userEvent.setup();render(<VerificationMappings snapshot={copy}/>);
  await user.click(screen.getByRole('tab',{name:/Implementation/}));
  await user.click(within(screen.getByLabelText('Verification scopes')).getByRole('button',{name:/Moderated answers/}));
  expect(screen.getByText('Test support has no verification obligations of its own.')).toBeVisible();
  expect(screen.queryByLabelText('Declared verification requirements')).not.toBeInTheDocument();
});
