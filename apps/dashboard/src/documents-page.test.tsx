import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DocumentsPage } from "./documents-page";
const base = {schema_version:"1.1.0", model:{document:[{id:"guide", name:"Architecture guide", kind:"guide", relates_to:[], content:"# Read the model\n\n<script>alert(1)</script>\n\n![Tracking](https://example.invalid/track.png)"}]},links:[],findings:[],locations:{"document:guide":{file:".forge/knowledge/guide.md"}},sources:{},source_errors:{},freshness:{},source:{}};
describe("document reading and unsafe content", () => {
  it("reads authored content without executing HTML or fetching remote images", async () => {
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>base}));
    render(<DocumentsPage/>); fireEvent.click(await screen.findByRole("button",{name:/guide.md/}));
    expect(await screen.findByRole("heading",{name:"Read the model"})).toBeVisible();
    expect(document.querySelector("script")).toBeNull(); expect(document.querySelector('img[src^="https:"]')).toBeNull();
  });
  it("shows an explicit empty state instead of inventing a document", async () => {
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({...base,model:{document:[]}})}));
    render(<DocumentsPage/>); expect((await screen.findAllByText("No supporting documents documented."))[0]).toBeVisible();
  });
});
// @forge:test_case
// id: coverage_apps_dashboard_src_documents_page_test
// name: documents-page.test.tsx verification
// description: Exercise the actual implementation and assert its observable outputs, rejected inputs
//   or missing-state behaviour.
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:render_supporting_documents
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
