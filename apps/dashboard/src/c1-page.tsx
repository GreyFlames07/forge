import { loadSnapshot } from "./snapshot-provider";
import { cachedModel, rememberModel } from "./model-cache";
import { revealCard } from "./diagram-focus";
import { useURLValue } from "./url-state";
import { ModelEvidence } from "./model-evidence";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ReactFlow,
  getViewportForBounds,
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  ReactFlowProvider,
  Handle,
  Position,
  Panel,
  useReactFlow,
  useUpdateNodeInternals,
  useStore,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Box,
  Blocks,
  Flag,
  Bot,
  Database,
  AppWindow,
  Server,
  Cog,
  UserRound,
  Globe,
  RefreshCw,
  Maximize,
  Plus,
  Minus,
} from "lucide-react";
import { useFlowTransition } from "./use-flow-transition";
import { FlowStepHighlights } from "./flow-step-highlights";
import { FlowPicker } from "./flow-picker";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  flowBranchLabel,
  createContextGraph,
  createContainerGraph,
  createComponentGraph,
  type ContextNode,
} from "./c1-model";
import { projectRecords, type Snapshot } from "./data";

function ContextRecord({ id, data }: NodeProps<ContextNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  useEffect(() => {
    if (!data.ports) return;
    const frame = requestAnimationFrame(() => updateNodeInternals(id));
    return () => cancelAnimationFrame(frame);
  }, [id, data.ports, updateNodeInternals]);
  const Icon =
    data.item.kind === "Component" ? Blocks : data.item.kind === "Container"
      ? data.item.record.kind === "database"
        ? Database
        : data.item.record.kind === "background_worker"
          ? Cog
          : data.item.record.kind === "application"
            ? Server
            : AppWindow
      : data.item.kind === "System"
        ? Box
        : data.item.kind === "Actor"
          ? data.item.record.kind === "system"
            ? Bot
            : UserRound
          : Globe;
  return (
    <>
      {data.ports?.map((port) => (
        <Handle key={port.id} id={port.id} type={port.type}
          position={{ left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom }[port.side]}
          className="opacity-0"
          style={port.side === "left" || port.side === "right" ? { top: `${port.offset * 100}%` } : { left: `${port.offset * 100}%` }}
        />
      ))}
      {!data.ports && (data.item.kind === "Container" ||
      data.item.kind === "External system") ? (
        <>
          <Handle
            id="out-left"
            type="source"
            position={Position.Left}
            className="opacity-0"
            style={{ top: "80%" }}
          />
          <Handle
            id="in-right"
            type="target"
            position={Position.Right}
            className="opacity-0"
            style={{ top: "80%" }}
          />
          <Handle
            id="out-top"
            type="source"
            position={Position.Top}
            className="opacity-0"
            style={{ left: "80%" }}
          />
          <Handle
            id="in-top"
            type="target"
            position={Position.Top}
            className="opacity-0"
            style={{ left: "20%" }}
          />
          <Handle
            id="out-bottom"
            type="source"
            position={Position.Bottom}
            className="opacity-0"
            style={{ left: "20%" }}
          />
          <Handle
            id="in-bottom"
            type="target"
            position={Position.Bottom}
            className="opacity-0"
            style={{ left: "80%" }}
          />
        </>
      ) : null}
      {(data.ports ? [] : data.inputs ?? ["in"]).map((id, index, handles) => (
        <Handle
          key={id}
          id={id}
          type="target"
          position={Position.Left}
          className="opacity-0"
          style={{ top: data.flowPorts ? "20%" : `${((index + 1) / (handles.length + 1)) * 100}%` }}
        />
      ))}
      <Button
        variant="outline"
        style={{ pointerEvents: "auto" }}
        aria-label={`Inspect ${data.item.name}`}
        aria-pressed={data.active}
        onDoubleClick={data.open}
        onKeyDown={(event) => {
          if (data.open && event.key === "Enter") {
            event.preventDefault();
            data.open();
          }
        }}
        onClick={(event) => {
          event.stopPropagation();
          data.inspect(data.item.id);
        }}
        className={`context-record nodrag nopan h-full w-full justify-start gap-3 whitespace-normal rounded-md border bg-background p-5 text-left shadow-none ${data.endings?.length ? "pb-12" : ""} ${data.active ? "border-primary" : ""}`}
      >
        <span className="flex min-w-0 items-center gap-3 text-base font-medium">
          <Icon
            strokeWidth={1.3}
            className="size-5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 break-words leading-5">
            {data.item.name}
          </span>
        </span>
      </Button>
      {!!data.endings?.length && (
        <div className="nodrag nopan absolute inset-x-3 bottom-2 flex flex-wrap gap-1">
          {data.endings.map((ending) => (
            <Button key={ending.number} variant="outline"
              className={`h-auto max-w-full gap-1 rounded-full px-2 py-0.5 text-[11px] whitespace-normal ${data.activeEnding === ending.number ? "border-primary bg-primary/10" : ""}`}
              aria-label={`View ending: ${ending.number}. ${ending.name}`}
              title={`Flow ends at step ${ending.number}: ${ending.name}`}
              onClick={(event) => { event.stopPropagation(); data.openEnding?.(ending.number); }}>
              <Flag className="size-3 shrink-0" />
              {ending.number} {ending.name}
            </Button>
          ))}
        </div>
      )}
      {(data.ports ? [] : data.outputs ?? ["out"]).map((id, index, handles) => (
        <Handle
          key={id}
          id={id}
          type="source"
          position={Position.Right}
          className="opacity-0"
          style={{ top: data.flowPorts ? "20%" : `${((index + 1) / (handles.length + 1)) * 100}%` }}
        />
      ))}
    </>
  );
}
function SystemBoundary({ data }: NodeProps<ContextNode>) {
  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`${data.item.kind === "Container" ? "Container" : "System"} boundary: ${data.item.name}`}
      title={`Double-click to return to ${data.item.kind === "Container" ? "Containers" : "Architecture"}`}
      onDoubleClick={(event) => { event.stopPropagation(); data.open?.(); }}
      onKeyDown={(event) => {
        if (event.key === "Enter") { event.preventDefault(); data.open?.(); }
      }}
      className="pointer-events-auto h-full rounded-md border border-dashed bg-transparent p-5 shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    >
      <p className="text-sm text-muted-foreground">{data.item.name}</p>
    </Card>
  );
}
function OrderedFlowEdge(props: EdgeProps) {
  const path = String(props.data?.path ?? "");
  const { x, y } = props.data?.labelPoint as { x: number; y: number };
  return <>
    <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={props.style} />
    <EdgeLabelRenderer>
      <Button
        variant="ghost"
        onClick={(event) => {
          event.stopPropagation();
          (props.data?.openFlow as (() => void) | undefined)?.();
        }}
        className="nodrag nopan absolute flex h-auto gap-1 rounded-full bg-background p-0.5"
        style={{
          transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
          width: Number(props.data?.labelWidth ?? 54),
          height: 24,
          pointerEvents: props.data?.opacity === 0 ? "none" : "all",
          opacity: Number(props.data?.opacity ?? 1),
          transition: "opacity 120ms ease",
        }}
        title={String(props.data?.detail ?? props.label)}
        aria-label={`View flow: ${String(props.data?.detail ?? props.label)}`}
      >
        {((props.data?.stepNumbers as number[]) ?? []).map((number) => (
          <Badge key={number} variant="outline" data-active={props.data?.active ? "true" : undefined} className={`flow-step-badge h-5 w-full justify-center rounded-full border-primary/60 px-1 text-[11px] font-semibold tabular-nums ${props.data?.active ? "bg-primary text-primary-foreground" : "bg-background text-foreground"}`}>
            {String(props.data?.transitionLabel ?? props.label ?? number)}
          </Badge>
        ))}
      </Button>
    </EdgeLabelRenderer>
  </>;
}
export const edgeTypes = { ordered: OrderedFlowEdge };
export const nodeTypes = { context: ContextRecord, boundary: SystemBoundary };
type DiagramBounds = { x: number; y: number; width: number; height: number };
export function FitContext({ bounds, frameKey, onReady, minZoom = 0.7 }: { bounds: DiagramBounds; frameKey: string; minZoom?: number; onReady: (ready: boolean) => void }) {
  const previousFrame = useRef("");
  const fitted = useRef(false);
  const { setViewport, viewportInitialized: ready } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  useEffect(() => {
    if (!ready || !width || !height) return;
    const frame = JSON.stringify([frameKey, bounds, minZoom, width, height]);
    if (previousFrame.current === frame) return;
    // Fit after the viewport has applied its new dimensions (including sidebar animation).
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      const initial = !fitted.current;
      previousFrame.current = frame;
      const viewport = getViewportForBounds(bounds, width, height, minZoom, 1, 0.06);
      void setViewport(viewport, { duration: initial || reducedMotion ? 0 : 360 }).then(() => {
        fitted.current = true;
        onReady(true);
      });
    }, !fitted.current || reducedMotion ? 0 : 120);
    return () => window.clearTimeout(timer);
  }, [ready, width, height, setViewport, bounds, frameKey, onReady, minZoom]);
  return null;
}

