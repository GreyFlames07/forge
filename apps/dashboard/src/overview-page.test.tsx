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
  expect(screen.getByText('Unknown')).toBeVisible();
});

// @forge:test_case
// id: overview_page_test_tsx
// name: overview page test tsx
// description: Verify overview page.test behavior.
// verifies: []
// @forge:end
