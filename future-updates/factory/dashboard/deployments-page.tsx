import { useObservationControls, checkEnvironment, checkedAgo, saveMonitoringSettings } from "./observation-controls";
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DeploymentGraph, deploymentGraph, deploymentStatus } from "./deployment-graph";
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ModelEvidence } from './model-evidence';
import { cachedModel, rememberModel } from './model-cache';
import { loadSnapshot } from './snapshot-provider';
import { useURLValue } from './url-state';
import { deploymentEndpoint, deploymentModel, deploymentHealth } from './deployment-model';
import type { Snapshot } from './data';

// @forge:component
// id: dashboard_deployments_view
// name: Deployment Environment View
// description: Inspect declared environments and container deployment targets with explicit missing health evidence.
// container: container:dashboard_browser
// responsibilities:
// - Group container deployment arrangements by environment and expose unmapped containers.
// - Distinguish model revision and declared endpoints from observed runtime health and deployed revisions.
// - Navigate deployment targets to their architecture and source records.
// @forge:end
// @forge:code
// id: render_deployment_environments
// name: Render Deployment Environments
// description: Render one environment graph with a readable service list and persistent
//   details sidebar, retaining dated runtime status and the last snapshot on refresh failure.
// component: component:dashboard_deployments_view
// symbol: DeploymentsPage
// @forge:end
export function DeploymentsPage({headerActions}: {headerActions?: HTMLElement | null}) {
  const {available, now, monitoring, refreshSettings} = useObservationControls();
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [loading, setLoading] = useState(() => !cachedModel());
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { if (monitoring?.completed_at) setRefresh(value=>value+1); }, [monitoring?.completed_at]);
  const [requestedEnvironment, setEnvironment] = useURLValue('deploymentEnvironment', '', true);
  const [selection, select] = useURLValue('deployment', '', true);
  useEffect(() => {
    if (!refresh && cachedModel()) { setSnapshot(cachedModel()); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError('');
    void loadSnapshot(controller.signal).then(next => {
      deploymentModel(next);
      if (!controller.signal.aborted) { rememberModel(next); setSnapshot(next); }
    }).catch(problem => { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Model unavailable.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  const model = useMemo(() => snapshot ? deploymentModel(snapshot, now) : null, [snapshot, now]);
  const environments = [
    ...(model?.environments ?? []).map(name=>({value:`env:${name}`,label:name})),
    ...(model && (model.targets.some(target=>!target.environment) || model.tools.length) ? [{value:"unassigned",label:"Undeclared"}] : []),
  ];
  const environment = environments.some(item=>item.value===requestedEnvironment)
    ? requestedEnvironment
    : environments.find(item=>item.value==="env:local")?.value ?? environments[0]?.value ?? "unassigned";
  const graphTargets = useMemo(()=>snapshot ? deploymentGraph(snapshot, environment).targets : [], [snapshot, environment]);
  const targets = graphTargets.map(target => model?.targets.find(current => current.id === target.id) ?? target);
  const selected = targets.find(target => target.id === selection);
  const context = selected?.container ?? model?.system ?? model?.containers[0];
  const chooseEnvironment = (value: string) => { setEnvironment(value); select(''); };
  const openContainer = () => {
    if (!selected) return;
    const url = new URL(window.location.href);
    url.searchParams.set('page', selected.container.kind === 'External system' ? 'Architecture' : 'Containers'); url.searchParams.set('record', selected.container.id);
    for (const key of ['flow', 'details', 'step', 'handoff']) url.searchParams.delete(key);
    window.history.pushState({}, '', url); window.dispatchEvent(new PopStateEvent('popstate'));
  };
  const runChecks = async () => {
    setChecking(true); setCheckMessage("");
    try {
      const healthy = await checkEnvironment(environment.slice(4));
      setCheckMessage(healthy ? "Checks completed successfully." : "Checks completed with failures. Inspect the results below.");
      setRefresh(value => value + 1);
    } catch (problem) { setCheckMessage(problem instanceof Error ? problem.message : "Checks could not run."); }
    finally { setChecking(false); }
  };
  const configureSchedule = async (value: string) => {
    if (!monitoring?.settings || !environment.startsWith('env:')) return;
    const name = environment.slice(4);
    const others = monitoring.settings.environments.filter(item => item !== name);
    try {
      await saveMonitoringSettings({interval_seconds: value === 'off' ? monitoring.settings.interval_seconds : Number(value),
        environments: value === 'off' ? others : [...others, name]});
      setCheckMessage(value === 'off' ? 'Automatic checks disabled for this environment.' : 'Automatic checks enabled while the local dashboard is running.');
      refreshSettings();
    } catch (problem) { setCheckMessage(problem instanceof Error ? problem.message : 'Could not save monitoring settings.'); }
  };
  const toolbar = <div className="flex shrink-0 items-center gap-2">
    {snapshot && context && <ModelEvidence compact snapshot={snapshot} item={context} relatedRefs={[context.id]}/>}
    {available && environment.startsWith('env:') && monitoring?.settings && <div className="flex items-center gap-2 text-xs text-muted-foreground" title="Runs while the local dashboard is running; the frequency applies to all scheduled environments.">
        <span id="monitoring-frequency-label">Automatic checks</span>
        <Select value={monitoring.settings.environments.includes(environment.slice(4)) ? String(monitoring.settings.interval_seconds) : 'off'} onValueChange={configureSchedule}>
          <SelectTrigger aria-labelledby="monitoring-frequency-label" className="h-8 w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="off">Off</SelectItem>{[...new Set([60,300,900,3600,monitoring.settings.interval_seconds])].sort((a,b)=>a-b).map(seconds=><SelectItem key={seconds} value={String(seconds)}>{seconds === 60 ? 'Every minute' : seconds % 60 ? `Every ${seconds} seconds` : seconds === 3600 ? 'Every hour' : `Every ${seconds / 60} min`}</SelectItem>)}</SelectContent>
        </Select>
      </div>}
    {available && <Button variant="outline" disabled={checking || monitoring?.running || loading || !environment.startsWith("env:") || !targets.some(target => target.monitoring?.checks.length)} onClick={runChecks}>{checking || monitoring?.running ? "Checking…" : "Check now"}</Button>}
    <Button variant="outline" disabled={loading || checking} onClick={() => setRefresh(value => value + 1)}><RefreshCw/>{error ? 'Retry' : 'Refresh model'}</Button>
  </div>;
  return <section className="context-view min-w-0" aria-label="Deployment environments">
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}
    {monitoring?.error && <p role="status" className="text-sm text-destructive">{monitoring.error}</p>}
    {checkMessage && <p role="status" className="text-sm">{checkMessage}</p>}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && ' Showing the last loaded snapshot.'}</AlertDescription></Alert>}
    {!model || !snapshot ? <p role="status">{loading ? 'Loading deployments…' : 'No model loaded.'}</p> : <div className="context-frame grid min-h-0 flex-1 overflow-hidden rounded-md border lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[minmax(0,1fr)]">
      <div className="relative flex min-h-0 min-w-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
        <span id="deployment-environment-label" className="text-sm font-medium">Environment</span>
        <Select value={environments.length ? environment : ""} onValueChange={chooseEnvironment} disabled={!environments.length}>
          <SelectTrigger aria-labelledby="deployment-environment-label" className="w-52 max-w-full"><SelectValue placeholder="No environments declared" /></SelectTrigger>
          <SelectContent>{environments.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {(snapshot.deployment_evidence?.unavailable || !!snapshot.deployment_evidence?.rejected) && <p role="status" className="border-b p-3 text-sm text-destructive">Some deployment evidence could not be read. Showing available records.</p>}
      <DeploymentGraph snapshot={snapshot} environment={environment} selection={selection} select={select}/>
      <div aria-label="Deployment status legend" className="flex shrink-0 flex-wrap gap-x-5 gap-y-2 border-t px-4 py-3 text-xs text-muted-foreground">
        {[["#16a34a","Ready at last check"],["#dc2626","Failed"],["#d97706","Starting"],["#737373","Declared / unchecked"]].map(([color,label])=><span key={label} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{background:color}}/>{label}</span>)}
        <span className="ml-auto">Deployment targets · recorded health</span>
      </div>
      </div>
      <aside aria-label="Deployment details" className="min-h-0 min-w-0 space-y-5 overflow-auto border-t p-5 text-sm leading-6 lg:border-l lg:border-t-0">
        <nav aria-label="Services in selected environment" className="space-y-2">
          <h2 className="text-sm font-medium">Services &amp; dependencies</h2>
          <ul className="max-h-56 divide-y overflow-auto rounded border">{targets.map(target=>{
            const status=deploymentStatus(target);
            const observation=target.lastCheck ?? target.check;
            const stale=!!observation?.expires_at && Date.parse(observation.expires_at)<=now;
            return <li key={target.id}><button type="button" aria-label={`Select ${target.container.name}`} aria-pressed={selection===target.id} onClick={()=>select(target.id)} className={`w-full space-y-1 px-3 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${selection===target.id ? 'bg-muted' : ''}`}><span className="block break-words text-sm font-medium">{target.container.name}</span><span className="block text-xs text-muted-foreground">{status.label}{stale ? ' · Stale' : ''}</span>{observation && <span title={observation.checked_at} className="block text-xs text-muted-foreground">{checkedAgo(observation.checked_at,now)}</span>}</button></li>;
          })}</ul>
          {!targets.length && <p className="text-xs text-muted-foreground">No targets in this environment.</p>}
        </nav>
        {selected ? <div key={selected.id} className="space-y-5">
          <header><p className="text-xs text-muted-foreground">{selected.container.kind} · {selected.environment ?? 'Not mapped'}</p><h2 className="mt-2 break-words text-base font-medium">{selected.container.name}</h2><p className="mt-3 text-muted-foreground">{selected.container.description}</p></header>
          <section className="space-y-3 border-t pt-4"><h3 className="font-medium">Health checks</h3><p>{deploymentHealth(selected)}</p>{selected.check && !selected.checks?.length && <p className="break-all text-xs text-muted-foreground">Last observed endpoint: {selected.check.url}</p>}
            {selected.checks?.length ? <ul className="space-y-3">{selected.checks.map(check => <li key={check.id} className="border-l-2 pl-3">
              <div className="flex justify-between gap-2"><span className="break-words">{check.id.replaceAll('_',' ')}</span><span className={check.state === 'unhealthy' ? 'text-destructive' : 'text-muted-foreground'}>{({healthy:'Healthy',unhealthy:'Failed',stale:check.health === 'healthy' ? 'Healthy · Stale' : check.health === 'unhealthy' ? 'Failed · Stale' : 'Unknown · Stale',missing:'Not verified',unknown:'Unknown'})[check.state]}</span></div>
              <p className="break-all text-xs text-muted-foreground">{check.url}</p>
              {check.checked_at && <p title={new Date(check.checked_at).toLocaleString()} className="text-xs text-muted-foreground">{checkedAgo(check.checked_at, now)}{check.duration_ms !== undefined ? ` · ${check.duration_ms} ms` : ''}</p>}
            </li>)}</ul> : <p className="text-xs text-muted-foreground">No monitoring checks declared for this target.</p>}
            <p className="text-xs text-muted-foreground">Refresh model reloads saved results. It does not run checks.</p>
          </section>
          <section className="space-y-3 border-t pt-4"><h3 className="font-medium">Expected target</h3>{selected.container.kind === "External system" ? <p className="text-muted-foreground">External dependency used by this environment. Its hosting and health are not declared by this model.</p> : selected.environment ? <dl className="space-y-3">{[['Environment', selected.environment], ['Platform', selected.platform], ['Location', selected.location]].map(([label,value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words">{value ?? 'Not documented'}</dd></div>)}<div><dt className="text-xs text-muted-foreground">Endpoint</dt><dd className="break-all">{deploymentEndpoint(selected.endpoint) ? <a href={deploymentEndpoint(selected.endpoint)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{selected.endpoint}<ArrowUpRight className="ml-1 inline size-3"/></a> : selected.endpoint ?? 'Not documented'}</dd></div>{selected.notes && <div><dt className="text-xs text-muted-foreground">Notes</dt><dd className="whitespace-pre-wrap break-words">{selected.notes}</dd></div>}</dl> : <p className="text-muted-foreground">No environment is declared for this container. This does not mean it is offline.</p>}</section>
          <section className="space-y-3 border-t pt-4"><h3 className="font-medium">Last successful deployment</h3>{selected.lastSuccessful ? <dl className="space-y-2 text-xs"><div><dt className="text-muted-foreground">Revision at launch</dt><dd className="break-all">{selected.lastSuccessful.source?.revision ?? "Not recorded"} · {selected.lastSuccessful.source?.tree_state ?? "unknown"} source</dd></div><div><dt className="text-muted-foreground">Completed</dt><dd>{new Date(selected.lastSuccessful.completed_at ?? selected.lastSuccessful.started_at).toLocaleString()}</dd></div><div><dt className="text-muted-foreground">Deployment ID</dt><dd className="break-all">{selected.lastSuccessful.id}</dd></div></dl> : <p className="text-xs text-muted-foreground">No tracked successful deployment. Endpoint observations do not establish the running revision.</p>}</section>
          <details className="border-t pt-4"><summary className="cursor-pointer">Deployment history ({selected.history?.length ?? 0})</summary><ul className="mt-3 space-y-3 text-xs">{selected.history?.map(record => <li key={record.id}><span className="font-medium">{record.action} · {record.state}</span><p className="text-muted-foreground">{new Date(record.completed_at ?? record.started_at).toLocaleString()}</p></li>)}</ul>{!selected.history?.length && <p className="mt-2 text-xs text-muted-foreground">No runtime evidence recorded.</p>}</details>
          <Button variant="outline" className="w-full" onClick={openContainer}>{selected.container.kind === "External system" ? "View architecture" : "View container"}<ArrowUpRight className="size-4"/></Button>
          <ModelEvidence snapshot={snapshot} item={selected.container} relatedRefs={[selected.container.id]} sourceOnly/>
        </div> : <p className="text-muted-foreground">{selection ? 'The selected target is outside the current filters or no longer in this snapshot.' : 'Select a container to inspect its deployment.'}</p>}
      </aside>
    </div>}
  </section>;
}
