import { componentTreeView } from './verification-branch';
import { VerificationRecordDetails } from './verification-record-details';
import { useEffect, useMemo, useRef } from 'react';
import { ListChecks, Route, Workflow, Code2, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FlowPicker } from './flow-picker';
import { Input } from '@/components/ui/input';
import { useURLValue } from './url-state';
import { verificationLevels, verificationLevelsModel } from './verification-levels';
import { VerificationGraph } from './verification-graph';
import type { Item, Snapshot } from './data';
// @forge:code
// id: render_verification_drilldown
// name: Render Verification Drilldown
// component: component:dashboard_testing_view
// description: Slide through system acceptance, container flows, nested component flows and code
//   tests while retaining declared scope and exposing verification gaps; selected container cards
//   open their component view.
// symbol: VerificationExplorer
// verification:
//   required: []
// @forge:end
export function VerificationExplorer({ snapshot }: { snapshot: Snapshot }) {
  const model = useMemo(() => verificationLevelsModel(snapshot), [snapshot]);
  const [levelValue, setLevel] = useURLValue('validationLevel', '0', true);
  const levelIcons = [ListChecks, Route, Workflow, Code2, ArrowLeft];
  const level = Math.max(0, Math.min(3, Math.floor(Number(levelValue)) || 0));
  const [systemId, setSystem] = useURLValue('validationSystem');

  const [flowId, setFlow] = useURLValue('validationFlow');
  const [componentContainerId, setComponentContainer] = useURLValue('validationComponentContainer');
  const [localId, setLocal] = useURLValue('validationLocalFlow');
  const [, setCode] = useURLValue('validationCode');
  const [selectedId, select] = useURLValue('validation', '', true);
  const systems = model.records.filter(item => item.kind === 'System');
  const system = systems.find(item => item.id === systemId) ?? systems[0];
  const requirements = model.requirements.filter(item => !system || model.scope(item).some(ref => model.belongs(ref, system.id)));

  const flows = model.flows.filter(item => !system || item.record.scope === system.id);
  const flow = flows.find(item => item.id === flowId) ?? flows[0];
  const expandedFlows = model.expansions(flow);
  const locals = componentContainerId ? expandedFlows.filter(item => item.record.scope === componentContainerId) : expandedFlows;
  const local = locals.find(item => item.id === localId) ?? locals[0];
  const componentContainer = model.byId.get(componentContainerId) ?? model.byId.get(String(local?.record.scope));
  const focus = [undefined, flow, local ?? componentContainer, undefined][level];
  const selected = model.byId.get(selectedId) ?? focus;
  const detailsRef = useRef<HTMLElement>(null);
  useEffect(() => { detailsRef.current?.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }, [selected?.id]);
  const go = (next: number) => { setLevel(String(Math.max(0, Math.min(3, next)))); select(''); setQuery(''); };
  const chooseFlow = (id: string) => { setFlow(id); setLocal(''); setComponentContainer(''); setCode(''); select(''); };
  const chooseLocal = (id: string) => { setLocal(id); setComponentContainer(String(model.byId.get(id)?.record.scope ?? '')); const parent = model.byId.get(id)?.record.expands as {flow?: string} | undefined; if (parent?.flow) setFlow(parent.flow); setCode(''); select(''); };
  const openContainerFlow = (containerId: string) => {
    const nested = expandedFlows.find(item => item.record.scope === containerId);
    setComponentContainer(containerId);
    setLocal(nested?.id ?? '');
    go(2);
  };
  const componentTarget = selected?.kind === 'Container' ? selected.id : selected?.kind === 'Component' ? selected.parent : undefined;
  const canOpenComponents = componentTarget && model.records.some(item => item.kind === 'Component' && item.parent === componentTarget);
  const railLevels = [0, 1, 3];
  const railIndex = level === 2 ? 1 : railLevels.indexOf(level);
  const [query, setQuery] = useURLValue('validationGraphSearch');
  const [showAll, setShowAll] = useURLValue('validationGraphAll', 'false');
  const graphs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = (item: Item) => [item.name, item.description].join(' ').toLowerCase().includes(needle);
    const acceptance = model.systemGraph(requirements.filter(matches));
    const fullCode = componentTreeView(model.codeTree(system), selectedId);
    const codeNodes = fullCode.nodes.filter(node => !needle || [node.label, node.detail].join(' ').toLowerCase().includes(needle));
    const ids = new Set(codeNodes.map(node => node.id));
    return [acceptance, model.flowGraph(flow), model.flowGraph(local), {
      nodes: codeNodes, edges: fullCode.edges.filter(edge => ids.has(edge.source) && ids.has(edge.target)),
    }];
  }, [model, system, flow, local, selected, selectedId, showAll, query]);
  const picker = (items: Item[], value: Item | undefined, onChange: (id: string) => void, label: string) => items.length ? <FlowPicker flows={items} value={value?.id} onChange={onChange} label={label} allowClear={false} searchLabel={`Search ${label.toLowerCase()}`} /> : null;
  return <div className="verification-explorer flex min-h-0 flex-1 overflow-hidden rounded-sm border">
    <nav aria-label="Verification levels" className="verification-level-rail shrink-0 border-r p-2">
      <div className="relative"><div aria-hidden="true" className="verification-level-indicator" style={{ transform: `translateY(${railIndex * 76}px)` }}/>{railLevels.map(index => { const name = verificationLevels[index]; const Icon = levelIcons[index]; return <button key={name} title={name} aria-current={(level === index || (level === 2 && index === 1)) ? 'step' : undefined} onClick={() => go(index)} className={`relative flex h-[76px] w-full flex-col items-center justify-center gap-2 rounded-md px-1 text-[11px] leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-primary ${(level === index || (level === 2 && index === 1)) ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}><Icon aria-hidden className="size-5"/><span>{name}</span></button>; })}</div>
    </nav>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-3">
          <div className="flex min-w-0 items-center gap-2">{level === 2 && <Button variant="ghost" size="icon" aria-label="Back to E2E flow" title="Back to E2E flow" onClick={() => go(1)}><ArrowLeft className="size-4"/></Button>}<h2 className="truncate text-sm font-medium">{level === 0 ? `${system?.name ?? 'System'} requirements` : level === 3 ? `${system?.name ?? 'System'} · implementation` : level === 2 ? componentContainer?.name ?? flow?.name : verificationLevels[level]}</h2></div>
          <div className="flex min-w-0 shrink-0 items-center gap-2">{level === 1 && canOpenComponents && <Button variant="outline" size="sm" onClick={() => openContainerFlow(componentTarget!)}>Component view</Button>}{level === 0 && systems.length > 1 && picker(systems, system, id => { setSystem(id); select(''); }, 'System')}{level === 1 && picker(flows, flow, chooseFlow, 'E2E flow')}{level === 2 && picker(locals, local, chooseLocal, 'Component flow')}</div>
        </div>
        {(level === 0 || level === 3) && <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
          {(level === 0 || level === 3) && <Input aria-label="Search graph" placeholder={level === 0 ? 'Search requirements…' : 'Search implementation…'} value={query} onChange={event => {setQuery(event.target.value); select('');}}/>}
          <Button variant="outline" size="sm" onClick={() => { select(''); setQuery(''); setShowAll('true'); }}>Show all</Button>
          {(level === 0 || level === 3) && selected && <Button variant="ghost" size="sm" onClick={() => select('')}>Overview</Button>}
        </div>}
        <div className="relative h-[560px] min-h-[400px] overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
          <div className="verification-level-track flex h-[400%] w-full flex-col" style={{ transform: `translateY(-${level * 25}%)` }}>
            {verificationLevels.map((name, index) => <section key={name} aria-label={`${name} verification`} aria-hidden={level !== index} inert={level !== index} className="h-1/4 min-h-0 w-full shrink-0">
              {(graphs[index].nodes.length || (index === 2 && componentContainer)) ? <VerificationGraph systemLabel={system?.name} graph={graphs[index]} snapshot={index === 1 || index === 2 ? snapshot : undefined} flow={index === 1 ? flow : index === 2 ? local : undefined} componentContainerId={index === 2 ? componentContainer?.id : undefined} selection={selected?.id ?? ''} inspect={select} showArchitecture={index === 1 || index === 2 || showAll === 'true'} expandableContainers={index === 1 ? expandedFlows.map(item => String(item.record.scope)) : []} openContainerFlow={openContainerFlow}/> : <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground"><div><p>{['No scoped requirements documented for this system.', 'No system flows documented.', 'No component flows documented.', 'No implementation records documented.'][index]}</p></div></div>}
            </section>)}
          </div>
        </div>
        <p className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">Select a requirement, flow or test to inspect its definition and mappings.</p>
      </div>
      {(selected || level !== 3) && <aside ref={detailsRef} aria-label="Verification details" className="min-w-0 space-y-5 overflow-auto border-t p-5 text-sm leading-6 lg:w-80 lg:shrink-0 lg:border-l lg:border-t-0">
        {selected ? <VerificationRecordDetails item={selected} model={model} snapshot={snapshot} inspect={select}/> : <p className="text-muted-foreground">Select a record to expand its mappings and inspect its details.</p>}
      </aside>}
    </div>
  </div>;
}
