import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { OverviewPage } from './overview-page';
import { rememberModel } from './model-cache';

it('keeps all previews visible and opens the full deployment page', async () => {
  rememberModel({schema_version:'1.1.0',model:{system:{id:'demo',name:'Demo'},container:[{id:'api',name:'API',system:'system:demo',deployment:[{environment:'staging',platform:'Worker'}]}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{}});
  const navigate = vi.fn();
  render(<OverviewPage onNavigate={navigate}/>);
  for (const name of ['Model overview','Deployments overview','Testing overview']) expect(screen.getByRole('region',{name})).toBeVisible();
  expect(screen.getByRole('img',{name:'No acceptance criteria documented'})).toBeVisible();
  await userEvent.click(screen.getByRole('button',{name:'Open Deployments'}));
  expect(navigate).toHaveBeenCalledWith('Deployments');
  expect(new URLSearchParams(window.location.search).get('deploymentEnvironment')).toBe('env:staging');
});

it('filters service rows by environment and presents mapping coverage without claiming test success', async () => {
  rememberModel({schema_version:'1.1.0',model:{system:{id:'demo',name:'Demo',purpose:'A simple example system.'},container:[{id:'api',name:'API',system:'system:demo',deployment:[{environment:'production',platform:'Production worker'},{environment:'staging',platform:'Staging worker'}]}],requirement:[{id:'r',acceptance_criteria:[{id:'one',description:'First criterion'},{id:'two',description:'Second criterion'}]}],test_case:[{id:'test',verifies:[{criterion:'criterion:one',description:'Checks the first criterion'}]}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{}});
  render(<OverviewPage onNavigate={vi.fn()}/>);
  expect(screen.getByText('A simple example system.')).toBeVisible();
  expect(screen.getByRole('img',{name:'50% of acceptance criteria mapped to tests'})).toBeVisible();
  expect(screen.getByLabelText("Test execution summary")).toBeVisible();
  expect(screen.getByText('Production worker')).toBeVisible();
  expect(screen.queryByText('Staging worker')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('combobox',{name:'Deployment environment'}));
  await userEvent.click(screen.getByRole('option',{name:'staging'}));
  expect(screen.getByText('Staging worker')).toBeVisible();
  expect(screen.queryByText('Production worker')).not.toBeInTheDocument();
  expect(screen.getByText('Not checked')).toBeVisible();
});

// @forge:test_case
// id: overview_page_test_tsx
// name: overview page test tsx
// description: Verify overview page.test behavior.
// verifies: []
// @forge:end

it('leads with source freshness and separates old passes from current outcomes', () => {
  const base={native_id:'case',duration_ms:1,environment:'local',revision:'old',run_id:'old',completed_at:'2026-12-09T12:00:00Z',current:false,status:'passed' as const};
  rememberModel({schema_version:'1.1.0',model:{system:{id:'demo',name:'Demo'},test_case:[{id:'old'},{id:'current'},{id:'missing'}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{revision:'1234567890',tree_state:'dirty'},test_evidence:{records:[{...base,test_case:'test_case:old'},{...base,test_case:'test_case:current',revision:'1234567890',current:true,run_id:'new',completed_at:'2026-12-10T12:00:00Z',status:'failed'}],rejected:1,unavailable:false}});
  render(<OverviewPage onNavigate={vi.fn()}/>);
  expect(screen.getByRole('heading',{name:'Evidence freshness'})).toBeVisible();
  expect(screen.getByLabelText('Current-source test evidence')).toHaveTextContent('1 of 3 test cases match the current source');
  expect(screen.getByLabelText('Test execution summary')).toHaveTextContent('0 passed · 1 failed · 0 skipped');
  expect(screen.getByText('1 stale · 1 never run')).toBeVisible();
  expect(screen.getByText('Some test evidence could not be read.')).toBeVisible();
  expect(screen.getByText('Uncommitted changes')).toBeVisible();
  expect(screen.getByText('Latest recorded run').querySelector('time')).toHaveAttribute('dateTime','2026-12-10T12:00:00Z');
});

it('marks an expired healthy deployment check as overdue', () => {
  rememberModel({schema_version:'1.1.0',model:{system:{id:'demo',name:'Demo'},container:[{id:'api',name:'API',system:'system:demo',deployment:[{environment:'local',endpoint:'http://example.invalid'}]}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{},deployment_evidence:{rejected:0,unavailable:false,records:[{id:'old',environment:'local',target:'api',containers:['container:api'],action:'observe',state:'observed',started_at:'2000-01-01T00:00:00Z',checks:[{url:'http://example.invalid/readyz',health:'healthy',checked_at:'2000-01-01T00:00:00Z',expires_at:'2000-01-01T00:01:00Z'}]}]}});
  render(<OverviewPage onNavigate={()=>{}}/>);
  expect(screen.getByRole('button',{name:'Inspect API in local'})).toHaveTextContent('Check overdue');
  expect(screen.queryByText('Healthy at last check')).not.toBeInTheDocument();
});
