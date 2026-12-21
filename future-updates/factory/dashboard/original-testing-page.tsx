import { TestResultsPage } from './test-results-page';
import { VerificationExecutionContext } from './verification-mode';
import { TestControls } from './test-controls';
import { VerificationTable } from "./verification-table";
import { VerificationExplorer } from "./verification-explorer";
import { loadSnapshot } from "./snapshot-provider";
import { useEffect, useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { VerificationRecordDetails } from "./verification-record-details";
import { verificationLevelsModel } from "./verification-levels";
import { RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cachedModel, rememberModel } from "./model-cache";
import { projectRecords, type Snapshot } from "./data";
import { ModelEvidence } from "./model-evidence";
import { useURLValue } from "./url-state";
import { verificationLinks } from "./testing-model";

// @forge:component
// id: dashboard_testing_view
// name: Testing and Validation View
// container: container:dashboard_browser
// description: Separate test design and traceability from execution outcomes and diagnostics.
// responsibilities:
// - Browse requirements, acceptance criteria, flow steps, implementation ownership and test verification mappings.
// - Distinguish declared test mappings from unavailable execution evidence.
// @forge:end
// @forge:code
// id: render_testing_validation
// name: Render Testing and Validation
// component: component:dashboard_testing_view
// description: Inspect verification traceability and gaps from the canonical model snapshot.
// symbol: TestingPage
// @forge:end
export function TestingPage({ headerActions, resultsView = false, onNavigate }: { headerActions?: HTMLElement | null; resultsView?: boolean; onNavigate?: (page: string) => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [loading, setLoading] = useState(() => !cachedModel());
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [requestedView, setView] = useURLValue("validationView", "map", true);
  const [lastTableView, setLastTableView] = useURLValue("validationTable", "requirements");
  const [, setLevel] = useURLValue("validationLevel", "0");
  const [, setFlow] = useURLValue("validationFlow");
  const [, setLocalFlow] = useURLValue("validationLocalFlow");
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selection, select] = useURLValue("validation", "", true);
  const tableView = ["requirements", "tests", "flows", "units"].includes(lastTableView) ? lastTableView : "requirements";
  const view = requestedView === "table" ? tableView : ["map", "requirements", "tests", "flows", "units"].includes(requestedView) ? requestedView : "map";
  useEffect(() => {
    if (!refresh && cachedModel()) { setSnapshot(cachedModel()); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError("");
    void (async () => {
      try {
        const next = await loadSnapshot(controller.signal);
        projectRecords(next);
        if (!controller.signal.aborted) { rememberModel(next); setSnapshot(next); }
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Model unavailable.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [refresh]);
  const model = useMemo(() => snapshot ? verificationLevelsModel(snapshot) : null, [snapshot]);
  const query = search.trim().toLowerCase();
  const candidates = view === "tests" ? model?.tests ?? [] : model?.requirements ?? [];
  const visible = candidates.filter(item => {
    const criteria = model!.criteriaFor(item.id);
    const missing = view === "tests"
      ? !verificationLinks(item).some(link => model!.criteria.some(criterion => criterion.id === link.criterion))
      : !criteria.length || model!.gapsFor(item.id).length > 0;
    const specification = model!.records.find(record => record.id === item.parent);
    return (filter === "all" || missing) && [item.name, item.description, item.id, item.record.file, item.record.symbol, specification?.name, ...criteria.map(c => c.description)].join(" ").toLowerCase().includes(query);
  }).sort(model?.order);
  const selected = model?.records.find(item => item.id === selection) ?? (!selection ? visible[0] : undefined);
  const inspect = (id: string) => select(id);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.querySelector('[data-state="selected"]')?.scrollIntoView({block: 'nearest'}));
    return () => cancelAnimationFrame(frame);
  }, [view, selection]);
  const changeView = (next: string) => {
    const value = next === "table" ? tableView : next;
    if (value !== "map") setLastTableView(value);
    else if (view !== "map") setLastTableView(view);
    if (value === 'map' && selection && selected) {
      if (['Requirement','Criterion'].includes(selected.kind)) setLevel('0');
      else if (['Code','Component','Container'].includes(selected.kind)) setLevel('3');
      else {
        const flow = selected.kind === 'Flow' ? selected : selected.kind === 'step' ? model?.byId.get(selected.parent ?? '') : undefined;
        if (flow) {
          setLevel(flow.record.level === 'component' ? '2' : '1');
          if (flow.record.level === 'component') {
            setLocalFlow(flow.id);
            const parent = flow.record.expands as {flow?: string} | undefined;
            if (parent?.flow) setFlow(parent.flow);
          } else setFlow(flow.id);
        }
      }
    }
    setView(value === 'map' ? 'map' : 'table'); setFilter('all'); setSearch('');
  };
  const toolbar = <div className="flex shrink-0 items-center gap-2">
    {!resultsView && snapshot && (selected ?? model?.records[0]) && <ModelEvidence compact snapshot={snapshot} item={(selected ?? model!.records[0])!} relatedRefs={selected ? [selected.id, ...selected.links] : []} />}
    {!resultsView && <div data-header-tools><Tabs data-header-control="validation-view" value={view === "map" ? "map" : "table"} onValueChange={changeView}>
      <TabsList aria-label="Validation view"><TabsTrigger value="map">Graph</TabsTrigger><TabsTrigger value="table">Table</TabsTrigger></TabsList>
    </Tabs></div>}
    {resultsView && <TestControls onComplete={()=>setRefresh(value=>value+1)}/>}
    <Button variant="outline" disabled={loading} onClick={() => setRefresh(value => value + 1)}><RefreshCw />{error ? "Retry" : resultsView ? "Refresh results" : "Refresh model"}</Button>
  </div>;
  return <section className="context-view min-w-0" aria-label="Testing and validation explorer">
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}

    {resultsView ? <>{snapshot && <><TestResultsPage snapshot={snapshot} openDesign={id => { select(id); setLastTableView("tests"); setView("table"); onNavigate?.("Testing & validation"); }}/></>}{!snapshot && <p role="status">{loading ? "Loading test results…" : error || "No results available."}</p>}{error && snapshot && <p role="alert">{error} Showing saved results.</p>}</> : <VerificationExecutionContext.Provider value={false}>
    {view === "map" && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-3 text-xs text-muted-foreground"><p>Authored mappings · inspect execution evidence in Test results.</p><Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={()=>changeView('table')}>Browse requirements in a table</Button></div>}
    {view !== "map" && <div className="flex shrink-0 items-center gap-3 py-2">
      <span id="verification-table-view-label" className="text-sm text-muted-foreground">Table view</span>
      <Select value={view} onValueChange={changeView}>
        <SelectTrigger aria-labelledby="verification-table-view-label" className="w-48"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="requirements">Requirements</SelectItem>
          <SelectItem value="flows">Flows</SelectItem>
          <SelectItem value="units">Unit tests</SelectItem>
          <SelectItem value="tests">Test cases</SelectItem>
        </SelectContent>
      </Select>
    </div>}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && " Showing the last loaded snapshot."}</AlertDescription></Alert>}
    {!model || !snapshot ? <p role="status">{loading ? "Loading verification model…" : "No model loaded."}</p> :
      view === "map" ? <VerificationExplorer snapshot={snapshot} /> : view === "flows" || view === "units" ? <VerificationTable key={view} snapshot={snapshot} mode={view}/> : <div className="context-frame grid min-h-0 flex-1 overflow-hidden rounded-sm border lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-3 border-b p-3">
            <div className="relative min-w-40 flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search verification" placeholder={view === "tests" ? "Search test cases…" : "Search requirements and criteria…"} className="pl-9" value={search} onChange={event => setSearch(event.target.value)} /></div>
            {<Select value={filter} onValueChange={setFilter}><SelectTrigger aria-label="Mapping filter" className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All {view === "tests" ? "test cases" : "requirements"}</SelectItem><SelectItem value="gaps">{view === "tests" ? "Unmapped tests" : "Mapping gaps"}</SelectItem></SelectContent></Select>}
            <span className="text-xs text-muted-foreground">{`${visible.length} of ${candidates.length}`}</span>
          </div>
          <div ref={scrollRef} data-testid="verification-table-scroll" className="max-h-[65svh] min-h-0 flex-1 overflow-auto lg:max-h-none [&>div]:overflow-visible">
            {
              <Table className="table-fixed"><TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_var(--border)]"><TableRow><TableHead className="px-4">{view === "tests" ? "Test case" : "Requirement"}</TableHead><TableHead className="w-32 px-4">{view === "tests" ? "Criteria linked" : "Criteria mapped"}</TableHead></TableRow></TableHeader><TableBody>
                {visible.map(item => {
                  const criteria = model.criteriaFor(item.id);
                  const links = verificationLinks(item);
                  const count = view === "tests" ? links.filter(link => model.criteria.some(c => c.id === link.criterion)).length : criteria.filter(c => model.mapped.has(c.id)).length;
                  return <TableRow key={item.id} data-state={selected?.id === item.id ? "selected" : undefined}><TableCell className="whitespace-normal break-words px-4 py-3"><button className="block w-full space-y-1 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-pressed={selected?.id === item.id} onClick={() => inspect(item.id)}><span className="block font-medium">{item.name}</span><span className="block break-all text-xs text-muted-foreground">{view === "tests" ? String(item.record.file ?? item.file) : model.records.find(record => record.id === item.parent)?.name ?? "No specification"}</span></button></TableCell><TableCell className="px-4 text-xs text-muted-foreground">{view === "tests" ? count ? `${count} linked` : "Unmapped" : criteria.length ? `${count} / ${criteria.length} mapped` : "No criteria"}</TableCell></TableRow>;
                })}
                {!visible.length && <TableRow><TableCell colSpan={2} className="p-6 text-muted-foreground"><span role="status">{candidates.length ? "No records match these filters." : view === "tests" ? "No test cases documented." : "No requirements documented."}</span></TableCell></TableRow>}
              </TableBody></Table>}
          </div>
        </div>
        <aside aria-label="Verification details" className="min-w-0 space-y-5 overflow-auto border-t p-5 text-sm leading-6 lg:border-l lg:border-t-0" key={selected?.id}>
          {selected ? <VerificationRecordDetails item={selected} model={model} snapshot={snapshot} inspect={inspect}/> : <p className="text-muted-foreground">{selection ? "This record is not available in the current snapshot." : "Select a record to inspect its verification."}</p>}
        </aside>
      </div>}
    </VerificationExecutionContext.Provider>}
  </section>;
}
