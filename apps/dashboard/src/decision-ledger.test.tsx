import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { DecisionsPage } from "./decisions-page";
import { DecisionLedger } from "./decision-ledger";
import { decisionLinks } from "./decision-model";

const snapshot = { schema_version: "1.1.0", model: {
  container: [{id: "api", name: "API", description: "Receive requests"}, {id: "db", name: "Database"}],
  decision: [{id: "durability", name: "Durable writes", from: "container:api", to: "container:db", description: "Persist writes atomically before acknowledging them."}],
}, findings: [], links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {} };
beforeEach(() => {
  window.history.replaceState({}, "", "/?page=Decisions");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: true, json: async () => snapshot}));
});

it("defaults to a complete decision chain with context inline and no inspector sidebar", async () => {
  const user = userEvent.setup(); render(<DecisionsPage theme="light"/>);
  const ledger = await screen.findByLabelText("Decision trace ledger");
  expect(screen.getByRole("tab", {name: "Ledger"})).toHaveAttribute("aria-selected", "true");
  expect(within(ledger).getByRole("button", {name: "Inspect API"})).toBeVisible();
  expect(within(ledger).getByRole("button", {name: "Inspect Database"})).toBeVisible();
  expect(screen.queryByRole("complementary", {name: "Decision details"})).not.toBeInTheDocument();
  expect(screen.queryByRole("region", {name: "Decision details"})).not.toBeInTheDocument();
  const toggle = within(ledger).getByRole("button", {expanded: false});
  await user.click(toggle);
  expect(screen.getByRole("region", {name: "Decision details"})).toHaveTextContent("Persist writes atomically");
  await user.type(screen.getByRole("textbox", {name: "Search decisions"}), "no such decision");
  expect(screen.getByRole("status")).toHaveTextContent("No decisions match these filters.");
});

it("opens endpoint context in the same ledger row and retains selection across the matrix", async () => {
  const user = userEvent.setup(); render(<DecisionsPage theme="light"/>);
  const ledger = await screen.findByLabelText("Decision trace ledger");
  await user.click(within(ledger).getByRole("button", {name: "Inspect API"}));
  const details = screen.getByRole("region", {name: "Decision details"});
  expect(within(details).getByRole("heading", {name: "API"})).toBeVisible();
  expect(within(details).getByText("Receive requests")).toBeVisible();
  await user.click(within(details).getByRole("button", {name: /Back to decision/}));
  await user.click(screen.getByRole("tab", {name: "Matrix"}));
  expect(await screen.findByRole("table", {name: "Decision influence matrix"})).toBeVisible();
  await user.click(screen.getByRole("tab", {name: "Ledger"}));
  expect(await screen.findByLabelText("Decision trace ledger")).toBeVisible();
  expect(within(screen.getByLabelText("Decision trace ledger")).getByRole("button", {expanded: false})).toHaveTextContent("Durable writes");
});

it("disables unresolved endpoints and renders an empty chain without inventing context", () => {
  const inspect = vi.fn();
  const links = decisionLinks({...snapshot,model:{decision:[{id:"missing",from:"container:absent",to:"container:removed",description:"Unresolved"}]}});
  const {rerender} = render(<DecisionLedger links={links} inspect={inspect} details={<p>Private context</p>}/>);
  expect(screen.getByRole("button",{name:"container:absent"})).toBeDisabled();
  expect(screen.getByRole("button",{name:"container:removed"})).toBeDisabled();
  expect(screen.queryByText("Private context")).not.toBeInTheDocument();
  rerender(<DecisionLedger links={[]} inspect={inspect} details={<p>Private context</p>}/>);
  expect(screen.queryByRole("article")).not.toBeInTheDocument(); expect(inspect).not.toHaveBeenCalled();
});

// @forge:test_case
// id: decision_ledger_reading
// name: Inline decision ledger reading
// description: Render isolated source records to trace motivation, reasoning and affected items, collapse inline context, inspect an endpoint, retain selection across views and report an unmatched search.
// component: component:dashboard_decisions_view
// locator: file
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_decisions_explorer
//   types: [unit.happy, unit.negative]
//   description: Read and navigate decision chains inline, retain view selection and expose absent search results without creating a separate inspector sidebar.
// - subject: code:render_decision_ledger
//   types: [unit.happy, unit.negative]
//   description: Expand actual chains, reject unresolved endpoint actions and render empty input without invented context.
// @forge:end
