import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { C1Page, FitContext } from "./c1-page";
import { createContextGraph, createContainerGraph, createComponentGraph } from "./c1-model";
import type { Snapshot } from "./data";

const viewport = vi.hoisted(() => ({ ready: false, size: 0, fitBounds: vi.fn().mockResolvedValue(true) }));

// Layout requires a real browser; keep record selection and fetch behavior under test here.
vi.mock("@xyflow/react", () => ({
  getViewportForBounds: () => ({ x: 0, y: 0, zoom: 0.7 }),
  ReactFlowProvider: ({ children }: any) => children,
  ReactFlow: ({ nodes, nodeTypes, children, edges, edgeTypes, onPaneClick, onEdgeClick, onNodeClick }: any) => (
    <div>
      <button onClick={onPaneClick}>Diagram background</button>
      <button onClick={() => onNodeClick?.({}, { type: "boundary" })}>System boundary</button>
      {edges.map((edge: any) => {
        const Edge = edgeTypes[edge.type];
        if (edge.type === "ordered") {
          for (const side of ["source", "target"]) {
            const owner = nodes.find((node: any) => node.id === edge[side]);
            expect(owner.data.ports.some((port: any) => port.id === edge[side + "Handle"])).toBe(true);
          }
        }
        return Edge ? <div key={edge.id}>
          <button onClick={() => onEdgeClick?.({}, edge)}>Arrow path</button>
          <Edge {...edge} />
        </div> : null;
      })}
      {nodes.map((node: any) => {
        const Record = nodeTypes[node.type];
        return <div key={node.id} data-testid={node.id} style={node.style}><Record data={node.data} /></div>;
      })}
      {children}
    </div>
  ),
  BaseEdge: () => null,
  EdgeLabelRenderer: ({ children }: any) => children,
  MarkerType: { ArrowClosed: "arrowclosed" },
  Handle: () => null,
  Background: () => null,
  Panel: ({ children }: any) => <div>{children}</div>,
  Position: { Left: "left", Right: "right" },
  useNodesInitialized: () => false,
  useUpdateNodeInternals: () => vi.fn(),
  useStore: () => viewport.size,
  useReactFlow: () => ({ zoomIn: vi.fn(), zoomOut: vi.fn(), fitView: vi.fn(), setViewport: viewport.fitBounds, viewportInitialized: viewport.ready }),
}));
const fixture: Snapshot = {
  schema_version: "1.0.0",
  model: {
    system: {
      id: "notes",
      name: "Forge Workspace",
      purpose: "Share Forge workspace.",
      boundary: "Owns notes, not identity.",
      actors: [
        {
          id: "member",
          name: "Member",
          kind: "person",
          role: "Read and write notes.",
        },
      ],
      external_systems: [
        {
          id: "identity",
          name: "Identity service",
          purpose: "Authenticate members.",
          interaction: "Validates tokens.",
          documentation_url: "https://example.com/identity",
        },
      ],
    },
  },
  findings: [],
  links: [],
  locations: { "system:notes": { file: ".forge/system.yaml", line: 2 } },
  source: { revision: "abc123", tree_state: "clean" },
  freshness: {},
  sources: { ".forge/system.yaml": "name: Forge Workspace" },
  source_errors: {},
};
afterEach(() => { window.history.replaceState({}, "", "/"); vi.unstubAllGlobals(); viewport.ready = false; viewport.size = 0; viewport.fitBounds.mockClear(); });
const response = (value: unknown) => ({ ok: true, json: async () => value });

