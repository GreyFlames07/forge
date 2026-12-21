import { afterEach, describe, expect, it, vi } from "vitest";
import { modelPlugin } from "./model-plugin";
import { localApi } from "./local-api";
const api = vi.hoisted(() => ({handle:vi.fn(),close:vi.fn()}));
vi.mock("./local-api", () => ({localApi:vi.fn(()=>api),projectHostname:()=>"forge.localhost"}));
afterEach(()=>vi.unstubAllEnvs());
describe("development model proxy routing", () => {
  it("binds the configured repository and forwards only model routes", () => {
    vi.stubEnv("FORGE_MODEL_ROOT","/configured/project");
    let middleware: (req:{url:string},res:{writeHead:ReturnType<typeof vi.fn>;end:ReturnType<typeof vi.fn>},next:ReturnType<typeof vi.fn>)=>void = ()=>{};
    const server={printUrls:vi.fn(),httpServer:{once:vi.fn(),address:()=>({port:4185})},config:{logger:{info:vi.fn()}},middlewares:{use:(fn:typeof middleware)=>{middleware=fn;}}};
    const configure=modelPlugin().configureServer as unknown as (server:unknown)=>void;
    configure(server); expect(localApi).toHaveBeenCalledWith(expect.any(String),"/configured/project",expect.any(Object));
    const response={writeHead:vi.fn(),end:vi.fn()},next=vi.fn();
    middleware({url:"/forge-model.json"},response,next); expect(api.handle).toHaveBeenCalledTimes(1);
    middleware({url:"/api/unknown"},response,next); expect(response.writeHead).toHaveBeenCalledWith(404,expect.any(Object));
    middleware({url:"/assets/main.js"},response,next); expect(next).toHaveBeenCalledTimes(1);
    server.printUrls(); expect(server.config.logger.info).toHaveBeenCalledWith(expect.stringContaining("forge.localhost:4185"));
    expect(server.httpServer.once).toHaveBeenCalledWith("close",api.close);
  });
});

// @forge:test_case
// id: development_model_proxy_contract
// name: Development model proxy routing
// description: Configure the actual plugin with an isolated API seam, assert selected repository and model routing, reject unrelated API routes and preserve asset routing and close ownership.
// locator: file
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:serve_dashboard_snapshot
//   types: [unit.happy, unit.negative]
//   description: Model requests delegate to the API, unknown API paths return 404 and assets reach the next middleware.
// @forge:end
