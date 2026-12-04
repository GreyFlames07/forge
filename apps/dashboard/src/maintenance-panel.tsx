import { AgentContextBlockers, type AgentContextSummary } from "./agent-context-blockers";
import { useEffect, useState } from "react";
import { MaintenanceReview } from "./maintenance-review";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GitPullRequest, Loader2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Maintenance = {
  reviews?: {
    id: string;
    label: string;
    candidate: string;
    state: string;
    imported: boolean;
  }[];
  digest: string;
  settings: {
    enabled: boolean;
    interval_seconds?: number;
    controller?: { operation: string; environment: string };
    verification: Record<
      string,
      { environment: string; mode: "shared" | "isolated" }
    >;
  };
  runner: { state: string; heartbeat?: string };
  incidents: {
    id: string;
    state: string;
    environment: string;
    component: string;
    revision: string | null;
    detail?: string;
    review?: {
      branch: string;
      candidate?: string;
      state: string;
      recovery: string;
      production_recovery: string;
      finding?: string;
      acceptance?: string;
      differences?: string[];
      context?: AgentContextSummary;
      architecture_reviews?: { ref: string; status: string }[];
      runs?: {
        role: string;
        stage: string;
        state: string;
        artifacts: string[];
        cases: { id: string; status: string }[];
        journeys: { id: string; steps: string[]; readbacks: string[] }[];
      }[];
    };
  }[];
  events: {
    id: string;
    code: string;
    at: string;
    environment: string;
    revision: string | null;
  }[];
};

