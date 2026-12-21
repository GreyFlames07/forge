import { AgentContextBlockers, type AgentContextSummary } from "./agent-context-blockers";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ArrowDownToLine,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileCode2,
  FileDiff,
  FileText,
  FlaskConical,
  GitBranch,
  GitPullRequest,
  Layers,
  Loader2,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

type Review = {
  id: string;
  label: string;
  imported: boolean;
  captured_at: string;
  diff: string;
  diff_truncated: boolean;
  files_truncated: boolean;
  files: { path: string; content: string; omitted: string }[];
  warnings: string[];
  artifact_sha256: Record<string, string>;
  packet: {
    baseline: string;
    candidate: string;
    branch: string;
    state: string;
    environment?: string;
    mode?: string;
    finding?: string;
    acceptance?: string;
    production_recovery?: string;
    recovery?: string;
    differences?: string[];
    context?: AgentContextSummary;
    architecture_reviews?: { ref: string; status: string }[];
    runs: {
      stage: string;
      state: string;
      artifacts: string[];
      cases: { id: string; status: string }[];
      journeys?: { id: string; steps: string[]; readbacks: string[] }[];
    }[];
  };
};

function labelFor(value: string) {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

function RunStatus({
  state,
  expected = false,
}: {
  state: string;
  expected?: boolean;
}) {
  const passed = state === "succeeded" || state === "passed";
  const failed = state === "failed" || state === "error";
  const Icon = passed ? CheckCircle2 : failed && !expected ? XCircle : Circle;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${passed ? "text-emerald-700 dark:text-emerald-400" : failed && !expected ? "text-destructive" : "text-muted-foreground"}`}
    >
      <Icon className="size-3.5 shrink-0" />
      {expected ? "Expected failure" : labelFor(state)}
    </span>
  );
}

function CodePreview({
  content,
  diff = false,
  label,
}: {
  content: string;
  diff?: boolean;
  label: string;
}) {
  return (
    <pre
      aria-label={label}
      tabIndex={0}
      className="m-0 min-h-full w-max min-w-full py-3 text-xs font-mono leading-6 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {content.split("\n").map((line, index) => (
        <span
          key={index}
          className={`block pr-5 ${diff && line.startsWith("+") && !line.startsWith("+++") ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : diff && line.startsWith("-") && !line.startsWith("---") ? "bg-red-500/10 text-red-800 dark:text-red-300" : diff && (line.startsWith("@@") || line.startsWith("diff --git")) ? "bg-muted/70 text-muted-foreground" : ""}`}
        >
          <span
            aria-hidden="true"
            className="sticky left-0 mr-4 inline-block w-12 select-none border-r bg-background/95 pr-3 text-right text-muted-foreground/60"
          >
            {index + 1}
          </span>
          {line || " "}
        </span>
      ))}
    </pre>
  );
}

// @forge:code
// id: review_maintenance_proposal
// name: Review maintenance proposal
// description: Inspect retained exact-revision diffs, generated tests and native evidence
//   inside an accessible dashboard sheet, with explicit gaps and no simulated merge authority.
// component: component:dashboard_workbench
// symbol: MaintenanceReview
// @forge:end
export function MaintenanceReview({
  id,
  label = "Review proposal",
  initialTab = "changes",
}: {
  id: string;
  label?: string;
  initialTab?: "changes" | "tests" | "architecture";
}) {
  const [open, setOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("review") === id,
  );
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [file, setFile] = useState("");
  const [codeMode, setCodeMode] = useState("diff");
  const [stage, setStage] = useState("");
  const [preview, setPreview] = useState<{
    name: string;
    stage: string;
    content?: string;
    error?: string;
    truncated?: boolean;
  } | null>(null);
  const requestId = useRef(0);
  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    setReview(null);
    setError("");
    setPreview(null);
    void fetch(
      "/api/forge/maintenance-review?" + new URLSearchParams({ incident: id }),
      { signal: abort.signal, cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            "Review is unavailable. Its source or retained evidence may be missing.",
          );
        const value: Review = await response.json();
        if (!abort.signal.aborted) {
          setReview(value);
          setFile("");
          setCodeMode("diff");
          setStage(
            value.packet.runs.find((run) => run.cases.length)?.stage ??
              value.packet.runs[0]?.stage ??
              "",
          );
        }
      })
      .catch((problem) => {
        if (!abort.signal.aborted) setError(problem.message);
      });
    return () => abort.abort();
  }, [id, open, retry]);
  const inspect = async (stage: string, name: string) => {
    const current = ++requestId.current;
    setPreview({ name, stage });
    try {
      const response = await fetch(
        "/api/forge/maintenance-review-artifact?" +
          new URLSearchParams({ incident: id, stage, name }),
        { cache: "no-store" },
      );
      if (!response.ok)
        throw new Error(
          "Evidence is missing or changed after capture. It cannot be verified.",
        );
      const value = await response.json();
      if (typeof value.content !== "string")
        throw new Error("Evidence could not be read.");
      if (name.endsWith(".json") && !value.truncated) {
        try {
          value.content = JSON.stringify(JSON.parse(value.content), null, 2);
        } catch {
          /* Keep malformed reports visible exactly as received. */
        }
      } else if (name.endsWith(".xml")) {
        value.content = value.content.replace(/>\s*</g, ">\n<");
      }
      if (requestId.current === current) setPreview({ name, stage, ...value });
    } catch (problem) {
      if (requestId.current === current)
        setPreview({
          name,
          stage,
          error:
            problem instanceof Error
              ? problem.message
              : "Evidence unavailable.",
        });
    }
  };
  const selected = review?.files.find((row) => row.path === file);
  const selectedDiff = review?.diff
    .split(/(?=^diff --git )/m)
    .find(
      (block) =>
        block.startsWith(`diff --git a/${file} b/${file}\n`) ||
        block.includes(`\n+++ b/${file}\n`),
    );
  const activeRun = review?.packet.runs.find((run) => run.stage === stage);
  const expectedFailure =
    activeRun?.stage === "baseline-regression" &&
    activeRun.state === "failed" &&
    review?.packet.state === "awaiting_review";
  const changeFile = (path: string) => {
    setFile(path);
    setCodeMode(path ? "source" : "diff");
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        const url = new URL(window.location.href);
        url.searchParams.set("page", "Work");
        url.searchParams.delete("deploymentView");
        if (value) url.searchParams.set("review", id);
        else if (url.searchParams.get("review") === id)
          url.searchParams.delete("review");
        window.history.replaceState(null, "", url);
        window.dispatchEvent(
          new PopStateEvent("popstate", { state: { forgeNavigation: true } }),
        );
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          {label}
          <ArrowRight className="size-3.5" />
        </Button>
      </SheetTrigger>
      <SheetContent className="maintenance-review-sheet w-full gap-0 sm:max-w-[min(1180px,calc(100vw-2rem))] min-w-0 overflow-hidden">
        <SheetHeader className="shrink-0 border-b px-5 py-4 pr-14">
          <div className="flex flex-wrap items-center gap-3">
            <GitPullRequest className="size-4 text-muted-foreground" />
            <SheetTitle className="text-base font-medium">
              Proposal review
            </SheetTitle>
            {review && (
              <Badge variant="secondary" className="font-normal">
                {labelFor(review.packet.state)}
              </Badge>
            )}
          </div>
          <SheetDescription className="mt-1 text-sm">
            {review?.label ?? "Retained changes and verification evidence"}
          </SheetDescription>
        </SheetHeader>
        {error && (
          <div className="p-5">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
            <Button
              className="mt-3"
              variant="outline"
              size="sm"
              onClick={() => setRetry((value) => value + 1)}
            >
              Retry review
            </Button>
          </div>
        )}
        {!review && !error && (
          <div
            role="status"
            className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            Loading review…
          </div>
        )}
        {review && (
          <>
            <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b bg-muted/20 px-5 py-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <span>Revision</span>
                <code title={review.packet.baseline}>
                  {review.packet.baseline.slice(0, 10)}
                </code>
                <ArrowRight className="size-3" />
                <code
                  title={review.packet.candidate}
                  className="text-foreground"
                >
                  {review.packet.candidate.slice(0, 10)}
                </code>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <GitBranch className="size-3.5 shrink-0" />
                <span
                  title={review.packet.branch}
                  className="max-w-64 truncate"
                >
                  {review.packet.branch}
                </span>
              </span>
              <span>
                {review.packet.environment ?? "Unknown environment"} ·{" "}
                {review.packet.mode ?? "Unknown mode"}
              </span>
              {review.imported && (
                <Badge variant="outline" className="font-normal">
                  Imported review
                </Badge>
              )}
            </div>
            {!!review.warnings.length && (
              <Alert variant="destructive" className="m-4 w-auto shrink-0">
                <AlertDescription>
                  <p>Some evidence is unavailable.</p>
                  <ul>
                    {review.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            <Tabs defaultValue={initialTab} className="min-h-0 flex-1 gap-0">
              <div className="shrink-0 border-b px-5">
                <TabsList variant="line" className="h-12 gap-5 p-0">
                  <TabsTrigger
                    value="changes"
                    className="flex-none gap-2 rounded-none px-0 text-sm"
                  >
                    <FileDiff className="size-4" />
                    Changes
                    <span className="text-xs text-muted-foreground">
                      {review.files.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="tests"
                    className="flex-none gap-2 rounded-none px-0 text-sm"
                  >
                    <FlaskConical className="size-4" />
                    Tests & evidence
                  </TabsTrigger>
                  <TabsTrigger
                    value="architecture"
                    className="flex-none gap-2 rounded-none px-0 text-sm"
                  >
                    <Layers className="size-4" />
                    Architecture
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent
                value="changes"
                className="min-h-0 overflow-hidden data-[state=active]:flex data-[state=active]:flex-col"
              >
                {(review.diff_truncated || review.files_truncated) && (
                  <p
                    role="alert"
                    className="border-b px-5 py-2 text-xs text-destructive"
                  >
                    Preview is incomplete. Inspect the full candidate in Git
                    before accepting it.
                  </p>
                )}
                <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[220px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
                  <nav
                    aria-label="Changed files"
                    className="max-h-40 min-h-0 overflow-auto border-b bg-muted/10 p-2 md:max-h-none md:border-b-0 md:border-r"
                  >
                    <button
                      aria-pressed={!file}
                      onClick={() => changeFile("")}
                      className="mb-2 flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:bg-muted"
                    >
                      <FileDiff className="size-4 shrink-0 text-muted-foreground" />
                      All changes
                      <span className="ml-auto text-xs text-muted-foreground">
                        {review.files.length}
                      </span>
                    </button>
                    {review.files.map((row) => (
                      <button
                        key={row.path}
                        aria-label={row.path}
                        title={row.path}
                        aria-pressed={row.path === file}
                        onClick={() => changeFile(row.path)}
                        className="flex w-full items-start gap-2 rounded-sm px-3 py-2.5 text-left hover:bg-muted aria-pressed:bg-muted"
                      >
                        <FileCode2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm">
                            {row.path.split("/").at(-1)}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {row.path.includes("/")
                              ? row.path.slice(0, row.path.lastIndexOf("/"))
                              : "Project root"}
                          </span>
                        </span>
                      </button>
                    ))}
                  </nav>
                  <section
                    aria-label={selected ? "Candidate file" : "All changes"}
                    className="flex min-h-0 min-w-0 flex-col"
                  >
                    <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-4">
                      <span
                        title={file}
                        className="truncate text-xs font-mono text-muted-foreground"
                      >
                        {file || "All changed files"}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant={codeMode === "diff" ? "secondary" : "ghost"}
                          className="h-7 text-xs"
                          aria-pressed={codeMode === "diff"}
                          onClick={() => setCodeMode("diff")}
                        >
                          Diff
                        </Button>
                        <Button
                          size="sm"
                          variant={
                            codeMode === "source" ? "secondary" : "ghost"
                          }
                          className="h-7 text-xs"
                          disabled={!selected}
                          aria-pressed={codeMode === "source"}
                          onClick={() => setCodeMode("source")}
                        >
                          Source
                        </Button>
                      </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-auto">
                      {codeMode === "source" && selected ? (
                        selected.omitted ? (
                          <p className="p-5 text-sm text-muted-foreground">
                            {selected.omitted}
                          </p>
                        ) : (
                          <CodePreview
                            label="Candidate source code"
                            content={selected.content}
                          />
                        )
                      ) : (
                        <CodePreview
                          label="Candidate code diff"
                          diff
                          content={
                            (file ? selectedDiff : review.diff) ||
                            "No textual diff available for this selection. Choose All changes to inspect the complete patch."
                          }
                        />
                      )}
                    </div>
                  </section>
                </div>
              </TabsContent>
              <TabsContent
                value="tests"
                className="min-h-0 overflow-hidden data-[state=active]:flex data-[state=active]:flex-col"
              >
                <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b px-5 py-3 text-xs">
                  <span>
                    Dev recovery{" "}
                    <span className="ml-1 text-muted-foreground">
                      {labelFor(review.packet.recovery ?? "unverified")}
                    </span>
                  </span>
                  <span>
                    Production recovery{" "}
                    <span className="ml-1 text-muted-foreground">
                      {labelFor(
                        review.packet.production_recovery ?? "unverified",
                      )}
                    </span>
                  </span>
                </div>
                <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
                  <nav
                    aria-label="Verification stages"
                    className="max-h-48 overflow-auto border-b bg-muted/10 p-2 md:max-h-none md:border-b-0 md:border-r"
                  >
                    {review.packet.runs.map((run) => (
                      <button
                        key={run.stage}
                        aria-label={labelFor(run.stage)}
                        aria-pressed={stage === run.stage}
                        className="block w-full rounded-sm px-3 py-2.5 text-left hover:bg-muted aria-pressed:bg-muted"
                        onClick={() => {
                          setStage(run.stage);
                          setPreview(null);
                          requestId.current++;
                        }}
                      >
                        <span className="mb-1 block text-sm">
                          {labelFor(run.stage)}
                        </span>
                        <RunStatus
                          state={run.state}
                          expected={
                            run.stage === "baseline-regression" &&
                            run.state === "failed" &&
                            review.packet.state === "awaiting_review"
                          }
                        />
                      </button>
                    ))}
                  </nav>
                  {activeRun ? (
                    <section
                      aria-label={activeRun.stage}
                      className="flex min-h-0 min-w-0 flex-col"
                    >
                      <div className="shrink-0 space-y-3 border-b px-5 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-medium">
                            {labelFor(activeRun.stage)}
                          </h3>
                          <RunStatus
                            state={activeRun.state}
                            expected={expectedFailure}
                          />
                        </div>
                        {expectedFailure && (
                          <p className="text-xs leading-5 text-muted-foreground">
                            The regression reproduced the original bug. The
                            candidate must pass the same journey.
                          </p>
                        )}
                        <ul className="space-y-2">
                          {activeRun.cases.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span
                                title={item.id}
                                className="min-w-0 break-all font-mono text-muted-foreground"
                              >
                                {item.id}
                              </span>
                              <RunStatus
                                state={item.status}
                                expected={
                                  expectedFailure && item.status === "failed"
                                }
                              />
                            </li>
                          ))}
                        </ul>
                        {activeRun.journeys?.map((journey) => (
                          <p
                            key={journey.id}
                            className="text-xs leading-5 text-muted-foreground"
                          >
                            {journey.steps.join(" → ")} · Readback:{" "}
                            {journey.readbacks.join(", ")}
                          </p>
                        ))}
                        <div className="flex flex-wrap gap-2">
                          {activeRun.artifacts.map((name) => (
                            <Button
                              key={name}
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              disabled={
                                !review.artifact_sha256[
                                  activeRun.stage + "/" + name
                                ]
                              }
                              onClick={() =>
                                void inspect(activeRun.stage, name)
                              }
                            >
                              <FileText className="size-3.5" />
                              View {name}
                            </Button>
                          ))}
                        </div>
                      </div>
                      {preview?.stage === stage ? (
                        <section
                          aria-label="Evidence preview"
                          className="flex min-h-0 flex-1 flex-col"
                        >
                          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b bg-muted/20 px-5">
                            <h4 className="truncate text-xs font-mono">
                              {preview.name}
                            </h4>
                            <a
                              className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                              href={
                                "/api/forge/maintenance-artifact?" +
                                new URLSearchParams({
                                  incident: id,
                                  stage: preview.stage,
                                  name: preview.name,
                                })
                              }
                            >
                              <ArrowDownToLine className="size-3.5" />
                              Download original artifact
                            </a>
                          </div>
                          <div className="min-h-0 flex-1 overflow-auto">
                            {preview.error ? (
                              <p
                                role="alert"
                                className="p-5 text-sm text-destructive"
                              >
                                {preview.error}
                              </p>
                            ) : preview.content === undefined ? (
                              <p
                                role="status"
                                className="p-5 text-sm text-muted-foreground"
                              >
                                Loading evidence…
                              </p>
                            ) : (
                              <CodePreview
                                label="Report contents"
                                content={preview.content}
                              />
                            )}
                          </div>
                          {preview.truncated && (
                            <p className="border-t px-5 py-2 text-xs text-muted-foreground">
                              Preview truncated. Download the original report
                              for the complete evidence.
                            </p>
                          )}
                        </section>
                      ) : (
                        <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
                          <FileText className="size-6 stroke-1" />
                          <p>Select a report to inspect its evidence.</p>
                        </div>
                      )}
                    </section>
                  ) : (
                    <p className="p-5 text-sm text-muted-foreground">
                      No verification stages recorded.
                    </p>
                  )}
                </div>
              </TabsContent>
              <TabsContent
                value="architecture"
                className="min-h-0 overflow-auto p-5 sm:p-6"
              >
                <div className="mx-auto max-w-3xl space-y-6 text-sm">
                  {review.packet.finding && (
                    <section className="space-y-2">
                      <h3 className="font-medium">Finding</h3>
                      <p className="leading-6 text-muted-foreground">
                        {review.packet.finding}
                      </p>
                    </section>
                  )}
                  <section className="space-y-3">
                    <h3 className="font-medium">Review requirements</h3>
                    <p className="text-muted-foreground">
                      {labelFor(
                        review.packet.acceptance ??
                          "Maintainer review required",
                      )}
                    </p>
                    <AgentContextBlockers context={review.packet.context} />
                    {review.packet.architecture_reviews?.length ? (
                      <ul className="divide-y rounded-sm border">
                        {review.packet.architecture_reviews.map((item) => (
                          <li
                            key={item.ref}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                          >
                            <span className="break-all">{item.ref}</span>
                            <Badge variant="outline" className="font-normal">
                              {labelFor(item.status)}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No affected architecture reviews recorded.
                      </p>
                    )}
                  </section>
                  <section className="space-y-3">
                    <h3 className="font-medium">Source identity</h3>
                    <dl className="divide-y rounded-sm border">
                      {[
                        ["Baseline", review.packet.baseline],
                        ["Candidate", review.packet.candidate],
                        ["Branch", review.packet.branch],
                      ].map(([name, value]) => (
                        <div
                          key={name}
                          className="grid gap-1 px-4 py-3 sm:grid-cols-[100px_minmax(0,1fr)]"
                        >
                          <dt className="text-muted-foreground">{name}</dt>
                          <dd className="break-all font-mono text-xs leading-6">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  {!!review.packet.differences?.length && (
                    <section className="space-y-2">
                      <h3 className="font-medium">Environment differences</h3>
                      <ul className="list-inside list-disc leading-6 text-muted-foreground">
                        {review.packet.differences.map((difference) => (
                          <li key={difference}>{difference}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </TabsContent>
            </Tabs>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-5 py-3 text-[11px] text-muted-foreground">
              <span>
                Retained {new Date(review.captured_at).toLocaleString()}
                {review.imported
                  ? " · Imported from another local checkout"
                  : ""}
              </span>
              <span>Merge and deployment use repository controls</span>
            </footer>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
