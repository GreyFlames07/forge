import { projectRecords, type Item, type Snapshot } from "./data";

export interface DecisionLink {
  item: Item;
  from: string;
  to: string;
  source?: Item;
  target?: Item;
  supersededBy: Item[];
}
// @forge:code
// id: project_decision_influences
// name: Project Decision Influences
// description: Resolve live decision endpoints and derive supersession without inventing historical
//   resolution or indirect relationships.
// component: component:dashboard_decisions_view
// symbol: decisionLinks
// verification:
//   required: []
// @forge:end
/** Project authored endpoints only; supersession is derived from replacement records. */
export function decisionLinks(snapshot: Snapshot): DecisionLink[] {
  const records = projectRecords(snapshot);
  const byId = new Map(records.map((item) => [item.id, item]));
  const decisions = records.filter((item) => item.kind === "Decision");
  return decisions.map((item) => {
    const supersededBy = decisions.filter((replacement) => Array.isArray(replacement.record.supersedes) && replacement.record.supersedes.includes(item.id));
    const from = String(item.record.from ?? "Missing source");
    const to = String(item.record.to ?? "Missing target");
    // Historical endpoints require preserved provenance; never substitute a current reused ID.
    return { item, from, to, source: supersededBy.length ? undefined : byId.get(from), target: supersededBy.length ? undefined : byId.get(to), supersededBy };
  });
}
export function filterDecisions(links: DecisionLink[], status: string, search: string) {
  const query = search.trim().toLowerCase();
  return links.filter((link) => (status === "all" || (status === "superseded" ? !!link.supersededBy.length : !link.supersededBy.length)) &&
    [link.item.name, link.item.description, link.from, link.to, link.source?.name, link.target?.name].join(" ").toLowerCase().includes(query));
}
