import { expect, it } from 'vitest';
import { workItems } from './work-items';
import type { WorkState } from './work-api';
import type { MaintenanceState } from './maintenance-state';

const work: WorkState = {tickets: [], launches: [], connectors: []};
const maintenance: MaintenanceState = {digest:'d',settings:{enabled:true,verification:{}},runner:{state:'running'},incidents:[],events:[]};
function ticket(id: string, status = 'ready'): WorkState['tickets'][number] {
  return {revision:1, ticket:{version:1,id,title:id,type:'bug',status,priority:'normal',description:'',model_refs:[],acceptance:[],verification:{},delivery:{base_branch:'main'}}};
}
// @forge:test_case
// id: unified_work_queue_classification
// name: Unified Work Queue Classification
// description: Combine requested tickets and detected incidents, deduplicate retained proposals,
//   keep failed/uncertain agents and unverified completion actionable, and never infer production recovery.
// verifies:
// - criterion: criterion:unified_work_attention
//   description: Mixed work retains its identity and prioritizes actionable failures and uncertain state.
// @forge:end
it('prioritizes failed and unknown agents, retains planning, and flags unverified done', () => {
  const rows = workItems({...work, tickets:[ticket('new'),ticket('done','done'),ticket('failed'),ticket('lost'),ticket('active')],
    launches:[{id:'a',ticket:'failed',agent:'codex',state:'failed',detail:'failure',updated:1},
      {id:'b',ticket:'lost',agent:'codex',state:'unknown',detail:'heartbeat lost',updated:2},
      {id:'c',ticket:'active',agent:'claude',state:'running',detail:'working',updated:3}]}, null, null);
  expect(rows.filter(row=>row.group==='attention').map(row=>row.id).sort()).toEqual(['done','failed','lost']);
  expect(rows.find(row=>row.id==='active')?.group).toBe('working');
  expect(rows.find(row=>row.id==='new')?.group).toBe('backlog');
  expect(rows[0].group).toBe('attention');
});
it('shows an incident proposal once and keeps imported proposals separate', () => {
  const rows=workItems(work,{...maintenance,incidents:[{id:'INC-1',state:'awaiting_review',environment:'production',component:'container:api',revision:'baseline'}],reviews:[
    {id:'INC-1',label:'Retried payment',candidate:'candidate',state:'awaiting_review',imported:false},
    {id:'demo',label:'Imported example',candidate:'example',state:'awaiting_review',imported:true},
  ]},null);
  expect(rows).toHaveLength(2);
  expect(rows.find(row=>row.id==='INC-1')).toMatchObject({kind:'incident',group:'review',title:'Retried payment'});
  expect(rows.find(row=>row.id==='demo')).toMatchObject({kind:'proposal',proposal:{imported:true}});
});
it('does not report active execution after heartbeat loss or verified production recovery from a healthy sample', () => {
  const incident={id:'INC-1',state:'investigating',dispatch:'running',environment:'production',component:'container:api',revision:null};
  expect(workItems(work,{...maintenance,incidents:[incident]},null)[0].group).toBe('working');
  expect(workItems(work,{...maintenance,runner:{state:'unknown'},incidents:[incident]},null)[0].group).toBe('attention');
  expect(workItems(work,{...maintenance,runner:{state:'unknown'},incidents:[{...incident,observed_recovered_at:'2026-12-05T12:00:00Z'}]},null)[0].group).toBe('recovery');
});

it('does not hide a live or uncertain agent behind a cancelled ticket declaration', () => {
  const row=ticket('cancelled','cancelled');
  const run={id:'a',ticket:'cancelled',agent:'codex',state:'running',detail:'still executing',updated:1};
  expect(workItems({...work,tickets:[row],launches:[run]},null,null)[0].group).toBe('working');
  expect(workItems({...work,tickets:[row],launches:[{...run,state:'unknown'}]},null,null)[0].group).toBe('attention');
});

it('uses documented component names for incident summaries while preserving identity and state', () => {
  const rows=workItems(work,{...maintenance,incidents:[{id:'INC-1',state:'blocked',environment:'local',component:'container:api',revision:null}]},null,new Map([['container:api','Account API']]));
  expect(rows[0]).toMatchObject({id:'INC-1',title:'Account API · blocked',state:'blocked'});
});