function ReviewEvidence({
  incident,
}: {
  incident: Maintenance["incidents"][number];
}) {
  const review = incident.review;
  if (!review) return null;
  return (
    <div className="space-y-2 text-sm">
      {review.finding && <p>{review.finding}</p>}
      <p>Acceptance: {review.acceptance ?? "Unverified"}</p>
      <AgentContextBlockers context={review.context} />
      <dl>
        <dt>Candidate branch</dt>
        <dd className="break-all">{review.branch}</dd>
        <dt>Candidate revision</dt>
        <dd className="break-all">{review.candidate ?? "Unverified"}</dd>
        <dt>Nonproduction recovery</dt>
        <dd>{review.recovery ?? "Unverified"}</dd>
        <dt>Production recovery</dt>
        <dd>{review.production_recovery}</dd>
      </dl>
      {!!review.differences?.length && (
        <p>Environment differences: {review.differences.join("; ")}</p>
      )}
      {!!review.architecture_reviews?.length && (
        <details>
          <summary>
            Architecture reviews ({review.architecture_reviews.length})
          </summary>
          <ul>
            {review.architecture_reviews.map((item) => (
              <li key={item.ref}>
                {item.ref} · {item.status}
              </li>
            ))}
          </ul>
        </details>
      )}
      {review.runs?.map((run) => (
        <details key={run.stage}>
          <summary>
            {run.stage} · {run.state} · {run.cases?.length ?? 0} native cases
          </summary>
          {run.journeys?.map((journey) => (
            <p key={journey.id}>
              {journey.id}: {journey.steps.join(" → ")} · Readbacks:{" "}
              {journey.readbacks.join(", ")}
            </p>
          ))}
          <ul>
            {run.artifacts?.map((name) => (
              <li key={name}>
                <a
                  className="underline break-all"
                  href={
                    "/api/forge/maintenance-artifact?" +
                    new URLSearchParams({
                      incident: incident.id,
                      stage: run.stage,
                      name,
                    })
                  }
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

// @forge:code
// id: display_maintenance_incidents
// name: Display maintenance incidents
// description: Show persistent runner health, incident proposals and review boundaries,
//   with compare-and-swap shared/isolated verification mode controls.
// component: component:dashboard_deployments_view
// symbol: MaintenancePanel
// @forge:end
export function MaintenancePanel() {
  const [data, setData] = useState<Maintenance | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/forge/maintenance", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Maintenance status unavailable.");
        const value = await response.json();
        if (
          !value.settings?.verification ||
          !Array.isArray(value.incidents) ||
          !Array.isArray(value.events) ||
          !value.runner
        )
          return;
        if (!controller.signal.aborted) {
          setData(value);
          setError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Maintenance status unavailable. Last observations may be stale.",
          );
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);
  if (!data)
    return (
      <section
        aria-label="Incident maintenance"
        className="context-frame flex min-h-0 flex-1 items-center justify-center rounded-md border p-5"
      >
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            Loading maintenance…
          </p>
        )}
      </section>
    );
  const toggle = async (target: string, mode: string) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/forge/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forge-Observe": "1" },
        body: JSON.stringify({ target, mode, expected_digest: data.digest }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Could not update deployment mode.");
      setData({ ...data, settings: result.settings, digest: result.digest });
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Could not update mode.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      aria-label="Incident maintenance"
      className="context-frame flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border"
    >
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2.5">
          <GitPullRequest className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-medium">Maintenance</h2>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`size-1.5 rounded-full ${data.runner.state === "running" ? "bg-emerald-500" : "bg-muted-foreground/50"}`}
            />
            Runner: {data.runner.state}
          </span>
          <Badge variant="outline" className="font-normal">
            {data.settings.enabled ? "Enabled" : "Disabled"}
          </Badge>
        </div>
      </header>
      {data.settings.controller && (
        <p className="shrink-0 border-b px-4 py-3 text-xs text-muted-foreground">
          Continuous repository monitoring · checks every{" "}
          {Math.round((data.settings.interval_seconds ?? 600) / 60)} minutes
          between cycles. Fixes remain isolated for maintainer review before
          merging.
        </p>
      )}
      {error && (
        <Alert variant="destructive" className="m-3 w-auto shrink-0">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!!Object.keys(data.settings.verification).length && (
        <div className="flex shrink-0 flex-wrap items-center gap-5 border-b bg-muted/10 px-4 py-3">
          {Object.entries(data.settings.verification).map(([id, target]) => (
            <div key={id} className="flex items-center gap-3">
              <span
                id={`maintenance-target-${id}`}
                className="text-xs text-muted-foreground"
              >
                {target.environment} deployment
              </span>
              <Select
                disabled={busy}
                value={target.mode}
                onValueChange={(mode) => void toggle(id, mode)}
              >
                <SelectTrigger
                  aria-labelledby={`maintenance-target-${id}`}
                  className="h-8 w-44 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="isolated">Isolated candidate</SelectItem>
                  <SelectItem value="shared">Shared environment</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <section aria-label="Proposal reviews">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Proposal</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">
                  Candidate
                </TableHead>
                <TableHead className="w-40 pr-4 text-right">
                  <span className="sr-only">Review actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.reviews?.length ? (
                data.reviews.map((review) => (
                  <TableRow key={review.id}>
                    <TableCell className="max-w-72 px-4 py-4">
                      <div
                        className="truncate text-sm font-medium"
                        title={review.label}
                      >
                        {review.label}
                      </div>
                      {review.imported && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          Imported review
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className="font-normal capitalize"
                      >
                        {review.state.replaceAll("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                      <code title={review.candidate}>
                        {review.candidate.slice(0, 10)}
                      </code>
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <MaintenanceReview id={review.id} />
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-44 text-center">
                    <GitPullRequest className="mx-auto mb-3 size-6 stroke-1 text-muted-foreground" />
                    <p className="text-sm font-medium">No proposals yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tested fixes will appear here for review.
                    </p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </section>
        {(data.settings.enabled || data.incidents.length > 0) && (
          <section aria-label="Maintenance incidents" className="border-t">
            <h3 className="px-4 py-3 text-xs font-medium text-muted-foreground">
              Incidents
            </h3>
            {!data.incidents.length ? (
              <p className="px-4 pb-4 text-xs text-muted-foreground">
                No incident episodes recorded.
              </p>
            ) : (
              <details className="px-4 pb-4 text-sm">
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  Incident episodes ({data.incidents.length})
                </summary>
                <ul className="mt-3 divide-y">
                  {data.incidents.slice(0, 10).map((item) => (
                    <li key={item.id} className="py-3">
                      <details>
                        <summary className="cursor-pointer text-xs">
                          {item.id} · {item.environment} · {item.state}
                        </summary>
                        <p className="my-3 break-all text-xs text-muted-foreground">
                          {item.component} · Observed revision:{" "}
                          {item.revision ?? "Unknown"}
                        </p>
                        {item.detail && (
                          <p className="mb-3 text-sm">{item.detail}</p>
                        )}
                        <ReviewEvidence incident={item} />
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
        {!!data.events.length && (
          <details className="border-t px-4 py-3 text-xs">
            <summary className="cursor-pointer text-muted-foreground">
              Recent diagnostic events ({data.events.length})
            </summary>
            <ul className="mt-3 divide-y">
              {data.events.slice(0, 10).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap gap-x-3 gap-y-1 py-2"
                >
                  <span className="text-muted-foreground">
                    {new Date(item.at).toLocaleString()}
                  </span>
                  <span>{item.code.replaceAll("_", " ")}</span>
                  <span className="text-muted-foreground">
                    {item.environment} ·{" "}
                    {item.revision?.slice(0, 8) ?? "Unknown revision"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <footer className="shrink-0 border-t px-4 py-3 text-xs text-muted-foreground">
        Proposals require maintainer review before merge or production action.
      </footer>
    </section>
  );
}
