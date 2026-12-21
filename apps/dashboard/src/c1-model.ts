import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { layoutFlow, type FlowPort } from "./flow-layout";
import { projectRecords, type Item, type Snapshot } from "./data";

export type ContextNode = Node<
  {
    item: Item;
    active: boolean;
    inspect: (id: string) => void;
    open?: () => void;
    inputs?: string[];
    outputs?: string[];
    flowPorts?: boolean;
    ports?: FlowPort[];
    endings?: { number: number; name: string }[];
    openEnding?: (number: number) => void;
    activeEnding?: number;
  },
  "context" | "boundary"
>;

/** Stable branch suffixes shared by diagram badges and sidebar conditions. */
export function flowBranchLabel(step: number, branch: number): string {
  let suffix = "";
  for (let value = branch + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    suffix = String.fromCharCode(97 + (value - 1) % 26) + suffix;
  }
  return `${step}${suffix}`;
}

/** Project declared C1 context only; connections describe context, not inferred calls. */
// @forge:code
// id: project_system_context
// name: Project System Context
// description: Select C1 records and lay out declared actor and dependency associations without
//   inferring runtime calls.
// component: component:dashboard_system_context
// symbol: createContextGraph
// verification:
//   required: []
// @forge:end
export function createContextGraph(snapshot: Snapshot) {
  const records = projectRecords(snapshot);
  const system = records.find((item) => item.kind === "System");
  if (!system)
    return {
      system,
      items: [] as Item[],
      nodes: [] as ContextNode[],
      edges: [] as Edge[],
    };
  if (
    typeof system.record.purpose !== "string" ||
    typeof system.record.boundary !== "string"
  ) {
    throw new Error("The system record is missing its purpose or boundary.");
  }
  const actors = records.filter(
    (item) => item.kind === "Actor" && item.parent === system.id,
  );
  const external = records.filter(
    (item) => item.kind === "External system" && item.parent === system.id,
  );
  const items = [system, ...actors, ...external];
  const height = Math.max(actors.length, external.length, 1) * 128;
  const nodes: ContextNode[] = items.map((item) => {
    const isActor = item.kind === "Actor";
    const peers = isActor ? actors : external;
    const index = peers.indexOf(item);
    return {
      id: item.id,
      type: "context",
      position:
        item === system
          ? { x: 320, y: (height - 128) / 2 }
          : {
              x: isActor ? 0 : 640,
              y: index * 128 + (height - peers.length * 128) / 2,
            },
      style: { width: 240, height: 88 },
      data: {
        item,
        active: false,
        inspect: () => {},
        inputs: item === system ? actors.map((actor) => actor.id) : undefined,
        outputs:
          item === system
            ? external.map((dependency) => dependency.id)
            : undefined,
      },
    };
  });
  const edges: Edge[] = [...actors, ...external].map((item) => ({
    id: `context:${item.id}`,
    source: item.kind === "Actor" ? item.id : system.id,
    target: item.kind === "Actor" ? system.id : item.id,
    sourceHandle: item.kind === "Actor" ? "out" : item.id,
    targetHandle: item.kind === "Actor" ? item.id : "in",
    type: "smoothstep",
    pathOptions: { borderRadius: 12, offset: 20 },
    animated: true,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color: "var(--muted-foreground)",
    },
    ariaLabel: item.kind === "Actor" ? "Actor context" : "External dependency",
    style: {
      stroke: "var(--muted-foreground)",
      strokeWidth: 1.2,
      strokeDasharray: "5 7",
    },
    labelStyle: { fill: "var(--muted-foreground)", fontSize: 11 },
    labelBgStyle: { fill: "var(--background)" },
  }));
  return { system, items, nodes, edges };
}

/** Show owned containers and only connections explicitly recorded in container flows. */
// @forge:code
// id: project_container_context
// name: Project Container Context
// description: Lay out owned containers and explicit next-step connections from container flows.
// component: component:dashboard_system_context
// symbol: createContainerGraph
// verification:
//   required: []
// @forge:end
export function createContainerGraph(snapshot: Snapshot, flowId?: string) {
  return createScopedFlowGraph(snapshot, flowId);
}
// @forge:code
// id: project_component_context
// name: Project Component Context
// description: Show code-owned components in their declared container and explicit component-flow
//   handoffs.
// component: component:dashboard_system_context
// symbol: createComponentGraph
// verification:
//   required: []
// @forge:end
export function createComponentGraph(snapshot: Snapshot, containerId: string, flowId = "") {
  return createScopedFlowGraph(snapshot, flowId, containerId);
}

