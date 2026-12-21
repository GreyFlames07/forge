import { DecisionLedger } from "./decision-ledger";
import { loadSnapshot } from "./snapshot-provider";
import { cachedModel, rememberModel } from "./model-cache";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ReactFlow, ReactFlowProvider, Handle, Position, MarkerType, type Node, type NodeProps, type Edge, type EdgeProps, BaseEdge, EdgeLabelRenderer, useUpdateNodeInternals } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { GitBranch, Box, RefreshCw, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { FitContext, ViewControls } from "./c1-page";
import { ModelEvidence } from "./model-evidence";
import { projectRecords, type Snapshot, type Item } from "./data";
import { decisionLinks, filterDecisions, type DecisionLink } from "./decision-model";
import { layoutDecisions, influencePath, type RecordPort, type Point } from "./decision-graph";
import { useURLValue } from "./url-state";
import { useDataViewTransition } from "./use-data-view-transition";

type DecisionNode = Node<{ label: string; kind: string; selected: boolean; ports: RecordPort[]; inspect: () => void }, "decisionRecord">;
function DecisionRecord({ id, data }: NodeProps<DecisionNode>) {
  const update = useUpdateNodeInternals();
  useEffect(() => { update(id); }, [id, data.ports, update]);
  const positions = { left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom };
  return <>
    {data.ports.map((port) => <Handle key={port.id} id={port.id} type={port.type} position={positions[port.side]} className="opacity-0" style={port.side === "left" || port.side === "right" ? { top: `${port.offset * 100}%` } : { left: `${port.offset * 100}%` }} />)}
    <Button variant="outline" style={{ pointerEvents: "auto" }} onClick={(event) => { event.stopPropagation(); data.inspect(); }} aria-label={`Inspect ${data.label}`} aria-pressed={data.selected} className={`context-record nodrag nopan flex h-full w-full flex-col items-start justify-center gap-2 whitespace-normal bg-background px-4 text-left shadow-none ${data.selected ? "border-primary" : ""}`}>
      <span className="flex w-full items-center gap-2"><Box className="size-4 shrink-0 text-muted-foreground" /><span className="line-clamp-2 break-words">{data.label}</span></span>
      <span className="text-xs font-normal text-muted-foreground">{data.kind}</span>
    </Button>
  </>;
}
function InfluenceEdge(props: EdgeProps) {
  const data = props.data as { points: Point[]; labelX: number; labelY: number; label: string; active: boolean; dimmed: boolean; inspect: () => void };
  return <>
    <BaseEdge id={props.id} path={influencePath(data.points)} markerEnd={props.markerEnd} style={props.style} interactionWidth={20} />
    <EdgeLabelRenderer>
      <div className="nodrag nopan absolute rounded-md bg-background" style={{ pointerEvents: "all", transform: `translate(-50%, -50%) translate(${data.labelX}px, ${data.labelY}px)` }}>
        <Button variant="outline" title={data.label} aria-label={`Inspect ${data.label}`} aria-pressed={data.active} onClick={(event) => { event.stopPropagation(); data.inspect(); }} className={`h-8 w-[180px] justify-start gap-2 bg-background dark:bg-background px-2 text-xs shadow-none ${data.active ? "border-primary" : ""}`} style={{ opacity: data.dimmed ? .4 : 1, transition: "opacity 180ms ease" }}><GitBranch className="size-3 shrink-0" /><span className="truncate">{data.label}</span></Button>
      </div>
    </EdgeLabelRenderer>
  </>;
}
const nodeTypes = { decisionRecord: DecisionRecord };
const edgeTypes = { influence: InfluenceEdge };
const ready = () => {};
// @forge:component
// id: dashboard_decisions_view
// name: Decisions Explorer
// description: Read-only declared decision influences between model records, with a chart, matrix
//   and inline source context.
// container: container:dashboard_browser
// responsibilities:
// - Present authored decision endpoints and reasoning without inferring runtime flows or transitive
//   influence.
// - Distinguish active, superseded and unresolved references while preserving selection across views.
// verification:
//   required: []
// @forge:end
// @forge:code
// id: render_decisions_explorer
// name: Render Decisions Explorer
// description: Inspect a readable selected decision, expand to the full chart or focus an endpoint,
//   and retain selection through a trace ledger, searchable chart and relationship matrix with inline context.
// component: component:dashboard_decisions_view
// symbol: DecisionsPage
// verification:
//   required: []
// @forge:end
export function DecisionsPage({ theme, headerActions }: { theme: "light" | "dark"; headerActions?: HTMLElement | null }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !cachedModel());
  const [refresh, setRefresh] = useState(0);
  const [selection, select] = useURLValue("decision");
  const [requestedView, setView] = useURLValue("decisionView", "ledger");
  const { view, phase } = useDataViewTransition(requestedView);
  const [status, setStatus] = useURLValue("decisionStatus", "active");
  const [search, setSearch] = useState("");
  const [focusRef, setFocusRef] = useState<string | null>(null);
  const [chartScope, setChartScope] = useURLValue('decisionScope','selected');
  const [endpoint, setEndpoint] = useState<Item | null>(null);
  useEffect(() => {
    if (refresh === 0 && cachedModel()) {
      setSnapshot(cachedModel());
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true); setError("");
    void (async () => {
      try {
        const next = await loadSnapshot(controller.signal);
        projectRecords(next);
        if (!controller.signal.aborted) { rememberModel(next); setSnapshot(next); }
      } catch (problem) { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Model unavailable."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [refresh]);
  const links = useMemo(() => snapshot ? decisionLinks(snapshot) : [], [snapshot]);
  const visible = useMemo(() => filterDecisions(links, status, search), [links, status, search]);
  const selected = visible.find((link) => link.item.id === selection) ?? visible[0];
  const inspect = (link: DecisionLink, record?: Item) => { select(link.item.id); setEndpoint(record ?? null); if (focusRef && link.from !== focusRef && link.to !== focusRef) setFocusRef(null); };
  const graphLinks = useMemo(() => focusRef ? visible.filter((link) => link.from === focusRef || link.to === focusRef) : chartScope === 'all' ? visible : selected ? [selected] : [], [visible, focusRef, chartScope, selected]);
  const graph = useMemo(() => layoutDecisions(graphLinks), [graphLinks]);
  const emphasized = new Set(graphLinks.filter((link) => endpoint ? link.from === endpoint.id || link.to === endpoint.id : link.item.id === selected?.item.id).map((link) => link.item.id));
  const connectedIds = new Set(graph.edges.filter((edge) => emphasized.has(edge.id)).flatMap((edge) => [edge.source, edge.target]));
  const nodes: DecisionNode[] = graph.records.map((record) => ({ id: record.id, type: "decisionRecord", position: { x: record.x, y: record.y }, style: { width: record.width, height: record.height, opacity: connectedIds.size && !connectedIds.has(record.id) ? .3 : 1, transition: "opacity 180ms ease" }, data: { label: record.label, kind: record.kind, ports: record.ports, selected: endpoint ? endpoint.id === record.item?.id : connectedIds.has(record.id), inspect: () => { const link = graph.edges.find((edge) => edge.source === record.id || edge.target === record.id)?.link; if (link) inspect(link, record.item); } } }));
  const edges: Edge[] = graph.edges.map((edge) => {
    const active = emphasized.has(edge.id);
    const color = active ? "var(--primary)" : "var(--muted-foreground)";
    return { id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle, type: "influence", markerEnd: { type: MarkerType.ArrowClosed, color }, style: { stroke: color, strokeWidth: active ? 1.6 : 1.2, opacity: emphasized.size && !active ? .25 : 1, transition: "opacity 180ms ease, stroke 180ms ease", strokeDasharray: edge.link.supersededBy.length ? "5 4" : undefined }, data: { decision: edge.id, points: edge.points, labelX: edge.labelX, labelY: edge.labelY, label: edge.link.item.name, active, dimmed: emphasized.size > 0 && !active, inspect: () => inspect(edge.link) } };
  });
  const bounds = graph.bounds;
  const fromRefs = [...new Set(visible.map((link) => link.from))];
  const toRefs = [...new Set(visible.map((link) => link.to))];
  const label = (ref: string) => visible.find((link) => link.from === ref)?.source?.name ?? visible.find((link) => link.to === ref)?.target?.name ?? ref;
  const refreshButton = <Button variant="outline" className="max-sm:w-9 max-sm:p-0" aria-label={error ? "Retry" : "Refresh model"} disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw /><span className="hidden sm:inline">{error ? "Retry" : "Refresh model"}</span></Button>;
  const decisionDetails = snapshot ? <section aria-label="Decision details" data-endpoint={endpoint ? "true" : undefined} className="decision-inline-details space-y-4" key={`${selected?.item.id}:${endpoint?.id}`}>

          {selected ? endpoint ? <>
            <Button variant="ghost" className="h-auto p-0 text-xs" onClick={() => setEndpoint(null)}>← Back to decision</Button>
            <div className="space-y-2"><h2 className="text-base font-medium">{endpoint.name}</h2><Badge variant="outline">{endpoint.kind}</Badge></div>
            <p className="text-sm leading-6 text-muted-foreground">{endpoint.description || "No description documented."}</p>
            <p className="break-all text-xs text-muted-foreground">{endpoint.id}</p>
            <ModelEvidence snapshot={snapshot} item={endpoint} relatedRefs={[endpoint.id]} sourceOnly sourceLabel="View source" />
            <div className="space-y-2 border-t pt-4"><h3 className="text-sm">Connected decisions</h3>{links.filter((link) => link.from === endpoint.id || link.to === endpoint.id).map((link) => <Button key={link.item.id} variant="link" className="h-auto w-full justify-start whitespace-normal p-0 text-left" onClick={() => { setStatus("all"); setSearch(""); inspect(link); }}>{link.item.name}</Button>)}</div>
          </> : <>
            <div className="space-y-2"><h2 className="text-base font-medium">{selected.item.name}</h2><Badge variant="outline">{selected.supersededBy.length ? "Superseded" : "Active"}</Badge></div>
            <div className="space-y-2 text-sm">{[{ ref: selected.from, item: selected.source }, { ref: selected.to, item: selected.target }].map((entry, index) => <div key={index} className="space-y-2">{index === 1 && <ArrowDown aria-label="Influences" className="mx-auto size-4 text-muted-foreground" />}{entry.item ? <Button variant="outline" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => setEndpoint(entry.item!)}>{entry.item.name}<span className="ml-auto text-xs text-muted-foreground">{entry.item.kind}</span></Button> : <p className="break-words text-muted-foreground">{entry.ref}<span className="block text-xs">{selected.supersededBy.length ? "Historical target unavailable in this snapshot" : "Unresolved reference"}</span></p>}</div>)}</div>
            <p className="text-xs leading-5 text-muted-foreground">An explained link from the first record to the second. The arrow represents design influence, not a runtime call.</p>
            <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{selected.item.description || "No reasoning documented."}</p>
            {selected.supersededBy.length > 0 && <div className="space-y-2 border-t pt-4"><h3 className="text-sm">Replaced by</h3>{selected.supersededBy.map((replacement) => <Button key={replacement.id} variant="link" className="h-auto whitespace-normal p-0 text-left" onClick={() => { setStatus("all"); setSearch(""); select(replacement.id); }}>{replacement.name}</Button>)}</div>}
            <p className="text-xs text-muted-foreground">{selected.item.freshness}</p>
            {selected.item.file && <p className="break-all font-mono text-xs text-muted-foreground">{selected.item.file}{selected.item.line ? `:${selected.item.line}` : ""}</p>}
            <dl className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">{["updated_at", "reviewed_at", "reviewed_revision"].filter(key => typeof selected.item.record[key] === "string").map(key => <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd className="break-all">{String(selected.item.record[key])}</dd></div>)}</dl>
            <ModelEvidence snapshot={snapshot} item={selected.item} relatedRefs={[selected.item.id, selected.from, selected.to]} sourceOnly sourceLabel="View source" />
          </> : <p className="text-sm text-muted-foreground">No decision selected.</p>}

  </section> : null;
  const toolbar = <div className="flex shrink-0 items-center gap-2">{snapshot && <>
        {selected ? <ModelEvidence compact snapshot={snapshot} item={selected.item} relatedRefs={[selected.item.id, selected.from, selected.to]} /> : <span className="mr-auto text-sm text-muted-foreground">{links.length} decisions</span>}
        <div data-header-tools className="flex items-center gap-2"><Select value={status} onValueChange={(value) => { setStatus(value); select(""); setEndpoint(null); setFocusRef(null); }}><SelectTrigger data-header-control="decision-status" aria-label="Decision status" className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="superseded">Superseded</SelectItem><SelectItem value="all">All decisions</SelectItem></SelectContent></Select>
        <Tabs data-header-control="decision-view" value={requestedView} onValueChange={setView}><TabsList aria-label="Decision view" className="h-9" style={{ minWidth: "max-content" }}><TabsTrigger value="ledger">Ledger</TabsTrigger><TabsTrigger value="diagram">Chart</TabsTrigger><TabsTrigger value="matrix">Matrix</TabsTrigger></TabsList></Tabs></div>
      </>}{refreshButton}</div>;
  return <section aria-label="Decisions explorer" className="context-view decisions-view min-w-0 space-y-4">
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && " Showing the last loaded snapshot."}</AlertDescription></Alert>}
    {!snapshot ? <p role="status">{loading ? "Loading decisions…" : "No model loaded."}</p> : <>

      <div className="context-frame decision-workspace flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-sm border">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-3 border-b p-3"><Input aria-label="Search decisions" placeholder="Search decisions or records…" value={search} onChange={(event) => { setSearch(event.target.value); setEndpoint(null); setFocusRef(null); }} className="min-w-40 max-w-xs flex-1" />{view === 'diagram' && <><Button variant="outline" size="sm" onClick={()=>{setChartScope(focusRef || chartScope !== 'all' ? 'all' : 'selected');setFocusRef(null);}}>{focusRef || chartScope !== 'all' ? 'Show all' : 'Selected decision'}</Button><Button variant="outline" size="sm" disabled={!endpoint} onClick={() => {setChartScope('all');setFocusRef(endpoint?.id ?? null);}}>Focus record</Button></>}<div className="sm:hidden"><Select value={status} onValueChange={value => { setStatus(value); select(""); setEndpoint(null); }}><SelectTrigger aria-label="Filter decision status" className="w-36"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="superseded">Superseded</SelectItem><SelectItem value="all">All decisions</SelectItem></SelectContent></Select></div><span className="ml-auto text-xs text-muted-foreground">{view === "diagram" ? graphLinks.length : visible.length} of {links.length}</span></div>
          <div className="data-view-panel flex min-h-0 flex-1 flex-col" data-phase={phase}>
          {!visible.length ? <p role="status" className="p-6 text-sm text-muted-foreground">{links.length ? "No decisions match these filters." : "No decisions documented in this model."}</p> : view === "ledger" ? <DecisionLedger links={visible} selected={selected} inspect={inspect} details={decisionDetails}/> : view === "matrix" ? <div className="min-h-0 overflow-auto"><Table aria-label="Decision influence matrix">
            <TableHeader><TableRow><TableHead className="sticky left-0 z-10 min-w-44 bg-background">From / To →</TableHead>{toRefs.map((ref) => <TableHead key={ref} className="min-w-48 whitespace-normal" title={ref}>{label(ref)}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{fromRefs.map((from) => <TableRow key={from}><TableHead scope="row" title={from} className="sticky left-0 z-10 bg-background whitespace-normal">{label(from)}</TableHead>{toRefs.map((to) => <TableCell key={to} className="align-top"><div className="flex flex-col items-start gap-2">{visible.filter((link) => link.from === from && link.to === to).map((link) => <Button key={link.item.id} variant={selected?.item.id === link.item.id ? "secondary" : "ghost"} aria-pressed={selected?.item.id === link.item.id} className="h-auto max-w-64 whitespace-normal text-left text-xs" onClick={() => inspect(link)}>{link.item.name}{link.supersededBy.length ? " (superseded)" : ""}</Button>)}</div></TableCell>)}</TableRow>)}</TableBody>
          </Table></div> : <div aria-label="Decision chart" className="c1-canvas min-h-[360px] min-w-0 flex-1 overflow-hidden"><ReactFlowProvider><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode={theme} proOptions={{ hideAttribution: true }} minZoom={.001} maxZoom={1.8} nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false} deleteKeyCode={null} zoomOnDoubleClick={false} onEdgeClick={(_, edge) => { const link = visible.find((entry) => entry.item.id === edge.data?.decision); if (link) inspect(link); }}>
            <FitContext bounds={bounds} minZoom={.7} frameKey={graphLinks.map((link) => link.item.id).join("|")} onReady={ready} /><ViewControls bounds={bounds} />
          </ReactFlow></ReactFlowProvider></div>}
          </div>
        </div>
        {view !== "ledger" && selected && <div className="decision-inline-panel shrink-0 overflow-auto border-t p-5">{decisionDetails}</div>}

      </div>
    </>}
  </section>;
}
