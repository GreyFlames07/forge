import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { githubToken, setGithubToken, signInGithub } from "./github-session";
import { githubLocator, publication } from "./snapshot-provider";

export function ConnectionPanel() {
  const query = new URLSearchParams(window.location.search);
  const visible = query.has("provider") || import.meta.env.MODE === "hosted";
  const [repository, setRepository] = useState(query.get("repository") ?? "");
  const [branch, setBranch] = useState(query.get("ref") ?? "main");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [, render] = useState(0);
  useEffect(() => { const change = () => render(n => n + 1); window.addEventListener("forge-session", change); window.addEventListener("forge-connection", change); return () => { window.removeEventListener("forge-session", change); window.removeEventListener("forge-connection", change); }; }, []);
  if (!visible) return null;
  const connect = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams({ provider: "github", repository, ref: branch });
    try { githubLocator("?" + params); window.location.assign(window.location.pathname + "?" + params); } catch (problem) { setError((problem as Error).message); }
  };
  const login = async () => { setError(""); setBusy(true); try { await signInGithub(); } catch (problem) { setError((problem as Error).message); } finally { setBusy(false); } };
  return <section aria-label="GitHub Connection" className="space-y-2 border-b px-4 py-3">
    <form onSubmit={connect} className="flex flex-wrap items-center gap-2">
      <Input className="w-56" aria-label="GitHub Repository" placeholder="OWNER/REPO" value={repository} onChange={e => setRepository(e.target.value)} />
      <Input className="w-40" aria-label="Source Branch" value={branch} onChange={e => setBranch(e.target.value)} />
      <Button variant="outline" type="submit">Connect Repository</Button>
      {githubToken() ? <Button variant="outline" type="button" onClick={() => setGithubToken("")}>Disconnect GitHub</Button> : <Button variant="outline" type="button" disabled={busy} onClick={() => void login()}>{busy ? "Connecting…" : "Sign In With GitHub"}</Button>}
    </form>
    <p className="text-xs text-muted-foreground">{publication ? `Source ${publication.sourceCommit.slice(0, 12)} · Branch ${publication.branch}` : "Models load directly from GitHub. Private repositories require your GitHub access."}</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}

// @forge:code
// id: connect_github_repository
// name: Connect Github Repository
// description: Validate a repository locator and expose explicit GitHub sign-in/disconnect with
//   source provenance.
// component: component:github_snapshot_reader
// @forge:end
