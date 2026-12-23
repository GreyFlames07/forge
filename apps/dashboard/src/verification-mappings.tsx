import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VerificationRecordDetails } from "./verification-record-details";
import { verificationLevelsModel } from "./verification-levels";
import { isTestSupportCode, verificationLinks } from "./testing-model";
import { useURLValue } from "./url-state";
import type { Item, Snapshot } from "./data";

type Coverage = { subject: string; types: string[]; description: string };
function coverage(test: Item): Coverage[] {
  return Array.isArray(test.record.covers) ? test.record.covers.filter((value): value is Coverage => !!value && typeof value.subject === "string" && Array.isArray(value.types)) : [];
}
const levels = [
  { name: "Acceptance", description: "Requirements and their acceptance criteria" },
  { name: "System flows", description: "Verification mapped to cross-container flows and steps" },
  { name: "Component flows", description: "Verification mapped to behavior inside a container" },
  { name: "Implementation", description: "Verification mapped to containers, components and code" },
];
// @forge:code
// id: render_verification_mappings
// name: Browse verification mappings by level
// component: component:dashboard_testing_view
// description: Browse declared verification scope and criterion-to-test mappings without fitting
//   the full model into a graph or inferring test outcomes or types.
// symbol: VerificationMappings
// verification:
//   required: []
// @forge:end
export function VerificationMappings({ snapshot }: { snapshot: Snapshot }) {
  const model = useMemo(() => verificationLevelsModel(snapshot), [snapshot]);
  const [levelValue, setLevel] = useURLValue("validationLevel", "0", true);
  const level = Math.max(0, Math.min(3, Math.floor(Number(levelValue)) || 0));
  const [selection, select] = useURLValue("validation", "", true);
  const [scopeId, setScope] = useURLValue("validationMappingScope");
  const [query, setQuery] = useState("");
  const [gapsOnly, setGapsOnly] = useState(false);
  const [testFamily, setTestFamily] = useURLValue("validationTestType", "all");
  const families = [...new Set(model.tests.flatMap(test => coverage(test).flatMap(link => link.types.map(type => type.split(".")[0]))))].sort();
  const matchesFamily = (test: Item) => testFamily === "all" || (testFamily === "undeclared" ? !coverage(test).length : coverage(test).some(link => link.types.some(type => type.startsWith(testFamily + "."))));
  const directTests = (item: Item) => {
    const interfaces = item.kind === "Component" && Array.isArray(item.record.interfaces) ? item.record.interfaces.filter(entry => entry && typeof entry.id === "string").map(entry => `${item.id}/interface:${entry.id}`) : [];
    const refs = new Set([item.id, ...interfaces, ...(item.kind === "Flow" ? model.steps(item).map(step => step.id) : []), ...mappingCriteria(item).map(criterion => criterion.id)]);
    return model.tests.filter(test => coverage(test).some(link => refs.has(link.subject)));
  };
  const groups = [model.requirements, model.flows, model.localFlows, model.records.filter(item => ["Container", "Component", "Code"].includes(item.kind)).sort(model.order)];
  const criteriaFor = (item: Item) => item.kind === "Requirement" ? model.criteriaFor(item.id) : model.criteriaForScope(item.id);
  const ownedFor = (item: Item) => item.kind === "Component" ? model.tests.filter(test => test.parent === item.id) : [];
  const mappingCriteria = (item: Item) => item.kind === "Flow" ? [item, ...model.steps(item)].flatMap(criteriaFor) : criteriaFor(item);
  const needle = query.trim().toLowerCase();
  const visible = groups[level].filter(item => {
    const criteria = mappingCriteria(item);
    const tests = [...model.testsForCriteria(criteria), ...ownedFor(item), ...directTests(item)];
    return (testFamily === "all" || tests.some(matchesFamily)) && (!gapsOnly || !criteria.length || criteria.some(criterion => !model.mapped.has(criterion.id))) &&
      [item.name, item.id, item.description, item.file, ...criteria.map(criterion => criterion.description), ...tests.flatMap(test => [test.name, test.record.file])].join(" ").toLowerCase().includes(needle);
  });
  const explicit = model.byId.get(selection);
  const selected = explicit ?? (!selection ? visible[0] : undefined);
  const selectedScope = visible.find(item => item.id === selection) ?? (explicit?.kind === "Criterion" ? visible.find(item => item.id === explicit.parent) : undefined);
  const scope = selectedScope ?? visible.find(item => item.id === scopeId) ?? visible[0];
  const criteria = scope ? mappingCriteria(scope) : [];
  const mapped = model.testsForCriteria(criteria).filter(matchesFamily);
  const typed = scope ? directTests(scope).filter(matchesFamily) : [];
  const owned = scope ? ownedFor(scope).filter(test => matchesFamily(test) && !mapped.some(entry => entry.id === test.id) && !typed.some(entry => entry.id === test.id)) : [];
  const missing = criteria.filter(criterion => !model.mapped.has(criterion.id));
  const testSupport = isTestSupportCode(scope);
  const design = (testSupport ? undefined : scope?.record.verification) as { required?: {type: string; environment: string}[]; additional?: {type: string; environment: string}[]; exceptions?: {type: string; reason: string; owner: string; review_condition: string}[] } | undefined;
  const obligations = [...(design?.required ?? []), ...(design?.additional ?? [])];
  const scopeFindings = scope ? snapshot.findings.filter(finding => finding.ref === scope.id && finding.code.startsWith("verification_")) : [];
  const allUnmapped = model.tests.filter(test => !verificationLinks(test).some(link => model.byId.get(link.criterion)?.kind === "Criterion"));
  const scripts = model.records.filter(item => {
    const extension = (item.record.extensions as Record<string, unknown> | undefined)?.["org.forge.script"] as { operation?: string } | undefined;
    return extension?.operation === "test" || extension?.operation === "deploy";
  });
  const inspect = (id: string) => { if (scope) setScope(scope.id); select(id); };
  const recordLink = (item: Item, label = item.name) => <button type="button" className="text-left text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => inspect(item.id)}>{label}</button>;
  const testMetadata = (test: Item) => {
    const environment = test.record.environment as { mode?: string; profile?: string } | undefined;
    const execution = test.record.execution as { target?: string } | undefined;
    const types = [...new Set(coverage(test).flatMap(link => link.types))];
    return <div className="space-y-1"><p className="break-words text-xs text-muted-foreground">{types.length ? types.join(" · ") : "Test type undeclared"}{environment ? ` · ${environment.mode} (${environment.profile})` : " · Environment undeclared"}</p>{execution?.target && <code className="block break-all text-xs">forge test {execution.target}</code>}</div>;
  };
  return <div className="verification-mappings flex min-h-0 flex-1 flex-col gap-3">
    <div className="shrink-0 space-y-2">
      <Tabs value={String(level)} onValueChange={value => { setLevel(value); setScope(""); select(""); setQuery(""); setGapsOnly(false); }}>
        <TabsList aria-label="Mapping levels" style={{ height: "auto" }} className="flex-wrap justify-start">
          {levels.map((entry, index) => <TabsTrigger key={entry.name} value={String(index)}>{entry.name}<span className="ml-2 text-xs text-muted-foreground">{groups[index].length}</span></TabsTrigger>)}
        </TabsList>
      </Tabs>
      <p className="text-xs text-muted-foreground">{levels[level].description}. Test types and environments below come from explicit declarations, not ownership or file names.</p>
      <div role="group" aria-label="Declared test types" className="flex flex-wrap gap-1">
        {["all", ...families, "undeclared"].map(family => <Button key={family} size="sm" variant={testFamily === family ? "secondary" : "ghost"} aria-pressed={testFamily === family} onClick={() => { setTestFamily(family); select(""); setScope(""); }} className="h-7 text-xs">{family === "all" ? "All test types" : family === "undeclared" ? "Undeclared" : family.charAt(0).toUpperCase() + family.slice(1)} <span className="text-muted-foreground">{model.tests.filter(test => family === "all" || (family === "undeclared" ? !coverage(test).length : coverage(test).some(link => link.types.some(type => type.startsWith(family + "."))))).length}</span></Button>)}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-label="Mapping summary">
        <span>{model.criteria.filter(item => model.mapped.has(item.id)).length} / {model.criteria.length} criteria have a test link</span>
        <span>{model.tests.length} documented tests</span>
        <span>{allUnmapped.length} tests without a resolved criterion</span>
      </div>
    </div>
    <div className="verification-mapping-frame min-h-0 flex-1 overflow-hidden rounded-sm border">
      <div className="verification-scope-list flex min-h-0 min-w-0 flex-col">
        <div className="shrink-0 space-y-2 border-b p-3">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"/><Input aria-label="Search mappings" placeholder="Search scope, criteria or tests…" className="pl-9" value={query} onChange={event => setQuery(event.target.value)}/></div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={gapsOnly} onChange={event => setGapsOnly(event.target.checked)}/>Only criterion gaps</label>
        </div>
        <div className="min-h-0 flex-1 overflow-auto" aria-label="Verification scopes">
          {visible.map(item => {
            const items = mappingCriteria(item);
            const linked = items.filter(criterion => model.mapped.has(criterion.id)).length;
            return <button type="button" key={item.id} aria-pressed={scope?.id === item.id} onClick={() => { setScope(item.id); select(item.id); }} className={`block w-full border-b p-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-primary ${scope?.id === item.id ? "bg-muted" : ""}`}><span className="block break-words text-sm font-medium">{item.name}</span><span className="mt-1 block text-xs text-muted-foreground">{item.kind} · {items.length ? `${linked}/${items.length} criteria linked` : "No scoped criteria"}{directTests(item).length ? ` · ${directTests(item).length} typed test links` : ""}{ownedFor(item).length ? ` · ${ownedFor(item).length} owned tests` : ""}</span></button>;
          })}
          {!visible.length && <p role="status" className="p-4 text-sm text-muted-foreground">{groups[level].length ? "No scopes match these filters." : "No scopes documented at this level."}</p>}
        </div>
      </div>
      <div className="verification-mapping-content min-h-0 min-w-0 overflow-auto p-4">
        {scope ? <>
          <header className="mb-5 space-y-2"><h2 className="break-words text-lg font-medium">{scope.name}</h2><p className="text-sm text-muted-foreground">{criteria.length} criteria · {mapped.length} linked tests · {missing.length} criteria without a test link</p><p className="break-words text-sm text-muted-foreground">{scope.description}</p></header>
          {testSupport && <p className="mb-5 text-sm text-muted-foreground">Test support has no verification obligations of its own.</p>}
          {(obligations.length > 0 || (design?.exceptions?.length ?? 0) > 0 || scopeFindings.length > 0) && <section className="mb-5 space-y-2 rounded-sm border p-3" aria-label="Declared verification requirements"><h3 className="text-sm font-medium">Verification requirements</h3>{obligations.map((entry, index) => <p key={index} className="break-words text-xs text-muted-foreground">{entry.type} · {entry.environment}</p>)}{design?.exceptions?.map((entry, index) => <p key={`exception-${index}`} className="break-words text-xs text-muted-foreground">Exception: {entry.type}. {entry.reason} Owner: {entry.owner}. Review: {entry.review_condition}</p>)}{scopeFindings.map((finding, index) => <p key={`finding-${index}`} className="break-words text-xs text-muted-foreground">{finding.message}</p>)}</section>}
          <div className="space-y-3" aria-label="Criterion to test mappings">
            {criteria.map(criterion => {
              const tests = model.testsForCriteria([criterion]).filter(matchesFamily);
              const requirement = model.byId.get(criterion.parent ?? "");
              return <article key={criterion.id} className="verification-mapping-row rounded-sm border">
                <div className="min-w-0 space-y-2 p-3"><p className="text-xs text-muted-foreground">Acceptance criterion</p>{recordLink(criterion, criterion.description)}{requirement && <p className="text-xs text-muted-foreground">{requirement.name}</p>}</div>
                <div className="min-w-0 space-y-3 border-t p-3 lg:border-l lg:border-t-0"><p className="text-xs text-muted-foreground">Linked tests</p>{tests.map(test => <div key={test.id} data-testid="mapped-test" className="min-w-0 space-y-1">{recordLink(test)}{testMetadata(test)}<p className="break-all font-mono text-xs text-muted-foreground">{String(test.record.file ?? test.file)}{test.line ? `:${test.line}` : ""}</p>{verificationLinks(test).filter(link => link.criterion === criterion.id && link.description).map((link, index) => <p key={index} className="break-words text-xs text-muted-foreground">{link.description}</p>)}</div>)}{!tests.length && <p className="text-sm text-muted-foreground">{testFamily === "all" ? "No test mapped" : `No ${testFamily} test mapped`}</p>}</div>
              </article>;
            })}
            {!criteria.length && <p className="rounded-sm border border-dashed p-4 text-sm text-muted-foreground">No requirements with acceptance criteria are explicitly scoped here.</p>}
          </div>
          {typed.length > 0 && <section className="mt-5 space-y-3"><h3 className="text-sm font-medium">Declared verification coverage</h3>{typed.map(test => <div key={test.id} data-testid="mapped-test" className="space-y-2 rounded-sm border p-3">{recordLink(test)}{testMetadata(test)}<p className="break-all font-mono text-xs text-muted-foreground">{String(test.record.file ?? test.file)}</p>{coverage(test).filter(link => link.subject === scope.id || criteria.some(criterion => criterion.id === link.subject) || model.steps(scope).some(step => step.id === link.subject)).map((link, index) => <p key={index} className="break-words text-xs text-muted-foreground">{link.types.join(", ")} → {model.byId.get(link.subject)?.name ?? link.subject}: {link.description}</p>)}</div>)}</section>}
          {owned.length > 0 && <section className="mt-5 space-y-3"><h3 className="text-sm font-medium">Component-owned tests without a scoped criterion mapping</h3>{owned.map(test => <div key={test.id} data-testid="mapped-test" className="space-y-1 rounded-sm border p-3">{recordLink(test)}{testMetadata(test)}<p className="break-all text-xs text-muted-foreground">{String(test.record.file ?? test.file)}</p></div>)}</section>}
        </> : <p className="text-sm text-muted-foreground">{selection ? "Choose a scope from the list to browse its mappings. The selected record is shown in the inspector." : "Select a scope to browse its criteria and tests."}</p>}
        <details className="mt-5 border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Canonical CLI commands ({scripts.length})</summary><p className="my-3 text-xs text-muted-foreground">Declared project scripts. Run an explicit target from your terminal or coding agent; native tools own output and results.</p>{scripts.map(script => {
          const metadata = (script.record.extensions as Record<string, unknown>)["org.forge.script"] as { operation: string; target: string; effects?: string };
          return <div key={script.id} className="mb-3 space-y-1"><code className="break-all text-xs">forge {metadata.operation} {metadata.target}</code><p className="break-words text-xs text-muted-foreground">{metadata.effects}</p>{recordLink(script, "Inspect script")}</div>;
        })}{!scripts.length && <p className="text-xs text-muted-foreground">No canonical scripts modeled. Discover existing targets with forge test --list or forge deploy --list.</p>}</details>
      </div>
      <aside aria-label="Verification details" className="verification-mapping-details min-h-0 min-w-0 space-y-5 overflow-auto p-4 text-sm leading-6">{selected ? <VerificationRecordDetails item={selected} model={model} snapshot={snapshot} inspect={inspect}/> : <p className="text-muted-foreground">Select a record to inspect its source and definition.</p>}{selection && <Button variant="ghost" size="sm" onClick={() => select("")}>Back to scopes</Button>}</aside>
    </div>
  </div>;
}
