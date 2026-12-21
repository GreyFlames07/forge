import { useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Handle,
  Position,
  MarkerType,
  useReactFlow,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Box,
  Boxes,
  Code2,
  Database,
  FileText,
  GitBranch,
  Layers,
  ShieldCheck,
  TestTube2,
  Monitor,
  History,
} from "lucide-react";

type RecordData = {
  static?: boolean;
  logo?: boolean;
  icon: string;
  label: string;
  kind?: string;
  index: number;
  group?: boolean;
  active?: boolean;
  description?: string;
  concealed?: boolean;
  activate?: () => void;
};
type RecordNode = Node<RecordData, "record">;
const recordIcons = {
  system: Boxes,
  container: Box,
  component: Layers,
  code: Code2,
  entity: FileText,
  structure: Code2,
  storage: Database,
  specification: FileText,
  requirement: ShieldCheck,
  criterion: GitBranch,
  test: TestTube2,
  flow: GitBranch,
  web: Monitor,
  review: History,
};
function Record({ data }: NodeProps<RecordNode>) {
  const Tag = data.static ? "div" : "button";
  const Icon = recordIcons[data.icon as keyof typeof recordIcons] || Box;
  return (
    <div
      inert={data.concealed}
      aria-hidden={data.concealed || undefined}
      style={{ pointerEvents: data.concealed ? "none" : "auto" }}
      className={`rf-record ${data.group ? "rf-boundary" : ""} ${data.active ? "is-active" : ""} ${data.logo ? "rf-forge-logo" : ""}`}
    >
      {(
        [Position.Top, Position.Right, Position.Bottom, Position.Left] as const
      ).map((position) => (
        <span key={position}>
          <Handle
            type="source"
            position={position}
            id={`${position}-out`}
            isConnectable={false}
          />
          <Handle
            type="target"
            position={position}
            id={`${position}-in`}
            isConnectable={false}
          />
        </span>
      ))}
      {data.logo &&
        ([Position.Left, Position.Right] as const).flatMap((side) =>
          [20, 50, 80].map((offset, index) => (
            <Handle
              key={`${side}-${index}`}
              type="target"
              position={side}
              id={`${side}-${index}`}
              style={{ top: `${offset}%`, [side]: index === 1 ? 0 : "10%" }}
              isConnectable={false}
            />
          )),
        )}
      <Tag
        className="nodrag nopan"
        onClick={data.activate}
        aria-label={[data.label, data.kind].filter(Boolean).join(" ")}
        aria-pressed={data.static ? undefined : data.active}
      >
        {data.logo ? (
          <svg
            viewBox="-12 -8 152 196"
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 11.5 64 51.5 4 91.5ZM124 11.5 64 51.5 124 91.5Z" />
            <path d="M54 86.5h20v55H54z" fill="var(--secondary)" />
            <circle cx="64" cy="156.5" r="15" fill="var(--secondary)" />
            <circle cx="64" cy="51.5" r="42.5" fill="var(--secondary)" />
          </svg>
        ) : (
          <Icon size={24} strokeWidth={1.3} aria-hidden="true" />
        )}
        <div className="rf-record-copy">
          <strong>{data.label}</strong>
          {data.kind && (
            <span>
              <span aria-hidden="true" className="rf-kind-dot">
                {" "}
                ·{" "}
              </span>
              {data.kind}
            </span>
          )}
        </div>
      </Tag>
    </div>
  );
}
const nodeTypes = { record: Record };
export function createModelGraph(
  topic: string,
  example: boolean,
  depth: number | null = null,
) {
  const nodes: RecordNode[] = [];
  const edges: Edge[] = [];
  const add = (
    id: string,
    generic: string,
    sample: string,
    x: number,
    y: number,
    index: number,
    options: {
      parentId?: string;
      width?: number;
      height?: number;
      kind?: string;
      group?: boolean;
    } = {},
  ) => {
    const width = options.width || 200,
      height = options.height || 84;
    nodes.push({
      id,
      type: "record",
      position: { x, y },
      parentId: options.parentId,
      extent: options.parentId ? "parent" : undefined,
      width,
      height,
      initialWidth: width,
      initialHeight: height,
      style: { width, height },
      data: {
        icon:
          options.kind === "Requirement" ||
          options.kind === "From · Requirement"
            ? "requirement"
            : options.kind === "Decision"
              ? "flow"
              : options.kind === "Criterion"
                ? "criterion"
                : options.kind === "Code"
                  ? "code"
                  : options.kind === "Container"
                    ? "container"
                    : (options.kind || generic)
                          .toLowerCase()
                          .includes("component")
                      ? "component"
                      : generic.toLowerCase().includes("test")
                        ? "test"
                        : id === "db" || id === "table"
                          ? "storage"
                          : id === "req" || id === "from"
                            ? "requirement"
                            : id === "spec" ||
                                id === "central" ||
                                id === "knowledge"
                              ? "specification"
                              : id === "choice" || id.startsWith("part")
                                ? "flow"
                                : id === "to" || id === "source"
                                  ? "code"
                                  : id === "model"
                                    ? "system"
                                    : id === "change" || id === "next"
                                      ? "review"
                                      : id,
        label: example ? sample : generic,
        index,
        kind: example ? options.kind : undefined,
        group: options.group,
      },
      draggable: false,
    });
  };
  const edge = (
    source: string,
    target: string,
    label: string | undefined,
    from = "right",
    to = "left",
  ) =>
    edges.push({
      id: `${source}-${target}`,
      source,
      target,
      sourceHandle: `${from}-out`,
      targetHandle: `${to}-in`,
      type: "smoothstep",
      animated: true,
      label,
      markerEnd: { type: MarkerType.ArrowClosed, color: "var(--line-strong)" },
      style: { stroke: "var(--line-strong)", strokeWidth: 1.4 },
      labelStyle: { fill: "var(--muted-foreground)", fontSize: 12 },
      labelBgStyle: { fill: "var(--secondary)" },
      labelBgPadding: [7, 4],
      labelBgBorderRadius: 2,
    });
  if (topic === "overview") {
    add("model", "Forge", "", 425, 165, 0, { width: 100, height: 100 });
    add("req", "Requirements", "", 0, 0, 1, { width: 220 });
    add("component", "Architecture", "", 365, 0, 2, { width: 220 });
    add("choice", "Decisions", "", 730, 0, 3, { width: 220 });
    add("flow", "Design context", "", 0, 175, 4, { width: 220 });
    add("code", "Your code", "", 730, 175, 5, { width: 220 });
    add("test", "Verification design", "", 0, 350, 6, { width: 220 });
    add("review", "Design flows", "", 365, 350, 7, { width: 220 });
    add("container", "Data model", "", 730, 350, 8, { width: 220 });
    const connections = [
      ["req", "right", "left-0"],
      ["flow", "right", "left-1"],
      ["test", "right", "left-2"],
      ["choice", "left", "right-0"],
      ["code", "left", "right-1"],
      ["container", "left", "right-2"],
      ["component", "bottom", "top-in"],
      ["review", "top", "bottom-in"],
    ];
    connections.forEach(([source, side, target]) =>
      edges.push({
        id: `${source}-model`,
        source,
        target: "model",
        sourceHandle: `${side}-out`,
        targetHandle: target,
        type: "default",
        animated: true,
        style: { stroke: "var(--navigation-accent)", strokeWidth: 2.5 },
      }),
    );
    nodes.forEach((node) => {
      node.data.static = true;
      node.data.logo = node.id === "model";
    });
  } else if (topic === "architecture" && example) {
    add("system", "C1 · System", "Forge Workspace", 0, 0, 0, {
      width: 1000,
      height: 470,
      group: true,
      kind: "System",
    });
    const containers = [
      {
        id: "container",
        name: "Forge workspace helpers",
        x: 24,
        parts: [
          {
            id: "component",
            name: "Knowledge repository",
            codeId: "code",
            code: "read_document",
            text: "Reads knowledge documents by ID within the caller’s project.",
          },
          {
            id: "access",
            name: "Access check",
            codeId: "authorize",
            code: "authorize_read",
            text: "Checks that the caller belongs to the document’s project.",
          },
        ],
      },
      {
        id: "web-container",
        name: "Web app",
        x: 512,
        parts: [
          {
            id: "screen",
            name: "Document screen",
            codeId: "render",
            code: "render_document",
            text: "Displays the document and handles reader actions.",
          },
          {
            id: "client",
            name: "API client",
            codeId: "request",
            code: "request_document",
            text: "Requests a document and returns the response to the screen.",
          },
        ],
      },
    ];
    for (const container of containers) {
      add(container.id, "Container", container.name, container.x, 66, 1, {
        parentId: "system",
        width: 464,
        height: 380,
        group: true,
        kind: "Container",
      });
      nodes[nodes.length - 1].data.description =
        `${container.name} groups its components and their code.`;
      container.parts.forEach((part, index) => {
        add(part.id, "Component", part.name, 20, 62 + index * 152, 2, {
          parentId: container.id,
          width: 424,
          height: 138,
          group: true,
          kind: "Component",
        });
        nodes[nodes.length - 1].data.description = part.text;
        add(part.codeId, "Code", part.code, 20, 62, 3, {
          parentId: part.id,
          width: 384,
          height: 54,
          kind: "Code",
        });
        nodes[nodes.length - 1].data.description = `${part.code}: ${part.text}`;
      });
    }
  } else if (topic === "architecture") {
    add("system", "C1 · System", "Forge Workspace", 0, 0, 0, {
      width: 760,
      height: 390,
      group: true,
      kind: "System",
    });
    add("container", "C2 · Container", "Forge workspace helpers", 40, 76, 1, {
      parentId: "system",
      width: 680,
      height: 280,
      group: true,
      kind: "Container",
    });
    add("component", "C3 · Component", "Knowledge repository", 40, 76, 2, {
      parentId: "container",
      width: 600,
      height: 170,
      group: true,
      kind: "Component",
    });
    add("code", "C4 · Code", "read_document", 40, 70, 3, {
      parentId: "component",
      width: 520,
      height: 68,
      kind: "Code",
    });
  } else if (topic === "data") {
    add("entity", "Entity", "Document", 270, 0, 0, { kind: "Entity" });
    add("structure", "Data Structure", "Knowledge record", 30, 210, 1, {
      kind: "Data Structure",
    });
    add("storage", "Storage", "knowledge JSON files", 510, 210, 2, {
      kind: "Storage",
    });
    edge("entity", "structure", "represented by", "bottom", "top");
    edge("entity", "storage", "persists in", "bottom", "top");
    edge("storage", "structure", "uses structure", "left", "right");
  } else if (topic === "requirements" && example) {
    add("spec", "Specification", "Knowledge access", 0, 0, 0, {
      width: 550,
      height: 420,
      group: true,
      kind: "Specification",
    });
    const requirements = [
      [
        "Project isolation",
        "Deny outside reads",
        "Cross-project test",
        "A member cannot read another project’s knowledge documents.",
      ],
      [
        "Authenticated access",
        "Reject anonymous reads",
        "Anonymous request test",
        "A reader must sign in before accessing a document.",
      ],
    ];
    requirements.forEach(([name, criterion, test, description], index) => {
      const req = `req${index}`,
        check = `criterion${index}`,
        proof = `test${index}`;
      add(req, "Requirement", name, 24, 64 + index * 170, 1, {
        parentId: "spec",
        width: 502,
        height: 152,
        group: true,
        kind: "Requirement",
      });
      nodes[nodes.length - 1].data.description = description;
      add(check, "Acceptance criterion", criterion, 20, 66, 2, {
        parentId: req,
        width: 462,
        height: 64,
        kind: "Criterion",
      });
      nodes[nodes.length - 1].data.description =
        `${criterion}: return access denied without document content.`;
      add(proof, "Test case", test, 720, 130 + index * 170, 3, {
        width: 260,
        height: 64,
        kind: "Test case",
      });
      nodes[nodes.length - 1].data.description =
        `${test} checks denied reads; results are separate.`;
      edge(proof, check, "verifies", "left", "right");
    });
  } else if (topic === "requirements") {
    add("spec", "Specification", "Knowledge access", 0, 0, 0, {
      width: 440,
      height: 350,
      group: true,
      kind: "Specification",
    });
    add("req", "Requirement", "Project isolation", 30, 74, 1, {
      parentId: "spec",
      width: 380,
      height: 240,
      group: true,
      kind: "Requirement",
    });
    add("criterion", "Acceptance criterion", "Deny outside reads", 28, 90, 2, {
      parentId: "req",
      width: 324,
      height: 86,
      kind: "Criterion",
    });
    add("test", "Test case", "Known document ID test", 625, 75, 3, {
      kind: "Test case",
    });
    add("test2", "Another test case", "List isolation test", 625, 250, 3, {
      kind: "Test case",
    });
    edge("test", "criterion", "verifies", "left", "right");
    edge("test2", "criterion", "verifies", "left", "right");
  } else if (topic === "flows" && depth === null) {
    add("web", "Web container", "Web app", 0, 80, 0, { kind: "Container" });
    add("api", "API container", "Forge workspace helpers", 330, 80, 1, {
      kind: "Container",
    });
    add("db", "Store container", "JSON metadata store", 660, 80, 2, {
      kind: "Container",
    });
    edge("web", "api", "request");
    edge("api", "db", "read");
  } else if (topic === "flows") {
    const view = depth || 0;
    const names = [
      ["Web container", "Web app"],
      ["API container", "Forge workspace helpers"],
      ["Store container", "JSON metadata store"],
    ][view];
    add("boundary", names[0], names[1], 0, 0, view, {
      width: 1080,
      height: 320,
      group: true,
      kind: "Container",
    });
    if (view === 2) {
      // A datastore has no invented source-owned components. Show its persistence mapping.
      add("stored", "Stored structure", "Knowledge record", 65, 150, 2, {
        parentId: "boundary",
      });
      add("table", "Storage location", "knowledge JSON files", 550, 150, 2, {
        parentId: "boundary",
      });
      edge("stored", "table", "persisted in");
    } else {
      const list =
        view === 0
          ? [
              ["Screen component", "Document screen"],
              ["Client component", "API client"],
              ["Response component", "Document view"],
            ]
          : [
              ["Handler component", "Request handler"],
              ["Access component", "Access check"],
              ["Repository component", "Knowledge repository"],
            ];
      list.forEach(([generic, sample], index) =>
        add(`part${index}`, generic, sample, 30 + index * 365, 100, view, {
          parentId: "boundary",
          width: 280,
          kind: "Component",
        }),
      );
      edge("part0", "part1", view === 0 ? "request" : "check");
      edge("part1", "part2", view === 0 ? "response" : "allowed");
      if (view === 1) {
        add("deny", "Denied response", "Access denied", 395, 230, view, {
          parentId: "boundary",
          width: 230,
          height: 60,
        });
        edge("part1", "deny", "otherwise", "bottom", "top");
      }
    }
  } else if (topic === "files" && !example) {
    add("central", "Central records", ".forge/", 0, 0, 0, {
      width: 360,
      group: true,
    });
    add("source", "Source code annotations", "Source & tests", 0, 220, 1, {
      width: 360,
      group: true,
    });
    add("model", "Connected model", "Connected model", 620, 110, 2, {
      width: 260,
    });
    edge("central", "model", undefined, "right", "left");
    edge("source", "model", undefined, "right", "left");
  } else if (topic === "files") {
    add("central", "Central records", ".forge/", 0, 0, 0, {
      width: 480,
      height: 310,
      group: true,
    });
    const records = [
      [
        "system-record",
        "System context",
        "system.yaml",
        "Defines the system boundary, participants and external dependencies.",
      ],
      [
        "container-record",
        "Containers",
        "containers/ + flows/",
        "Stores each container and cross-container flow in its own YAML file.",
      ],
      [
        "entity-record",
        "Business entities",
        "entities/",
        "Defines business meaning, ownership and entity lifecycles.",
      ],
      [
        "spec-record",
        "Specifications",
        "requirements/",
        "Specifications reference individual requirement files, which own their acceptance criteria.",
      ],
      [
        "decision-record",
        "Decisions",
        "decisions/",
        "Records decisions, reasoning and affected model elements.",
      ],
      [
        "knowledge",
        "Forge knowledge",
        "knowledge/",
        "Domain guidance lives in .forge/knowledge/.",
      ],
    ];
    records.forEach(([id, label, file, description], index) => {
      add(
        id,
        label,
        file,
        20 + (index % 2) * 230,
        70 + Math.floor(index / 2) * 76,
        id === "knowledge" ? 3 : 0,
        { parentId: "central", width: 210, height: 60 },
      );
      nodes[nodes.length - 1].data.icon = "specification";
      if (id !== "knowledge")
        nodes[nodes.length - 1].data.description = description;
    });
    add("source", "Source code annotations", "Source & tests", 520, 0, 1, {
      width: 480,
      height: 310,
      group: true,
    });
    const implementation = [
      [
        "source-components",
        "Components",
        "Knowledge repository",
        "component",
        "Components define responsibilities within a container.",
      ],
      [
        "source-code",
        "Functions & classes",
        "read_document",
        "code",
        "Code records link implementation to its owning component.",
      ],
      [
        "source-flows",
        "Component flows",
        "Read a document",
        "flow",
        "Component flows define steps, branches, inputs and outputs.",
      ],
      [
        "source-structures",
        "Data structures",
        "Knowledge response",
        "structure",
        "Data structures define fields and types for exchanged data.",
      ],
      [
        "source-storage",
        "Storage mappings",
        "knowledge JSON files",
        "storage",
        "Storage links data to its physical location and owner.",
      ],
      [
        "source-tests",
        "Test mappings",
        "Knowledge access tests",
        "test",
        "Test annotations link test code to acceptance criteria.",
      ],
    ];
    implementation.forEach(([id, label, sample, icon, description], index) => {
      add(
        id,
        label,
        sample,
        20 + (index % 2) * 230,
        70 + Math.floor(index / 2) * 76,
        1,
        { parentId: "source", width: 210, height: 60 },
      );
      Object.assign(nodes[nodes.length - 1].data, { icon, description });
    });
    add("model", "Connected model", "Connected model", 350, 400, 2, {
      width: 300,
      height: 70,
    });
    edge("central", "model", undefined, "bottom", "top");
    edge("source", "model", undefined, "bottom", "top");
  } else if (topic === "decisions" && example) {
    const decisions = [
      [
        "Project isolation",
        "Scope every read",
        "read_document",
        "Filter every read by project.",
      ],
      [
        "Authenticated access",
        "Check identity first",
        "authorize_read",
        "Reject unauthenticated requests before loading document content.",
      ],
    ];
    decisions.forEach(([reason, choice, code, description], index) => {
      add(`from${index}`, "From: the reason", reason, 0, index * 170, 0, {
        width: 260,
        height: 100,
        kind: "From · Requirement",
      });
      nodes[nodes.length - 1].data.description =
        `${reason} motivates this decision.`;
      add(
        `choice${index}`,
        "Decision & reasoning",
        choice,
        380,
        index * 170,
        1,
        { width: 260, height: 100, kind: "Decision" },
      );
      nodes[nodes.length - 1].data.description = description;
      add(`to${index}`, "To: affected element", code, 760, index * 170, 2, {
        width: 260,
        height: 100,
        kind: "Code",
      });
      nodes[nodes.length - 1].data.description = `${code}: ${description}`;
      edge(`from${index}`, `choice${index}`, "influences");
      edge(`choice${index}`, `to${index}`, "applies to");
    });
  } else if (topic === "decisions") {
    add("from", "From: the reason", "Project isolation", 0, 70, 0, {
      width: 240,
      height: 100,
      kind: "From · Requirement",
    });
    add("choice", "Decision & reasoning", "Scope every read", 370, 70, 1, {
      width: 240,
      height: 100,
      kind: "Decision",
    });
    add("to", "To: affected element", "read_document", 740, 70, 2, {
      width: 240,
      height: 100,
      kind: "To · Code",
    });
    edge("from", "choice", "influences");
    edge("choice", "to", "applies to");
  } else {
    add("review", "Description checked", "Checked at commit A", 0, 70, 0);
    add("change", "Code changed", "Function changed at B", 330, 70, 1);
    add("next", "Check description again", "Review against B", 660, 70, 2);
    edge("review", "change", "code edited");
    edge("change", "next", "needs review");
  }
  return { nodes, edges };
}
type ModelGraph = ReturnType<typeof createModelGraph>;

