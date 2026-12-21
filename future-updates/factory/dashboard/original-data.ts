/** Presentation adapter for the canonical forge_model Result envelope. */
export interface Item {
  id: string;
  name: string;
  kind: string;
  description: string;
  parent?: string;
  file: string;
  line?: number;
  source: string;
  links: string[];
  freshness: string;
  record: Record<string, unknown>;
}
export interface DeploymentRecord {
  id: string;
  environment: string;
  target: string;
  containers: string[];
  action: "deploy" | "observe";
  state: "running" | "succeeded" | "failed" | "observed";
  started_at: string;
  completed_at?: string;
  source?: { revision: string | null; tree_state: string; working_tree_digest: string | null };
  checks: { configuration?: Record<string, unknown>; fingerprint?: string; observer?: string; id?: string; expires_at?: string; duration_ms?: number; containers?: string[]; url: string; health: "healthy" | "unhealthy" | "unknown"; checked_at: string }[];
}
export interface Snapshot {
  test_evidence?: {records: {test_case:string;native_id:string;message?:string|null;artifacts?:{name:string;url:string}[];status:"passed"|"failed"|"skipped"|"error";duration_ms:number|null;completed_at:string;run_id:string;environment:string|null;revision:string|null;current:boolean}[];rejected:number;unavailable:boolean};
  deployment_evidence?: { records: DeploymentRecord[]; unavailable: boolean; rejected: number };
  schema_version: string;
  model: Record<string, unknown>;
  findings: {
    code: string;
    ref: string;
    message: string;
    severity: string;
    source: string;
  }[];
  links: { from: string; to: string; relation: string }[];
  locations: Record<string, { file: string; line?: number }>;
  source: { revision?: string; tree_state?: string; repository?: string };
  freshness: Record<string, string>;
  sources: Record<string, string>;
  source_errors: Record<string, string>;
  structure_previews?: Record<string, {fields: import("./data-model").DataField[]; notices: string[]}>;
}
const labels: Record<string, string> = {
  system: "System",
  container: "Container",
  component: "Component",
  code: "Code",
  test_case: "Test case",
  flow: "Flow",
  entity: "Entity",
  data_structure: "Data structure",
  storage: "Storage",
  specification: "Specification",
  requirement: "Requirement",
  criterion: "Criterion",
  decision: "Decision",
  document: "Document",
  actor: "Actor",
  external_system: "External system",
};
function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((v) => v && typeof v === "object")
    : [];
}

// @forge:code
// id: project_dashboard_records
// name: Project Dashboard Records
// description: Display canonical snapshot records, declared hierarchy and engine-derived links without inventing evidence.
// component: component:dashboard_workbench
// symbol: projectRecords
// @forge:end
export function projectRecords(snapshot: Snapshot): Item[] {
  if (!["1.0.0", "1.1.0"].includes(snapshot.schema_version))
    throw new Error("Unsupported model snapshot version.");
  if (
    !snapshot.model ||
    !Array.isArray(snapshot.findings) ||
    !Array.isArray(snapshot.links) ||
    !snapshot.locations
  )
    throw new Error("Invalid model snapshot.");
  const output: Item[] = [];
  function add(
    kind: string,
    record: Record<string, unknown>,
    parent?: string,
    id?: string,
  ) {
    if (typeof record.id !== "string") return;
    const ref = id || `${kind}:${record.id}`;
    const location = snapshot.locations[ref];
    const description =
      record.description ||
      record.purpose ||
      record.statement ||
      (Array.isArray(record.responsibilities)
        ? record.responsibilities.join(" ")
        : "");
    const owner =
      parent || record.system || record.container || record.component;
    output.push({
      id: ref,
      name: String(record.name || record.id).replaceAll("_", " "),
      kind: labels[kind] || kind,
      description: String(description),
      parent: typeof owner === "string" ? owner : undefined,
      file: location?.file || "",
      line: location?.line,
      source: location
        ? snapshot.sources?.[location.file] ||
          snapshot.source_errors?.[location.file] ||
          "Source preview unavailable."
        : "No source location recorded.",
      freshness: snapshot.freshness?.[ref] || "No recorded review",
      links: [],
      record,
    });
    if (kind === "system")
      for (const k of ["actor", "external_system"])
        for (const r of records(record[k + "s"])) add(k, r, ref);
    if (kind === "specification")
      for (const r of records(record.requirements)) add("requirement", r, ref);
    if (kind === "requirement")
      for (const r of records(record.acceptance_criteria))
        add("criterion", r, ref);
    if (kind === "flow")
      for (const r of records(record.steps))
        add("step", r, ref, `${ref}/step:${r.id}`);
  }
  const system = snapshot.model.system;
  if (system && typeof system === "object")
    add("system", system as Record<string, unknown>);
  for (const [kind, value] of Object.entries(snapshot.model))
    if (kind !== "system" && labels[kind])
      for (const record of records(value)) add(kind, record);
  const ids = new Set(output.map((item) => item.id));
  for (const item of output)
    item.links = [
      ...new Set(
        snapshot.links.flatMap((edge) =>
          edge.from === item.id
            ? [edge.to]
            : edge.to === item.id
              ? [edge.from]
              : [],
        ),
      ),
    ].filter((id) => ids.has(id));
  return output;
}
