import Markdown from 'react-markdown';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModelEvidence } from './model-evidence';
import { verificationLevelsModel } from './verification-levels';
import { verificationLinks } from './testing-model';
import type { Item, Snapshot } from './data';

type Model = ReturnType<typeof verificationLevelsModel>;
// @forge:code
// id: render_verification_record_details
// name: Render Verification Record Details
// component: component:dashboard_testing_view
// description: Present complete requirements, criteria and test descriptions with parent and child
//   navigation and authored metadata.
// symbol: VerificationRecordDetails
// verification:
//   required: []
// @forge:end
export function VerificationRecordDetails({item, model, snapshot, inspect}: {item: Item; model: Model; snapshot: Snapshot; inspect: (id: string) => void}) {
  const record = item.record;
  const link = (id: string, back = false) => {
    const target = model.byId.get(id);
    const Icon = back ? ArrowLeft : ArrowRight;
    return <Button variant="link" className="h-auto w-full min-w-0 items-start justify-start whitespace-normal p-0 text-left font-normal leading-6" onClick={() => inspect(id)} disabled={!target}><Icon className="mt-1 size-3.5 shrink-0 self-start"/><span className="min-w-0 flex-1 break-words">{target ? target.kind === 'Criterion' ? target.description : target.name : `${id} (unresolved)`}</span></Button>;
  };
  const prose = (value: unknown) => typeof value === 'string' && value ? <div className="document-markdown break-words text-sm text-muted-foreground"><Markdown>{value}</Markdown></div> : null;
  const field = (title: string, value: unknown) => value ? <section className="space-y-2"><h3 className="font-medium">{title}</h3>{prose(value)}</section> : null;
  const criteria = model.criteriaForScope(item.id);
  const mapped = model.testsForCriteria(criteria);
  const owned = model.tests.filter(test => test.parent === (item.kind === 'Code' ? item.parent : item.id) && !mapped.some(entry => entry.id === test.id));
  const metadata = ['updated_at', 'reviewed_at', 'reviewed_revision', 'extensions'].filter(key => record[key] !== undefined);
  const references = (title: string, value: unknown, back = false) => Array.isArray(value) && value.length ? <section className="space-y-2"><h3 className="font-medium">{title}</h3>{value.map(id => <div key={String(id)}>{link(String(id), back)}</div>)}</section> : null;
  const parentSection = item.parent ? references(item.kind === 'Criterion' ? 'Requirement' : 'Owner', [item.parent], true) : null;
  return <div className="min-w-0 space-y-5">
    <header><p className="text-xs text-muted-foreground">{item.kind === 'Criterion' ? 'Acceptance criterion' : item.kind}</p><h2 className="mt-2 break-words text-base font-medium">{item.kind === 'Criterion' ? item.description : item.name}</h2></header>
        {item.kind === 'Requirement' && <>
      {prose(record.statement)}
      {record.description !== record.statement && record.description !== item.name && field('Description', record.description)}
      {field('Rationale', record.rationale)}{field('Category', record.category)}
      {references('Applies to', model.scope(item))}{references('Refines', record.refines)}{references('Supersedes', typeof record.supersedes === 'string' ? [record.supersedes] : [])}
      <section className="space-y-3 border-t pt-4"><h3 className="font-medium">Acceptance criteria ({model.criteriaFor(item.id).length})</h3>{model.criteriaFor(item.id).map(criterion => <div className="space-y-1" key={criterion.id}>{link(criterion.id)}</div>)}{!model.criteriaFor(item.id).length && <p className="text-muted-foreground">No acceptance criteria documented.</p>}</section>
      <section className="space-y-2 border-t pt-4"><h3 className="font-medium">Tests for this requirement</h3>{model.testsForCriteria(model.criteriaFor(item.id)).map(test => <div key={test.id}>{link(test.id)}</div>)}{!model.testsForCriteria(model.criteriaFor(item.id)).length && <p className="text-muted-foreground">No tests mapped.</p>}</section>
    </>}
    {item.kind === 'Criterion' && <>
      {parentSection}
      <section className="space-y-3 border-t pt-4"><h3 className="font-medium">Tests for this criterion</h3>{model.testsForCriteria([item]).map(test => <div key={test.id} className="space-y-2">{link(test.id)}</div>)}{!model.testsForCriteria([item]).length && <p className="text-muted-foreground">No tests mapped to this criterion.</p>}</section>
    </>}
    {item.kind === 'Test case' && <>
      {record.description !== item.name && field('What this test does', record.description)}
      <section className="space-y-2"><h3 className="font-medium">Test location</h3><dl className="space-y-2 text-xs"><div><dt>File</dt><dd className="break-all text-muted-foreground">{String(record.file ?? item.file)}</dd></div>{!!record.symbol && <div><dt>Symbol</dt><dd className="break-all text-muted-foreground">{String(record.symbol)}</dd></div>}{item.line && <div><dt>Line</dt><dd className="text-muted-foreground">{item.line}</dd></div>}</dl></section>
      {references('Acceptance criteria', verificationLinks(item).map(mapping => mapping.criterion))}
      {references('Requirements', [...new Set(verificationLinks(item).flatMap(mapping => { const parent = model.byId.get(mapping.criterion)?.parent; return parent ? [parent] : []; }))])}
      {verificationLinks(item).some(mapping => mapping.description) && <details><summary className="cursor-pointer">Mapping notes</summary><div className="mt-3 space-y-3">{verificationLinks(item).filter(mapping => mapping.description).map(mapping => <div key={mapping.criterion}>{link(mapping.criterion)}{prose(mapping.description)}</div>)}</div></details>}
      {Array.isArray(record.covers) && record.covers.length > 0 && <section className="space-y-3"><h3 className="font-medium">Declared test coverage</h3>{record.covers.map((coverage: {subject: string; types: string[]; description: string}, index: number) => <div key={index} className="space-y-1">{link(coverage.subject)}<p className="break-words text-xs text-muted-foreground">{coverage.types.join(" · ")}</p>{prose(coverage.description)}</div>)}</section>}
      {!!record.environment && <section className="space-y-2"><h3 className="font-medium">Declared environment</h3><p className="text-xs text-muted-foreground">{String((record.environment as {mode?: string}).mode)} · {String((record.environment as {profile?: string}).profile)}</p></section>}
      {!!record.execution && <section className="space-y-2"><h3 className="font-medium">Canonical test command</h3><code className="break-all text-xs">forge test {String((record.execution as {target?: string}).target)}</code></section>}
      <p className="text-xs text-muted-foreground">Test types and environments are authored design declarations, not execution results.</p>
    </>}
    {!['Requirement', 'Criterion', 'Test case'].includes(item.kind) && <>
      {item.description !== item.name && prose(item.description)}
      {item.kind === 'Specification' && prose(record.content)}
      {item.kind === 'Flow' && <>
        <p className="text-xs text-muted-foreground">{model.steps(item).length} documented {model.steps(item).length === 1 ? 'step' : 'steps'} · {mapped.length} mapped {mapped.length === 1 ? 'test' : 'tests'}</p>
        {references('Steps', model.steps(item).map(step => step.id))}
      </>}
      {item.kind === 'step' && <>
        {references('Participant', record.performs ? [record.performs] : [])}
        {Array.isArray(record.next) && record.next.length > 0 && <section className="space-y-2"><h3>Next steps</h3>{record.next.map((path: {step: string; condition?: string}) => <div key={path.step}>{path.condition && <p className="text-xs text-muted-foreground">{path.condition}</p>}{link(`${item.parent}/step:${path.step}`)}</div>)}</section>}
      </>}
      {item.kind === 'Code' && <section className="space-y-2"><h3>Code contract</h3><p className="break-all text-xs text-muted-foreground">{String(record.file ?? item.file)}{record.symbol ? ` · ${record.symbol}` : ''}</p>{['inputs','outputs','returns','signature'].filter(key => record[key] !== undefined).map(key => <div key={key}><h4>{key}</h4><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(record[key], null, 2)}</pre></div>)}</section>}
      <section className="space-y-2"><h3>Mapped tests ({mapped.length})</h3>{mapped.map(test => <div key={test.id}>{link(test.id)}</div>)}{!mapped.length && <p className="text-muted-foreground">No explicit test mapping.</p>}</section>
      {owned.length > 0 && <section className="space-y-2"><h3>Component-owned tests ({owned.length})</h3><p className="text-xs text-muted-foreground">Owned by this component; not mapped to individual code.</p>{owned.map(test => <div key={test.id}>{link(test.id)}</div>)}</section>}
      {references('Acceptance criteria', criteria.map(entry => entry.id))}
      <p className="text-xs text-muted-foreground">Mappings describe scope, not test execution or test type.</p>
    </>}
    {item.kind !== 'Criterion' && parentSection}
    <details className="border-t pt-3"><summary className="cursor-pointer">Record details</summary><p className="mt-3 break-all text-xs text-muted-foreground">{item.id}</p><p className="mt-3 text-xs text-muted-foreground">{item.freshness}</p><dl className="mt-3 space-y-3">{metadata.map(key => <div key={key}><dt className="text-xs">{key.replaceAll('_',' ')}</dt><dd className="whitespace-pre-wrap break-all text-xs text-muted-foreground">{typeof record[key] === 'string' ? String(record[key]) : JSON.stringify(record[key], null, 2)}</dd></div>)}</dl>
    <ModelEvidence snapshot={snapshot} item={item} relatedRefs={[item.id]} sourceOnly/></details>
  </div>;
}
