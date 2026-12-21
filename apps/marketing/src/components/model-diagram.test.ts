import { describe, expect, it } from "vitest";
import {
  createExpandableFlow,
  createModelGraph,
  diagramViewport,
  interpolateFileGraph,
} from "./model-diagram";
describe("model graph relationships", () => {
  it("omits obvious assembly labels but retains actions and relationship meanings", () => {
    for (const example of [false, true]) {
      expect(
        createModelGraph("files", example).edges.every(
          (edge) => edge.label === undefined,
        ),
      ).toBe(true);
    }
    expect(
      createExpandableFlow(true, 0).edges.find((edge) => edge.id === "expands")
        ?.label,
    ).toBeUndefined();
    expect(
      createExpandableFlow(true, 2).edges.find((edge) => edge.id === "expands")
        ?.label,
    ).toBe("stores");
    expect(
      createModelGraph("requirements", false).edges.every(
        (edge) => edge.label === "verifies",
      ),
    ).toBe(true);
    expect(
      createModelGraph("data", false).edges.map((edge) => edge.label),
    ).toContain("persists in");
  });
  it("routes vocabulary file inputs toward the model without looping below the boxes", () => {
    const graph = createModelGraph("files", false);
    const model = graph.nodes.find((node) => node.id === "model")!;
    for (const edge of graph.edges) {
      const source = graph.nodes.find((node) => node.id === edge.source)!;
      expect(edge).toMatchObject({
        sourceHandle: "right-out",
        targetHandle: "left-in",
        target: "model",
      });
      expect(source.position.x + source.width!).toBeLessThan(model.position.x);
    }
    expect(
      createModelGraph("files", true).edges.every(
        (edge) =>
          edge.sourceHandle === "bottom-out" && edge.targetHandle === "top-in",
      ),
    ).toBe(true);
  });
  it("morphs file boxes in both directions and retains outgoing children until collapse finishes", () => {
    const vocabulary = createModelGraph("files", false),
      example = createModelGraph("files", true);
    const expanding = interpolateFileGraph(vocabulary, example, 0.5);
    const central = expanding.nodes.find((node) => node.id === "central")!;
    expect(central.width).toBe(420);
    expect(central.height).toBe(197);
    expect(
      expanding.nodes.find((node) => node.id === "source")!.position.x,
    ).toBe(260);
    expect(
      expanding.nodes.find((node) => node.id === "knowledge")!.style?.opacity,
    ).toBe(0.5);
    const collapsing = interpolateFileGraph(example, vocabulary, 0.5);
    expect(collapsing.nodes.find((node) => node.id === "central")!.height).toBe(
      197,
    );
    expect(
      collapsing.nodes.find((node) => node.id === "knowledge")!.data.concealed,
    ).toBe(true);
    expect(interpolateFileGraph(example, vocabulary, 1)).toBe(vocabulary);
    expect(
      collapsing.edges.every(
        (edge) =>
          collapsing.nodes.some((node) => node.id === edge.source) &&
          collapsing.nodes.some((node) => node.id === edge.target),
      ),
    ).toBe(true);
  });
  it("keeps knowledge inside central records and maps each example requirement and decision separately", () => {
    const files = createModelGraph("files", true);
    expect(
      createModelGraph("files", false).nodes.map((node) => node.id),
    ).toEqual(["central", "source", "model"]);
    expect(files.nodes.find((node) => node.id === "knowledge")?.parentId).toBe(
      "central",
    );
    expect(
      files.nodes.filter((node) => node.parentId === "central"),
    ).toHaveLength(6);
    expect(
      files.nodes.filter((node) => node.parentId === "source"),
    ).toHaveLength(6);
    expect(files.edges.map((edge) => edge.source).sort()).toEqual([
      "central",
      "source",
    ]);
    expect(files.edges.some((edge) => edge.source === "knowledge")).toBe(false);
    const requirements = createModelGraph("requirements", true);
    expect(
      requirements.nodes.filter((node) => node.data.kind === "Requirement"),
    ).toHaveLength(2);
    for (const index of [0, 1]) {
      expect(
        requirements.nodes.find((node) => node.id === `criterion${index}`)
          ?.parentId,
      ).toBe(`req${index}`);
      expect(
        requirements.edges.find((edge) => edge.source === `test${index}`)
          ?.target,
      ).toBe(`criterion${index}`);
    }
    const decisions = createModelGraph("decisions", true);
    expect(
      decisions.nodes.filter((node) => node.data.kind === "Decision"),
    ).toHaveLength(2);
    for (const index of [0, 1])
      expect(
        decisions.edges.find((edge) => edge.source === `choice${index}`)
          ?.target,
      ).toBe(`to${index}`);
  });
  it("nests multiple example containers, components and code within their boundaries", () => {
    const { nodes } = createModelGraph("architecture", true);
    expect(nodes.filter((node) => node.data.kind === "Container")).toHaveLength(
      2,
    );
    expect(nodes.filter((node) => node.data.kind === "Component")).toHaveLength(
      4,
    );
    expect(nodes.filter((node) => node.data.kind === "Code")).toHaveLength(4);
    for (const node of nodes.filter((node) => node.parentId)) {
      const parent = nodes.find((parent) => parent.id === node.parentId)!;
      expect(node.position.x).toBeGreaterThanOrEqual(0);
      expect(node.position.y).toBeGreaterThanOrEqual(0);
      expect(node.position.x + node.width!).toBeLessThanOrEqual(parent.width!);
      expect(node.position.y + node.height!).toBeLessThanOrEqual(
        parent.height!,
      );
    }
    expect(createModelGraph("architecture", false).nodes).toHaveLength(4);
  });
  it("keeps the containers in one graph and expands components horizontally beside them", () => {
    for (const depth of [0, 1, 2]) {
      const graph = createExpandableFlow(true, depth);
      const containers = graph.nodes.filter(
        (node) => !node.id.startsWith("detail-"),
      );
      expect(containers.map((node) => node.position.x)).toEqual([0, 0, 0]);
      expect(containers.map((node) => node.position.y)).toEqual([0, 140, 280]);
      expect(
        graph.nodes
          .filter((node) => node.id.startsWith("detail-"))
          .every((node) => node.position.x > 200),
      ).toBe(true);
      expect(graph.edges.find((edge) => edge.id === "expands")?.source).toBe(
        containers[depth].id,
      );
      for (const edge of graph.edges)
        expect(graph.nodes.some((node) => node.id === edge.target)).toBe(true);
    }
    expect(createExpandableFlow(true, null).nodes).toHaveLength(3);
  });
  it("uses uniform flow boxes and routes the expanded implementation into the next container", () => {
    for (const depth of [null, 0, 1, 2]) {
      const graph = createExpandableFlow(true, depth);
      expect(
        new Set(graph.nodes.map((node) => `${node.width}x${node.height}`)),
      ).toEqual(new Set(["210x84"]));
      if (depth !== null && depth < 2) {
        const next = depth === 0 ? "api" : "db";
        expect(
          graph.edges
            .filter((edge) => edge.target === next)
            .map((edge) => edge.source),
        ).toEqual(["detail-part2"]);
        expect(
          graph.edges.find((edge) => edge.target === next)?.targetHandle,
        ).toBe("top-in");
      }
    }
  });
  it("separates the access-denied branch from the repository read", () => {
    const graph = createExpandableFlow(true, 1);
    const denied = graph.edges.find((edge) => edge.target === "detail-deny")!;
    expect(denied).toMatchObject({
      source: "detail-part1",
      sourceHandle: "top-out",
      targetHandle: "bottom-in",
      type: "straight",
    });
    const access = graph.nodes.find((node) => node.id === "detail-part1")!;
    const response = graph.nodes.find((node) => node.id === "detail-deny")!;
    expect(response.position.x).toBe(access.position.x);
    expect(
      access.position.y - response.position.y - response.height!,
    ).toBeGreaterThan(60);
    expect(graph.edges.find((edge) => edge.target === "db")?.source).toBe(
      "detail-part2",
    );
  });
  it("keeps every edge attached to a record and every child inside its parent", () => {
    const graphs = [
      "architecture",
      "data",
      "requirements",
      "files",
      "decisions",
      "integrity",
    ].map((topic) => createModelGraph(topic, true));
    for (const depth of [null, 0, 1, 2])
      graphs.push(createModelGraph("flows", true, depth));
    for (const { nodes, edges } of graphs) {
      for (const edge of edges) {
        expect(nodes.some((node) => node.id === edge.source)).toBe(true);
        expect(nodes.some((node) => node.id === edge.target)).toBe(true);
        expect(edge.sourceHandle).toMatch(/^(top|right|bottom|left)-out$/);
        expect(edge.targetHandle).toMatch(/^(top|right|bottom|left)-in$/);
      }
      for (const node of nodes.filter((node) => node.parentId)) {
        const parent = nodes.find((item) => item.id === node.parentId)!;
        expect(parent).toBeDefined();
        expect(node.position.x).toBeGreaterThanOrEqual(0);
        expect(node.position.y).toBeGreaterThanOrEqual(0);
        expect(node.position.x + node.width!).toBeLessThanOrEqual(
          parent.width!,
        );
        expect(node.position.y + node.height!).toBeLessThanOrEqual(
          parent.height!,
        );
      }
    }
  });
  it("stores verification direction from test to criterion and keeps datastore detail distinct from components", () => {
    const coverage = createModelGraph("requirements", true);
    expect(
      coverage.edges.every(
        (edge) =>
          edge.target.startsWith("criterion") && edge.source.startsWith("test"),
      ),
    ).toBe(true);
    const store = createModelGraph("flows", true, 2);
    expect(store.nodes.some((node) => node.data.kind === "Component")).toBe(
      false,
    );
  });
});

