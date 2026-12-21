import { AgentContextBlockers } from './agent-context-blockers';
import type { MaintenanceState } from './maintenance-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function ReviewEvidence({
  incident,
}: {
  incident: MaintenanceState["incidents"][number];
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
// name: Configure Work Maintenance
// description: Present persistent runner configuration within Work, retaining compare-and-swap
//   shared/isolated verification target controls and native approval boundaries.
// component: component:dashboard_workbench
// symbol: MaintenanceSettings
// @forge:end
export function MaintenanceSettings({data, busy, toggle}: {
  data: MaintenanceState; busy: boolean; toggle: (target: string, mode: string) => Promise<void>;
}) {
  return <section aria-label="Maintenance settings" className="space-y-4 text-sm">
    <div><h3 className="font-medium">Persistent maintenance</h3><p className="mt-1 text-xs text-muted-foreground">{data.settings.enabled ? 'Enabled' : 'Disabled'} · Runner: {data.runner.state}</p></div>
    {data.settings.controller && <p className="text-xs text-muted-foreground">Continuous repository monitoring · checks every {Math.round((data.settings.interval_seconds ?? 600) / 60)} minutes between cycles.</p>}
    {Object.entries(data.settings.verification).map(([id, target]) => <div key={id} className="flex flex-wrap items-center gap-3">
      <span id={`maintenance-target-${id}`} className="text-xs text-muted-foreground">{target.environment} deployment</span>
      <Select disabled={busy} value={target.mode} onValueChange={mode => void toggle(id, mode)}>
        <SelectTrigger aria-labelledby={`maintenance-target-${id}`} className="w-44"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="isolated">Isolated candidate</SelectItem><SelectItem value="shared">Shared environment</SelectItem></SelectContent>
      </Select>
    </div>)}
    {!Object.keys(data.settings.verification).length && <p className="text-xs text-muted-foreground">No verification targets configured. Configure observation and verification in .forge/maintenance.yaml.</p>}
    <p className="border-t pt-3 text-xs text-muted-foreground">Proposals require maintainer review before merge or production action. Runner liveness does not establish application health.</p>
  </section>;
}
