import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { CheckoutStatus } from './checkout-status';
import type { CheckoutState } from './work-api';

const value:CheckoutState={mode:'cloud',branch:'main',commit:'abc12345fedcba',tracking_branch:'main',remote_commit:'fed98765',state:'update_pending',reason:'Uncommitted worker changes. Commit or reconcile to resume sync.',dirty:true,last_checked:1};

// @forge:test_case
// id: worker_checkout_status_controls
// name: Worker Checkout Status Controls
// description: Render source and native-auth progress with explicit component props; verify
//   branch/commit, pending reasons, fixed GitHub links, expiry and reconnect controls.
// verifies:
// - criterion: criterion:cloud_checkout_visibility
//   description: Identify the served branch and commit without claiming missing sync evidence.
// - criterion: criterion:cloud_github_reconnect
//   description: Show public codes, disable duplicate requests and enable expired-code retries.
// @forge:end
it('identifies the served worker source and explains pending updates',async()=>{
  const check=vi.fn();render(<CheckoutStatus value={value} busy={false} check={check}/>);
  expect(screen.getByRole('region',{name:'Checkout status'})).toHaveTextContent('Branch main');
  expect(screen.getByText('abc12345')).toHaveAttribute('title',value.commit);
  expect(screen.getByRole('status')).toHaveTextContent('Update pending');
  expect(screen.getByText(/Tracking origin\/main/)).toHaveTextContent(value.reason);
  await userEvent.click(screen.getByRole('button',{name:'Check for updates'}));expect(check).toHaveBeenCalledOnce();
});

it('shows failure and disables duplicate checks while a request is active',()=>{
  render(<CheckoutStatus value={{...value,state:'error',reason:'Fetch failed'}} busy check={()=>{}}/>);
  expect(screen.getByRole('status')).toHaveTextContent('Sync failed');
  expect(screen.getByRole('button',{name:'Checking updates…'})).toBeDisabled();
});

it('identifies a local checkout without offering automatic updates',()=>{
  render(<CheckoutStatus value={{...value,mode:'local'}} busy={false} check={()=>{}}/>);
  expect(screen.getByRole('region',{name:'Checkout status'})).toHaveTextContent('Local checkout');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('offers reconnect and renders only the fixed GitHub verification link',async()=>{
  const reconnect=vi.fn();
  const {rerender}=render(<CheckoutStatus value={{...value,state:'auth_required',github:{state:'auth_required',reason:'GitHub sign-in required'}}} busy={false} check={()=>{}} reconnect={reconnect}/>);
  await userEvent.click(screen.getByRole('button',{name:'Reconnect GitHub'}));expect(reconnect).toHaveBeenCalledOnce();
  rerender(<CheckoutStatus value={{...value,github:{state:'pending',reason:'Authorize this worker',user_code:'ABCD-1234',verification_uri:'https://evil.invalid'}}} busy={false} check={()=>{}} reconnect={reconnect}/>);
  expect(screen.getByLabelText('GitHub device code')).toHaveTextContent('ABCD-1234');
  expect(screen.getByRole('link',{name:'Open GitHub'})).toHaveAttribute('href','https://github.com/login/device');
  expect(screen.getByRole('button',{name:'GitHub sign-in pending'})).toBeDisabled();
});

it('clears the code after expiration and enables a new reconnect',()=>{
  render(<CheckoutStatus value={{...value,github:{state:'expired',reason:'GitHub sign-in expired',user_code:'ABCD-1234'}}} busy={false} check={()=>{}} reconnect={()=>{}}/>);
  expect(screen.queryByLabelText('GitHub device code')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Reconnect GitHub'})).toBeEnabled();
});
