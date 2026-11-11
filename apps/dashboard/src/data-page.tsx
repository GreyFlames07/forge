import { structureFields } from "./data-model";
import { loadSnapshot } from "./snapshot-provider";
import { cachedModel, rememberModel } from "./model-cache";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ReactFlow, ReactFlowProvider, Handle, Position, useUpdateNodeInternals, type NodeProps, Panel, BaseEdge, EdgeText, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Box, Braces, RefreshCw, ArrowUpDown, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ModelEvidence } from "./model-evidence";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FitContext, ViewControls } from "./c1-page";
import { projectRecords, type Item, type Snapshot } from "./data";
import { createDataGraph, entityStructures, entityStorage, dataKinds, formatDataType, type DataField, type DataNode, type DataScope } from "./data-model";
import { useURLValue } from "./url-state";
import { useDataViewTransition } from "./use-data-view-transition";

function DataRecord({ id, data }: NodeProps<DataNode>) {
  const update = useUpdateNodeInternals();
  useEffect(() => { update(id); }, [id, data.ports, update]);
  const Icon = data.item.kind === "Entity" ? Box : Braces;
  return <>
    {data.ports?.map((port) => <Handle key={port.id} id={port.id} type={port.type} position={{ left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom }[port.side]} className="opacity-0" style={port.side === "top" || port.side === "bottom" ? { left: `${port.offset * 100}%` } : { top: `${port.offset * 100}%` }} />)}
    <Button variant="outline" aria-label={`Inspect ${data.item.name}`} aria-pressed={data.active}
      style={{ pointerEvents: "auto" }}
      onClick={(event) => { event.stopPropagation(); data.inspect(data.item.id); }}
      className={`context-record nodrag nopan block h-full w-full overflow-hidden whitespace-normal bg-background p-0 text-left shadow-none ${data.active ? "border-primary" : ""}`}>
      <span className="flex h-[59px] items-center gap-2 border-b px-4"><Icon className="size-4 shrink-0 text-muted-foreground" /><span className={data.compact ? "text-sm font-medium leading-5" : "truncate text-base font-medium"}>{data.item.name}</span>{data.item.kind === "Data structure" && <span className="ml-auto text-xs font-normal text-muted-foreground">Structure</span>}</span>
      {data.compact ? <span className="block px-4 py-2 text-xs font-normal text-muted-foreground">{data.fields.length} fields · Select to inspect</span> : data.fields.length ? <>
        {data.fields.slice(0, 6).map((field) => <span key={field.name} className="grid h-[30px] grid-cols-2 items-center gap-3 px-4 text-xs font-normal">
          <span className="truncate">{field.name}{field.required ? "" : "?"}</span>
          <span className="truncate text-right text-muted-foreground" title={formatDataType(field.type, data.records)}>{formatDataType(field.type, data.records)}</span>
        </span>)}
        {data.fields.length > 6 && <span className="block px-4 py-1 text-xs font-normal text-muted-foreground">+{data.fields.length - 6} fields in sidebar</span>}
      </> : <span className="block px-4 py-3 text-xs font-normal text-muted-foreground">{data.structure ? (Array.isArray((data.structure.record.definition as { fields?: unknown[] })?.fields) ? "No fields documented" : "Definition in source or document") : "No structure documented"}</span>}
    </Button>
  </>;
}
/** UML association: field role on the line, known multiplicity at the referenced end. */
function AssociationEdge(props: EdgeProps) {
  const [path, pathLabelX, pathLabelY] = getSmoothStepPath({ ...props, offset: Number(props.data?.loopOffset ?? 20), borderRadius: 10 });
  const loopOffset = Number(props.data?.loopOffset ?? 0);
  const labelX = loopOffset ? props.sourceX + loopOffset : pathLabelX;
  const labelY = loopOffset ? (props.sourceY + props.targetY) / 2 : pathLabelY;
  const multiplicity = props.data?.multiplicity as string | undefined;
  const targetLabelX = props.targetX + (props.targetPosition === Position.Left ? -26 : 26);
  return <>
    <BaseEdge id={props.id} path={path} style={props.style} />
    <EdgeText x={labelX} y={labelY} label={props.label} labelStyle={{ fill: "var(--muted-foreground)", fontSize: 12 }} labelBgStyle={{ fill: "var(--background)" }} labelBgPadding={[5, 3]} />
    {multiplicity && <EdgeText x={targetLabelX} y={props.targetY + (loopOffset ? 13 : -13)} label={multiplicity} labelStyle={{ fill: "var(--foreground)", fontSize: 12 }} labelBgStyle={{ fill: "var(--background)" }} labelBgPadding={[3, 2]} />}
  </>;
}
const edgeTypes = { association: AssociationEdge };
const nodeTypes = { dataRecord: DataRecord };
function InspectorSection({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return <Collapsible defaultOpen={defaultOpen} className="border-t pt-3">
    <CollapsibleTrigger asChild><Button variant="ghost" className="group h-auto w-full justify-between px-0 py-1 text-left text-sm has-[>svg]:px-0">{title}<ChevronDown className="size-3 shrink-0 transition-transform group-data-[state=open]:rotate-180" /></Button></CollapsibleTrigger>
    <CollapsibleContent className="space-y-3 pt-3">{children}</CollapsibleContent>
  </Collapsible>;
}
const ready = () => {};

// @forge:component
// id: dashboard_data_view
// name: Data Explorer
// description: One read-only view of entities, structures and storage from the configured Forge snapshot.
// container: container:dashboard_browser
// responsibilities:
// - Display only declared data relationships and inspect lifecycle, fields, storage and source evidence.
// - Switch between searchable entity diagrams and tables while retaining structure inspection and unassigned structures.
// @forge:end
// @forge:code
// id: render_data_explorer
// name: Render Data Explorer
// description: Load the canonical data model and present searchable records, relationships and source-linked details.
// component: component:dashboard_data_view
// symbol: DataPage
// @forge:end
export function DataPage({ theme, headerActions }: { theme: "light" | "dark"; headerActions?: HTMLElement | null }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [selection, select] = useURLValue("data");
  const [requestedView, setView] = useURLValue("dataView", "diagram");
  const { view, phase } = useDataViewTransition(requestedView);
  const [scopeValue, setScope] = useURLValue("dataScope", "business");
  const scope: DataScope = ["business", "technical", "entities", "unassigned", "structures", "all"].includes(scopeValue) ? scopeValue as DataScope : "business";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: "name" | "owner" | "structure" | "storage"; descending: boolean }>({ key: "name", descending: false });
  const [structureId, setStructureId] = useState("");

  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(() => !cachedModel());
  const [error, setError] = useState("");
  const inspector = useRef<HTMLElement>(null);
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
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Unable to load the model.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [refresh]);
  const graph = useMemo(() => snapshot ? createDataGraph(snapshot, selection, scope, search) : null, [snapshot, selection, scope, search, view]);
  // Follow explicit record links into the scope that contains them.
  useEffect(() => {
    if (!graph || !selection || graph.items.some(entry => entry.id === selection)) return;
    const selected = graph.records.find(entry => entry.id === selection);
    const owner = graph.entities.find(entry => entry.record.canonical_structure === selection);
    if (owner && view !== "table") { select(owner.id); return; }
    if (selected?.kind === "Entity") setScope(selected.record.category === "technical" ? "technical" : "business");
    else if (selected?.kind === "Data structure") setScope(graph.unassigned.some(entry => entry.id === selection) ? "unassigned" : "structures");
  }, [graph, selection, view, select, setScope]);
  const item = graph?.item;
  useEffect(() => { inspector.current?.scrollTo({ top: 0, behavior: "instant" }); setStructureId(""); }, [item?.id]);
  const nodes = useMemo(() => graph?.nodes.map((node) => ({ ...node, data: { ...node.data, inspect: select } })) ?? [], [graph, select]);
  const records = graph?.records ?? [];
  const structures = item ? entityStructures(item, records) : [];
  const structure = structures.find((entry) => entry.id === structureId) ?? structures[0];
  const storage = item ? entityStorage(item, records) : [];
  const recordName = (id: unknown) => records.find((entry) => entry.id === id)?.name ?? String(id ?? "Not documented");
  const cellValue = (entry: Item, key: typeof sort.key) => key === "name" ? entry.name : key === "owner" ? recordName(entry.record.owner ?? entry.record.component) : key === "structure" ? (entry.record.shape ? "Canonical shape" : entry.kind === "Data structure" ? entry.name : recordName(entry.record.canonical_structure)) : entityStorage(entry, records).map((mapping) => mapping.name).join(", ") || "Not documented";
  const rows = [...(graph?.visible ?? [])].sort((a, b) => cellValue(a, sort.key).localeCompare(cellValue(b, sort.key)) * (sort.descending ? -1 : 1));
  const reference = (id: unknown) => {
    if (typeof id !== "string") return <span className="text-muted-foreground">Not documented.</span>;
    const target = records.find((entry) => entry.id === id);
    if (!target) return <span className="break-all text-muted-foreground">{id} · unavailable</span>;
    if (target.kind === "Data structure" && structures.some((entry) => entry.id === target.id)) return <Button variant="link" className="h-auto whitespace-normal p-0 text-left font-normal" onClick={() => setStructureId(id)}>{target.name}</Button>;
    if (target.kind === "Storage") return <ModelEvidence snapshot={snapshot!} item={target} relatedRefs={[id]} sourceOnly />;
    if (dataKinds.includes(target.kind)) return <Button variant="link" className="h-auto whitespace-normal p-0 text-left font-normal" onClick={() => {
      if (target.kind === "Entity") setScope("entities");
      else {
        const entity = graph?.entities.find((entry) => entityStructures(entry, records).some((structure) => structure.id === id));
        if (entity) { setScope("entities"); setSearch(""); select(entity.id); return; }
        setScope("unassigned");
      }
      setSearch(""); select(id);
    }}>{target.name}</Button>;
    const page = target.kind === "Component" ? "Components" : target.kind === "Container" ? "Containers" : target.kind === "Flow" ? (target.record.level === "component" ? "Components" : "Containers") : target.kind === "External system" ? "Architecture" : null;
    if (!page) return <ModelEvidence snapshot={snapshot!} item={target} relatedRefs={[id]} sourceOnly />;
    const query = new URLSearchParams({ page, record: id });
    if (target.kind === "Component") query.set("container", String(target.record.container));
    if (target.kind === "Flow") { query.set("flow", id); query.set("details", "flow"); if (target.record.level === "component") query.set("container", String(target.record.scope)); }
    return <Button asChild variant="link" className="h-auto whitespace-normal p-0 text-left font-normal"><a href={`?${query}`}>{target.name}</a></Button>;
  };
  const resolvedFields = snapshot ? structureFields(structure, snapshot) : [];
  const preview = structure && snapshot?.structure_previews?.[structure.id];
  const definition = structure?.record.definition as { fields?: DataField[]; source?: string; document?: string; anchor?: string } | undefined;
  const lifecycle = item?.record.lifecycle as { states: string[]; transitions: { from: string; to: string; condition: string; flow?: string }[] } | undefined;
  const relatedRefs = new Set([item?.id, structure?.id, ...storage.map((mapping) => mapping.id)].filter(Boolean));
  const decisions = records.filter((entry) => entry.kind === "Decision" &&
    (relatedRefs.has(String(entry.record.from)) || relatedRefs.has(String(entry.record.to))));
  const displayedRefs = new Set([...relatedRefs, item?.record.owner, item?.record.component, ...storage.map((mapping) => mapping.record.store)]);
  const linkedIds = new Set(snapshot?.links.flatMap((link) => relatedRefs.has(link.from) ? [link.to] : relatedRefs.has(link.to) ? [link.from] : []) ?? []);
  const modelLinks = records.filter((entry) => linkedIds.has(entry.id) && !displayedRefs.has(entry.id) && entry.kind !== "Decision");
  const refreshButton = <Button variant="outline" disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw  />{error ? "Retry" : "Refresh model"}</Button>;
  const toolbar = <div className="flex shrink-0 items-center gap-2">{snapshot && graph && <>
        {item ? <ModelEvidence compact key={item.id} snapshot={snapshot} item={item} relatedRefs={graph.related} /> : <p className="mr-auto text-sm text-muted-foreground">{graph.entities.length} entities · {graph.unassigned.length} unassigned structures</p>}
        <div data-header-tools className="flex items-center gap-2"><Select value={scope} onValueChange={(value) => { setScope(value); setSearch(""); select(""); }}>
          <SelectTrigger data-header-control="data-scope" aria-label="Data scope" title="Choose data scope" className="w-64 shrink-0"><SelectValue /></SelectTrigger>
          <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]"><SelectItem value="business">Business entities ({graph.business.length})</SelectItem><SelectItem value="technical">Technical records ({graph.technical.length})</SelectItem><SelectItem value="all">All records</SelectItem><SelectItem value="entities">All entities ({graph.entities.length})</SelectItem><SelectItem value="unassigned">Unassigned structures ({graph.unassigned.length})</SelectItem><SelectItem value="structures">All structures</SelectItem></SelectContent>
        </Select>
        <Tabs data-header-control="data-view" value={requestedView === "table" ? "table" : "diagram"} onValueChange={setView}><TabsList aria-label="Data view" className="data-view-toggle" data-view={requestedView === "table" ? "table" : "diagram"}><TabsTrigger value="diagram">Diagram</TabsTrigger><TabsTrigger value="table">Table</TabsTrigger></TabsList></Tabs></div>
      </>}{refreshButton}</div>;
  return <section aria-label="Data explorer" className="context-view min-w-0 space-y-4">
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && " Showing the last loaded snapshot."}</AlertDescription></Alert>}
    {loading && !snapshot && <p role="status" className="p-8 text-sm text-muted-foreground">Loading data model…</p>}
    {snapshot && graph && <>

      {selection && !records.some((record) => record.id === selection) && <Alert><AlertDescription>This record is no longer available. <Button variant="link" className="h-auto p-0" onClick={() => select("")}>Dismiss</Button></AlertDescription></Alert>}
      <div className="context-frame grid min-w-0 overflow-hidden rounded-md border lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="data-view-panel flex min-w-0 flex-col" data-phase={phase}>
          <div className="flex shrink-0 items-center gap-3 border-b p-3">
            <Input aria-label="Search entities and structures" placeholder={view !== "table" ? "Search data model…" : scope === "entities" ? "Search entities…" : "Search structures…"} value={search} onChange={(event) => setSearch(event.target.value)} className="max-w-xs" />
            <span className="ml-auto text-xs text-muted-foreground">{graph.visible.length} of {graph.items.length}</span>
          </div>
          {!graph.visible.length ? <p role="status" className="p-8 text-sm text-muted-foreground">{search ? "No matching records." : (scope === "entities" || scope === "business") ? "No entities documented. Check Unassigned structures for standalone definitions." : "No unassigned structures documented."}</p> : view === "table" ?
            <div className="min-h-0 overflow-auto"><Table aria-label={(scope === "entities" || scope === "business") ? "Entities" : scope === "structures" ? "Structures" : scope === "unassigned" ? "Unassigned structures" : "All records"}>
              <TableHeader><TableRow>{(["name", "owner", "structure", "storage"] as const).map((key) => <TableHead key={key} className="px-3 text-left" aria-sort={sort.key === key ? sort.descending ? "descending" : "ascending" : "none"}><Button variant="ghost" className="h-auto justify-start gap-1 px-0 py-2 text-left text-xs has-[>svg]:px-0" onClick={() => setSort({ key, descending: sort.key === key ? !sort.descending : false })}>{({ name: "Name", owner: "Owner", structure: "Structure", storage: "Storage" })[key]}<ArrowUpDown className="size-3" /></Button></TableHead>)}</TableRow></TableHeader>
              <TableBody>{rows.map((entry) => <TableRow key={entry.id} data-state={entry.id === item?.id ? "selected" : undefined} className="cursor-pointer" onClick={() => select(entry.id)}>
                <TableCell className="px-3 align-top"><Button variant="ghost" aria-pressed={entry.id === item?.id} className="h-auto w-full justify-start whitespace-normal p-0 text-left text-xs leading-5 font-medium" onClick={() => select(entry.id)}>{entry.name}</Button></TableCell>
                <TableCell className="whitespace-normal px-3 text-left align-top text-xs leading-5 text-muted-foreground">{cellValue(entry, "owner")}</TableCell>
                <TableCell className="whitespace-normal px-3 text-left align-top text-xs leading-5 text-muted-foreground">{cellValue(entry, "structure")}</TableCell>
                <TableCell className="whitespace-normal px-3 text-left align-top text-xs leading-5 text-muted-foreground">{cellValue(entry, "storage")}</TableCell>
              </TableRow>)}</TableBody>
            </Table></div> :
          <div aria-label="Entity diagram" className="c1-canvas h-[clamp(360px,52svh,560px)] min-h-[360px] min-w-0 overflow-hidden">
            <ReactFlowProvider>
              <ReactFlow nodes={nodes} edges={graph.edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode={theme} proOptions={{ hideAttribution: true }}
                 minZoom={.001} maxZoom={1.8} nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false} elementsSelectable={false} deleteKeyCode={null} zoomOnDoubleClick={false}>
                <FitContext minZoom={.55} bounds={graph.bounds} frameKey={JSON.stringify([nodes.map((node) => node.id), graph.bounds])} onReady={ready} />
                <ViewControls bounds={graph.bounds} />
                {!graph.edges.length && <Panel position="top-left"><span className="rounded-sm bg-background px-2 py-1 text-xs text-muted-foreground">No declared relationships</span></Panel>}
              </ReactFlow>
            </ReactFlowProvider>
          </div>}
        </div>
        <aside ref={inspector} aria-label="Data details" className="min-w-0 space-y-5 overflow-y-auto border-t p-5 lg:border-t-0 lg:border-l">
          {item ? <>
          <div className="space-y-2">
            <h2 className="text-base font-medium">{item.name}</h2>
            {item.description && <p className="text-sm leading-6 text-muted-foreground">{item.description}</p>}
          </div>
          <InspectorSection key={`structure:${item.id}`} title={item.record.shape ? "Fields" : "Structure"} defaultOpen={!!item.record.shape}>
          {structure && structure.id !== item.id && <>
            {structures.length > 1 ? <Select value={structure.id} onValueChange={setStructureId}><SelectTrigger aria-label="Entity structure" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{structures.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent></Select> : <h3 className="text-sm font-medium">{structure.name}</h3>}
            {structure.description && <p className="text-xs leading-5 text-muted-foreground">{structure.description}</p>}
          </>}
            {resolvedFields.length ? <div className="divide-y border-y">
              {resolvedFields.map((entry) => <div key={`${structure?.id}:${entry.name}`} className="space-y-2 py-3 text-xs">
                <div className="grid grid-cols-2 items-center gap-3">
                  <span className="min-w-0 break-words font-medium">{entry.name}<span className="mt-1 block text-[11px] font-normal text-muted-foreground">{entry.required ? "Required" : "Optional"}</span></span>
                  <span className="min-w-0 break-words text-right text-muted-foreground">{formatDataType(entry.type, records)}</span>
                </div>
                {entry.references && <div className="text-xs">References {reference(entry.references)}</div>}
                {entry.description && <p className="leading-5 text-muted-foreground">{entry.description}</p>}
                {!!entry.constraints?.length && <ul className="list-disc space-y-1 pl-4 leading-5 text-muted-foreground">{entry.constraints.map((constraint) => <li key={constraint}>{constraint}</li>)}</ul>}
              </div>)}
            </div> : <p className="text-sm text-muted-foreground">{definition?.document ? "No contract fields available in this snapshot." : definition?.source ? "Definition available in source." : "No fields documented."}</p>}
            {preview?.notices.map(notice => <p key={notice} className="text-xs text-muted-foreground">{notice}</p>)}
            {definition?.source && <div className="text-sm">{reference(definition.source)}</div>}
            {definition?.document && <p className="break-all text-xs text-muted-foreground">{definition.document}{definition.anchor ? `#${definition.anchor}` : ""}</p>}
          </InspectorSection>
          {!!storage.length && <InspectorSection key={`storage:${item.id}`} title="Storage">
            {storage.map((mapping) => <div key={mapping.id} className="space-y-1.5 text-sm [&+div]:border-t [&+div]:pt-3">
              <h4 className="font-medium">{mapping.name}</h4>
              {mapping.description && <p className="text-xs leading-5 text-muted-foreground">{mapping.description}</p>}
              <div className="text-xs">{reference(mapping.record.store)}</div>
              <p className="break-words text-xs text-muted-foreground">{Object.entries(mapping.record.location as Record<string, string> ?? {}).map(([key, value]) => `${key}: ${value}`).join(" · ")}</p>
              {mapping.record.migrations_path != null && <p className="text-xs leading-5 text-muted-foreground">Migrations: {String(mapping.record.migrations_path)}</p>}
              {!!(mapping.record.access_patterns as string[] ?? []).length && <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-muted-foreground">{(mapping.record.access_patterns as string[]).map((pattern) => <li key={pattern}>{pattern}</li>)}</ul>}
            </div>)}
          </InspectorSection>}
          {(item.record.owner || item.record.component) != null && <InspectorSection key={`owner:${item.id}`} title="Owner"><div className="text-sm">{reference(item.record.owner ?? item.record.component)}</div></InspectorSection>}
          {lifecycle && <InspectorSection key={`lifecycle:${item.id}`} title="Lifecycle" defaultOpen={false}>
            <p className="text-xs text-muted-foreground">{lifecycle.states.join(" · ")}</p><ul className="divide-y text-xs">{lifecycle.transitions.map((transition, index) => <li key={index} className="space-y-1 py-3"><p>{transition.from} → {transition.to}</p><p className="leading-5 text-muted-foreground">{transition.condition}</p>{transition.flow && reference(transition.flow)}</li>)}</ul>
          </InspectorSection>}
          {(decisions.length > 0 || modelLinks.length > 0) && <InspectorSection key={`related:${item.id}:${structure?.id}`} title={`Related records (${decisions.length + modelLinks.length})`} defaultOpen={false}>
              {!!decisions.length && <section className="space-y-2"><h3 className="text-xs font-medium">Decisions</h3><ul className="divide-y">{decisions.map((decision) => <li key={decision.id} className="space-y-1.5 py-2 text-xs">
                {reference(decision.id)}
                {decision.description && <p className="leading-5 text-muted-foreground">{decision.description}</p>}
                <div className="flex flex-wrap items-center gap-1.5">{reference(decision.record.from)}<span className="text-muted-foreground">→</span>{reference(decision.record.to)}</div>
              </li>)}</ul></section>}
              {!!modelLinks.length && <section className="space-y-2"><h3 className="text-xs font-medium">Model links</h3><ul className="space-y-2">{modelLinks.map((entry) => <li key={entry.id} className="flex items-baseline justify-between gap-3 text-xs">{reference(entry.id)}<span className="shrink-0 text-muted-foreground">{entry.kind}</span></li>)}</ul></section>}
          </InspectorSection>}
          <div className="border-t pt-3 text-xs"><ModelEvidence key={structure?.id ?? item.id} snapshot={snapshot} item={structure ?? item} relatedRefs={graph.related} sourceOnly sourceLabel="View source" /></div>
          </> : <p className="text-sm text-muted-foreground">Select an entity or unassigned structure to inspect its definition.</p>}
        </aside>
      </div>
    </>}
  </section>;
}
