import { loadSnapshot } from "./snapshot-provider";
import { cachedModel, rememberModel } from "./model-cache";
import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { projectRecords, type Item, type Snapshot } from "./data";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
// @forge:code
// id: inspect_dashboard_evidence
// name: Inspect Model Evidence
// description: Show snapshot provenance, scoped diagnostics and bounded source previews.
// component: component:dashboard_workbench
// symbol: ModelEvidence
// verification:
//   required: []
// @forge:end
/** Inspect snapshot provenance, diagnostics and bounded model-owned source previews. */
export function ModelEvidence({ snapshot, item, relatedRefs, sourceOnly = false, sourceLabel, compact = false }: { snapshot: Snapshot; item: Item; relatedRefs: string[]; sourceOnly?: boolean; sourceLabel?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("findings");
  const [scope, setScope] = useState("related");
  const [source, setSource] = useState<{ file: string; line?: number }>();
  const severityOrder: Record<string, number> = { error: 0, warning: 1, info: 2 };
  const counts = Object.entries(snapshot.findings.reduce<Record<string, number>>((result, finding) => {
    result[finding.severity] = (result[finding.severity] ?? 0) + 1;
    return result;
  }, {})).sort(([a], [b]) => (severityOrder[a] ?? 3) - (severityOrder[b] ?? 3)).map(([severity, count]) => `${count} ${severity}`).join(" · ");
  const references = new Set(relatedRefs);
  for (const link of snapshot.links ?? []) {
    if (relatedRefs.includes(link.from)) references.add(link.to);
    if (relatedRefs.includes(link.to)) references.add(link.from);
  }
  const related = snapshot.findings.filter((finding) => [...references].some((ref) => finding.ref === ref || finding.ref.startsWith(`${ref}/`)));
  const findings = scope === "related" ? related : snapshot.findings;
  const location = source ?? { file: item.file, line: item.line };
  const preview = snapshot.sources?.[location.file];
  const showSource = (file: string, line?: number) => { setSource({ file, line }); setTab("source"); setOpen(true); };
  return <>
    {compact ? <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Model information" title="Model information"><Info className="size-4" /><span className="sr-only">{snapshot.findings.length} model findings</span></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-72">
      <DropdownMenuLabel>Model information</DropdownMenuLabel>
      <DropdownMenuItem onSelect={() => { setScope("all"); setTab("findings"); setOpen(true); }}>{snapshot.findings.length} model findings{counts ? ` · ${counts}` : ""}</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => { setTab("snapshot"); setOpen(true); }}>Snapshot &amp; review details</DropdownMenuItem>
      {item.file && <DropdownMenuItem onSelect={() => showSource(item.file, item.line)}>View source</DropdownMenuItem>}
      <DropdownMenuSeparator /><div className="space-y-1 px-2 py-1.5 text-xs text-muted-foreground"><p className="break-all">{snapshot.source.repository ?? "Model snapshot"}</p><p>{snapshot.source.revision?.slice(0, 10) ?? "Unversioned"}{snapshot.source.tree_state ? ` · ${snapshot.source.tree_state}` : ""}</p></div>
    </DropdownMenuContent></DropdownMenu> : sourceOnly ? <Button variant="link" className="h-auto max-w-full justify-start whitespace-normal p-0 text-left font-normal text-foreground underline decoration-primary/50 underline-offset-4" onClick={() => showSource(item.file, item.line)}>
      {sourceLabel ?? `${item.name}${item.record.symbol ? ` · ${item.record.symbol}` : ""}`}
    </Button> : <div className="min-w-0 flex-1 space-y-1">
      <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal p-0 text-left font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
        onClick={() => { setTab("findings"); setOpen(true); }}>
        {snapshot.findings.length} model findings{counts ? ` · ${counts}` : ""}
      </Button>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <Button variant="link" className="h-auto p-0 text-xs font-normal text-muted-foreground" onClick={() => { setTab("snapshot"); setOpen(true); }}>
          {snapshot.source.repository ?? "Model snapshot"} · {snapshot.source.revision?.slice(0, 10) ?? "Unversioned"}{snapshot.source.tree_state ? ` · ${snapshot.source.tree_state}` : ""}
        </Button>
        <Button variant="link" className="h-auto p-0 text-xs font-normal" onClick={() => showSource(item.file, item.line)}>View source</Button>
      </div>
    </div>}
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="w-full sm:max-w-xl motion-reduce:animate-none">
        <SheetHeader><SheetTitle>Model evidence</SheetTitle><SheetDescription>{item.name} · {item.kind}</SheetDescription></SheetHeader>
        <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 px-4 pb-4">
          <TabsList className="w-full"><TabsTrigger value="findings">Findings</TabsTrigger><TabsTrigger value="snapshot">Snapshot</TabsTrigger><TabsTrigger value="source">Source</TabsTrigger></TabsList>
          <TabsContent value="findings" className="min-h-0 overflow-y-auto space-y-4">
            <div className="flex gap-2 py-2"><Button size="sm" variant={scope === "related" ? "secondary" : "ghost"} onClick={() => setScope("related")}>Related ({related.length})</Button><Button size="sm" variant={scope === "all" ? "secondary" : "ghost"} onClick={() => setScope("all")}>All ({snapshot.findings.length})</Button></div>
            {!findings.length && <p className="text-sm text-muted-foreground">No findings directly reference this selection. Choose All to inspect the rest of the model.</p>}
            <ul className="divide-y">{findings.map((finding, index) => {
              const found = snapshot.locations[finding.ref] ?? snapshot.locations[finding.ref.split("/")[0]];
              const file = found?.file ?? finding.source;
              return <li key={`${finding.code}:${finding.ref}:${index}`} className="space-y-2 py-4 text-sm">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{finding.severity}</Badge><span className="break-all font-medium">{finding.code}</span></div>
                <p className="leading-6">{finding.message}</p><p className="break-all text-xs text-muted-foreground">{finding.ref}</p>
                {file && <Button variant="link" className="h-auto max-w-full whitespace-normal break-all p-0 text-left text-xs" onClick={() => showSource(file, found?.line)}>{file}{found?.line ? `:${found.line}` : ""}</Button>}
              </li>;
            })}</ul>
          </TabsContent>
          <TabsContent value="snapshot" className="space-y-4 overflow-y-auto py-3 text-sm">
            <dl className="space-y-4">{Object.entries({ Repository: snapshot.source.repository ?? "Not supplied by exporter", Revision: snapshot.source.revision ?? "Unversioned", "Working tree": snapshot.source.tree_state ?? "Unknown", Schema: snapshot.schema_version, "Record review": item.freshness }).map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd className="mt-1 break-all text-muted-foreground">{value}</dd></div>)}</dl>
            <p className="text-xs leading-5 text-muted-foreground">This is a documented model snapshot, not proof of a running deployment. Refresh model reloads the configured repository in local development.</p>
          </TabsContent>
          <TabsContent value="source" className="min-h-0 overflow-auto py-3">
            <p className="mb-3 break-all text-sm">{location.file || "No source location recorded"}{location.line ? `:${location.line}` : ""}</p>
            {preview !== undefined ? <pre className="w-max min-w-full text-xs leading-6">{preview.split("\n").map((line, index) => <div key={index} ref={index + 1 === location.line ? (element) => element?.scrollIntoView({ block: "center" }) : undefined} className={index + 1 === location.line ? "bg-primary/10" : ""}><span className="mr-4 inline-block w-9 select-none text-right text-muted-foreground">{index + 1}</span>{line || " "}</div>)}</pre> : <p className="text-sm text-muted-foreground">{snapshot.source_errors?.[location.file] ?? "Source preview unavailable for this record."}</p>}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  </>;
}

/** Model information for outline pages that do not yet own a model snapshot. */
export function OutlineModelInformation() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (retry === 0 && cachedModel()) { setSnapshot(cachedModel()); return; }
    const controller = new AbortController();
    setError("");
    void (async () => {
      try {
        const next = await loadSnapshot(controller.signal);
        projectRecords(next);
        if (!controller.signal.aborted) { rememberModel(next); setSnapshot(next); }
      } catch { if (!controller.signal.aborted) setError("Model information unavailable"); }
    })();
    return () => controller.abort();
  }, [retry]);
  const item = snapshot && projectRecords(snapshot)[0];
  return snapshot && item ? <ModelEvidence compact snapshot={snapshot} item={item} relatedRefs={[]} /> : <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Model information"><Info className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>{error || (snapshot ? "No model records" : "Loading model information…")}</DropdownMenuLabel><DropdownMenuItem onSelect={() => setRetry((value) => value + 1)}>Reload model information</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
