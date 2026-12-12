import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';
import { rememberModel } from './model-cache';
import type { GitHubState } from './work-api';

afterEach(() => vi.unstubAllGlobals());

const snapshot = {schema_version:'1.1.0', model:{system:{id:'demo',name:'Example',purpose:'Example project',boundary:'Local project',actors:[],external_systems:[]},container:[]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{}};

// @forge:test_case
// id: shared_github_connection_controls
// symbol: keeps checkout and GitHub connection in the shared header across pages
// name: Shared GitHub connection controls
// description: Substitute the project API, navigate between real dashboard pages,
//   and assert one persistent header control retains checkout identity and safe native
//   reconnect instructions instead of a page-specific Work banner.
// verifies:
// - criterion: criterion:cloud_checkout_visibility
//   description: Checkout identity is accessible from the shared header after navigation.
// - criterion: criterion:cloud_github_reconnect
//   description: The header submits the protected native login action and retains pending consent.
// @forge:end
it('keeps checkout and GitHub connection in the shared header across pages', async () => {
  rememberModel(snapshot);
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true,json:async()=>({tickets:[],launches:[],connectors:[],checkout:{mode:'local',branch:'feature/notes',commit:'1234567890abcdef',state:'local',dirty:true,reason:'Local checkout'}})})));
  render(<App/>);
  const header = document.querySelector('.dashboard-header') as HTMLElement;
  const trigger = within(header).getByRole('button',{name:'GitHub connection'});
  await userEvent.click(trigger);
  expect(await screen.findByRole('region',{name:'Checkout status'})).toHaveTextContent('Branch feature/notes');
  expect(screen.getByText('12345678')).toBeVisible();
  await userEvent.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  await userEvent.click(screen.getByRole('button',{name:'Data'}));
  expect(await screen.findByRole('heading',{name:'Data',level:1})).toBeVisible();
  expect(within(header).getByRole('button',{name:'GitHub connection'})).toBe(trigger);
  await userEvent.click(trigger);
  expect(screen.getByRole('region',{name:'Checkout status'})).toHaveTextContent('Local checkout');
  expect(screen.queryByText('GitHub access verified')).not.toBeInTheDocument();
});

it('reconnects through the protected API and retains pending sign-in after navigation', async () => {
  rememberModel(snapshot);
  let github:GitHubState={state:'auth_required',reason:'GitHub sign-in required'};
  const fetcher=vi.fn(async (_url,options) => {
    const action=options?.body ? JSON.parse(options.body).action : null;
    if(action==='github_login') {github={state:'pending',reason:'Authorize this worker',user_code:'ABCD-1234',verification_uri:'https://evil.invalid'};return {ok:true,json:async()=>({github})};}
    return {ok:true,json:async()=>({tickets:[],launches:[],connectors:[],checkout:{mode:'cloud',branch:'main',commit:'12345678',state:'auth_required',reason:'GitHub sign-in required',github}})};
  });
  vi.stubGlobal('fetch',fetcher);
  render(<App/>);
  await userEvent.click(screen.getByRole('button',{name:'GitHub connection'}));
  await userEvent.click(await screen.findByRole('button',{name:'Reconnect GitHub'}));
  expect(await screen.findByLabelText('GitHub device code')).toHaveTextContent('ABCD-1234');
  expect(screen.getByRole('link',{name:'Open GitHub'})).toHaveAttribute('href','https://github.com/login/device');
  expect(screen.getByRole('button',{name:'GitHub sign-in pending'})).toBeDisabled();
  const call=fetcher.mock.calls.find(([,options])=>options?.body&&JSON.parse(options.body).action==='github_login');
  expect(call?.[1].headers['X-Forge-Observe']).toBe('1');
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button',{name:'Architecture'}));
  expect(await screen.findByRole('heading',{name:'Architecture',level:1})).toBeVisible();
  await userEvent.click(screen.getByRole('button',{name:'GitHub connection'}));
  expect(screen.getByLabelText('GitHub device code')).toHaveTextContent('ABCD-1234');
});

it('retains checkout details on reconnect failure and retries only on request', async () => {
  rememberModel(snapshot);
  let attempts=0;
  const checkout={mode:'cloud',branch:'main',commit:'12345678',state:'auth_required',reason:'Sign in required',github:{state:'auth_required',reason:'Sign in required'}};
  const fetcher=vi.fn(async (_url,options) => {
    if(options?.body && JSON.parse(options.body).action==='github_login') {
      attempts++;
      return {ok:false,json:async()=>({error:'GitHub network unavailable'})};
    }
    return {ok:true,json:async()=>({tickets:[],launches:[],connectors:[],checkout})};
  });
  vi.stubGlobal('fetch',fetcher);
  render(<App/>);
  await userEvent.click(screen.getByRole('button',{name:'GitHub connection'}));
  await userEvent.click(await screen.findByRole('button',{name:'Reconnect GitHub'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('GitHub network unavailable');
  expect(screen.getByRole('region',{name:'Checkout status'})).toHaveTextContent('Branch main');
  expect(screen.getByText('Showing the last known checkout.')).toBeVisible();
  expect(attempts).toBe(1);
  await userEvent.click(screen.getByRole('button',{name:'Reconnect GitHub'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('GitHub network unavailable');
  expect(attempts).toBe(2);
});
