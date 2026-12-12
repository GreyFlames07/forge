import { useMemo, useState } from 'react';
import type { Snapshot } from './data';
import { projectRecords } from './data';
import { executionCounts, executionOutcome } from './test-health';
import { ExecutionSummary, TestExecution } from './test-execution';
import { useURLValue } from './url-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// @forge:code
// id: browse_test_results
// name: Browse Test Results
// description: Prioritize current-source outcomes, retain historical failures with explicit
//   source-change labels and filters, and inspect diagnostics independently of test design.
// component: component:dashboard_testing_view
// @forge:end
export function TestResultsPage({ snapshot, openDesign }: { snapshot: Snapshot; openDesign: (id: string) => void }) {
  const [selection, select] = useURLValue('testResult');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const records = useMemo(() => projectRecords(snapshot), [snapshot]);
  const tests = records.filter(item => item.kind === 'Test case');
  const ids = [...new Set([...tests.map(test => test.id), ...(snapshot.test_evidence?.records ?? []).map(result => result.test_case)])];
  const rows = ids.map(id => {
    const test = tests.find(test => test.id === id);
    const counts = executionCounts(snapshot, [id]);
    const outcome = executionOutcome(counts);
    return { id, test, name: test?.name ?? id.replace('test_case:', ''), counts, outcome };
  }).sort((a, b) => {
    const priority = (row: typeof a) => !row.counts.records.length ? 4 : row.counts.stale ? row.outcome === 'failed' ? 2 : 3 : row.outcome === 'failed' ? 0 : 1;
    return priority(a)-priority(b) || a.name.localeCompare(b.name);
  });
  const visible = rows.filter(row => (filter === 'all' || (filter === 'stale' ? row.counts.stale : filter === 'current' ? row.counts.records.length && !row.counts.stale : row.outcome === filter)) && `${row.name} ${row.id}`.toLowerCase().includes(query.toLowerCase()));
  const currentEvidence = {...snapshot,test_evidence:{records:executionCounts(snapshot).records.filter(record=>record.current),rejected:0,unavailable:false}};
  const current = executionCounts(currentEvidence);
  const selected = visible.find(row => row.id === selection) ?? visible[0];
  return <section className="flex min-h-0 flex-1 flex-col gap-3" aria-label="Test results">
    <section aria-label="Current-source outcomes" className="shrink-0 space-y-1 rounded border px-3 py-3"><h2 className="text-sm font-medium">Current-source outcomes</h2><p className="text-xs tabular-nums">{current.passed} passed · {current.failed} failed · {current.skipped} skipped</p>{!current.records.length && <p className="text-xs text-muted-foreground">No recorded results match the current source.</p>}<p className="text-xs text-muted-foreground">Historical results remain available below; they do not verify this source.</p></section>
    <ExecutionSummary snapshot={snapshot} inspect={select} label="All recorded outcomes"/>
    {!!(snapshot.test_evidence?.unavailable || snapshot.test_evidence?.rejected) && <p role="alert" className="text-sm text-destructive">Some execution evidence could not be read. Displayed results may be incomplete.</p>}
    <div className="context-frame grid min-h-0 flex-1 overflow-hidden rounded-sm border lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex flex-wrap gap-3 border-b p-3">
          <Input aria-label="Search results" placeholder="Search test results…" value={query} onChange={event => setQuery(event.target.value)}/>
          <Select value={filter} onValueChange={setFilter}><SelectTrigger aria-label="Result filter" className="w-44 shrink-0"><SelectValue/></SelectTrigger><SelectContent>
            <SelectItem value="all">All outcomes</SelectItem><SelectItem value="current">Current source</SelectItem><SelectItem value="failed">Failed</SelectItem><SelectItem value="passed">Passed</SelectItem><SelectItem value="skipped">Skipped</SelectItem><SelectItem value="missing">No linked results</SelectItem><SelectItem value="stale">Source changed</SelectItem>
          </SelectContent></Select>
        </div>
        <div className="min-h-0 flex-1 overflow-auto [&>div]:overflow-visible"><Table><TableHeader className="sticky top-0 z-10 bg-background"><TableRow><TableHead className="px-4">Test case</TableHead><TableHead>Latest outcome</TableHead><TableHead>Freshness</TableHead></TableRow></TableHeader><TableBody>
          {visible.map(row => <TableRow key={row.id} data-state={selected?.id === row.id ? 'selected' : undefined}><TableCell className="whitespace-normal px-4 py-3"><button className="text-left font-medium hover:underline" onClick={() => select(row.id)}>{row.name}</button></TableCell><TableCell className="text-xs"><span className={row.outcome === 'failed' && !row.counts.stale ? 'text-destructive' : ''}>{row.outcome === 'missing' ? 'No linked results' : `${row.counts.passed} passed · ${row.counts.failed} failed · ${row.counts.skipped} skipped`}</span></TableCell><TableCell className="text-xs text-muted-foreground">{row.counts.records.length ? row.counts.stale ? 'Historical result · source changed' : 'Current source' : '—'}</TableCell></TableRow>)}
          {!visible.length && <TableRow><TableCell colSpan={3} className="p-6 text-muted-foreground">No test results match this view.</TableCell></TableRow>}
        </TableBody></Table></div>
      </div>
      <aside className="min-w-0 space-y-4 overflow-auto border-t p-5 lg:border-l lg:border-t-0" aria-label="Result details">
        {selected ? <><h2 className="text-base font-medium">{selected.name}</h2>{selected.test && <Button variant="outline" onClick={() => openDesign(selected.id)}>View test design</Button>}<TestExecution key={selected.id} snapshot={snapshot} testCase={selected.id}/></> : <p className="text-sm text-muted-foreground">Select a test result to inspect its diagnostics.</p>}
      </aside>
    </div>
  </section>;
}
