import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { DataPage } from "./data-page";
import { createDataGraph, formatDataType } from "./data-model";
import type { Snapshot } from "./data";
vi.mock("./c1-page", () => ({ FitContext: () => null, ViewControls: () => null }));
vi.mock("@xyflow/react", () => ({
  ReactFlowProvider: ({ children }: any) => children,
  ReactFlow: ({ nodes, nodeTypes, children }: any) => <div>{nodes.map((node: any) => { const Record = nodeTypes[node.type]; return <Record key={node.id} data={node.data} />; })}{children}</div>,
  Handle: () => null,
  Panel: ({ children }: any) => <div>{children}</div>,
  useUpdateNodeInternals: () => vi.fn(),
  Position: { Right: "right", Left: "left", Top: "top" },
}));
const snapshot: Snapshot = {
  schema_version: "1.1.0",
  model: {
    container: [{ id: "db", name: "Database" }],
    component: [{ id: "repo", name: "Repository", container: "container:db" }],
    entity: [
      { id: "note", name: "Note", owner: "component:repo", canonical_structure: "data_structure:note", description: "Project-owned note.", lifecycle: { states: ["active", "archived"], transitions: [{ from: "active", to: "archived", condition: "Owner archives it." }] } },
      { id: "unmapped", name: "Unmapped", owner: "container:db" },
    ],
    data_structure: [{ id: "note", name: "Note record", component: "component:repo", entity: "entity:note", kind: "record", definition: { fields: [{ name: "body", type: "string", required: true, constraints: ["Must not be blank."] }, { name: "tags", type: { array: "string" }, required: false }] } }],
    storage: [{ id: "notes", name: "Notes table", entity: "entity:note", structure: "data_structure:note", owner: "component:repo", store: "container:db", kind: "relational", location: { table: "notes" }, access_patterns: ["Read by project."] }],
  },
  links: [
    { from: "entity:note", to: "data_structure:note", relation: "canonical_structure" },
    { from: "data_structure:note", to: "entity:note", relation: "represents" },
    { from: "storage:notes", to: "entity:note", relation: "entity" },
    { from: "storage:notes", to: "data_structure:note", relation: "structure" },
    { from: "storage:notes", to: "container:db", relation: "store" },
  ],
  findings: [], locations: { "entity:note": { file: ".forge/entities.yaml", line: 1 } },
  sources: { ".forge/entities.yaml": "id: note" }, source_errors: {}, freshness: {}, source: {},
};
afterEach(() => vi.unstubAllGlobals());
const response = (data: unknown) => ({ ok: true, json: async () => data });

it("shows entities with canonical fields without turning storage links into relationships", () => {
  const graph = createDataGraph(snapshot, "entity:note");
  expect(graph.nodes).toHaveLength(2);
  expect(graph.edges).toHaveLength(0);
  expect(graph.nodes.find((node) => node.id === "entity:note")?.data.fields.map((field) => field.name)).toEqual(["body", "tags"]);
  expect(graph.nodes.find((node) => node.id === "entity:unmapped")?.data.structure).toBeUndefined();
});

it("projects only explicit cross-structure type references between entities", () => {
  const linked = structuredClone(snapshot);
  (linked.model.entity as Record<string, unknown>[])[1].canonical_structure = "data_structure:other";
  (linked.model.data_structure as Record<string, unknown>[]).push({ id: "other", name: "Other", definition: { fields: [] } });
  linked.links.push({ from: "data_structure:note", to: "data_structure:other", relation: "uses_type" });
  linked.links.push({ from: "data_structure:note", to: "data_structure:other", relation: "uses_type" });
  const graph = createDataGraph(linked, "");
  expect(graph.edges).toHaveLength(1);
  expect(graph.edges[0]).toMatchObject({ source: "entity:note", target: "entity:unmapped", label: "Type reference" });
  expect(graph.edges[0].markerEnd).toBeUndefined();
  expect(graph.edges[0].data?.multiplicity).toBeUndefined();
});

it("formats recursive field definitions including optional nested members", () => {
  expect(formatDataType({ map: { key: "string", value: { array: { ref: "data_structure:note" } } } }, createDataGraph(snapshot, "").records)).toBe("Map: string → List of Note record");
  expect(formatDataType({ object: [{ name: "state", type: { enum: ["active", "archived"] }, required: false }] }, [])).toBe("Object { state?: active | archived }");
});