// Animate the graph geometry itself so connectors follow the moving boxes.
export function interpolateFileGraph(
  from: ModelGraph,
  to: ModelGraph,
  progress: number,
): ModelGraph {
  if (progress >= 1) return to;
  const start = new Map(from.nodes.map((node) => [node.id, node]));
  const end = new Map(to.nodes.map((node) => [node.id, node]));
  const ids = [...new Set([...end.keys(), ...start.keys()])];
  const lerp = (a: number, b: number) => a + (b - a) * progress;
  const nodes = ids.map((id) => {
    const a = start.get(id),
      b = end.get(id),
      node = b || a!;
    const origin = a || {
      ...node,
      position: { x: 20, y: 20 },
      width: node.width,
      height: 0,
    };
    const target = b || {
      ...node,
      position: { x: 20, y: 20 },
      width: node.width,
      height: 0,
    };
    const width = lerp(origin.width!, target.width!),
      height = lerp(origin.height!, target.height!);
    const opacity = lerp(a ? Number(a.style?.opacity ?? 1) : 0, b ? 1 : 0);
    return {
      ...node,
      position: {
        x: lerp(origin.position.x, target.position.x),
        y: lerp(origin.position.y, target.position.y),
      },
      width,
      height,
      initialWidth: width,
      initialHeight: height,
      style: { ...node.style, width, height, opacity, overflow: "hidden" },
      data: { ...node.data, concealed: !b || opacity < 0.05 },
    };
  });
  // Parents must precede children for React Flow's relative coordinates.
  nodes.sort(
    (a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)),
  );
  return { nodes, edges: to.edges };
}
function useFileMorph(target: ModelGraph, enabled: boolean) {
  const [display, setDisplay] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    if (
      !enabled ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      current.current = target;
      setDisplay(target);
      return;
    }
    const from = current.current;
    let frame = 0;
    const start = performance.now();
    const update = (now: number) => {
      const t = Math.min(1, (now - start) / 480);
      const eased = t * t * (3 - 2 * t);
      current.current = interpolateFileGraph(from, target, eased);
      setDisplay(current.current);
      if (t < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled]);
  return enabled ? display : target;
}