function RevealSelection({ request }: { request: { id: string; sequence: number } | null }) {
  const { getInternalNode, getViewport, setViewport, viewportInitialized } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  useEffect(() => {
    if (!request || !viewportInitialized || !width || !height) return;
    const node = getInternalNode(request.id);
    if (!node) return;
    const next = revealCard({ ...node.internals.positionAbsolute, width: node.measured.width ?? 240, height: node.measured.height ?? 88 }, getViewport(), width, height);
    if (next) void setViewport(next, { duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320 });
  }, [request, viewportInitialized, width, height, getInternalNode, getViewport, setViewport]);
  return null;
}

export function ViewControls({ bounds }: { bounds?: DiagramBounds }) {
  const flow = useReactFlow();
  const motion = (duration = 200) => ({
    duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration,
  });
  return (
    <Panel
      position="bottom-left"
      className="flex gap-1 rounded-md border bg-background p-1"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label="Zoom in"
        onClick={() => void flow.zoomIn(motion())}
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Zoom out"
        onClick={() => void flow.zoomOut(motion())}
      >
        <Minus />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Fit diagram"
        onClick={() => void (bounds
          ? flow.fitBounds(bounds, { padding: 0.06, ...motion(420) })
          : flow.fitView({ padding: 0.08, maxZoom: 1, ...motion(420) }))}
      >
        <Maximize />
      </Button>
    </Panel>
  );
}
// @forge:component
// id: dashboard_system_context
// name: System Context View
// description: Read-only architecture, container and component diagrams backed by the configured
//   repository snapshot.
// container: container:dashboard_browser
// responsibilities:
// - Display declared system context, containers and code-owned components with scoped flow connections.
// - Refresh model data with explicit loading, missing-data and stale-snapshot failure states.
// - Fit and center actual diagram bounds on navigation, geometry changes and canvas resize.
// verification:
//   required: []
// @forge:end
// @forge:code
// id: render_system_context
// name: Render System Context
// description: Load the canonical snapshot, render selectable architecture records and expose their
//   details and model findings.
// component: component:dashboard_system_context
// symbol: C1Page
// verification:
//   required: []
// @forge:end
export function C1Page({
  theme,
  headerActions,
  mode = "context",
  onOpenContainers,
  onOpenArchitecture,
  onOpenComponents,
}: {
  theme: "light" | "dark";
  mode?: "context" | "containers" | "components";
  onOpenComponents?: (id: string) => void;
  onOpenContainers?: () => void;
  onOpenArchitecture?: () => void;
  headerActions?: HTMLElement | null;
}) {
  const [containerRef] = useURLValue("container");
  const [layoutReady, setLayoutReady] = useState(false);
  useEffect(() => {
    setLayoutReady(false);
    setFocusRequest(null);
    setSelectionNotice("");
  }, [mode]);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [selected, setSelected] = useURLValue("record");
  const [loading, setLoading] = useState(() => !cachedModel());
  const [selectionNotice, setSelectionNotice] = useState("");
  const [cameraReset, setCameraReset] = useState(0);
  const [focusRequest, setFocusRequest] = useState<{ id: string; sequence: number } | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selectedFlow, setSelectedFlow] = useURLValue("flow", "", true);
  const [details, setDetails] = useURLValue("details", "container");
  const showFlow = details === "flow";
  const setShowFlow = (value: boolean | ((previous: boolean) => boolean)) => setDetails((typeof value === "function" ? value(showFlow) : value) ? "flow" : "container");
  const inspector = useRef<HTMLElement>(null);
  const [selectedEdge, setSelectedEdge] = useURLValue("handoff");
  const [ending, setEnding] = useURLValue("step");
  const selectedEnding = Number(ending) > 0 ? Number(ending) : undefined;
  const setSelectedEnding = (value: number | undefined) => setEnding(value ? String(value) : "");

  useEffect(() => {
    if (refresh === 0 && cachedModel()) {
      setSnapshot(cachedModel());
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function load() {
      try {
        const next = await loadSnapshot(controller.signal);
        createContextGraph(next);
        if (!controller.signal.aborted) {
          rememberModel(next);
          setSnapshot(next);

        }
      } catch (problem) {
        if (!controller.signal.aborted)
          setError(
            problem instanceof Error
              ? problem.message
              : "Unable to load the model.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);
  const records = useMemo(() => snapshot ? projectRecords(snapshot) : [], [snapshot]);
  const containers = records.filter((record) => record.kind === "Container");
  const owner = containers.find((record) => record.id === containerRef)
    ?? containers.find((record) => record.id === records.find((entry) => entry.id === selected)?.record.container)
    ?? containers.find((record) => record.id === records.find((entry) => entry.id === selectedFlow)?.record.scope)
    ?? containers.find((record) => records.some((entry) => entry.kind === "Component" && entry.record.container === record.id))
    ?? containers[0];
  const flows = records.filter((record) => record.kind === "Flow"
    && record.record.level === (mode === "components" ? "component" : "container")
    && record.record.scope === (mode === "components" ? owner?.id : `system:${(snapshot?.model.system as { id?: string })?.id}`));
  const activeFlow = flows.find((flow) => flow.id === selectedFlow);
  const expansion = mode === "components" ? activeFlow?.record.expands as { flow: string; step: string } | undefined : undefined;
  const parentFlow = records.find((record) => record.kind === "Flow" && record.record.level === "container" && record.id === expansion?.flow);
  const parentSteps = (parentFlow?.record.steps ?? []) as { id: string; name?: string }[];
  const parentStepIndex = parentSteps.findIndex((step) => step.id === expansion?.step);
  const flowSteps = (activeFlow?.record.steps ?? []) as { performs: string }[];
  const localPerformer = flowSteps.length && flowSteps.every((step) => step.performs === flowSteps[0].performs)
    ? records.find((record) => record.kind === "Component" && record.id === flowSteps[0].performs) : undefined;

  const graph = useMemo(
    () =>
      snapshot
        ? mode === "components"
          ? createComponentGraph(snapshot, owner?.id ?? "", activeFlow?.id ?? "")
          : mode === "containers"
          ? createContainerGraph(snapshot, activeFlow?.id ?? "")
          : createContextGraph(snapshot)
        : null,
    [snapshot, mode, owner?.id, activeFlow?.id],
  );
  useEffect(() => {
    if (!snapshot || loading || mode === "context") return;
    const steps = (activeFlow?.record.steps ?? []) as { id: string }[];
    const invalidFlow = Boolean(selectedFlow && !activeFlow);
    const invalidStep = Boolean(ending && (!/^\d+$/.test(ending) || Number(ending) < 1 || Number(ending) > steps.length));
    const invalidHandoff = Boolean(selectedEdge && !graph?.edges.some((edge) => edge.id === selectedEdge));
    if (!invalidFlow && !invalidStep && !invalidHandoff) return;
    setSelectionNotice(invalidFlow ? `This flow is no longer available. Showing ${mode === "components" ? "components" : "containers"} without a flow.` : "This step or connection is no longer available. The stale selection has been cleared.");
    const url = new URL(window.location.href);
    for (const key of ["step", "handoff"]) url.searchParams.delete(key);
    if (invalidFlow) { url.searchParams.delete("flow"); url.searchParams.delete("details"); }
    window.history.replaceState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [snapshot, loading, mode, activeFlow, selectedFlow, ending, selectedEdge, graph]);
  useEffect(() => {
    if (!graph || loading) return;
    setSelected((current) => {
      if (graph.items.some((record) => record.id === current)) return current;
      if (current) setCameraReset((value) => value + 1);
      return graph.items[0]?.id ?? "";
    });
  }, [graph, loading, setSelected]);
  const item =
    graph?.items.find((record) => record.id === selected) ?? graph?.items[0] ?? graph?.system;
  useEffect(() => {
    if (!showFlow) inspector.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [item?.id, activeFlow?.id, showFlow]);
  const participants = useMemo(() => new Set(
    ((activeFlow?.record.steps ?? []) as { performs: string }[]).map((step) => step.performs),
  ), [activeFlow]);
  const nodes = useMemo(
    () =>
      graph?.nodes.map((node) => ({
        ...node,
        style: {
          ...node.style,
          opacity: mode !== "context" && activeFlow && node.type !== "boundary" && !participants.has(node.id) ? 0.55 : 1,
        },
        data: {
          ...node.data,
          active: node.id === item?.id,
          inspect: (id: string) => {
            setSelected(id);
            setShowFlow(false);
            setSelectedEdge("");
            setSelectedEnding(undefined);
          },
          activeEnding: showFlow ? selectedEnding : undefined,
          openEnding: (number: number) => {
            setSelectedEdge("");
            setSelectedEnding(number);
            setShowFlow(true);
          },
          open: node.type === "boundary" ? (mode === "components" ? onOpenContainers : onOpenArchitecture) : node.data.item.kind === "System" ? onOpenContainers : node.data.item.kind === "Container" ? () => onOpenComponents?.(node.id) : undefined,
        },
      })) ?? [],
    [graph, item?.id, onOpenContainers, onOpenComponents, onOpenArchitecture, mode, activeFlow, participants, showFlow, selectedEnding],
  );
  const bounds = useMemo(() => {
    const points = [
      ...(graph?.nodes ?? []).flatMap((node) => [
        node.position,
        { x: node.position.x + Number(node.style?.width ?? 240), y: node.position.y + Number(node.style?.height ?? 88) },
      ]),
      ...(graph?.edges.flatMap((edge) => (edge.data?.route as { x: number; y: number }[]) ?? []) ?? []),
    ];
    const x = points.length ? Math.min(...points.map((point) => point.x)) : 0;
    const y = points.length ? Math.min(...points.map((point) => point.y)) : 0;
    return { x, y, width: Math.max(1, ...points.map((point) => point.x - x)), height: Math.max(1, ...points.map((point) => point.y - y)) };
  }, [graph]);
  const targetEdges = useMemo(() => graph?.edges ?? [], [graph]);
  const animatedEdges = useFlowTransition(targetEdges, JSON.stringify(bounds));
  // Keep outgoing handles alive until their fading arrows have been removed.
  const renderedNodes = useMemo(() => nodes.map((node) => {
    if (!node.data.ports) return node;
    const ports = [...node.data.ports];
    for (const edge of animatedEdges) {
      for (const type of ["source", "target"] as const) {
        const handle = type === "source" ? edge.sourceHandle : edge.targetHandle;
        if (edge[type] !== node.id || !handle || ports.some((port) => port.id === handle)) continue;
        ports.push({ id: handle, type, side: type === "source" ? "right" : "left", offset: 0.5 });
      }
    }
    return { ...node, data: { ...node.data, ports } };
  }), [nodes, animatedEdges]);
  const openFlow = () => {
    if (mode !== "context" && activeFlow) setShowFlow(true);
  };
  const selectedConnection = graph?.edges.find((edge) => edge.id === selectedEdge);
  const destinationStep = selectedEnding ? undefined : selectedConnection?.data?.targetStepNumber;
  const selectedStep = useMemo(() => selectedEnding ? [selectedEnding] :
    graph?.edges.find((edge) => edge.id === selectedEdge)?.data?.stepNumbers as number[] | undefined,
    [graph, selectedEdge, selectedEnding]);
  const openEdge = (id: string) => {
    setSelectedEdge(id);
    setSelectedEnding(undefined);
    openFlow();
  };
  const edgeActive = (edge: (typeof animatedEdges)[number]) => showFlow && (edge.id === selectedEdge ||
    (selectedEnding !== undefined && ((edge.data?.stepNumbers as number[] | undefined)?.includes(selectedEnding) || edge.data?.targetStepNumber === selectedEnding)));
  const interactiveEdges = animatedEdges.map((edge) => ({
    ...edge,
    className: `flow-connection ${edgeActive(edge) ? "is-highlighted" : ""}`,
    style: { ...edge.style, stroke: "color-mix(in srgb, var(--primary) calc(var(--flow-emphasis) * 100%), var(--muted-foreground))", strokeWidth: "calc(1.2 + var(--flow-emphasis) * 0.8)" },
    data: { ...edge.data, active: edgeActive(edge), openFlow: () => openEdge(edge.id) },
  }));
  const refreshButton = (
    <Button
      variant="outline"
      className="w-36"
      disabled={loading}
      onClick={() => setRefresh((value) => value + 1)}
    >
      <RefreshCw

      />
      Refresh model
    </Button>
  );
  const toolbar = <div className="flex shrink-0 items-center gap-2">{snapshot && item && <>
<ModelEvidence compact snapshot={snapshot} item={showFlow && activeFlow ? activeFlow : item} relatedRefs={showFlow && activeFlow ? [...participants, activeFlow.id] : [item.id]} />
              {mode !== "context" && (
                <div data-header-tools className="flex items-center gap-2">
                  {mode === "components" && <FlowPicker headerControl="container-picker" label="Container" allowClear={false} flows={containers.map((container) => {
                    const count = records.filter((record) => record.kind === "Component" && record.record.container === container.id).length;
                    return { ...container, detail: `${count} component${count === 1 ? "" : "s"}` };
                  })} value={owner?.id} onChange={(id) => {
                    const url = new URL(window.location.href);
                    url.searchParams.set("container", id);
                    for (const key of ["record", "flow", "details", "step", "handoff"]) url.searchParams.delete(key);
                    window.history.pushState({}, "", url);
                    window.dispatchEvent(new PopStateEvent("popstate"));
                    setSelectionNotice("");
                    setFocusRequest(null);
                  }} />}

                  <FlowPicker
                    headerControl="flow-picker"
                    label={mode === "components" ? "Component flow" : "Container flow"}
                    flows={flows}
                    value={activeFlow?.id}
                    onChange={(id) => {
                      setSelectionNotice("");
                      setFocusRequest(null);
                      setSelectedFlow(id);
                      setSelectedEdge("");
                      setSelectedEnding(undefined);
                      setShowFlow(false);
                    }}
                  />
                  <Button
                    data-header-control="flow-details"
                    variant="outline"
                    className="w-36 shrink-0"
                    disabled={!activeFlow}
                    onClick={() => setShowFlow((visible) => !visible)}
                  >
                    {showFlow ? (mode === "components" ? "Component details" : "Container details") : "Flow details"}
                  </Button>
                </div>
              )}
</>}{refreshButton}</div>;
  return (
    <section
      aria-label={mode === "components" ? "Components" : mode === "containers" ? "Containers" : "System context"}
      className="context-view min-w-0 space-y-6"
    >
      {headerActions
        ? createPortal(toolbar, headerActions)
        : headerActions === undefined
          ? toolbar
          : null}
      {selectionNotice && <Alert><AlertDescription className="flex items-center justify-between gap-3"><span role="status">{selectionNotice}</span><Button variant="ghost" size="sm" onClick={() => setSelectionNotice("")}>Dismiss</Button></AlertDescription></Alert>}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {snapshot
              ? "Refresh failed. Showing the last loaded snapshot. "
              : ""}
            {error}
          </AlertDescription>
        </Alert>
      )}
      {loading && !snapshot && (
        <p role="status" className="py-16 text-center text-muted-foreground">
          Loading system context…
        </p>
      )}
      {graph && !graph.system && (
        <p role="status" className="py-16 text-center text-muted-foreground">
          {mode === "components" ? "No containers documented. Add containers to the Forge model to explore their components." : "No system is documented in this model. Add a system record in .forge/system.yaml."}
        </p>
      )}
      {graph?.system && item && snapshot && (
        <>
          <div className="context-frame grid min-w-0 overflow-hidden rounded-md border lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="flex min-w-0 flex-col">
              <p className="shrink-0 border-b px-4 py-3 text-xs text-muted-foreground">{mode === "context" ? 'Select a record to inspect it. Open containers or components from its details.' : activeFlow ? 'Select a record or numbered connection to inspect this flow.' : flows.length ? 'Showing structure. Choose a flow in the top bar to follow its steps.' : `No ${mode === "components" ? "component" : "container"} flows documented${mode === "components" && owner ? ` for ${owner.name}` : ''}. Showing structure and ownership; runtime behavior is not inferred.`}</p>
              <div
                className="c1-canvas h-[clamp(360px,52svh,560px)] min-h-[360px] min-w-0 shrink-0 overflow-hidden"
                aria-label={
                  mode === "components" ? "Component diagram" : mode === "containers"
                    ? "Container diagram"
                    : "System context diagram"
                }
              >
                {graph.items.length === 0 ? <p role="status" className="p-8 text-sm text-muted-foreground">No {mode === "components" ? "components" : "containers"} documented for {graph.system.name}.</p> : <ReactFlowProvider key={mode}>
                  <ReactFlow
                    nodes={renderedNodes}
                    edges={mode !== "context" ? interactiveEdges : graph.edges}
                    onEdgeClick={(_event, edge) => openEdge(edge.id)}
                    onPaneClick={openFlow}
                    onNodeClick={(_event, node) => {
                      if (node.type === "boundary") openFlow();
                    }}
                    className={mode !== "context" && layoutReady ? "flow-layout" : undefined}
                    nodeTypes={nodeTypes}
                    edgeTypes={edgeTypes}
                    colorMode={theme}
                    proOptions={{ hideAttribution: true }}
                    minZoom={0.03}
                    maxZoom={1.8}
                    nodesDraggable={false}
                    nodesConnectable={false}
                    nodesFocusable={false}
                    edgesFocusable={false}
                    elementsSelectable={false}
                    deleteKeyCode={null}
                    zoomOnDoubleClick={false}
                  >
                    <FitContext minZoom={0.03} bounds={bounds} frameKey={`${mode}:${mode === "components" ? owner?.id : ""}:${activeFlow?.id ?? ""}:${cameraReset}`} onReady={setLayoutReady} />
                    <RevealSelection request={focusRequest} />
                    <ViewControls bounds={bounds} />
                    {mode === "components" && localPerformer && <Panel position="top-left"><Badge variant="outline" className="bg-background font-normal text-muted-foreground">{flowSteps.length} {flowSteps.length === 1 ? "step" : "steps"} within {localPerformer.name}</Badge></Panel>}
                  </ReactFlow>
                </ReactFlowProvider>}
              </div>
            </div>
            <aside
              ref={inspector}
              aria-label="Record details"
              className="min-w-0 space-y-5 border-t p-4 lg:border-t-0 lg:border-l lg:p-5"
            >
              {showFlow && activeFlow ? (
                <>
                  <p className="text-base font-medium">{activeFlow.name}</p>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {activeFlow.description}
                  </p>
                  {expansion && <div className="space-y-1 text-sm">
                    <p className="font-medium">Expands</p>
                    {parentFlow && parentStepIndex >= 0 ? <Button asChild variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left font-normal underline decoration-primary/50 underline-offset-4">
                      <a href={`?page=Containers&flow=${encodeURIComponent(parentFlow.id)}&details=flow&step=${parentStepIndex + 1}`}>{parentFlow.name} · {parentStepIndex + 1}. {parentSteps[parentStepIndex].name ?? parentSteps[parentStepIndex].id}</a>
                    </Button> : <p className="text-muted-foreground">Referenced container-flow step is unavailable in this snapshot.</p>}
                  </div>}
                  <dl className="space-y-5 text-sm">
                    <div>
                      <dt className="mb-1 font-medium">Trigger</dt>
                      <dd className="leading-6 text-muted-foreground">
                        {String(
                          (
                            activeFlow.record.trigger as {
                              description?: string;
                            }
                          )?.description ?? "Not documented.",
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="mb-1 font-medium">Outcomes</dt>
                      <dd>
                        <ul className="list-disc space-y-2 pl-4 text-muted-foreground">
                          {((activeFlow.record.outcomes as string[]) ?? []).map(
                            (outcome) => (
                              <li key={outcome}>{outcome}</li>
                            ),
                          )}
                        </ul>
                      </dd>
                    </div>
                  </dl>
                  <p className="text-sm font-medium">Steps</p>
                  <FlowStepHighlights source={selectedStep?.[0]} destination={typeof destinationStep === "number" ? destinationStep : undefined}>
                  <ol aria-label="Flow steps" className="list-decimal space-y-5 pl-5 text-sm marker:text-muted-foreground">
                    {(
                      (activeFlow.record.steps ?? []) as {
                        id: string;
                        name: string;
                        description: string;
                        performs: string;
                        next: { step: string; condition?: string }[];
                        parallel?: { branches: string[]; join: string };
                      }[]
                    ).map((step, index, steps) => {
                      const destination = (id: string) => {
                        const target = steps.findIndex((entry) => entry.id === id);
                        return target < 0 ? id : `${target + 1}. ${steps[target].name}`;
                      };
                      const branches = (step.next ?? []).filter(
                        (next) => next.condition || step.next.length > 1 ||
                          next.step !== steps[index + 1]?.id,
                      );
                      return (
                      <li key={step.id}
                        aria-current={selectedStep?.includes(index + 1) ? "step" : undefined}
                        data-highlight={selectedStep?.includes(index + 1) ? "source" : destinationStep === index + 1 ? "destination" : undefined}
                        className="flow-step space-y-2 rounded-sm px-3 py-2.5">
                        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          <Button variant="ghost" className="h-auto justify-start whitespace-normal p-0 text-left font-medium hover:bg-transparent hover:text-primary"
                            aria-label={`Inspect step ${index + 1}: ${step.name}`}
                            onClick={() => {
                              setSelectedEdge("");
                              setSelectedEnding(index + 1);
                              setSelected(step.performs);
                              setFocusRequest((previous) => ({ id: step.performs, sequence: (previous?.sequence ?? 0) + 1 }));
                              setShowFlow(true);
                            }}>{step.name}</Button>
                          <span className="text-xs text-muted-foreground">
                            {graph.items.find(
                              (record) => record.id === step.performs,
                            )?.name ?? step.performs}
                          </span>
                        </p>
                        <p className="leading-6 text-muted-foreground">
                          {step.description}
                        </p>
                        {branches.length > 0 && (
                          <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-muted-foreground">
                            {branches.map((next) => (
                              <li key={next.step + next.condition}
                                data-highlight={selectedConnection?.data?.sourceStep === step.id && selectedConnection?.data?.targetStep === next.step ? "branch" : undefined}
                                className="flow-branch rounded-sm px-1 py-0.5">
                                <div className="flex items-start gap-2">
                                {step.next.length > 1 && (
                                  <Badge variant="outline" className="mt-0.5 shrink-0 border-primary/60 px-1 text-[10px]">{flowBranchLabel(index + 1, step.next.indexOf(next))}</Badge>
                                )}
                                <span className="min-w-0">{next.condition ? `${next.condition} → ` : "Go to "}{destination(next.step)}</span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                        {step.parallel && (
                          <div className="space-y-1 text-xs leading-5 text-muted-foreground">
                            <p className="font-medium text-foreground">In parallel</p>
                            <ul className="list-disc space-y-1 pl-4">
                              {step.parallel.branches.map((branch, branchIndex) => (
                                <li key={branch}
                                  data-highlight={selectedConnection?.data?.sourceStep === step.id && selectedConnection?.data?.targetStep === branch ? "branch" : undefined}
                                  className="flow-branch rounded-sm px-1 py-0.5">
                                  <div className="flex items-start gap-2">
                                  <Badge variant="outline" className="mt-0.5 shrink-0 border-primary/60 px-1 text-[10px]">{flowBranchLabel(index + 1, (step.next?.length ?? 0) + branchIndex)}</Badge>
                                  <span className="min-w-0">{destination(branch)}</span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                            <p>Rejoin at {destination(step.parallel.join)}</p>
                          </div>
                        )}
                      </li>
                    );
                    })}
                  </ol>
                  </FlowStepHighlights>
                </>
              ) : (
                <>
                  <p className="text-base font-medium">{item.name}</p>
                  <div className="flex flex-wrap items-center gap-3">
                    {item.kind === "System" && onOpenContainers && <Button variant="outline" size="sm" onClick={onOpenContainers}>Open containers</Button>}
                    {item.kind === "Container" && onOpenComponents && <Button variant="outline" size="sm" onClick={()=>onOpenComponents(item.id)}>Open components</Button>}
                    <ModelEvidence snapshot={snapshot} item={item} relatedRefs={[]} sourceOnly sourceLabel="View source" />
                  </div>
                  <dl className="space-y-5 text-sm">
                    {Object.entries(
                      item.kind === "Component" ? {
                        Description: item.description,
                        Responsibilities: item.record.responsibilities,
                        Container: owner?.name,
                        ...(item.record.parent_component ? { "Parent component": records.find((record) => record.id === item.record.parent_component)?.name ?? item.record.parent_component } : {}),
                        Interfaces: (item.record.interfaces as { name: string; kind: string; description: string; entrypoint?: string; inputs?: string[]; outputs?: string[] }[] | undefined)?.map((entry) => [entry.name + " · " + entry.kind, entry.description, entry.entrypoint, entry.inputs?.length ? "Inputs: " + entry.inputs.join(", ") : "", entry.outputs?.length ? "Outputs: " + entry.outputs.join(", ") : ""].filter(Boolean).join("\n")),

                      } : item.kind === "Container"
                        ? {
                            Kind: item.record.kind,
                            Technology: item.record.technology,
                            Responsibilities: item.record.responsibilities,
                            "Source roots":
                              (
                                item.record.source_roots as string[] | undefined
                              )?.join("\n") || "None documented.",
                          }
                        : item.kind === "System"
                          ? {
                              Purpose: item.record.purpose,
                              Boundary: item.record.boundary,
                            }
                          : item.kind === "Actor"
                            ? { Kind: item.record.kind, Role: item.record.role }
                            : {
                                Purpose: item.record.purpose,
                                Interaction: item.record.interaction,
                              },
                    ).map(([label, value]) => (
                      <div key={label}>
                        <dt className="mb-1 font-medium">{label}</dt>
                        <dd className="whitespace-pre-wrap break-words leading-6 text-muted-foreground">
                          {Array.isArray(value) && value.length ? (
                            <ul className="list-disc space-y-2 pl-4">
                              {value.map((entry, index) => (
                                <li key={index}>{String(entry)}</li>
                              ))}
                            </ul>
                          ) : String(value && !Array.isArray(value) ? value : "Not documented.")}
                        </dd>
                      </div>
                    ))}
                    {item.kind === "Component" && <div>
                      <dt className="mb-1 font-medium">Code</dt>
                      <dd className="leading-6 text-muted-foreground">
                        {records.some((record) => record.kind === "Code" && record.record.component === item.id)
                          ? <ul className="list-disc space-y-2 pl-4">{records.filter((record) => record.kind === "Code" && record.record.component === item.id).map((code) => <li key={code.id}><ModelEvidence snapshot={snapshot} item={code} relatedRefs={[code.id]} sourceOnly /></li>)}</ul>
                          : "Not documented."}
                      </dd>
                    </div>}
                    {item.kind === "External system" && (
                      <div>
                        <dt className="mb-1 font-medium">Documentation</dt>
                        <dd className="text-muted-foreground">
                          {typeof item.record.documentation_url === "string" &&
                          /^https?:\/\//i.test(
                            item.record.documentation_url,
                          ) ? (
                            <Button
                              asChild
                              variant="link"
                              className="h-auto max-w-full whitespace-normal p-0 text-left font-normal text-foreground underline decoration-primary/60 underline-offset-4"
                            >
                              <a
                                href={item.record.documentation_url}
                                target="_blank"
                                rel="noreferrer"
                                className="break-all"
                              >
                                {item.record.documentation_url}
                              </a>
                            </Button>
                          ) : (
                            "Not documented."
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
