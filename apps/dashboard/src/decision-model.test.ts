import { expect, it } from "vitest";
import { decisionLinks, filterDecisions } from "./decision-model";
import type { Snapshot } from "./data";
export const decisionSnapshot: Snapshot = {
  schema_version: "1.1.0", model: {
    container: [{ id: "api", name: "API" }, { id: "db", name: "Database" }],
    decision: [
      { id: "old", from: "container:api", to: "container:db", description: "Old storage choice." },
      { id: "new", from: "container:api", to: "container:db", description: "Keep durable records.", supersedes: ["decision:old"] },
      { id: "missing", from: "container:api", to: "entity:missing", description: "Unresolved choice." },
      { id: "self", from: "container:db", to: "container:db", description: "Storage constraint." },
    ],
  }, links: [], findings: [], locations: {}, sources: {}, source_errors: {}, freshness: {}, source: {},
};
it("projects only authored endpoints and marks replacement relationships", () => {
  const links = decisionLinks(decisionSnapshot);
  expect(links).toHaveLength(4);
  expect(links[1].source?.name).toBe("API");
  expect(links[1].target?.name).toBe("Database");
  expect(links[0].supersededBy.map((item) => item.id)).toEqual(["decision:new"]);
  expect(links[0].source).toBeUndefined();
});
it("keeps missing and self endpoints instead of dropping decisions", () => {
  const links = decisionLinks(decisionSnapshot);
  expect(links[2].to).toBe("entity:missing");
  expect(links[2].target).toBeUndefined();
  expect(links[3].source?.id).toBe(links[3].target?.id);
});
it("filters status independently of record names and reasoning search", () => {
  const links = decisionLinks(decisionSnapshot);
  expect(filterDecisions(links, "active", "durable").map((link) => link.item.id)).toEqual(["decision:new"]);
  expect(filterDecisions(links, "superseded", "")).toHaveLength(1);
  expect(filterDecisions(links, "all", "API")).toHaveLength(3);
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: projects only authored endpoints
//   and marks replacement relationships; keeps missing and self endpoints instead of dropping decisions;
//   filters status independently of record names and reasoning search.'
// id: suite_apps_dashboard_src_decision_model_test_ts
// name: decision-model.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:project_decision_influences
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
