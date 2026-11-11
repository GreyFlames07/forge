import { ModelEvidence } from './model-evidence';
import { testHealthSummary } from './test-health';
import { useObservationControls, checkedAgo } from "./observation-controls";
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, RefreshCw, Server, Globe, Database, Cog, AppWindow } from 'lucide-react';
import { ReactFlow, Controls } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cachedModel, rememberModel } from './model-cache';
import { loadSnapshot } from './snapshot-provider';
import { projectRecords, type Snapshot } from './data';
import { createContainerGraph } from './c1-model';
import { nodeTypes, edgeTypes } from './c1-page';
import { testingModel } from './testing-model';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { deploymentModel } from './deployment-model';


function Panel({title, onOpen, controls, children}: {title:string; onOpen:()=>void; controls?:ReactNode; children:ReactNode}) {
  return <section aria-label={`${title} overview`} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-sm border bg-background">
    <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3"><h2 className="text-sm font-medium">{title}</h2><div className="ml-auto min-w-0">{controls}</div><Button variant="ghost" size="icon" aria-label={`Open ${title}`} onClick={onOpen}><ArrowUpRight className="size-4"/></Button></div>
    <div className="min-h-0 flex-1">{children}</div>
  </section>;
}


// @forge:component
// id: dashboard_overview
// name: Dashboard Overview
// description: Summarize system artifacts, environment service health and criteria-to-test coverage.
// container: container:dashboard_browser
// responsibilities:
// - Summarize the loaded model without implying observed runtime health.
// - Keep detailed workbench pages available while presenting core information on one canvas.
// @forge:end
// @forge:code
// id: render_dashboard_overview
// name: Render Dashboard Overview
// description: Render a simple system inventory, filtered service health and coverage metric with refresh and recovery.
// component: component:dashboard_overview
// symbol: OverviewPage
// @forge:end
export function OverviewPage({headerActions, onNavigate}: {headerActions?:HTMLElement|null; onNavigate:(page:string)=>void}) {
  const {now, monitoring} = useObservationControls();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [loading, setLoading] = useState(() => !cachedModel());
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {if (monitoring?.completed_at) setRefresh(value=>value+1);}, [monitoring?.completed_at]);
  const [environment, setEnvironment] = useState('');
  useEffect(() => {
    if (!refresh && cachedModel()) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void loadSnapshot(controller.signal).then(next => {
      projectRecords(next);
      if (!controller.signal.aborted) { rememberModel(next); setSnapshot(next); }
    }).catch(problem => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Model unavailable.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  const architecture = useMemo(()=>{
    if (!snapshot) return null;
    const graph = createContainerGraph(snapshot, '');
    graph.edges = [];
    const owned = graph.nodes.filter(node=>node.type==='context' && node.parentId);
    const external = graph.nodes.filter(node=>node.type==='context' && !node.parentId);
    graph.nodes = graph.nodes.map(node=>{
      if (node.type==='boundary') return {...node,style:{width:600,height:Math.ceil(owned.length/2)*120+80}};
      const index = node.parentId ? owned.indexOf(node) : external.indexOf(node);
      return {...node,position:node.parentId ? {x:30+index%2*280,y:60+Math.floor(index/2)*120} : {x:650,y:60+index*120},style:{width:240,height:88},data:{...node.data,ports:undefined,flowPorts:false}};
    });
    graph.edges = graph.edges.map(edge=>({...edge,sourceHandle:'out',targetHandle:'in'}));
    return graph;
  },[snapshot]);
  const verification = useMemo(()=>snapshot ? testingModel(snapshot) : null,[snapshot]);
  const health = useMemo(()=>snapshot ? testHealthSummary(snapshot, verification?.tests.map(test=>test.id) ?? []) : null, [snapshot, verification]);
  const criteriaCount = verification?.criteria.length ?? 0;
  const mappedCount = verification?.criteria.filter(item=>verification.mapped.has(item.id)).length ?? 0;
  const coverage = criteriaCount ? Math.round(mappedCount / criteriaCount * 100) : null;
  const system = useMemo(()=>snapshot ? projectRecords(snapshot).find(item=>item.kind==='System') : undefined,[snapshot]);
  const deployments = useMemo(()=>snapshot ? deploymentModel(snapshot, now) : null,[snapshot, now]);
  const selectedEnvironment = deployments?.environments.includes(environment) ? environment : deployments?.environments[0] ?? '';
  const targets = deployments?.targets.filter(target=>target.environment===selectedEnvironment) ?? [];
  const open = (page:string, values:Record<string,string> = {}) => {
    const url = new URL(window.location.href);
    Object.entries(values).forEach(([key,value])=>url.searchParams.set(key,value));
    window.history.replaceState({},'',url); onNavigate(page);
  };
  const systemGraph = () => architecture?.items.length ? <div className="c1-canvas h-full"><ReactFlow key={refresh} nodes={architecture.nodes.map(node=>({...node,data:{...node.data,active:false,endings:[],inspect:(id:string)=>open('Containers',{record:id,flow:''})}}))} edges={[]} nodeTypes={nodeTypes} edgeTypes={edgeTypes} fitView fitViewOptions={{padding:0.08,maxZoom:1}} minZoom={0.05} nodesDraggable={false} nodesConnectable={false} proOptions={{hideAttribution:true}}><Controls showInteractive={false}/></ReactFlow></div> : <p className="p-4 text-sm text-muted-foreground">No containers documented.</p>;
  const toolbar = <div className="flex items-center gap-2"><Button variant="outline" onClick={()=>onNavigate("Project management")}>Project work</Button>{snapshot && system && <ModelEvidence compact snapshot={snapshot} item={system} relatedRefs={[]} />}<Button variant="outline" disabled={loading} onClick={()=>setRefresh(value=>value+1)}><RefreshCw/>{error?'Retry':'Refresh model'}</Button></div>;
  return <section aria-label="System overview" className="flex min-h-0 flex-1 flex-col">
    {headerActions ? createPortal(toolbar,headerActions) : <div className="mb-4 flex justify-end">{toolbar}</div>}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && ' Showing the last loaded snapshot.'}</AlertDescription></Alert>}
    {!snapshot ? <p role="status">{loading?'Loading overview…':'No model loaded.'}</p> : <div className="grid min-h-[600px] flex-1 gap-3 lg:h-[calc(100dvh-112px)] lg:flex-none lg:grid-cols-[3fr_2fr] lg:grid-rows-2">
      <div className="flex min-h-[400px] min-w-0 flex-col lg:row-span-2 [&>section]:flex-1"><Panel title="Model" onOpen={()=>open('Containers',{flow:''})}>
        <div className="flex h-full min-h-0 flex-col">
          <div className="border-b px-4 py-3"><h3 className="text-sm font-medium">{system?.name ?? 'System'}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{system?.description || 'No system description documented.'}</p></div>
          <div className="min-h-[240px] flex-1">{systemGraph()}</div>
          <div aria-label="Model key" className="flex shrink-0 flex-wrap gap-x-4 gap-y-2 border-t px-4 py-3 text-xs text-muted-foreground">{[[AppWindow,'App / tool'],[Server,'Service'],[Database,'Database'],[Cog,'Worker'],[Globe,'External system']].map(([Icon,label])=>{const KeyIcon=Icon as typeof Server;return <span key={String(label)} className="flex items-center gap-1.5"><KeyIcon className="size-3.5"/>{String(label)}</span>;})}<span>Dashed boundary: system</span></div>
        </div>
      </Panel></div>
      <Panel title="Deployments" onOpen={()=>open('Deployments',{deploymentEnvironment:selectedEnvironment ? `env:${selectedEnvironment}` : 'all'})} controls={<Select value={selectedEnvironment} onValueChange={setEnvironment} disabled={!deployments?.environments.length}><SelectTrigger aria-label="Deployment environment" className="h-8 w-[180px] max-w-full"><SelectValue placeholder="No environments"/></SelectTrigger><SelectContent position="popper" align="end">{deployments?.environments.map(name=><SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select>}>
        <div className="flex h-full min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-auto px-4"><div className="divide-y">{targets.map(target=>{
            const health = target.check?.health ?? 'unknown';
            return <button key={target.id} onClick={()=>open('Deployments',{deployment:target.id,deploymentEnvironment:`env:${selectedEnvironment}`})} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-muted/30" aria-label={`Inspect ${target.container.name} in ${selectedEnvironment}`}><div className="min-w-0"><p className="truncate text-sm font-medium">{target.container.name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{target.platform ?? target.endpoint ?? 'Service'}{target.check ? ` · ${checkedAgo(target.check.checked_at, now)}` : ''}</p></div><span className="flex shrink-0 items-center gap-1.5 text-xs"><span aria-hidden className={`size-2 rounded-full ${health==='healthy'?'bg-emerald-600':health==='unhealthy'?'bg-red-600':'bg-muted-foreground'}`}/>{health==='healthy'?'Healthy':health==='unhealthy'?'Unhealthy':'Unknown'}</span></button>;
          })}</div>{!targets.length && <p className="py-6 text-sm text-muted-foreground">No services declared for an environment.</p>}</div>
          <div className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">Status at the last recorded check</div>
        </div>
      </Panel>
      <Panel title="Testing" onOpen={()=>open('Testing & validation',{validation:'',validationView:'map',validationLevel:'0'})}>
        <div className="flex h-full flex-col overflow-auto p-5">
          <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
            <div role="img" aria-label={coverage===null?'No acceptance criteria documented':`${coverage}% of acceptance criteria mapped to tests`} className="relative flex size-32 shrink-0 items-center justify-center rounded-full" style={{background:`conic-gradient(var(--primary) ${(coverage ?? 0)*3.6}deg, var(--muted) 0deg)`}}><div className="flex size-[104px] flex-col items-center justify-center rounded-full bg-background"><strong className="text-3xl font-medium tabular-nums">{coverage===null?'—':`${coverage}%`}</strong><span className="mt-1 text-xs text-muted-foreground">mapped</span></div></div>
            <div className="min-w-[150px] space-y-3"><h3 className="text-sm font-medium">Criteria coverage</h3><p className="text-sm"><strong className="font-medium tabular-nums">{mappedCount}</strong><span className="text-muted-foreground"> of {criteriaCount} mapped to tests</span></p><div className="flex gap-5 text-xs"><span><strong className="font-medium">{criteriaCount-mappedCount}</strong> unmapped</span><span><strong className="font-medium">{verification?.tests.length ?? 0}</strong> test cases</span></div></div>
          </div>
          <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">{health && <span aria-label="Test execution summary">{health.passed} passed · {health.failed} failed · {health.skipped} skipped · {health.stale} stale · {health['never-run']} never run</span>}<span className="mt-1 block">Coverage shows mappings; outcomes reflect the latest recorded run per test case.</span>{snapshot.test_evidence?.unavailable || snapshot.test_evidence?.rejected ? <span className="block text-destructive">Some test evidence could not be read.</span> : null}</p>
        </div>
      </Panel>
    </div>}
  </section>;
}