describe("C1 model context", () => {
  it("keeps the centered viewport for oversized diagrams and refits changed geometry", async () => {
    viewport.ready = true;
    viewport.size = 800;
    const onReady = vi.fn();
    const { rerender } = render(<FitContext bounds={{ x: 0, y: 0, width: 2400, height: 1800 }} frameKey="same-graph" onReady={onReady} />);
    await waitFor(() => expect(viewport.fitBounds).toHaveBeenCalledTimes(1));
    expect(viewport.fitBounds.mock.calls[0][0]).toEqual({ x: 0, y: 0, zoom: 0.7 });
    rerender(<FitContext bounds={{ x: 20, y: 50, width: 2600, height: 1900 }} frameKey="same-graph" onReady={onReady} />);
    await waitFor(() => expect(viewport.fitBounds).toHaveBeenCalledTimes(2));
  });
  it("places the initial diagram without animating from the canvas origin", async () => {
    viewport.ready = true;
    viewport.size = 800;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(fixture)));
    render(<C1Page theme="light" />);
    await waitFor(() => expect(viewport.fitBounds).toHaveBeenCalled());
    expect(viewport.fitBounds.mock.calls[0][1]).toMatchObject({ duration: 0 });
    await userEvent.click(screen.getByRole("button", { name: "Refresh model" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Refresh model" })).toBeEnabled());
    await new Promise((resolve) => setTimeout(resolve, 180));
    expect(viewport.fitBounds).toHaveBeenCalledTimes(1);
  });
  it.each(["flow=flow%3Aremoved", "flow=flow%3Aread&step=99", "flow=flow%3Aread&handoff=missing"])("clears stale shared selections: %s", async (query) => {
    window.history.replaceState({}, "", `/?page=Containers&details=flow&${query}`);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ ...fixture, model: {
      ...fixture.model,
      container: [{ id: "app", name: "Application", system: "system:notes", kind: "application" }],
      flow: [{ id: "read", name: "Read", scope: "system:notes", level: "container", steps: [{ id: "start", performs: "container:app", next: [] }] }],
    } })));
    render(<C1Page theme="light" mode="containers" />);
    await screen.findByText(/no longer available/);
    expect(location.search).not.toContain("removed");
    expect(new URLSearchParams(location.search).has("step")).toBe(false);
    expect(new URLSearchParams(location.search).has("handoff")).toBe(false);
    expect(new URLSearchParams(location.search).get("page")).toBe("Containers");
    if (!query.includes("removed")) expect(new URLSearchParams(location.search).get("flow")).toBe("flow:read");
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/no longer available/)).not.toBeInTheDocument();
  });
  it("projects system, actors and external dependencies with directional context connectors", () => {
    const graph = createContextGraph(fixture);
    expect(graph.nodes.map((node) => node.id)).toEqual([
      "system:notes",
      "actor:member",
      "external_system:identity",
    ]);
    expect(graph.edges).toHaveLength(2);
    expect(graph.edges.every((edge) => edge.markerEnd && edge.animated)).toBe(
      true,
    );
    expect(graph.edges.map((edge) => edge.ariaLabel)).toEqual([
      "Actor context",
      "External dependency",
    ]);
  });
  it("aligns a single actor, system and dependency with rounded orthogonal connections", () => {
    const graph = createContextGraph(fixture);
    expect(new Set(graph.nodes.map((node) => node.position.y)).size).toBe(1);
    expect(graph.nodes.every((node) => node.style?.height === 88)).toBe(true);
    expect(graph.edges.every((edge) => edge.type === "smoothstep")).toBe(true);
  });
  it("keeps sparse context empty and rejects unsupported schemas", () => {
    expect(createContextGraph({ ...fixture, model: {} }).nodes).toEqual([]);
    expect(() =>
      createContextGraph({ ...fixture, schema_version: "99" }),
    ).toThrow("Unsupported");
  });
  it("loads real snapshot fields and inspects actors and dependencies", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(fixture)));
    const user = userEvent.setup();
    render(<C1Page theme="light" />);
    await screen.findByRole("button", { name: "Inspect Forge Workspace" });
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Inspect Member" }),
    ).not.toHaveTextContent("Read and write notes.");
    expect(
      screen.queryByText("Actor", { exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Owns notes, not identity.")).toBeVisible();
    expect(screen.getByRole("button", {name:"View source"})).toBeVisible();
    expect(
      screen.queryByText("Review", { exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Related records")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Inspect Member" }));
    expect(screen.getByText("person")).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Inspect Identity service" }),
    );
    expect(screen.getByText("Validates tokens.")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "https://example.com/identity" }),
    ).toHaveAttribute("href", "https://example.com/identity");
    expect(
      screen.queryByText("Boundary", { exact: true }),
    ).not.toBeInTheDocument();
  });
  it("opens containers only when the system is double-clicked or activated with Enter", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(fixture)));
    const open = vi.fn();
    const user = userEvent.setup();
    render(<C1Page theme="light" onOpenContainers={open} />);
    const system = await screen.findByRole("button", {
      name: "Inspect Forge Workspace",
    });
    await user.click(system);
    expect(open).not.toHaveBeenCalled();
    await user.dblClick(system);
    expect(open).toHaveBeenCalledTimes(1);
    await user.dblClick(screen.getByRole("button", { name: "Inspect Member" }));
    expect(open).toHaveBeenCalledTimes(1);
    system.focus();
    await user.keyboard("{Enter}");
    expect(open).toHaveBeenCalledTimes(2);
  });
  it("returns from the system boundary to Architecture on double-click or Enter only", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({
      ...fixture,
      model: { ...fixture.model, container: [{ id: "app", name: "Application", system: "system:notes", kind: "application" }] },
    })));
    const back = vi.fn();
    const user = userEvent.setup();
    render(<C1Page theme="light" mode="containers" onOpenArchitecture={back} />);
    const boundary = await screen.findByRole("button", { name: "System boundary: Forge Workspace" });
    await user.click(boundary);
    expect(back).not.toHaveBeenCalled();
    await user.dblClick(screen.getByRole("button", { name: "Inspect Application" }));
    expect(back).not.toHaveBeenCalled();
    await user.dblClick(boundary);
    expect(back).toHaveBeenCalledTimes(1);
    boundary.focus();
    await user.keyboard("{Enter}");
    expect(back).toHaveBeenCalledTimes(2);
  });
  it("shows container details and only explicit flow connections", async () => {
    const snapshot: Snapshot = {
      ...fixture,
      model: {
        ...fixture.model,
        container: [
          {
            id: "app",
            name: "Application",
            system: "system:notes",
            kind: "console_application",
            technology: "Python",
            responsibilities: ["Read authorized notes."],
            source_roots: ["src"],
          },
          {
            id: "db",
            name: "Database",
            system: "system:notes",
            kind: "database",
            technology: "JSON files",
            responsibilities: ["Persist notes."],
            source_roots: [],
          },
        ],
        flow: [
          {
            id: "read",
            name: "Read note",
            level: "container",
            scope: "system:notes",
            steps: [
              {
                id: "read",
                performs: "container:app",
                next: [{ step: "load" }],
              },
              { id: "load", performs: "container:db", next: [] },
            ],
          },
        ],
      },
    };
    expect(createContainerGraph(snapshot).edges).toHaveLength(1);
    expect(createContainerGraph(snapshot).edges[0].label).toBe("1 → 2");
    expect(
      createContainerGraph({
        ...snapshot,
        model: { ...snapshot.model, flow: [] },
      }).edges,
    ).toHaveLength(0);
    (snapshot.model.flow as Record<string, unknown>[]).push({
      id: "sign_in",
      name: "Sign in",
      level: "container",
      scope: "system:notes",
      description: "Verify identity before access.",
      trigger: { description: "Member signs in." },
      outcomes: ["Verified session."],
      steps: [
        {
          id: "start",
          name: "Start",
          description: "Request verification.",
          performs: "container:app",
          next: [{ step: "verify", condition: "Identity available" }],
        },
        {
          id: "verify",
          name: "Verify",
          description: "Check identity.",
          performs: "external_system:identity",
          next: [],
        },
      ],
    });
    expect(
      createContainerGraph(snapshot, "flow:sign_in").items.map(
        (item) => item.id,
      ),
    ).toEqual(["container:app", "container:db", "external_system:identity"]);
    const selectedGraph = createContainerGraph(snapshot, "flow:sign_in");
    expect(selectedGraph.edges[0].data?.transitionLabel).toBe("1 → 2");
    expect(selectedGraph.nodes.find((node) => node.id === "external_system:identity")?.data.endings)
      .toEqual([{ number: 2, name: "Verify" }]);
    expect(createContainerGraph(snapshot, "").nodes.every((node) => !node.data.endings?.length)).toBe(true);
    expect(selectedGraph.edges.map(({ source, target }) => [source, target]))
      .toEqual([["container:app", "external_system:identity"]]);
    expect(selectedGraph.nodes.map(({ id }) => id))
      .toEqual(createContainerGraph(snapshot).nodes.map(({ id }) => id));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(snapshot)));
    render(<C1Page theme="light" mode="containers" />);
    await screen.findByRole("button", { name: "Inspect Application" });
    expect(screen.getByRole("combobox", { name: "Container flow" })).toHaveTextContent("No flow");
    expect(screen.getByRole("button", { name: "Flow details" })).toBeDisabled();
    expect(createContainerGraph(snapshot, "").edges).toHaveLength(0);
    expect(createContainerGraph(snapshot, "").items).toHaveLength(3);
    expect(screen.getByText("Python")).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", { name: "Inspect Database" }),
    );
    expect(screen.getByText("JSON files")).toBeVisible();
    expect(screen.getByText("Persist notes.").tagName).toBe("LI");
    await userEvent.click(
      screen.getByRole("combobox", { name: "Container flow" }),
    );
    await userEvent.click(screen.getByRole("option", { name: "Sign in" }));
    expect(
      screen.getByRole("button", { name: "Inspect Database" }),
    ).toBeVisible();
    expect(screen.getByText("JSON files")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Inspect Identity service" }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Flow details" }));
    expect(screen.getByText("Verified session.")).toBeVisible();
    expect(screen.getByText("Check identity.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /^Inspect step 1:/ }));
    expect(screen.getByRole("list", { name: "Flow steps" }).children[0]).toHaveAttribute("aria-current", "step");
    expect(new URLSearchParams(location.search).get("step")).toBe("1");
    const toggle = screen.getByRole("button", { name: "Container details" });
    expect(toggle).toHaveClass("w-36");
    await userEvent.click(toggle);
    expect(screen.getByText("Python")).toBeVisible();
    expect(screen.queryByText("Verified session.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Flow details" })).toHaveClass("w-36");
    await userEvent.click(screen.getByRole("button", { name: "Flow details" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Inspect Application" }),
    );
    expect(screen.queryByText("Verified session.")).not.toBeInTheDocument();
    expect(screen.getByText("Python")).toBeVisible();
    expect(screen.getByTestId("container:db")).toHaveStyle({ opacity: "0.55" });
    expect(screen.getByTestId("container:app")).toHaveStyle({ opacity: "1" });
    for (const target of [
      screen.getByRole("button", { name: "Diagram background" }),
      screen.getByRole("button", { name: "System boundary" }),
      (await screen.findAllByRole("button", { name: "Arrow path" }))[0],
      screen.getAllByRole("button", { name: /^View flow:/ })[0],
    ]) {
      await waitFor(() => expect(target).not.toHaveStyle({ pointerEvents: "none" }));
      await userEvent.click(target);
      expect(screen.getByText("Verified session.")).toBeVisible();
      if (target.textContent === "Arrow path" || target.getAttribute("aria-label")?.startsWith("View flow:")) {
        expect(screen.getByRole("list", { name: "Flow steps" }).children[0]).toHaveAttribute("aria-current", "step");
        const steps = screen.getByRole("list", { name: "Flow steps" }).children;
        expect(steps[0]).toHaveAttribute("data-highlight", "source");
        expect(steps[1]).toHaveAttribute("data-highlight", "destination");
        expect(screen.getByText("Identity available → 2. Verify").closest("li")).toHaveAttribute("data-highlight", "branch");
      }
      await userEvent.click(screen.getByRole("button", { name: "Inspect Database" }));
      expect(screen.getByText("JSON files")).toBeVisible();
      expect(screen.queryByText("Verified session.")).not.toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole("button", { name: "View ending: 2. Verify" }));
    expect(screen.getByRole("list", { name: "Flow steps" }).children[1]).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("list", { name: "Flow steps" }).children[0]).not.toHaveAttribute("data-highlight");
    expect(screen.getByRole("list", { name: "Flow steps" }).children[1]).toHaveAttribute("data-highlight", "source");
    await userEvent.click(screen.getByRole("combobox", { name: "Container flow" }));
    await userEvent.click(screen.getByRole("option", { name: "No flow" }));
    expect(screen.getByRole("button", { name: "Flow details" })).toBeDisabled();
  });
  it("keeps repeated handoffs on distinct lanes and labels parallel branches", () => {
    const snapshot: Snapshot = {
      ...fixture,
      model: {
        ...fixture.model,
        container: ["a", "b", "c"].map((id) => ({
          id, name: id, system: "system:notes", kind: "application",
        })),
        flow: [{
          id: "ordered", name: "Ordered", level: "container", scope: "system:notes",
          steps: [
            { id: "start", performs: "container:a", parallel: { branches: ["left", "right"], join: "join" } },
            { id: "left", performs: "container:b", next: [{ step: "join" }] },
            { id: "right", performs: "container:c", next: [{ step: "join" }] },
            { id: "join", performs: "container:a", next: [{ step: "end" }] },
            { id: "end", performs: "container:b", next: [] },
          ],
        }],
      },
    };
    const graph = createContainerGraph(snapshot, "flow:ordered");
    const repeated = graph.edges.filter((edge) => edge.source === "container:a" && edge.target === "container:b");
    expect(repeated.map((edge) => edge.label)).toEqual(["1 → 2", "4 → 5"]);
    expect(repeated.map((edge) => edge.data?.stepNumbers)).toEqual([[1], [4]]);
    expect(repeated.map((edge) => edge.data?.lane)).toEqual([0, 1]);
    expect(new Set(repeated.map((edge) => edge.id)).size).toBe(2);
    expect(graph.edges.find((edge) => edge.target === "container:c")?.label).toBe("1 → 3");
    expect(repeated[0].data?.branchLabel).toBe("1a");
    expect(repeated[0].data?.transitionLabel).toBe("1a → 2");
    expect(graph.edges.find((edge) => edge.target === "container:c")?.data?.branchLabel).toBe("1b");
    expect(graph.edges.every((edge) => edge.style?.strokeDasharray === "5 7")).toBe(true);
    expect(graph.edges.find((edge) => edge.source === "container:c")?.label).toBe("3 → 4");
  });
  it("numbers steps and preserves fork and parallel destinations without routine next labels", async () => {
    const step = (id: string, name: string, extra = {}) => ({
      id, name, description: name + " work.", performs: "container:app", next: [], ...extra,
    });
    const snapshot: Snapshot = {
      ...fixture,
      model: {
        ...fixture.model,
        container: [{ id: "app", name: "Application", system: "system:notes", kind: "application" }],
        flow: [{
          id: "branches", name: "Review", level: "container", scope: "system:notes",
          steps: [
            step("start", "Start", { next: [{ step: "split" }] }),
            step("split", "Validate", { parallel: { branches: ["policy", "scope"], join: "finish" } }),
            step("policy", "Policy"),
            step("scope", "Scope"),
            step("finish", "Finish", { next: [{ step: "done", condition: "Approved" }, { step: "start", condition: "Otherwise" }] }),
            step("done", "Done"),
          ],
        }],
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(snapshot)));
    render(<C1Page theme="light" mode="containers" />);
    await screen.findByRole("button", { name: "Flow details" });
    await userEvent.click(screen.getByRole("combobox", { name: "Container flow" }));
    await userEvent.click(screen.getByRole("option", { name: "Review" }));
    await userEvent.click(screen.getByRole("button", { name: "Flow details" }));
    const list = screen.getByRole("list", { name: "Flow steps" });
    expect(list.tagName).toBe("OL");
    expect(list.children).toHaveLength(6);
    expect(screen.queryByText(/Next:/)).not.toBeInTheDocument();
    expect(screen.getByText("In parallel")).toBeVisible();
    expect(screen.getByText("2a")).toBeVisible();
    expect(screen.getByText("2b")).toBeVisible();
    expect(screen.getByText("5a")).toBeVisible();
    expect(screen.getByText("5b")).toBeVisible();
    expect(screen.getByText("3. Policy")).toBeVisible();
    expect(screen.getByText("4. Scope")).toBeVisible();
    expect(screen.getByText("Rejoin at 5. Finish")).toBeVisible();
    expect(screen.getByText("Approved → 6. Done")).toBeVisible();
    expect(screen.getByText("Otherwise → 1. Start")).toBeVisible();
  });
  it("keeps referenced external systems outside the owned container boundary", () => {
    const snapshot: Snapshot = {
      ...fixture,
      model: {
        ...fixture.model,
        container: [
          {
            id: "app",
            name: "Application",
            system: "system:notes",
            kind: "application",
            source_roots: [],
            responsibilities: [],
          },
        ],
        flow: [
          {
            id: "login",
            name: "Sign in",
            level: "container",
            scope: "system:notes",
            steps: [
              {
                id: "start",
                performs: "container:app",
                next: [{ step: "verify" }],
              },
              { id: "verify", performs: "external_system:identity", next: [] },
            ],
          },
        ],
      },
    };
    const graph = createContainerGraph(snapshot);
    expect(
      graph.nodes.find((node) => node.id === "container:app")?.parentId,
    ).toBe("boundary:system:notes");
    expect(
      graph.nodes.find((node) => node.id === "external_system:identity")
        ?.parentId,
    ).toBeUndefined();
    expect(graph.edges[0]).toMatchObject({
      source: "container:app",
      target: "external_system:identity",
    });
    const unrelated = createContainerGraph({
      ...snapshot,
      model: { ...snapshot.model, flow: [] },
    });
    expect(unrelated.items.map((item) => item.id)).toEqual(["container:app"]);
    expect(unrelated.edges).toHaveLength(0);
  });
  it("preserves the inspected container when the model refreshes", async () => {
    const snapshot = {
      ...fixture,
      model: { ...fixture.model, container: [
        { id: "app", name: "Application", system: "system:notes", kind: "application" },
        { id: "db", name: "Database", system: "system:notes", kind: "database" },
      ] },
    };
    const fetchMock = vi.fn().mockResolvedValue(response(snapshot));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<C1Page theme="light" mode="containers" />);
    await user.click(await screen.findByRole("button", { name: "Inspect Database" }));
    await user.click(screen.getByRole("button", { name: "Refresh model" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Refresh model" })).toBeEnabled());
    expect(screen.getByRole("button", { name: "Inspect Database" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Inspect Application" })).toHaveAttribute("aria-pressed", "false");
  });
  it("supports retry and preserves the previous snapshot on refresh failure", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(response(fixture))
      .mockRejectedValueOnce(new Error("Offline again"));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<C1Page theme="light" />);
    await screen.findByText("Offline");
    await user.click(screen.getByRole("button", { name: "Refresh model" }));
    await screen.findByRole("button", { name: "Inspect Forge Workspace" });
    await user.click(screen.getByRole("button", { name: "Refresh model" }));
    await screen.findByText(/Refresh failed. Showing the last loaded snapshot/);
    expect(
      screen.getByRole("button", { name: "Inspect Forge Workspace" }),
    ).toBeVisible();
  });
  it("shows missing system and malformed snapshot states", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response({ ...fixture, model: {} }))
        .mockResolvedValueOnce(response({ schema_version: "1.0.0" })),
    );
    const user = userEvent.setup();
    render(<C1Page theme="light" />);
    await screen.findByText(/No system is documented/);
    await user.click(screen.getByRole("button", { name: "Refresh model" }));
    await screen.findByText(/Invalid model snapshot/);
  });
});

