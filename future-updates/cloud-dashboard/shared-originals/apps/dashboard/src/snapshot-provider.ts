// @forge:component
// id: github_snapshot_reader
// name: GitHub Snapshot Reader
// description: Load current local or GitHub branch models through the shared engine.
// container: container:dashboard_browser
// responsibilities:
// - Validate model provenance before rendering.
// - Keep GitHub access tokens in memory and clear loaded records on session changes.
// @forge:end
import { projectRecords, type Snapshot } from "./data";
import { githubToken, notifyConnection, setGithubToken, sessionRevision } from "./github-session";

export interface Locator { repository: string; ref: string }
export let publication: { sourceCommit: string; branch: string } | null = null;
export function githubLocator(search = window.location.search): Locator | null {
  const params = new URLSearchParams(search);
  if (!params.has("provider")) return null;
  if (params.get("provider") !== "github") throw new Error("Unsupported model provider.");
  const repository = params.get("repository") ?? "";
  const ref = params.get("ref") ?? "main";
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(repository) || [".", ".."].includes(repository.split("/")[1])) throw new Error("Choose a GitHub repository as OWNER/REPO.");
  if (!/^[A-Za-z0-9][A-Za-z0-9/_.-]{0,254}$/.test(ref) || ref.includes("..") || ref.endsWith("/") || ref.includes("//")) throw new Error("Invalid source branch.");
  if (params.has("manifest")) throw new Error("Publishing URLs are retired. Select your source branch.");
  return { repository, ref };
}
async function boundedBytes(response: Response, limit: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > limit) throw new Error("Published model exceeds the supported size.");
  const reader = response.body?.getReader();
  if (!reader) { const bytes = new Uint8Array(await response.arrayBuffer()); if (bytes.length > limit) throw new Error("Published model exceeds the supported size."); return bytes; }
  const chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) { const { done, value } = await reader.read(); if (done) break; length += value.length; if (length > limit) throw new Error("Published model exceeds the supported size."); chunks.push(value); }
  } catch (error) { await reader.cancel(); throw error; }
  const bytes = new Uint8Array(length); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; } return bytes;
}
const parse = (bytes: Uint8Array) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
// @forge:code
// id: load_verified_snapshot
// name: Load Live Model
// description: Read the local working tree or the selected GitHub branch through its backend, rejecting mismatched provenance and stale sessions.
// component: component:github_snapshot_reader
// @forge:end
export async function loadSnapshot(signal?: AbortSignal): Promise<Snapshot> {
  const locator = githubLocator();
  const revision = sessionRevision();
  if (!locator && import.meta.env.MODE === "hosted") throw new Error("Connect a GitHub repository to view its model.");
  const token = githubToken();
  const url = locator ? "/api/model?" + new URLSearchParams({repository:locator.repository, ref:locator.ref}) : `${import.meta.env.BASE_URL}forge-model.json`;
  const response = await fetch(url, {cache:"no-store", signal, redirect:"error", headers: locator && token ? {Authorization:`Bearer ${token}`} : {}});
  if (response.status === 401 && token) setGithubToken("");
  if (!response.ok) throw new Error(locator ? "Model unavailable. Check GitHub access and the source branch, then retry." : "Model unavailable. Check the configured repository and retry.");
  const snapshot: Snapshot = locator ? parse(await boundedBytes(response, 32 * 1024 * 1024)) : await response.json();
  projectRecords(snapshot);
  if (locator) {
    const source = snapshot.source as Snapshot["source"] & {branch?: string};
    if (source.repository?.toLowerCase() !== locator.repository.toLowerCase() || source.branch !== locator.ref || !/^[a-f0-9]{40,64}$/.test(source.revision ?? "")) throw new Error("Model source identity does not match the selected repository and branch.");
  }
  signal?.throwIfAborted();
  if (revision !== sessionRevision()) throw new Error("GitHub session changed. Reload the model.");
  publication = locator ? {sourceCommit:snapshot.source.revision!, branch:locator.ref} : null;
  notifyConnection();
  return snapshot;
}
export function clearPublication() { publication = null; }
