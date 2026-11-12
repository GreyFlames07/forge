import { webcrypto } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { githubToken, setGithubToken, signInGithub } from "./github-session";
import { loadSnapshot } from "./snapshot-provider";

afterEach(() => { setGithubToken(""); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });


// @forge:test_case
// id: branch_model_identity
// symbol: rejects another repository's model response
// name: Reject Wrong Branch Model
// description: Reject a response belonging to another repository.
// verifies:
// - criterion: criterion:flow_read_published_model_26_behavior
//   description: The viewer rejects mismatched repository provenance.
// @forge:end
it("rejects another repository's model response", async () => {
  window.history.replaceState({}, "", "?provider=github&repository=example/demo");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({schema_version:"1.1.0", model:{system:{id:"demo"}}, findings:[], links:[], locations:{}, source:{revision:"a".repeat(40),repository:"other/repo",branch:"main"}})));
  await expect(loadSnapshot()).rejects.toThrow("identity");
});

// @forge:test_case
// id: flow_github_viewer_login_22
// symbol: accepts only the bound OAuth popup response
// name: Validate OAuth Popup Messages
// description: Reject wrong origins, windows and channels before accepting a matching popup token.
// verifies:
// - criterion: criterion:flow_github_viewer_login_22_behavior
//   description: The popup result must match the exact origin, window and random channel.
// @forge:end
it("accepts only the bound OAuth popup response", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("VITE_GITHUB_AUTH_ORIGIN", "http://localhost:4175");
  const popup = {closed:false,close:vi.fn()};
  const open = vi.spyOn(window,"open").mockReturnValue(popup as unknown as Window);
  const completed = signInGithub();
  const channel = new URL(String(open.mock.calls[0][0])).searchParams.get("channel");
  const data = {type:"forge-github-auth",channel,token:"fixture-token",expiresIn:3600};
  const send = (origin:string, source:unknown, payload=data) => window.dispatchEvent(new MessageEvent("message",{origin,source:source as Window,data:payload}));
  send("https://wrong.example",popup);
  send("http://localhost:4175",{});
  send("http://localhost:4175",popup,{...data,channel:"wrong"});
  expect(githubToken()).toBe("");
  send("http://localhost:4175",popup);
  await completed;
  expect(githubToken()).toBe("fixture-token");
  expect(popup.close).toHaveBeenCalledOnce();
});