describe("component explorer", () => {
  const snapshot: Snapshot = {
    ...fixture,
    model: {
      ...fixture.model,
      container: [
        { id: "app", name: "Application", system: "system:notes", kind: "application" },
        { id: "worker", name: "Worker", system: "system:notes", kind: "background_worker" },
      ],
      component: [
        { id: "api", name: "Notes API", container: "container:app", description: "Accept note requests.", responsibilities: ["Authorize requests."], interfaces: [{ name: "Read note", kind: "http", description: "Read a scoped note.", entrypoint: "GET /notes/:id", inputs: [], outputs: [] }] },
        { id: "repo", name: "Repository", container: "container:app", parent_component: "component:api", responsibilities: ["Load notes."] },
      ],
      flow: [
        { id: "read", name: "Read note", level: "component", scope: "container:app", steps: [
          { id: "request", name: "Request", performs: "component:api", next: [{ step: "load" }] },
          { id: "load", name: "Load", performs: "component:repo" },
        ] },
        { id: "internal", name: "Validate locally", level: "component", scope: "container:app", steps: [
          { id: "start", name: "Start", performs: "component:api", next: [{ step: "end" }] },
          { id: "end", name: "End", performs: "component:api" },
        ] },
        { id: "other", name: "Worker flow", level: "component", scope: "container:worker", steps: [] },
      ],
    },
  };

  it("scopes components and handoffs to the container without inventing internal arrows", () => {
    const overview = createComponentGraph(snapshot, "container:app");
    expect(overview.items.map((item) => item.id)).toEqual(["component:api", "component:repo"]);
    expect(overview.edges).toHaveLength(0);
    const flow = createComponentGraph(snapshot, "container:app", "flow:read");
    expect(flow.edges).toHaveLength(1);
    expect(flow.edges[0]).toMatchObject({ source: "component:api", target: "component:repo" });
    expect(createComponentGraph(snapshot, "container:app", "flow:internal").edges).toHaveLength(0);
    expect(createComponentGraph(snapshot, "container:worker", "flow:read").items).toHaveLength(0);
  });

  it("shows real component details, scoped searchable flows and an empty container", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(snapshot)));
    const back = vi.fn();
    const user = userEvent.setup();
    render(<C1Page theme="light" mode="components" onOpenContainers={back} />);
    await user.click(await screen.findByRole("button", { name: "Inspect Notes API" }));
    expect(screen.getByText("Authorize requests.")).toBeVisible();
    expect(screen.getByText(/GET \/notes\/:id/)).toBeVisible();
    await user.click(screen.getByRole("combobox", { name: "Component flow" }));
    expect(screen.queryByRole("option", { name: /Worker flow/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Read note" }));
    await user.click(screen.getByRole("button", { name: "Flow details" }));
    expect(screen.getByRole("button", { name: "Component details" })).toBeVisible();
    await user.dblClick(screen.getByRole("button", { name: "Container boundary: Application" }));
    expect(back).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("combobox", { name: "Container" }));
    await user.click(screen.getByRole("option", { name: "Worker 0 components" }));
    expect(await screen.findByText("No components documented for Worker.")).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Container" })).toBeVisible();
    expect(new URL(window.location.href).searchParams.has("flow")).toBe(false);
  });

  it("opens the selected container's components on double click", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(snapshot)));
    const open = vi.fn();
    render(<C1Page theme="light" mode="containers" onOpenComponents={open} />);
    await userEvent.dblClick(await screen.findByRole("button", { name: "Inspect Application" }));
    expect(open).toHaveBeenCalledWith("container:app");
    open.mockClear();
    await userEvent.click(screen.getByRole("button", {name:"Open components"}));
    expect(open).toHaveBeenCalledWith("container:app");
  });
  it("explains local execution and links to the exact expanded container step", async () => {
    const expanded = structuredClone(snapshot);
    const flows = expanded.model.flow as { id: string; [key: string]: unknown }[];
    flows.find((flow) => flow.id === "internal")!.expands = { flow: "flow:parent", step: "validate" };
    flows.push({ id: "parent", name: "Read a note", level: "container", scope: "system:notes", steps: [
      { id: "start", name: "Start", performs: "container:app", next: [{ step: "validate" }] },
      { id: "validate", name: "Validate request", performs: "container:app" },
    ] });
    window.history.replaceState({}, "", "/?flow=flow:internal&details=flow");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(expanded)));
    render(<C1Page theme="light" mode="components" />);
    expect(await screen.findByText("2 steps within Notes API")).toBeVisible();
    expect(screen.getByRole("link", { name: "Read a note · 2. Validate request" })).toHaveAttribute("href", "?page=Containers&flow=flow%3Aparent&details=flow&step=2");
    await userEvent.click(screen.getByRole("combobox", { name: "Container" }));
    expect(screen.getByRole("option", { name: "Application 2 components" })).toBeVisible();
    expect(screen.getByRole("option", { name: "Worker 0 components" })).toBeVisible();
  });

  it("does not offer a broken expansion link when the parent step is missing", async () => {
    const expanded = structuredClone(snapshot);
    (expanded.model.flow as Record<string, unknown>[])[1].expands = { flow: "flow:missing", step: "missing" };
    window.history.replaceState({}, "", "/?flow=flow:internal&details=flow");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(expanded)));
    render(<C1Page theme="light" mode="components" />);
    expect(await screen.findByText("Referenced container-flow step is unavailable in this snapshot.")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

});
// @forge:test_case
// component: component:dashboard_workbench
// description: 'Use Vitest with synthetic snapshots and browser geometry/network substitutes to
//   assert projections or rendered interactions. Authored cases: places the initial diagram without
//   animating from the canvas origin; projects system, actors and external dependencies with directional
//   context connectors; aligns a single actor, system and dependency with rounded orthogonal connections;
//   keeps sparse context empty and rejects unsupported schemas; loads real snapshot fields and inspects
//   actors and dependencies; opens containers only when the system is double-clicked or activated
//   with Enter; returns from the system boundary to Architecture on double-click or Enter only;
//   shows container details and only explicit flow connections; keeps repeated handoffs on distinct
//   lanes and labels parallel branches; numbers steps and preserves fork and parallel destinations
//   without routine next labels; keeps referenced external systems outside the owned container boundary;
//   preserves the inspected container when the model refreshes; supports retry and preserves the
//   previous snapshot on refresh failure; shows missing system and malformed snapshot states; scopes
//   components and handoffs to the container without inventing internal arrows; shows real component
//   details, scoped searchable flows and an empty container; opens the selected container; explains
//   local execution and links to the exact expanded container step; does not offer a broken expansion
//   link when the parent step is missing.'
// id: suite_apps_dashboard_src_c1_page_test_tsx
// name: c1-page.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:project_system_context
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:project_container_context
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:project_component_context
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// - subject: code:render_system_context
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
