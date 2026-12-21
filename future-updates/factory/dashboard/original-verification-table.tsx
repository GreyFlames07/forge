import { useVerificationExecution } from './verification-mode';
import { executionCounts, recordTestIds } from './test-health';
import { Fragment, useMemo, useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { verificationLevelsModel } from './verification-levels';
import { VerificationRecordDetails } from './verification-record-details';
import { useURLValue } from './url-state';
import type { Item, Snapshot } from './data';

type Branch = {item: Item; children: Branch[]};
// @forge:code
// id: render_verification_tables
// name: Render Verification Tables
// component: component:dashboard_testing_view
// description: Browse flow steps and implementation ownership as expandable tables with explicit mapped tests and separate component-owned tests.
// symbol: VerificationTable
// @forge:end
export function VerificationTable({snapshot, mode}: {snapshot: Snapshot; mode: 'flows' | 'units'}) {
  const showExecution = useVerificationExecution();
  const model = useMemo(() => verificationLevelsModel(snapshot), [snapshot]);
  const [query, setQuery] = useURLValue(`validationSearch_${mode}`);
  const [expandedValue, setExpandedValue] = useURLValue(`validationExpanded_${mode}`);
  const expanded = new Set(expandedValue.split(',').filter(Boolean));
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selection, select] = useURLValue('validation', '', true);
  const selected = model.byId.get(selection);
  const roots = useMemo(() => {
    if (mode === 'flows') {
      const branch = (item: Item): Branch => ({item, children: model.steps(item).map(step => ({
        item: step, children: model.expansions(item).filter(local => (local.record.expands as {step?: string})?.step === step.id.split('/step:')[1]).map(branch),
      }))});
      const unlinked = model.localFlows.filter(local => !model.flows.some(flow => model.expansions(flow).some(item => item.id === local.id)));
      return [...model.flows, ...unlinked].map(branch);
    }
    const components = model.records.filter(item => item.kind === 'Component').sort(model.order);
    const codes = model.records.filter(item => item.kind === 'Code').sort(model.order);
    const componentBranch = (item: Item): Branch => ({item, children: codes.filter(code => code.parent === item.id).map(code => ({item: code, children: []}))});
    const containers = model.records.filter(item => item.kind === 'Container').sort(model.order);
    return [
      ...containers.map(item => ({item, children: components.filter(component => component.parent === item.id).map(componentBranch)})),
      ...components.filter(item => !containers.some(container => item.parent === container.id)).map(componentBranch),
      ...codes.filter(item => !components.some(component => item.parent === component.id)).map(item => ({item, children: []})),
    ];
  }, [model, mode]);
  const tests = (item: Item) => model.testsForScope(item.id);
  const owned = (item: Item) => item.kind === 'Component' ? model.tests.filter(test => test.parent === item.id && !tests(item).some(mapped => mapped.id === test.id)) : [];
  const needle = query.trim().toLowerCase();
  const matches = (branch: Branch): boolean => [branch.item.name, branch.item.description, branch.item.id, ...tests(branch.item).map(test => test.name), ...owned(branch.item).map(test => test.name)].join(' ').toLowerCase().includes(needle) || branch.children.some(matches);
  const link = (item: Item, label = item.name) => <Button variant="link" className="h-auto w-full min-w-0 justify-start whitespace-normal p-0 text-left font-normal text-foreground hover:text-primary" onClick={() => select(item.id)}><span className="min-w-0 break-words">{label}</span></Button>;
  const render = (branch: Branch, depth = 0): ReactNode => {
    const {item, children} = branch;
    const open = !!needle || expanded.has(item.id);
    const mapped = tests(item);
    const results = executionCounts(snapshot, recordTestIds(model, item.id));
    const failed = results.records.find(record => ['failed', 'error'].includes(record.status));
    return <Fragment key={item.id}>
      <TableRow data-state={selected?.id === item.id ? 'selected' : undefined}>
        <TableCell className="px-4 py-3 align-top"><div className="flex items-start gap-2" style={{paddingLeft: depth * 16}}>
          {children.length ? <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={`${open ? 'Collapse' : 'Expand'} ${item.name}`} aria-expanded={open} onClick={() => setExpandedValue(previous => { const next = new Set(previous.split(',').filter(Boolean)); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return [...next].join(','); })}>{open ? <ChevronDown className="size-3"/> : <ChevronRight className="size-3"/>}</Button> : <span className="w-6 shrink-0"/>}
          <div className="min-w-0">{link(item, item.kind === 'step' ? `${model.steps(model.byId.get(item.parent ?? '')).findIndex(step => step.id === item.id) + 1}. ${item.name}` : item.name)}<p className="text-xs text-muted-foreground">{item.kind === 'step' ? 'Step' : item.kind === 'Flow' ? item.record.level === 'component' ? 'Component flow' : 'E2E flow' : item.kind}{children.length ? ` · ${children.length} ${mode === 'flows' && item.kind === 'Flow' ? (children.length === 1 ? 'step' : 'steps') : (children.length === 1 ? 'item' : 'items')}` : ''}</p></div>
        </div></TableCell>
        {mode === 'flows' && <TableCell className="whitespace-normal break-words px-4 py-3 align-top text-xs text-muted-foreground">{item.kind === 'step' ? model.byId.get(String(item.record.performs))?.name : model.byId.get(String(item.record.scope))?.name ?? '—'}</TableCell>}
        <TableCell className="whitespace-normal px-4 py-3 align-top">
          {mapped.length > 0 ? <details><summary className="cursor-pointer text-xs">{mapped.length} mapped {mapped.length === 1 ? 'test' : 'tests'}</summary><div className="mt-2 space-y-2">{mapped.map(test => <div key={test.id}>{link(test)}</div>)}</div></details> : !owned(item).length && <span className="text-xs text-muted-foreground">No mapped tests</span>}
          {owned(item).length > 0 && <details className={mapped.length ? "mt-2" : undefined}><summary className="cursor-pointer text-xs">Component-owned ({owned(item).length})</summary><p className="my-2 text-xs text-muted-foreground">Not mapped to individual code.</p>{owned(item).map(test => <div key={test.id}>{link(test)}</div>)}</details>}
        </TableCell>
        {showExecution && <TableCell className="px-4 py-3 align-top text-xs tabular-nums">
          {results.records.length ? <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{results.passed} passed</span>
              {results.failed > 0 && <button className="text-destructive underline-offset-2 hover:underline focus-visible:underline" aria-label={`Inspect ${results.failed} failed checks for ${item.name}`} onClick={()=>select(failed!.test_case)}>{results.failed} failed</button>}
              {results.skipped > 0 && <span className="text-muted-foreground">{results.skipped} skipped</span>}
            </div>
            {results.stale && <span className="block text-muted-foreground" title="These results were recorded against a different source revision or working tree.">Source changed</span>}
          </div> : <span className="text-muted-foreground">No linked results</span>}
        </TableCell>}
      </TableRow>
      {open && children.filter(child => !needle || matches(child) || [item.name, item.id].join(' ').toLowerCase().includes(needle)).map(child => render(child, depth + 1))}
    </Fragment>;
  };
  useEffect(() => {
    const ancestors = (branches: Branch[], path: string[] = []): string[] | undefined => {
      for (const branch of branches) {
        if (branch.item.id === selection) return path;
        const found = ancestors(branch.children, [...path, branch.item.id]);
        if (found) return found;
      }
    };
    const path = ancestors(roots);
    if (path?.some(id => !expanded.has(id))) setExpandedValue([...new Set([...expanded, ...path])].join(','));
    const frame = requestAnimationFrame(() => scrollRef.current?.querySelector('[data-state="selected"]')?.scrollIntoView({block: 'nearest'}));
    return () => cancelAnimationFrame(frame);
  }, [selection, roots, setExpandedValue]);
  const visible = roots.filter(matches);
  return <div className="context-frame grid min-h-0 flex-1 overflow-hidden rounded-sm border lg:grid-cols-[minmax(0,1fr)_320px]">
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="flex items-center gap-3 border-b p-3"><Search className="size-4 text-muted-foreground"/><Input aria-label={mode === 'flows' ? 'Search flows and tests' : 'Search implementation and tests'} placeholder={mode === 'flows' ? 'Search flows, steps and tests…' : 'Search containers, components, code and tests…'} value={query} onChange={event => setQuery(event.target.value)}/></div>
      <div ref={scrollRef} data-testid="verification-table-scroll" className="max-h-[65svh] min-h-0 flex-1 overflow-auto lg:max-h-none [&>div]:overflow-visible"><Table className="table-fixed"><TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_var(--border)]"><TableRow><TableHead className="w-[45%] px-4">{mode === 'flows' ? 'Flow / step' : 'Implementation'}</TableHead>{mode === 'flows' && <TableHead className="px-4">Participant</TableHead>}<TableHead className="w-[25%] px-4">Test cases</TableHead>{showExecution && <TableHead className="px-4">Latest results</TableHead>}</TableRow></TableHeader><TableBody>{visible.map(branch => render(branch))}{!visible.length && <TableRow><TableCell colSpan={(mode === 'flows' ? 3 : 2) + Number(showExecution)} className="p-6 text-muted-foreground">No records match.</TableCell></TableRow>}</TableBody></Table></div>
    </div>
    <aside aria-label="Verification details" key={selection} className="min-w-0 space-y-5 overflow-auto border-t p-5 text-sm leading-6 lg:border-l lg:border-t-0">
      {selected ? <VerificationRecordDetails item={selected} model={model} snapshot={snapshot} inspect={select}/> : <p className="text-muted-foreground">Select a record or test case to inspect it.</p>}
    </aside>
  </div>;
}
