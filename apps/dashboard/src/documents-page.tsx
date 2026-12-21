import { loadSnapshot } from "./snapshot-provider";
import { cachedModel, rememberModel } from "./model-cache";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronRight, FileText, Folder, PanelLeft, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { projectRecords, type Item, type Snapshot } from "./data";
import { ModelEvidence } from "./model-evidence";
import { useURLValue } from "./url-state";

function documentTreePath(document: Item): string {
  return document.file.replace(/^\.forge\//, "");
}

function DocumentTree({ documents, path = "", selection, select, searching }: { documents: Item[]; path?: string; selection: string; select: (id: string) => void; searching: boolean }) {
  const folders = [...new Set(documents.map((doc) => documentTreePath(doc).slice(path.length)).filter((file) => file.includes("/")).map((file) => file.split("/")[0]))].sort();
  const leaves = documents.filter((doc) => !documentTreePath(doc).slice(path.length).includes("/"));
  return <ul className="space-y-1">
    {folders.map((folder) => <li key={folder}><Collapsible defaultOpen key={`${folder}:${searching}`}>
      <CollapsibleTrigger asChild><Button variant="ghost" className="group h-9 w-full justify-start gap-2 px-2 font-normal"><ChevronRight className="size-3 shrink-0 transition-transform group-data-[state=open]:rotate-90" /><Folder className="size-4 shrink-0" /><span className="truncate">{folder}</span></Button></CollapsibleTrigger>
      <CollapsibleContent className="ml-3 border-l pl-2"><DocumentTree documents={documents.filter((doc) => documentTreePath(doc).startsWith(`${path}${folder}/`))} path={`${path}${folder}/`} selection={selection} select={select} searching={searching} /></CollapsibleContent>
    </Collapsible></li>)}
    {leaves.map((doc) => <li key={doc.id}><Button variant="ghost" aria-current={selection === doc.id ? "page" : undefined} title={`${doc.name}\n${doc.file || 'Source unavailable'}`} onClick={() => select(doc.id)} className={`h-auto min-h-9 w-full justify-start gap-2 px-2 py-2 text-left font-normal ${selection === doc.id ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}><FileText className="size-4 shrink-0" /><span className="min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">{doc.file.split("/").pop() || doc.name}</span></Button></li>)}
  </ul>;
}
// @forge:component
// id: dashboard_documents_view
// name: Supporting Documents Explorer
// description: Browse repository-owned supporting documents in a searchable file tree and Markdown
//   reading pane.
// container: container:dashboard_browser
// responsibilities:
// - Render document content and declared related records from the canonical model snapshot.
// - Keep the auxiliary document navigation inside the page and preserve source provenance.
// verification:
//   required: []
// @forge:end
// @forge:code
// id: render_supporting_documents
// name: Render Supporting Documents
// description: Search, filter and select supporting documents with readable wrapping filenames,
//   retained document titles, safe Markdown rendering and source inspection.
// component: component:dashboard_documents_view
// symbol: DocumentsPage
// verification:
//   required: []
// @forge:end
export function DocumentsPage({ headerActions }: { headerActions?: HTMLElement | null }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(cachedModel);
  const [loading, setLoading] = useState(() => !cachedModel());
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [related, setRelated] = useState<Item | null>(null);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("all");
  const [open, setOpen] = useState(true);
  const [selection, select] = useURLValue("document", "", true);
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
      } catch (problem) { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Model unavailable."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [refresh]);
  const records = useMemo(() => snapshot ? projectRecords(snapshot) : [], [snapshot]);
  const documents = records.filter((item) => item.kind === "Document").sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name));
  const visible = documents.filter((doc) => (kind === "all" || doc.record.kind === kind) && `${doc.name} ${doc.file} ${doc.record.content ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const selected = documents.find((doc) => doc.id === selection) ?? (!selection ? documents[0] : undefined);
  const refs = Array.isArray(selected?.record.relates_to) ? selected.record.relates_to.filter((ref): ref is string => typeof ref === "string") : [];
  const refreshButton = <Button variant="outline" disabled={loading} onClick={() => setRefresh((value) => value + 1)}><RefreshCw  />{error ? "Retry" : "Refresh model"}</Button>;
  const toolbar = <div className="flex shrink-0 items-center gap-2">{snapshot && selected && <ModelEvidence compact snapshot={snapshot} item={selected} relatedRefs={[selected.id, ...refs]} />}{refreshButton}</div>;
  return <section aria-label="Supporting documents explorer" className="context-view min-w-0 space-y-4">
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}
    {error && <Alert variant="destructive"><AlertDescription>{error}{snapshot && " Showing the last loaded snapshot."}</AlertDescription></Alert>}
    {!snapshot ? <p role="status">{loading ? "Loading documents…" : "No model loaded."}</p> : <>

      <div className="documents-frame min-h-0 flex-1 overflow-hidden" data-open={open}>
        <nav aria-label="Document files" aria-hidden={!open} inert={!open} className="min-h-0 min-w-0 overflow-hidden border-r">
          <div className="flex h-full min-w-[240px] flex-col">
            <div className="space-y-2 border-b px-3 py-3"><div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search documents" placeholder="Search documents…" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" /></div>
              <Select value={kind} onValueChange={setKind}><SelectTrigger aria-label="Document type" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All documents ({documents.length})</SelectItem>{["guide", "runbook", "glossary", "explanation", "other"].map((type) => <SelectItem value={type} key={type}>{type[0].toUpperCase() + type.slice(1)}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-2 py-3">{visible.length ? <DocumentTree documents={visible} selection={selected?.id ?? ""} select={select} searching={!!search || kind !== "all"} /> : <p role="status" className="p-3 text-sm text-muted-foreground">{documents.length ? "No documents match these filters." : "No supporting documents documented."}</p>}</div>
          </div>
        </nav>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="flex min-h-14 shrink-0 items-center gap-3 border-b px-3 py-2"><Button variant="ghost" size="icon" aria-label={open ? "Hide document files" : "Show document files"} aria-expanded={open} onClick={() => setOpen(!open)}><PanelLeft /></Button><div className="min-w-0 text-sm"><p className="break-words">{selected?.name || 'Supporting documents'}</p><p title={selected?.file} className="mt-1 break-all text-xs text-muted-foreground">{selected?.file}</p></div></div>
          <div key={selected?.id} className="min-h-0 flex-1 overflow-auto px-6 py-8 md:px-10">
            {selected ? <article aria-label={selected.name} className="mx-auto max-w-3xl space-y-6">
              <header className="space-y-3"><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-medium tracking-tight">{selected.name}</h2></div>{selected.description && <p className="text-sm leading-6 text-muted-foreground">{selected.description}</p>}</header>
              <Card aria-label="Document summary" className="gap-0 rounded-md py-0">
                <CardContent className="space-y-4 p-4">
                  <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary" className="font-normal capitalize">{String(selected.record.kind ?? "other")}</Badge><span className="text-xs text-muted-foreground">{selected.freshness}</span><span className="ml-auto text-xs text-muted-foreground">{refs.length} related record{refs.length === 1 ? "" : "s"}</span></div>
                  {refs.length > 0 && <div className="flex flex-wrap gap-2">{refs.map((ref) => { const item = records.find((entry) => entry.id === ref); return item ? <Button key={ref} variant="outline" size="sm" className="h-auto max-w-full gap-2 whitespace-normal py-1.5 text-left font-normal" onClick={() => { if (item.kind === "Document") select(item.id); else setRelated(item); }}><span>{item.name}</span><span className="text-xs text-muted-foreground">{item.kind}</span></Button> : <span key={ref} className="break-all text-xs text-muted-foreground">{ref} · Unresolved</span>; })}</div>}
                </CardContent>
              </Card>
              <div className="document-markdown"><Markdown remarkPlugins={[remarkGfm]} skipHtml components={{ img: ({ alt }) => <span className="text-muted-foreground">[Image: {alt || "image"}]</span>, a: ({ children, href }) => href?.startsWith("https://") || href?.startsWith("http://") ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>, table: ({ children }) => <Table>{children}</Table>, thead: ({ children }) => <TableHeader>{children}</TableHeader>, tbody: ({ children }) => <TableBody>{children}</TableBody>, tr: ({ children }) => <TableRow>{children}</TableRow>, th: ({ children }) => <TableHead>{children}</TableHead>, td: ({ children }) => <TableCell>{children}</TableCell> }}>{typeof selected.record.content === "string" ? selected.record.content : "No content documented."}</Markdown></div>

            </article> : <p role="status" className="text-sm text-muted-foreground">{selection ? "This document is not in the current model. Choose a document from the file tree." : "No supporting documents documented."}</p>}
          </div>
        </div>
      </div>
    </>}
    <Sheet open={!!related} onOpenChange={(value) => { if (!value) setRelated(null); }}>
      <SheetContent className="w-full sm:max-w-lg"><SheetHeader><SheetTitle>{related?.name}</SheetTitle><SheetDescription>{related?.kind}</SheetDescription></SheetHeader><div className="space-y-5 overflow-auto px-4 pb-6"><p className="whitespace-pre-wrap text-sm leading-7">{related?.description || "No description documented."}</p><dl className="space-y-4 text-sm"><div><dt className="text-muted-foreground">Record</dt><dd className="mt-1 break-all">{related?.id}</dd></div><div><dt className="text-muted-foreground">Review</dt><dd className="mt-1">{related?.freshness}</dd></div></dl></div></SheetContent>
    </Sheet>
  </section>;
}