function createScopedFlowGraph(snapshot: Snapshot, flowId?: string, containerId?: string) {
  const records = projectRecords(snapshot);
  const system = records.find((item) => containerId !== undefined ? item.kind === "Container" && item.id === containerId : item.kind === "System");
  const allFlows = records.filter(
    (item) =>
      item.kind === "Flow" &&
      item.record.level === (containerId !== undefined ? "component" : "container") &&
      item.record.scope === system?.id,
  );
  const flows = allFlows.filter((item) => flowId === undefined || item.id === flowId);
  const used = new Set(
    allFlows.flatMap((flow) =>
      ((flow.record.steps ?? []) as { performs: string }[]).map(
        (step) => step.performs,
      ),
    ),
  );
  const containers = records.filter(
    (item) =>
      item.kind === (containerId !== undefined ? "Component" : "Container") &&
      (containerId !== undefined ? item.record.container === containerId : item.parent === system?.id),
  );
  const external = records.filter(
    (item) =>
      item.kind === "External system" &&
      (containerId !== undefined || item.parent === system?.id) &&
      used.has(item.id),
  );
  const items = [...containers, ...external];
  const boundaryId = `boundary:${system?.id}`;
  // Keep each group compact; external-system count must not stretch owned rows.
  const rows = Math.ceil(containers.length / 2);
  const rowPitch = 160;
  const height = 64 + Math.max(0, rows - 1) * rowPitch + 88 + 40;
  const externalHeight = Math.max(0, external.length - 1) * rowPitch + 88;
  const layoutHeight = Math.max(height, externalHeight);
  const kindOrder: Record<string, number> = {
    web_application: 0,
    application: 1,
    console_application: 1,
    database: 2,
    background_worker: 3,
  };
  const layoutContainers = [...containers].sort(
    (a, b) =>
      (kindOrder[String(a.record.kind)] ?? 4) -
        (kindOrder[String(b.record.kind)] ?? 4) || a.id.localeCompare(b.id),
  );
  const nodes: ContextNode[] =
    system && containers.length
      ? [
          {
            id: boundaryId,
            type: "boundary",
            position: { x: 0, y: (layoutHeight - height) / 2 },
            style: { width: 704, height },
            selectable: false,
            draggable: false,
            data: { item: system, active: false, inspect: () => {} },
          },
        ]
      : [];
  layoutContainers.forEach((item, index) =>
    nodes.push({
      id: item.id,
      type: "context",
      parentId: boundaryId,
      extent: "parent",
      position: {
        x: 32 + (index % 2) * 400,
        y: 64 + Math.floor(index / 2) * rowPitch,
      },
      style: { width: 240, height: 88 },
      data: { item, active: false, inspect: () => {}, flowPorts: true },
    }),
  );
  external.forEach((item, index) =>
    nodes.push({
      id: item.id,
      type: "context",
      position: {
        x: 832,
        y: (layoutHeight - externalHeight) / 2 + index * rowPitch,
      },
      style: { width: 240, height: 88 },
      data: { item, active: false, inspect: () => {}, flowPorts: true },
    }),
  );
  const edges: Edge[] = [];
  for (const flow of flows) {
    const steps = (flow.record.steps ?? []) as {
      id: string;
      performs: string;
      name?: string;
      next?: { step: string; condition?: string }[];
      parallel?: { branches: string[]; join: string };
    }[];
    for (const step of steps) {
      const successors: { step: string; condition?: string }[] = [
        ...(step.next ?? []),
        ...(step.parallel?.branches ?? []).map((step) => ({ step })),
      ];
      if (!successors.length) {
        const owner = nodes.find((node) => node.id === step.performs);
        if (owner) owner.data.endings = [...(owner.data.endings ?? []), {
          number: steps.indexOf(step) + 1, name: step.name ?? step.id,
        }];
      }
      for (const [branchIndex, next] of successors.entries()) {
        const target = steps.find(
          (candidate) => candidate.id === next.step,
        )?.performs;
        if (
          !target ||
          target === step.performs ||
          !items.some((item) => item.id === target) ||
          !items.some((item) => item.id === step.performs)
        )
          continue;
        // Numbers match the sidebar; retain every handoff when a path is reused.
        const stepNumber = steps.indexOf(step) + 1;
        const branchLabel = successors.length > 1 ? flowBranchLabel(stepNumber, branchIndex) : undefined;
        const order = `${stepNumber} → ${steps.findIndex((entry) => entry.id === next.step) + 1}`;
        const detail = [branchLabel, next.condition, step.parallel ? "Parallel branch" : undefined, order].filter(Boolean).join(": ");
        const lane = edges.filter(
          (edge) => edge.source === step.performs && edge.target === target,
        ).length;
        const sourceNode = nodes.find((node) => node.id === step.performs)!;
        const targetNode = nodes.find((node) => node.id === target)!;
        const dx = targetNode.position.x - sourceNode.position.x;
        const dy = targetNode.position.y - sourceNode.position.y;
        const vertical =
          sourceNode.parentId === targetNode.parentId &&
          Math.abs(dy) > Math.abs(dx);
        edges.push({
          id: `${flow.id}:${step.id}:${next.step}`,
          source: step.performs,
          target,
          sourceHandle: vertical
            ? dy > 0
              ? "out-bottom"
              : "out-top"
            : dx >= 0
              ? "out"
              : "out-left",
          targetHandle: vertical
            ? dy > 0
              ? "in-top"
              : "in-bottom"
            : dx >= 0
              ? "in"
              : "in-right",
          type: "ordered",
          animated: true,
          ariaLabel: `${flow.name}: ${detail}`,
          label: order,
          data: { stepNumbers: [stepNumber], sourceStep: step.id, targetStep: next.step, targetStepNumber: steps.findIndex((entry) => entry.id === next.step) + 1, branchLabel, transitionLabel: `${branchLabel ?? stepNumber} → ${steps.findIndex((entry) => entry.id === next.step) + 1}`, detail, lane },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: "var(--muted-foreground)",
          },
          style: {
            stroke: "var(--muted-foreground)",
            strokeWidth: 1.2,
            strokeDasharray: "5 7",
          },
        });
      }
    }
  }
  layoutFlow(nodes, edges);
  return { system, items, nodes, edges };
}
