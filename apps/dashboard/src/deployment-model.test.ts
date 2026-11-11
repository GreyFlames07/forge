import { expect, it } from 'vitest';
import { deploymentEndpoint, deploymentModel } from './deployment-model';
import type { Snapshot } from './data';
export const deploymentFixture: Snapshot = {
  schema_version: '1.1.0', model: {
    system: {id: 'example', name: 'Example project'},
    container: [
      {id: 'api', name: 'API', system: 'system:example', technology: 'Node.js', deployment: [
        {environment: 'staging', platform: 'Worker', endpoint: 'https://staging.example.test'},
        {environment: 'production', platform: 'Worker', location: 'Europe', endpoint: 'https://example.test'},
      ]},
      {id: 'db', name: 'Database', system: 'system:example', deployment: [{environment: 'production', platform: 'PostgreSQL'}]},
      {id: 'cli', name: 'CLI', system: 'system:example'},
    ],
  }, findings: [], links: [], locations: {}, source: {revision: 'abc123'}, sources: {}, source_errors: {}, freshness: {},
};
it('projects each declared environment and retains unmapped containers without inventing health', () => {
  const result = deploymentModel(deploymentFixture);
  expect(result.environments).toEqual(['production', 'staging']);
  expect(result.targets).toHaveLength(4);
  expect(result.targets.filter(target => !target.environment).map(target => target.container.name)).toEqual(['CLI']);
  expect(result.targets.every(target => !('health' in target))).toBe(true);
  expect(new Set(result.targets.map(target => target.id)).size).toBe(4);
});
it('only makes credential-free HTTP endpoints clickable', () => {
  expect(deploymentEndpoint('https://example.test/app')).toBe('https://example.test/app');
  for (const value of ['javascript:alert(1)', 'file:///tmp/test', '//example.test', 'https://user:secret@example.test', 'not a url']) expect(deploymentEndpoint(value)).toBeUndefined();
});
it('handles empty models and incomplete optional declarations', () => {
  expect(deploymentModel({...deploymentFixture, model: {}}).targets).toEqual([]);
  const result = deploymentModel({...deploymentFixture, model: {container: [{id:'app', deployment:[null, {}, {environment:'  '}, {environment:'dev'}]}]}});
  expect(result.targets).toHaveLength(1);
  expect(result.targets[0].environment).toBe('dev');
});

it('separates observations, successful deployments and failed later attempts', () => {
  const record = { id: 'launch', environment: 'production', target: 'api', containers: ['container:api'], action: 'deploy' as const, state: 'succeeded' as const, started_at: '2026-11-07T10:00:00Z', completed_at: '2026-11-07T10:01:00Z', source: {revision:'deployed-sha',tree_state:'dirty',working_tree_digest:null}, checks: [] };
  const result = deploymentModel({...deploymentFixture, deployment_evidence: { unavailable:false, rejected:0, records: [
    record,
    {...record, id:'check', action:'observe', state:'observed', source:undefined, completed_at:'2026-11-07T11:00:00Z', checks:[{url:'https://example.test/readyz',health:'unhealthy',checked_at:'2026-11-07T11:00:00Z'}]},
    {...record, id:'other', environment:'staging', completed_at:'2026-11-07T12:00:00Z'},
  ]}});
  const target = result.targets.find(item => item.container.id === 'container:api' && item.environment === 'production')!;
  expect(target.latest?.id).toBe('check');
  expect(target.lastSuccessful?.source?.revision).toBe('deployed-sha');
  expect(target.check?.health).toBe('unhealthy');
  expect(target.history).toHaveLength(2);
});

it('keeps undeployed CLI and batch tools separate from hosted targets', () => {
  const result = deploymentModel({...deploymentFixture, model:{container:[
    {id:'cli',kind:'console_application'}, {id:'job',kind:'batch_application'},
    {id:'hosted_job',kind:'batch_application',deployment:[{environment:'ci'}]},
    {id:'api',kind:'web_service'},
  ]}});
  expect(result.tools.map(item => item.id)).toEqual(['container:cli','container:job']);
  expect(result.targets.map(item => item.container.id)).toEqual(['container:api','container:hosted_job']);
});

it('uses the model-service probe rather than an HTML check on the same origin', () => {
  const fixture = {...deploymentFixture, model:{container:[
    {id:'browser',deployment:[{environment:'local',endpoint:'http://127.0.0.1:4174'}]},
    {id:'service',deployment:[{environment:'local',endpoint:'http://127.0.0.1:4174'}]},
  ]}, deployment_evidence:{unavailable:false,rejected:0,records:[{
    id:'check',environment:'local',target:'dashboard',containers:['container:browser','container:service'],
    action:'observe' as const,state:'observed' as const,started_at:'2026-11-07T10:00:00Z',
    checks:[
      {url:'http://127.0.0.1:4174/',health:'healthy' as const,checked_at:'2026-11-07T10:00:00Z',containers:['container:browser']},
      {url:'http://127.0.0.1:4174/forge-model.json',health:'unhealthy' as const,checked_at:'2026-11-07T10:00:00Z',containers:['container:service']},
    ],
  }]}};
  const result = deploymentModel(fixture);
  expect(result.targets.find(item => item.container.id === 'container:browser')?.check?.health).toBe('healthy');
  expect(result.targets.find(item => item.container.id === 'container:service')?.check?.health).toBe('unhealthy');
});

it('requires matching declared check identity and expires successful observations', () => {
  const snapshot: Snapshot = {...deploymentFixture, model:{container:[{
    id:'api',deployment:[{environment:'production',endpoint:'https://example.test',
      monitoring:{checks:[{id:'ready',kind:'http',path:'/readyz',stale_after_seconds:60}]}}],
  }]}, deployment_evidence:{unavailable:false,rejected:0,records:[{
    id:'observation',target:'model',environment:'production',containers:['container:api'],
    action:'observe',state:'observed',started_at:new Date().toISOString(),checks:[{
      id:'ready',url:'https://example.test/readyz',health:'healthy',fingerprint:'a'.repeat(64),
      configuration:{id:'ready',kind:'http',path:'/readyz',stale_after_seconds:60},
      checked_at:new Date(Date.now()-120_000).toISOString(),containers:['container:api'],
    }],
  }]}};
  expect(deploymentModel(snapshot).targets[0].check?.health).toBe('unknown');
  expect(deploymentModel(snapshot).targets[0].lastCheck?.health).toBe('healthy');
  snapshot.deployment_evidence!.records.unshift({...snapshot.deployment_evidence!.records[0],id:'new-without-checks',checks:[]});
  expect(deploymentModel(snapshot).targets[0].lastCheck?.health).toBe('healthy');
  snapshot.deployment_evidence!.records.shift();
  snapshot.deployment_evidence!.records[0].checks[0].checked_at = new Date().toISOString();
  expect(deploymentModel(snapshot).targets[0].check?.health).toBe('healthy');
  snapshot.deployment_evidence!.records[0].checks[0].configuration!.expect = {json:{status:'ready'}};
  expect(deploymentModel(snapshot).targets[0].check).toBeUndefined();
  delete snapshot.deployment_evidence!.records[0].checks[0].configuration!.expect;
  snapshot.deployment_evidence!.records[0].checks[0].id = 'wrong';
  expect(deploymentModel(snapshot).targets[0].check).toBeUndefined();
});

// @forge:test_case
// id: deployment_monitoring_projection
// name: Deployment monitoring projection
// description: Verify environment isolation, exact declared check matching and expiry of successful observations using synthetic deployment evidence.
// component: component:dashboard_deployments_view
// verifies: []
// @forge:end
