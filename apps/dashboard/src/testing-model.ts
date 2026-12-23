import { projectRecords, type Item, type Snapshot } from "./data";


/** Mirror the model's code applicability for presentation; product findings stay authoritative. */
export function isTestSupportCode(item?: Item): boolean {
  if (item?.kind !== 'Code') return false;
  if (item.record.role != null) return item.record.role === 'test_support';
  const path = String(item.record.file ?? item.file ?? '').replaceAll('\\', '/');
  const parts = path.split('/');
  const name = parts.pop() ?? '';
  return parts.some(part => ['test', 'tests', '__tests__', 'e2e'].includes(part)) ||
    name.includes('.test.') || name.includes('.spec.') ||
    (name.endsWith('.py') && (name.startsWith('test_') || name.endsWith('_test.py')));
}

export function verificationLinks(test: Item): { criterion: string; description: string }[] {
  return Array.isArray(test.record.verifies) ? test.record.verifies.filter(
    (link): link is { criterion: string; description: string } =>
      !!link && typeof link === "object" && typeof link.criterion === "string" && typeof link.description === "string",
  ) : [];
}

/** Stable hierarchy order shared by graph and table projections. */
export function verificationOrder(records: Item[]) {
  const byId = new Map(records.map(item => [item.id, item]));
  const path = (item: Item, seen = new Set<string>()): string => {
    if (seen.has(item.id)) return item.id;
    seen.add(item.id);
    const parent = byId.get(item.parent ?? '');
    return `${parent ? path(parent, seen) + '/' : ''}${item.name}/${item.id}`;
  };
  return (a: Item, b: Item) => path(a).localeCompare(path(b), undefined, {numeric: true, sensitivity: 'base'}) || a.id.localeCompare(b.id);
}

/** Derive traceability from authored test links; never infer execution success. */
export function testingModel(snapshot: Snapshot) {
  const records = projectRecords(snapshot);
  const order = verificationOrder(records);
  const requirements = records.filter(item => item.kind === "Requirement").sort(order);
  const criteria = records.filter(item => item.kind === "Criterion");
  const tests = records.filter(item => item.kind === "Test case").sort(order);
  const mapped = new Set(tests.flatMap(test => verificationLinks(test).map(link => link.criterion)));
  const criteriaFor = (id: string) => criteria.filter(item => item.parent === id);
  const gapsFor = (id: string) => criteriaFor(id).filter(item => !mapped.has(item.id));
  return { order, records, requirements, criteria, tests, mapped, criteriaFor, gapsFor };
}
// @forge:code
// id: project_verification_links
// name: Project Verification Links
// description: Derive verification records from authored test-to-criterion links and expose unmapped
//   criteria without inferring test execution.
// component: component:dashboard_testing_view
// verification:
//   required: []
// @forge:end
