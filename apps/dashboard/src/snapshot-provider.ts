import { projectRecords, type Snapshot } from "./data";
// @forge:code
// id: load_verified_snapshot
// name: Load Local Model
// description: Read and validate the configured local working-tree snapshot.
// component: component:dashboard_workbench
// verification:
//   required: []
// @forge:end
export async function loadSnapshot(signal?: AbortSignal): Promise<Snapshot> {
  const response = await fetch(`${import.meta.env.BASE_URL}forge-model.json`, {cache: "no-store", signal, redirect: "error"});
  if (!response.ok) throw new Error("Model unavailable. Check the configured repository and retry.");
  const snapshot: Snapshot = await response.json();
  projectRecords(snapshot);
  signal?.throwIfAborted();
  return snapshot;
}
