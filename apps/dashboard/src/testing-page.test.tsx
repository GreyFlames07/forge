import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { TestingPage } from "./testing-page";
import { testingModel } from "./testing-model";
import type { Snapshot } from "./data";

const snapshot: Snapshot = {
  schema_version: "1.1.0",
  model: {
    specification: [{ id: "access", name: "Access specification", content: "Access context", applies_to: ["system:example"], requirements: [
      { id: "isolation", name: "Tenant isolation", statement: "Protect tenant records.", acceptance_criteria: [
        { id: "deny", description: "Deny foreign records." }, { id: "allow", description: "Allow owned records." },
      ] },
      { id: "empty", name: "Undetailed obligation", statement: "Needs criteria.", acceptance_criteria: [] },
    ] }],
    test_case: [
      { id: "denial", name: "Reject foreign reads", file: "tests/access.py", verifies: [{ criterion: "criterion:deny", description: "Checks a known foreign ID." }] },
      { id: "orphan", name: "Unmapped test", file: "tests/other.py", verifies: [] },
      { id: "broken", name: "Broken mapping", file: "tests/broken.py", verifies: [{ criterion: "criterion:missing", description: "Missing target." }] },
    ],
  },
  findings: [{ code: "unresolved_reference", ref: "test_case:broken", severity: "error", message: "Unknown criterion.", source: "" }],
  links: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
};
beforeEach(() => window.history.replaceState({}, "", "/?validationView=requirements"));
const load = () => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot }));

it("derives criterion mappings without claiming test execution or full coverage", () => {
  const model = testingModel(snapshot);
  expect(model.gapsFor("requirement:isolation").map(item => item.id)).toEqual(["criterion:allow"]);
  expect(model.tests).toHaveLength(3);
});

it("opens criteria and traces a test using the shared inspector", async () => {
  load(); const user = userEvent.setup(); render(<TestingPage />);
  await user.click(await screen.findByRole("button", { name: /Tenant isolation Access specification/ }));
  await user.click(screen.getByText("Deny foreign records."));
  const detail = screen.getByRole("complementary", { name: "Verification details" });
  expect(within(detail).getByRole("heading", {name: "Deny foreign records."})).toBeVisible();
  await user.click(within(detail).getByRole("button", { name: "Reject foreign reads" }));
  expect(await screen.findByRole("heading", { name: "Reject foreign reads" })).toBeVisible();
  expect(screen.queryByText("No execution result linked to this test case.")).not.toBeInTheDocument();
});

it("shows unmapped tests and unresolved references without duplicating findings navigation", async () => {
  load(); const user = userEvent.setup(); render(<TestingPage />);
  await screen.findByRole("heading", { name: "Tenant isolation" });
  await user.click(screen.getByRole("combobox", { name: "Table view" }));
  await user.click(screen.getByRole("option", { name: "Test cases" }));
  await user.click(screen.getByRole("button", { name: /Broken mapping tests/ }));
  expect(screen.getAllByText("criterion:missing (unresolved)")[0]).toBeVisible();
  expect(screen.queryByRole("tab", { name: /Findings/ })).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Graph" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Model information" })).toBeVisible();
});

it("preserves the prior snapshot on refresh failure and supports retry", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => snapshot }).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true, json: async () => snapshot });
  vi.stubGlobal("fetch", (url: string) => url === "/api/forge/test" ? Promise.resolve({ok:false}) : fetcher());
  const user = userEvent.setup(); render(<TestingPage />);
  await screen.findByRole("heading", { name: "Tenant isolation" });
  await user.click(screen.getByRole("button", { name: "Refresh model" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Showing the last loaded snapshot.");
  expect(screen.getByRole("heading", { name: "Tenant isolation" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByRole("button", { name: "Refresh model" });
});

it("shows explicit empty and missing selection states", async () => {
  window.history.replaceState({}, "", "/?validationView=requirements&validation=requirement:removed");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...snapshot, model: {}, findings: [] }) }));
  render(<TestingPage />);
  expect(await screen.findByText("No requirements documented.")).toBeVisible();
  expect(screen.getByText("This record is not available in the current snapshot.")).toBeVisible();
});

// @forge:test_case
// id: suite_apps_dashboard_src_testing_page_test_tsx
// name: testing-page.test verification
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: derives criterion mappings without
//   claiming test execution or full coverage; opens criteria and traces a test with its authored
//   coverage description; shows unmapped tests and unresolved references without duplicating findings
//   navigation; preserves the prior snapshot on refresh failure and supports retry; shows explicit
//   empty and missing selection states.'
// component: component:dashboard_workbench
// verifies: []
// @forge:end