describe("responsive diagram fitting", () => {
  it("keeps all root boxes inside the canvas at desktop and phone widths", () => {
    for (const topic of [
      "architecture",
      "data",
      "requirements",
      "decisions",
      "files",
      "integrity",
    ]) {
      const { nodes } = createModelGraph(topic, true);
      for (const width of [280, 480, 760, 1100]) {
        const view = diagramViewport(nodes, width, 350);
        for (const node of nodes.filter((node) => !node.parentId)) {
          expect(node.position.x * view.zoom + view.x).toBeGreaterThanOrEqual(
            15.9,
          );
          expect(
            (node.position.x + node.width!) * view.zoom + view.x,
          ).toBeLessThanOrEqual(width - 15.9);
          expect(node.position.y * view.zoom + view.y).toBeGreaterThanOrEqual(
            15.9,
          );
          expect(
            (node.position.y + node.height!) * view.zoom + view.y,
          ).toBeLessThanOrEqual(334.1);
        }
      }
    }
  });
});
// @forge:test_case
// component: component:commercial_site
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: omits obvious assembly labels
//   but retains actions and relationship meanings; routes vocabulary file inputs toward the model
//   without looping below the boxes; morphs file boxes in both directions and retains outgoing children
//   until collapse finishes; keeps knowledge inside central records and maps each example requirement
//   and decision separately; nests multiple example containers, components and code within their
//   boundaries; keeps the containers in one graph and expands components horizontally beside them;
//   uses uniform flow boxes and routes the expanded implementation into the next container; separates
//   the access-denied branch from the repository read; keeps every edge attached to a record and
//   every child inside its parent; stores verification direction from test to criterion and keeps
//   datastore detail distinct from components; keeps all root boxes inside the canvas at desktop
//   and phone widths.'
// id: suite_apps_marketing_src_components_model_diagram_test_ts
// name: model-diagram.test verification
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: marketing_unit
// covers:
// - subject: code:render_illustrative_diagrams
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
