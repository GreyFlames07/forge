import {expect,it} from "vitest";
import {deploymentGraph, deploymentStatus} from "./deployment-graph";
import type {Snapshot} from "./data";
const deploymentFixture: Snapshot = {
  schema_version:"1.1.0", model:{container:[
    {id:"api",name:"API",deployment:[{environment:"production"},{environment:"staging"}]},
    {id:"db",name:"Database",deployment:[{environment:"production"}]},
    {id:"cli",name:"CLI"},
  ]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{},
};
import {deploymentModel} from "./deployment-model";

it("retains declared targets in environment groups without inferring traffic from flows",()=>{
  const snapshot = {...deploymentFixture,model:{...deploymentFixture.model,flow:[{id:"serve",level:"container",steps:[
    {id:"a",performs:"container:api",next:[{step:"b"}]},
    {id:"b",performs:"container:db"},
  ]}]}};
  const graph=deploymentGraph(snapshot,"all");
  expect(graph.targets).toHaveLength(4);
  expect(graph.edges).toHaveLength(0);
  const production=graph.nodes.filter(node=>node.parentId==="environment:production");
  expect(production).toHaveLength(2);
  expect(production[0].position.y).toBe(production[1].position.y);
  expect(production[1].position.x-production[0].position.x).toBeGreaterThan(230);
  expect(deploymentGraph(snapshot,"env:staging").edges).toHaveLength(0);
  expect(deploymentGraph(snapshot,"env:staging").targets).toHaveLength(1);
});
it("keeps failed deployment status distinct from an earlier successful check",()=>{
  const target=deploymentModel(deploymentFixture).targets[0];
  expect(deploymentStatus(target).label).toBe("No observation recorded");
  expect(deploymentStatus({...target,latest:{id:"failed",target:"api",environment:"production",containers:["container:api"],action:"deploy",state:"failed",started_at:"2026-11-07T00:00:00Z",checks:[]}}).label).toBe("Deployment failed");
});

it("places external dependencies outside the internal system boundary",()=>{
  const snapshot = {...deploymentFixture,model:{...deploymentFixture.model,
    external_system:[{id:"supabase",name:"Supabase"}],
    flow:[{id:"auth",level:"container",steps:[
      {id:"a",performs:"container:api",next:[{step:"b"}]},
      {id:"b",performs:"external_system:supabase"},
    ]}],
  }};
  const graph=deploymentGraph(snapshot,"env:production");
  const dependency=graph.nodes.find(node=>node.id==="production:external_system:supabase")!;
  const boundary=graph.nodes.find(node=>node.id==="environment:production")!;
  expect(dependency).toBeDefined();
  expect(dependency.parentId).toBeUndefined();
  expect(dependency.position.x).toBeGreaterThan(boundary.position.x + Number(boundary.style?.width));
  expect(graph.nodes.filter(node=>node.type==="deployment" && node.id!==dependency.id).every(node=>node.parentId===boundary.id)).toBe(true);
  expect(graph.edges).toEqual([]);
});

// @forge:test_case
// id: deployment_graph_test_ts
// name: deployment graph test ts
// description: Verify deployment graph.test behavior.
// verifies: []
// @forge:end
