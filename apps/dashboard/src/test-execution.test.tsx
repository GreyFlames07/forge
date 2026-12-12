import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TestExecution } from './test-execution';
import type { Snapshot } from './data';

describe('test execution evidence',()=>{
  it('does not infer a pass without an explicit mapping',()=>{
    render(<TestExecution snapshot={{} as Snapshot} testCase="test_case:a"/>);
    expect(screen.getByText('No execution result linked to this test case.')).toBeInTheDocument();
  });
  it('shows every native case in the latest run and marks old source evidence',()=>{
    const record = {test_case:'test_case:a',native_id:'one',status:'passed' as const,duration_ms:2,completed_at:'2026-11-09T10:00:00Z',run_id:'latest',environment:'dev',revision:'abc',current:false};
    render(<TestExecution snapshot={{test_evidence:{records:[record,{...record,native_id:'two',status:'error'},{...record,native_id:'old',run_id:'previous'}],rejected:0,unavailable:false}} as Snapshot} testCase="test_case:a"/>);
    expect(screen.getByText('error')).toBeInTheDocument();
    expect(screen.getByText(/Different source revision/)).toBeInTheDocument();
    expect(screen.queryByText('old')).not.toBeInTheDocument();
  });
});

// @forge:test_case
// id: test_execution_presentation
// name: Test execution presentation
// description: Display every mapped native case from the latest run, distinguish old source evidence and preserve unknown results.
// component: component:dashboard_testing_view
// verifies: []
// @forge:end

it('exposes failure diagnostics and registered downloads',()=>{
  const record = {test_case:'test_case:a',native_id:'file::check::desktop',status:'failed' as const,duration_ms:20,completed_at:'2026-11-09T10:00:00Z',run_id:'latest',environment:'dev',revision:'abc',current:false,message:'Expected ready; received unavailable',artifacts:[{name:'failure.png',url:'/api/forge/test-artifact?run=latest&name=failure.png'}]};
  render(<TestExecution snapshot={{test_evidence:{records:[record],rejected:0,unavailable:false}} as Snapshot} testCase="test_case:a"/>);
  expect(screen.getByText('Expected ready; received unavailable')).toBeInTheDocument();
  expect(screen.getByText('0 passed · 1 failed · 0 skipped')).toBeInTheDocument();
  expect(screen.getByText('failure.png')).toHaveAttribute('download');
});

it('keeps current-source outcomes separate from historical failures in the results workspace', async()=>{
  const {TestResultsPage}=await import('./test-results-page');
  const record={test_case:'test_case:old',native_id:'old',status:'failed' as const,duration_ms:1,completed_at:'2026-12-09T10:00:00Z',run_id:'old',environment:'local',revision:'old',current:false};
  const snapshot={schema_version:'1.1.0',model:{test_case:[{id:'old',name:'Old failure'},{id:'current',name:'Current pass'}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{},test_evidence:{records:[record,{...record,test_case:'test_case:current',native_id:'new',current:true,status:'passed' as const,run_id:'new',revision:'new',completed_at:'2026-12-10T10:00:00Z'}],rejected:0,unavailable:false}};
  render(<TestResultsPage snapshot={snapshot} openDesign={()=>{}}/>);
  expect(screen.getByRole('region',{name:'Current-source outcomes'})).toHaveTextContent('1 passed · 0 failed · 0 skipped');
  expect(screen.getByText('Historical result · source changed')).toBeVisible();
});
