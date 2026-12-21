import type { Snapshot } from "./data";

// One configured repository per dashboard session. Explicit refresh replaces it;
// page navigation reuses the validated snapshot without repeating a crawl.
let snapshot: Snapshot | null = null;
window.addEventListener("forge-session", () => { snapshot = null; });
export const cachedModel = () => snapshot;
export function rememberModel(next: Snapshot | null) { snapshot = next; }
// @forge:code
// id: cache_dashboard_snapshot
// name: Cache Dashboard Snapshot
// description: Reuse the current validated snapshot during navigation and replace or clear it on
//   refresh and session changes.
// component: component:dashboard_workbench
// verification:
//   required: []
// @forge:end