it("preserves entity selection across diagram and sortable table views", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(snapshot)));
  const user = userEvent.setup();
  render(<DataPage theme="light" />);
  expect(await screen.findByRole("button", { name: "Lifecycle" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText("Owner archives it.")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Relationships" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Structure" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("button", { name: "Fields" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Structure" }));
  await user.click(screen.getByRole("button", { name: "Owner" }));
  await user.click(screen.getByRole("button", { name: "Lifecycle" }));
  expect(screen.getByText("Owner archives it.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Storage details" })).not.toBeInTheDocument();
  expect(screen.queryByText("Read by project.")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Storage" }));
  expect(screen.getByRole("link", { name: "Repository" })).toHaveAttribute("href", "?page=Components&record=component%3Arepo&container=container%3Adb");
  expect(screen.getByText("Must not be blank.")).toBeVisible();
  expect(screen.getByText("Read by project.")).toBeVisible();
  await user.click(screen.getByRole("tab", { name: "Table" }));
  expect(await screen.findByRole("table", { name: "Entities" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Unmapped" }));
  expect(screen.getByRole("heading", { name: "Unmapped" })).toBeVisible();
  await user.click(screen.getByRole("tab", { name: "Diagram" }));
  expect(await screen.findByRole("button", { name: "Inspect Unmapped" })).toHaveAttribute("aria-pressed", "true");
  await user.click(screen.getByRole("tab", { name: "Table" }));
  await user.click(await screen.findByRole("button", { name: "Name" }));
  expect(screen.getByRole("columnheader", { name: "Name" })).toHaveAttribute("aria-sort", "descending");
  await user.type(screen.getByRole("textbox", { name: "Search entities and structures" }), "note");
  expect(screen.queryByRole("button", { name: "Unmapped" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Note" })).toBeVisible();
});

it("keeps orphan structures accessible without creating entity cards for them", async () => {
  const orphaned = structuredClone(snapshot);
  (orphaned.model.data_structure as Record<string, unknown>[]).push({ id: "batch", name: "Batch", component: "component:repo", definition: { fields: [{ name: "notes", type: { array: "string" }, required: true }] } });
  expect(createDataGraph(orphaned, "").nodes.some((node) => node.id === "data_structure:batch")).toBe(false);
  window.history.replaceState({}, "", "/?dataScope=unassigned&data=data_structure:batch");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(orphaned)));
  render(<DataPage theme="light" />);
  expect(await screen.findByRole("button", { name: "Inspect Batch" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Batch" })).toBeVisible();
  await userEvent.click(screen.getByRole("tab", { name: "Table" }));
  expect(await screen.findByRole("table", { name: "Unassigned structures" })).toBeVisible();
});

it("handles empty snapshots, stale selections and failed refreshes", async () => {
  window.history.replaceState({}, "", "/?data=entity:deleted");
  const fetch = vi.fn().mockResolvedValueOnce(response(snapshot)).mockRejectedValueOnce(new Error("Disconnected")).mockResolvedValueOnce(response({ ...snapshot, model: {}, links: [] }));
  vi.stubGlobal("fetch", fetch);
  render(<DataPage theme="dark" />);
  expect(await screen.findByText(/This record is no longer available/)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Refresh model" }));
  expect(await screen.findByText(/Disconnected.*last loaded snapshot/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Inspect Note" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("No entities documented. Check Unassigned structures for standalone definitions.")).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: "Refresh model" })).toBeEnabled());
});

it("includes related structures and labels each declared field reference", () => {
  const linked = structuredClone(snapshot);
  (linked.model.data_structure as Record<string, unknown>[]).push({ id: "batch", name: "Batch", definition: { fields: [
    { name: "notes", type: { array: { ref: "data_structure:note" } }, required: true },
    { name: "primary", type: { ref: "data_structure:note" }, required: false },
  ] } });
  linked.links.push({ from: "data_structure:batch", to: "data_structure:note", relation: "uses_type" });
  const graph = createDataGraph(linked, "data_structure:batch");
  expect(graph.nodes.map((node) => node.id)).toContain("data_structure:batch");
  expect(graph.item?.id).toBe("data_structure:batch");
  expect(graph.edges.map((edge) => edge.label)).toEqual(["notes", "primary"]);
  expect(graph.edges.map((edge) => edge.data?.multiplicity)).toEqual(["0..*", "0..1"]);
  expect(new Set(graph.edges.map((edge) => edge.sourceHandle)).size).toBe(2);
  expect(createDataGraph(linked, "", "unassigned").nodes.map((node) => node.id)).toContain("entity:note");
});

it("shows disconnected unassigned structures in the complete diagram", () => {
  const full = structuredClone(snapshot);
  (full.model.data_structure as Record<string, unknown>[]).push({ id: "standalone", name: "Standalone", definition: { fields: [] } });
  expect(createDataGraph(full, "", "all").nodes.map((node) => node.id)).toContain("data_structure:standalone");
  expect(createDataGraph(full, "", "entities").visible.map((entry) => entry.id)).not.toContain("data_structure:standalone");
});

it("labels a required single reference as one without assigning reverse multiplicity", () => {
  const linked = structuredClone(snapshot);
  (linked.model.data_structure as Record<string, unknown>[]).push({ id: "wrapper", name: "Wrapper", definition: { fields: [{ name: "note", type: { ref: "data_structure:note" }, required: true }] } });
  linked.links.push({ from: "data_structure:wrapper", to: "data_structure:note", relation: "uses_type" });
  const edge = createDataGraph(linked, "", "all").edges[0];
  expect(edge.data).toEqual({ multiplicity: "1" });
  expect(edge.type).toBe("association");
  expect(edge.markerStart).toBeUndefined();
});

it("keeps structure, field status, storage summaries and related decisions accessible", async () => {
  const detailed = structuredClone(snapshot);
  (detailed.model.data_structure as Record<string, unknown>[])[0].description = "Stored note representation.";
  (detailed.model.storage as Record<string, unknown>[])[0].description = "Project-scoped persistence.";
  detailed.model.decision = [{ id: "local", from: "entity:note", to: "container:db", description: "Keep persistence local." }];
  detailed.links.push({ from: "entity:note", to: "entity:unmapped", relation: "references" });
  window.history.replaceState({}, "", "/?data=entity:note");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(detailed)));
  render(<DataPage theme="light" />);
  const structureToggle = await screen.findByRole("button", { name: "Structure" });
  expect(structureToggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("button", { name: "Storage" })).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(structureToggle);
  await userEvent.click(screen.getByRole("button", { name: "Storage" }));
  expect(screen.getByText("Stored note representation.")).toBeVisible();
  expect(screen.getByText("Required")).toBeVisible();
  expect(screen.getByText("Optional")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Notes table" })).toBeVisible();
  expect(screen.getByText("Project-scoped persistence.")).toBeVisible();
  const related = screen.getByRole("button", { name: "Related records (2)" });
  expect(related).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(related);
  expect(screen.getByRole("heading", { name: "Decisions" })).toBeVisible();
  expect(screen.getByText("Keep persistence local.")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Model links" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Unmapped" })).toBeVisible();
});

it("renders recursive references with distinct loops, multiplicities and fitting bounds", () => {
  const recursive = structuredClone(snapshot);
  (recursive.model.data_structure as any[])[0].definition.fields.push(
    { name: "parent", type: { ref: "data_structure:note" }, required: false },
    { name: "children", type: { array: { ref: "data_structure:note" } }, required: true },
  );
  recursive.links.push({ from: "data_structure:note", to: "data_structure:note", relation: "uses_type" });
  const graph = createDataGraph(recursive, "entity:note", "all");
  expect(graph.edges.map((edge) => edge.data?.multiplicity)).toEqual(["0..1", "0..*"]);
  expect(graph.edges.every((edge) => edge.source === edge.target)).toBe(true);
  expect(new Set(graph.edges.map((edge) => edge.data?.loopOffset)).size).toBe(2);
  const node = graph.nodes.find((node) => node.id === "entity:note")!;
  expect(new Set(node.data.ports?.map((port) => port.offset)).size).toBe(4);
  expect(graph.bounds.x + graph.bounds.width).toBeGreaterThan(node.position.x + 280 + 112);
});

it("switches the table scope to retain a selected standalone structure", async () => {
  const standalone = structuredClone(snapshot);
  (standalone.model.data_structure as any[]).push({ id: "detached", name: "Detached", definition: { fields: [] } });
  window.history.replaceState({}, "", "/?data=data_structure:detached");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(standalone)));
  render(<DataPage theme="light" />);
  expect(await screen.findByRole("heading", { name: "Detached" })).toBeVisible();
  await userEvent.click(screen.getByRole("tab", { name: "Table" }));
  expect(await screen.findByRole("table", { name: "Unassigned structures" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Detached" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("heading", { name: "Detached" })).toBeVisible();
});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: shows entities with canonical fields
//   without turning storage links into relationships; projects only explicit cross-structure type
//   references between entities; formats recursive field definitions including optional nested members;
//   preserves entity selection across diagram and sortable table views; keeps orphan structures
//   accessible without creating entity cards for them; handles empty snapshots, stale selections
//   and failed refreshes; includes related structures and labels each declared field reference;
//   shows disconnected unassigned structures in the complete diagram; labels a required single reference
//   as one without assigning reverse multiplicity; keeps structure, field status, storage summaries
//   and related decisions accessible; renders recursive references with distinct loops, multiplicities
//   and fitting bounds; switches the table scope to retain a selected standalone structure.'
// id: suite_apps_dashboard_src_data_page_test_tsx
// name: data-page.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:project_data_context
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:render_data_explorer
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end


it("packs larger models into a balanced grid without overlapping variable-height cards", () => {
  const packed = structuredClone(snapshot);
  packed.model.entity = Array.from({ length: 17 }, (_, index) => ({
    id: `entity_${index}`, name: `Entity ${index}`, canonical_structure: `data_structure:shape_${index}`,
  }));
  packed.model.data_structure = Array.from({ length: 17 }, (_, index) => ({
    id: `shape_${index}`, name: `Shape ${index}`,
    definition: { fields: Array.from({ length: index % 8 }, (_, field) => ({ name: `field_${field}`, type: "string", required: true })) },
  }));
  packed.links = [];
  const graph = createDataGraph(packed, "");
  expect(new Set(graph.nodes.map(node => node.position.x)).size).toBeGreaterThan(2);
  expect(graph.bounds.height / graph.bounds.width).toBeLessThan(1.6);
  for (const [index, node] of graph.nodes.entries()) {
    for (const other of graph.nodes.slice(index + 1)) {
      expect(node.position.x + 280 <= other.position.x ||
        other.position.x + 280 <= node.position.x ||
        node.position.y + Number(node.style!.height) <= other.position.y ||
        other.position.y + Number(other.style!.height) <= node.position.y).toBe(true);
    }
  }
  expect(createDataGraph(packed, "entity:entity_12").bounds).toEqual(graph.bounds);
});


it("renders entity-owned shapes and references without duplicate canonical nodes", () => {
  const linked = structuredClone(snapshot);
  const entities = linked.model.entity as Record<string, unknown>[];
  delete entities[0].canonical_structure;
  entities[0].shape = { fields: [{ name: "parent", type: { ref: "entity:unmapped" }, required: true }] };
  entities[1].shape = { fields: [{ name: "id", type: "string", required: true }] };
  linked.model.data_structure = [];
  linked.links = [{ from: "entity:note", to: "entity:unmapped", relation: "uses_type" }];
  const graph = createDataGraph(linked, "entity:note", "all");
  expect(graph.nodes).toHaveLength(2);
  expect(graph.nodes.find(node => node.id === "entity:note")?.data.fields[0].name).toBe("parent");
  expect(graph.edges[0]).toMatchObject({ source: "entity:note", target: "entity:unmapped" });
});

it("draws scalar identity references with the field name and optionality", () => {
  const linked = structuredClone(snapshot);
  const entities = linked.model.entity as Record<string, unknown>[];
  delete entities[0].canonical_structure;
  entities[0].shape = { fields: [{ name: "parent_id", type: "string", references: "entity:unmapped", required: false }] };
  entities[1].shape = { fields: [{ name: "id", type: "string", required: true }] };
  linked.model.data_structure = [];
  linked.links = [{ from: "entity:note", to: "entity:unmapped", relation: "uses_type" }];
  const graph = createDataGraph(linked, "entity:note", "all");
  expect(graph.edges).toHaveLength(1);
  expect(graph.edges[0]).toMatchObject({ source: "entity:note", target: "entity:unmapped", label: "parent_id", data: { multiplicity: "0..1" } });
  expect(graph.nodes[0].data.fields[0].type).toBe("string");
});

it("focuses business entities and combines field links without hiding technical records", () => {
  const model = structuredClone(snapshot);
  const entities = model.model.entity as Record<string, unknown>[];
  delete entities[0].canonical_structure;
  entities[0].shape = { fields: [
    { name: "owner", type: "string", required: true, references: "entity:unmapped" },
    { name: "reviewer", type: "string", required: false, references: "entity:unmapped" },
  ] };
  entities[1].shape = { fields: [] };
  entities.push({ id: "technical", name: "Technical", category: "technical", shape: { fields: [] } });
  model.links = [{ from: "entity:note", to: "entity:unmapped", relation: "uses_type" }];
  const focused = createDataGraph(model, "", "business");
  expect(focused.nodes.map(node => node.id)).not.toContain("entity:technical");
  expect(focused.nodes.every(node => node.data.compact)).toBe(true);
  expect(focused.edges).toHaveLength(1);
  expect(focused.edges[0].label).toBeUndefined();
  const selected = createDataGraph(model, "entity:note", "business");
  expect(selected.edges[0].label).toBe("owner, reviewer");
  expect(createDataGraph(model, "", "technical").nodes.map(node => node.id)).toContain("entity:technical");
  expect(focused.nodes[0].position.y).not.toEqual(focused.nodes[1].position.y);
});

it('distinguishes undocumented entity shapes from explicitly empty field declarations', () => {
  const data=structuredClone(snapshot);
  data.model.entity=[{id:'missing',name:'Undocumented shape'},{id:'empty',name:'Known empty shape',shape:{fields:[]}}];
  data.model.data_structure=[];
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response(data)));
  render(<DataPage theme="light"/>);
  return waitFor(()=>{
    expect(screen.getByRole('button',{name:'Inspect Undocumented shape'})).toHaveTextContent('Shape not documented');
    expect(screen.getByRole('button',{name:'Inspect Known empty shape'})).toHaveTextContent('0 fields declared');
  });
});