export function diagramViewport(
  nodes: RecordNode[],
  width: number,
  height: number,
) {
  const roots = nodes.filter((node) => !node.parentId);
  const left = Math.min(...roots.map((node) => node.position.x));
  const top = Math.min(...roots.map((node) => node.position.y));
  const graphWidth =
    Math.max(...roots.map((node) => node.position.x + node.width!)) - left;
  const graphHeight =
    Math.max(...roots.map((node) => node.position.y + node.height!)) - top;
  const zoom = Math.max(
    0.05,
    Math.min(1, (width - 32) / graphWidth, (height - 32) / graphHeight),
  );
  return {
    x: (width - graphWidth * zoom) / 2 - left * zoom,
    y: (height - graphHeight * zoom) / 2 - top * zoom,
    zoom,
  };
}
function Fit({
  nodes,
  width,
  height,
}: {
  nodes: RecordNode[];
  width: number;
  height: number;
}) {
  const { setViewport } = useReactFlow();
  useEffect(() => {
    if (width && height)
      void setViewport(diagramViewport(nodes, width, height));
  }, [nodes, width, height, setViewport]);
  return null;
}
export function createExpandableFlow(example: boolean, depth: number | null) {
  const graph = createModelGraph("flows", example);
  graph.nodes.forEach((node) => {
    node.width = node.initialWidth = 210;
    node.style = { ...node.style, width: 210 };
  });
  if (depth === null) return graph;
  graph.nodes.forEach((node, index) => {
    node.position = { x: 0, y: index * 140 };
  });
  graph.edges = graph.edges.map((edge) => ({
    ...edge,
    sourceHandle: "bottom-out",
    targetHandle: "top-in",
  }));
  const detail = createModelGraph("flows", example, depth);
  graph.nodes.push(
    ...detail.nodes
      .filter((node) => node.id !== "boundary")
      .map((node) => ({
        ...node,
        id: `detail-${node.id}`,
        parentId: undefined,
        extent: undefined,
        position: {
          x: 300 + (node.position.x - 30) * 0.8,
          y:
            node.id === "deny"
              ? -20
              : depth * 140 + (node.position.y - 100) * 0.8,
        },
        width: 210,
        initialWidth: 210,
        height: 84,
        initialHeight: 84,
        style: { ...node.style, width: 210, height: 84 },
      })),
  );
  graph.edges.push(
    ...detail.edges.map((edge) => ({
      ...edge,
      id: `detail-${edge.id}`,
      source: `detail-${edge.source}`,
      target: `detail-${edge.target}`,
    })),
  );
  graph.edges.push({
    id: "expands",
    source: graph.nodes[depth].id,
    target: depth === 2 ? "detail-stored" : "detail-part0",
    sourceHandle: "right-out",
    targetHandle: "left-in",
    type: "smoothstep",
    animated: true,
    label: depth === 2 ? "stores" : undefined,
    style: { stroke: "var(--line-strong)", strokeWidth: 1.4 },
    labelStyle: { fill: "var(--muted-foreground)", fontSize: 12 },
    labelBgStyle: { fill: "var(--secondary)" },
    markerEnd: { type: MarkerType.ArrowClosed, color: "var(--line-strong)" },
  });
  const denial = graph.edges.find((edge) => edge.target === "detail-deny");
  if (denial)
    Object.assign(denial, {
      id: "access-denied-upward",
      type: "straight",
      sourceHandle: "top-out",
      targetHandle: "bottom-in",
      label: "denied",
    });
  // The expanded implementation owns the outgoing request to the next container.
  // The denial branch sits above the row, leaving the onward route clear.
  if (depth < 2) {
    const outgoing = graph.edges.find(
      (edge) => edge.source === graph.nodes[depth].id && edge.id !== "expands",
    );
    if (outgoing)
      Object.assign(outgoing, {
        source: "detail-part2",
        sourceHandle: "bottom-out",
        targetHandle: "top-in",
      });
  }
  return graph;
}
function FlowViewport({
  nodes,
  width,
  expanded,
}: {
  nodes: RecordNode[];
  width: number;
  expanded: boolean;
}) {
  const { setViewport } = useReactFlow();
  const height = expanded ? 380 : 180;
  const right = Math.max(...nodes.map((node) => node.position.x + node.width!));
  const top = Math.min(...nodes.map((node) => node.position.y));
  const bottom = Math.max(
    ...nodes.map((node) => node.position.y + node.height!),
  );
  useEffect(() => {
    if (!width) return;
    const zoom = Math.min(
      expanded ? 1 : 1.35,
      (width - 32) / right,
      (height - 24) / (bottom - top),
    );
    void setViewport({
      x: (width - right * zoom) / 2,
      y: (height - (bottom - top) * zoom) / 2 - top * zoom,
      zoom,
    });
  }, [right, top, bottom, width, height, expanded, setViewport]);
  return null;
}
const graphOptions = {
  minZoom: 0.05,
  maxZoom: 1,
  nodesDraggable: false,
  nodesConnectable: false,
  nodesFocusable: false,
  edgesFocusable: false,
  panOnDrag: false,
  zoomOnScroll: false,
  zoomOnPinch: false,
  zoomOnDoubleClick: false,
  preventScrolling: false,
  elementsSelectable: false,
  proOptions: { hideAttribution: true },
};
const flowDetails: Record<string, string>[] = [
  {
    part0: "The screen starts the document request from the user’s action.",
    part1: "The API client sends the request and receives the response.",
    part2: "The view displays the returned document or the access error.",
  },
  {
    part0: "The handler checks access for the caller and document ID.",
    part1: "Checks that the caller and document share an project.",
    part2: "The repository reads the document within the caller’s project.",
    deny: "Returns access denied without document content.",
  },
  {
    stored:
      "The stored structure defines the fields used to persist a document.",
    table:
      "The knowledge JSON files stores the document records in the JSON store container.",
  },
];
function Diagram({
  topic,
  example,
  selected,
  onSelect,
  onInspect,
}: {
  topic: string;
  example: boolean;
  selected: number;
  onSelect: (index: number) => void;
  onInspect?: (text: string | null) => void;
}) {
  const [depth, setDepth] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [inspected, setInspected] = useState<string | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    // Fit to the final canvas size once, not every intermediate animation frame.
    // Otherwise the camera keeps chasing the height transition and finishes late.
    const measure = () => {
      setWidth(element.clientWidth);
      const targetHeight = parseFloat(
        getComputedStyle(element).getPropertyValue("--diagram-target-height"),
      );
      setHeight(targetHeight || element.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [example]);
  const targetGraph = useMemo(
    () =>
      topic === "flows"
        ? createExpandableFlow(example, expanded ? depth : null)
        : createModelGraph(topic, example),
    [topic, example, expanded, depth],
  );
  const graph = useFileMorph(targetGraph, topic === "files");
  useEffect(() => {
    setInspected(null);
    onInspect?.(null);
  }, [example]);
  const collapse = () => {
    setExpanded(false);
    setInspected(null);
    onInspect?.(null);
  };
  const nodes = graph.nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      active: node.data.static
        ? false
        : inspected
          ? inspected === node.id
          : !node.id.startsWith("detail-") &&
            graph.nodes.find((candidate) => candidate.data.index === selected)
              ?.id === node.id,
      activate: () => {
        if (node.id.startsWith("detail-")) {
          setInspected(node.id);
          onInspect?.(flowDetails[depth][node.id.slice(7)]);
          return;
        }
        setInspected(
          node.data.description || topic === "architecture" ? node.id : null,
        );
        onInspect?.(node.data.description || null);
        onSelect(node.data.index);
        if (topic === "flows") {
          setDepth(node.data.index);
          setExpanded((previous) =>
            depth === node.data.index ? !previous : true,
          );
        }
      },
    },
  }));
  return (
    <div
      className="rf-model-host"
      onKeyDown={(event) => {
        if (event.key === "Escape") collapse();
      }}
    >
      {topic === "flows" && (
        <div className="rf-breadcrumb">
          <span>Container flow</span>
          <span className="rf-hint">
            {expanded
              ? "Click the background to collapse."
              : "Select a container to see its components."}
          </span>
        </div>
      )}
      <div
        ref={host}
        className={`rf-model-canvas rf-model-${topic} ${example ? "is-example" : ""} ${topic === "flows" ? `rf-expandable-flow ${expanded ? "is-expanded" : ""}` : ""}`}
      >
        <ReactFlow
          {...graphOptions}
          maxZoom={topic === "flows" ? 1.35 : 1}
          nodes={nodes}
          edges={graph.edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
          onPaneClick={collapse}
        >
          {topic === "flows" ? (
            <FlowViewport nodes={nodes} width={width} expanded={expanded} />
          ) : (
            <Fit nodes={graph.nodes} width={width} height={height} />
          )}
        </ReactFlow>
      </div>
    </div>
  );
}
export function ModelDiagram(props: Parameters<typeof Diagram>[0]) {
  return (
    <ReactFlowProvider>
      <Diagram {...props} />
    </ReactFlowProvider>
  );
}
// @forge:code
// id: render_illustrative_diagrams
// name: Render Illustrative Diagrams
// description: Construct fictional architecture and flow graphs, interpolate their geometry and
//   fit diagram viewports.
// component: component:commercial_model_guide
// verification:
//   required: []
// @forge:end
