import { projectRecords, type Item, type Snapshot, type DeploymentRecord } from './data';

export interface DeploymentTarget {
  id: string;
  container: Item;
  environment: string | null;
  platform?: string;
  location?: string;
  endpoint?: string;
  notes?: string;
  monitoring?: { checks: {id: string; kind: "http"; path: string; stale_after_seconds: number; expect?: {status?: number; json?: Record<string, unknown>}}[] };
  checks?: {id: string; url: string; state: "healthy" | "unhealthy" | "unknown" | "stale" | "missing"; checked_at?: string; duration_ms?: number; health?: "healthy" | "unhealthy" | "unknown"}[];
  history?: DeploymentRecord[];
  latest?: DeploymentRecord;
  lastSuccessful?: DeploymentRecord;
  lastCheck?: DeploymentRecord["checks"][number];
  check?: DeploymentRecord["checks"][number];

}
/** Stable structural comparison binds evidence to every authored check setting. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined;

/** Only authored deployment entries establish environment membership, never naming conventions. */
// @forge:code
// id: project_deployment_environments
// name: Project Deployment Environments
// description: Group declared container targets by environment without treating deployment configuration as runtime health evidence.
// component: component:dashboard_deployments_view
// symbol: deploymentModel
// @forge:end
export function deploymentModel(snapshot: Snapshot, now = Date.now()) {
  const records = projectRecords(snapshot);
  const containers = records.filter(item => item.kind === 'Container').sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
  const tools = containers.filter(container => ["console_application", "batch_application"].includes(String(container.record.kind)) && !(Array.isArray(container.record.deployment) && container.record.deployment.length));
  const targets: DeploymentTarget[] = containers.filter(container => !tools.includes(container)).flatMap<DeploymentTarget>(container => {
    const declared = Array.isArray(container.record.deployment) ? container.record.deployment : [];
    const entries = declared.filter((value): value is Record<string, unknown> => !!value && typeof value === 'object' && !!text(value.environment));
    if (!entries.length) return [{id: container.id, container, environment: null}];
    return entries.map((entry, index) => ({
      id: `${container.id}/deployment:${index}`, container, environment: text(entry.environment)!,
      platform: text(entry.platform), location: text(entry.location), endpoint: text(entry.endpoint), notes: text(entry.notes), monitoring: entry.monitoring as DeploymentTarget["monitoring"],
    }));
  });
  for (const target of targets) {
    const history = (snapshot.deployment_evidence?.records ?? []).filter(record => record.environment === target.environment && record.containers.includes(target.container.id)).sort((a, b) => (b.completed_at ?? b.started_at).localeCompare(a.completed_at ?? a.started_at));
    target.history = history;
    target.latest = history[0];
    target.lastSuccessful = history.find(record => record.action === "deploy" && record.state === "succeeded");
    const checks = history.flatMap(record => record.checks).filter(check => {
      try { return (!check.containers || check.containers.includes(target.container.id)) && !!target.endpoint && new URL(check.url).origin === new URL(target.endpoint).origin; } catch { return false; }
    }).sort((a,b) => b.checked_at.localeCompare(a.checked_at));
    const configured = target.monitoring?.checks;
    const matched = configured ? configured.map(config => {
      const check = checks.find(value => value.id === config.id && !!value.fingerprint && canonical(value.configuration) === canonical(config) && value.url === `${target.endpoint?.replace(/\/$/, "")}${config.path}`);
      if (!check) return undefined;
      const configuredExpiry = Date.parse(check.checked_at) + config.stale_after_seconds * 1000;
      const expiry = Math.min(configuredExpiry, check.expires_at ? Date.parse(check.expires_at) : configuredExpiry);
      return {...check, expires_at: new Date(expiry).toISOString()};
    }) : checks;
    target.checks = configured?.map((config, index) => {
      const check = matched[index];
      return {id:config.id, url:`${target.endpoint?.replace(/\/$/, "")}${config.path}`,
        state:!check ? "missing" : check.expires_at && Date.parse(check.expires_at) <= now ? "stale" : check.health,
        checked_at:check?.checked_at, duration_ms:check?.duration_ms, health:check?.health};
    });
    target.check = matched.some(check => !check) ? undefined : matched.find(check => check?.health !== "healthy") ?? matched[0];
    target.lastCheck = target.check;
    const expired = matched.find(check => check?.expires_at && Date.parse(check.expires_at) <= now);
    if (expired) target.check = {...expired, health: "unknown"};
  }
  const environments = [...new Set(targets.flatMap(target => target.environment ? [target.environment] : []))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  return {records, containers, tools, targets, environments, system: records.find(item => item.kind === 'System')};
}

/** Endpoints are untrusted model text; never execute schemes or transmit embedded credentials. */
export function deploymentEndpoint(value?: string): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Keep non-web locations as plain text. */ }
}


/** A probe is a dated observation, never continuously observed health. */
export function deploymentHealth(target: DeploymentTarget): string {
  if (!target.check) return "Not observed";
  if (target.check.expires_at && Date.parse(target.check.expires_at) <= Date.now()) return "Observation stale";
  return target.check.health === "healthy" ? "Ready at last check" : target.check.health === "unhealthy" ? "Readiness check failed" : "Health unknown";
}