it("groups every table under one tab and remembers the selected table across graph navigation", async () => {
  load(); const user = userEvent.setup(); render(<TestingPage />);
  await screen.findByRole("heading", { name: "Tenant isolation" });
  expect(within(screen.getByRole("tablist", { name: "Validation view" })).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["Graph", "Table"]);
  const choose = async (name: string) => {
    await user.click(screen.getByRole("combobox", { name: "Table view" }));
    await user.click(screen.getByRole("option", { name }));
    expect(screen.getByRole("tab", { name: "Table" })).toHaveAttribute("aria-selected", "true");
  };
  await choose("Flows");
  await choose("Unit tests");
  await choose("Test cases");
  expect(screen.getByRole("columnheader", {name: "Criteria linked"})).toBeVisible();
  await user.click(screen.getByRole("tab", {name: "Graph"}));
  expect(screen.queryByRole("combobox", {name: "Table view"})).not.toBeInTheDocument();
  await user.click(screen.getByRole("tab", {name: "Table"}));
  expect(screen.getByRole("combobox", {name: "Table view"})).toHaveTextContent("Test cases");
  expect(screen.getByRole("columnheader", {name: "Criteria linked"})).toBeVisible();
  await choose("Requirements");
  expect(screen.getByRole("columnheader", {name: "Criteria mapped"})).toBeVisible();
});


it("separates test design from outcomes and links back to the selected definition", async () => {
  const evidence = structuredClone(snapshot);
  evidence.test_evidence = { rejected: 0, unavailable: false, records: [{
    test_case: "test_case:denial", native_id: "tests/access.py::test_denial", status: "failed",
    duration_ms: 12, completed_at: "2026-11-11T10:00:00Z", run_id: "run-1",
    environment: "local", revision: "abc", current: false, message: "Expected access denial",
  }] };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => evidence }));
  const user = userEvent.setup();
  const navigate = vi.fn();
  const { rerender } = render(<TestingPage onNavigate={navigate}/>);
  await screen.findByRole("heading", { name: "Tenant isolation" });
  expect(screen.queryByText(/Latest linked results/)).not.toBeInTheDocument();
  expect(screen.queryByText("Source changed")).not.toBeInTheDocument();
  rerender(<TestingPage resultsView onNavigate={navigate}/>);
  expect(await screen.findByRole("region", { name: "Test results" })).toBeVisible();
  expect(screen.queryByRole("combobox", { name: "Table view" })).not.toBeInTheDocument();
  expect(screen.getByText("Expected access denial")).toBeVisible();
  expect(screen.getByText("Historical result · source changed")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "View test design" }));
  expect(navigate).toHaveBeenCalledWith("Testing & validation");
  rerender(<TestingPage onNavigate={navigate}/>);
  expect(await screen.findByRole("heading", { name: "Reject foreign reads" })).toBeVisible();
  expect(screen.queryByText("Expected access denial")).not.toBeInTheDocument();
  expect(screen.queryByText(/Latest linked results/)).not.toBeInTheDocument();
});

it("shows a component's mapped and owned tests in its inspector", async () => {
  const componentModel = structuredClone(snapshot);
  componentModel.model.system = { id: "example", name: "Example" };
  componentModel.model.container = [{ id: "app", name: "App", system: "system:example" }];
  componentModel.model.component = [{ id: "policy", name: "Policy", container: "container:app" }];
  (componentModel.model.specification as any[])[0].applies_to = ["component:policy"];
  (componentModel.model.test_case as any[]).push({ id: "owned", name: "Owned policy test", component: "component:policy", verifies: [] });
  window.history.replaceState({}, "", "/?validationLevel=3&validation=component:policy");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ok: true, json: async () => componentModel}));
  render(<TestingPage/>);
  const details = await screen.findByRole("complementary", {name: "Verification details"});
  expect(within(details).getByRole("heading", {name: "Mapped tests (1)"})).toBeVisible();
  expect(within(details).getByRole("button", {name: "Reject foreign reads"})).toBeVisible();
  expect(within(details).getByRole("heading", {name: "Component-owned tests (1)"})).toBeVisible();
  expect(within(details).getByRole("button", {name: "Owned policy test"})).toBeVisible();
});
