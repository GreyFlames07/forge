import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DecisionsPage } from "./decisions-page";
const snapshot = {schema_version:"1.1.0",model:{container:[{id:"api",name:"API"},{id:"db",name:"Database"}],decision:[{id:"durability",from:"container:api",to:"container:db",description:"Persist atomically."}]},links:[],findings:[],locations:{},sources:{},source_errors:{},freshness:{},source:{}};
describe("decision reading and unmatched filters", () => {
  it("shows authored reasoning and an explicit absence for unmatched decisions", async () => {
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>snapshot}));
    window.history.replaceState({}, "", "/?decisionView=matrix");
    render(<DecisionsPage theme="light"/>);
    expect(await screen.findByText("Persist atomically.")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Search decisions"),{target:{value:"not present"}});
    expect(screen.getByText("No decisions match these filters.")).toBeVisible();
  });
});


// @forge:test_case
// id: coverage_apps_dashboard_src_decisions_page_test
// name: decisions-page.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_decisions_explorer
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
