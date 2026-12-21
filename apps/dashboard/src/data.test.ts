import { describe, expect, it } from "vitest";
import { projectRecords, type Snapshot } from "./data";

function snapshot(version: string): Snapshot {
  return {
    schema_version: version,
    model: { system: { id: "example", name: "Example", purpose: "Explain a system" } },
    findings: [], links: [], locations: {}, source: {}, freshness: {},
    sources: {}, source_errors: {},
  };
}

describe("model snapshot compatibility", () => {
  it.each(["1.0.0", "1.1.0"])("reads snapshot %s without changing records", (version) => {
    expect(projectRecords(snapshot(version))[0].id).toBe("system:example");
  });
  it("rejects an unknown snapshot version", () => {
    expect(() => projectRecords(snapshot("2.0.0"))).toThrow("Unsupported");
  });
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: rejects an unknown snapshot version.'
// id: suite_apps_dashboard_src_data_test_ts
// name: data.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:project_dashboard_records
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
