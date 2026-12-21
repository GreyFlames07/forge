import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { ModelEvidence } from "./model-evidence";
import type { Snapshot, Item } from "./data";

it("filters findings and follows source references into the bounded preview", async () => {
  const snapshot = {
    findings: [
      { code: "missing_test", severity: "warning", ref: "container:api/step:read", message: "No test recorded", source: ".forge/containers.yaml" },
      { code: "review", severity: "info", ref: "container:worker", message: "Review worker", source: ".forge/containers.yaml" },
    ],
    locations: { "container:api": { file: ".forge/containers.yaml", line: 2 } },
    sources: { ".forge/containers.yaml": "containers:\n  - id: api" }, source_errors: {},
    source: { repository: "example", revision: "abcdef", tree_state: "clean" },
  } as unknown as Snapshot;
  const item = { id: "container:api", name: "API", kind: "Container", file: ".forge/containers.yaml", line: 2 } as unknown as Item;
  const user = userEvent.setup();
  render(<ModelEvidence snapshot={snapshot} item={item} relatedRefs={[item.id]} />);
  await user.click(screen.getByRole("button", { name: /2 model findings/ }));
  expect(screen.getByText("No test recorded")).toBeVisible();
  expect(screen.queryByText("Review worker")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "All (2)" }));
  expect(screen.getByText("Review worker")).toBeVisible();
  await user.click(screen.getByRole("button", { name: ".forge/containers.yaml:2" }));
  expect(screen.getByText(/- id: api/)).toBeVisible();
});

it("opens a code entry at its recorded source line without duplicating the toolbar", async () => {
  const snapshot = { findings: [], links: [], locations: {}, source: {}, sources: { "src/knowledge.py": "# annotation\ndef read_document():\n    pass" } } as unknown as Snapshot;
  const item = { id: "code:fetch", kind: "Code", name: "Fetch Note", record: { symbol: "read_document" }, file: "src/knowledge.py", line: 2 } as unknown as Item;
  render(<ModelEvidence snapshot={snapshot} item={item} relatedRefs={[item.id]} sourceOnly />);
  expect(screen.queryByText(/model findings/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Fetch Note · read_document" }));
  expect(screen.getByText("src/knowledge.py:2")).toBeVisible();
  expect(screen.getByText(/def read_document/)).toHaveClass("bg-primary/10");
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: filters findings and follows source
//   references into the bounded preview; opens a code entry at its recorded source line without
//   duplicating the toolbar.'
// id: suite_apps_dashboard_src_model_evidence_test_tsx
// name: model-evidence.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:inspect_dashboard_evidence
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
