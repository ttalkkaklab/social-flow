import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { observeFlow, rehearseFlow, simulateFlowHold } from '../../skills/generate-cut-videos/references/flow-editor.mjs';

test('the rehearsal refuses a real document and an occupied blank page before editing',async ()=>{
  const document = {body:{childNodes:[{}]}};
  const context = {window:{},document,location:{href:'https://flow.google.com/',origin:'https://flow.google.com'}};
  context.window.top = context.window;
  const page = {evaluate:fn=>runInNewContext('('+fn.toString()+')()',context)};
  await assert.rejects(rehearseFlow(page),/requires_empty_blank_page/);
  context.location = {href:'about:blank',origin:'null'};
  await assert.rejects(rehearseFlow(page),/requires_empty_blank_page/);
  assert.equal(document.body.innerHTML,undefined);
  assert.equal((await observeFlow(page)).surface,'other');
});

test('a lost synthetic dispatch retains both allowances, refuses replay and records excess even over the cap',()=>{
  const limits = {quote:12,microUsdPerCredit:50000,requestCredits:12,balance:12,accountCredits:12,episodeCredits:12,
    requestMicroUsd:600000,accountMicroUsd:600000,episodeMicroUsd:600000,remainingAttempts:1,
    overage:false,refill:false,reconciled:true};
  const sent = {kind:'dispatch'}, lost = [sent,{kind:'timeout'}];
  for (const change of [{overage:true},{refill:true},{reconciled:false},{balance:11},{episodeMicroUsd:599999},
    {accountCredits:undefined},{remainingAttempts:0},{quote:NaN}])
    assert.throws(()=>simulateFlowHold({...limits,...change},[]),/fixture/);
  assert.equal(simulateFlowHold(limits,[{kind:'stop'}]).exposureMicroUsd,0);
  assert.deepEqual(simulateFlowHold(limits,lost),{fixture:true,phase:'unknown',attempts:1,heldCredits:12,chargedCredits:0,exposureMicroUsd:600000});
  assert.throws(()=>simulateFlowHold(limits,[...lost,sent]),/invalid_fixture_transition/);
  const final = simulateFlowHold(limits,[...lost,{kind:'settle',credits:13}]);
  assert.equal(final.exposureMicroUsd,650000);
  assert.equal(final.phase,'frozen');
});
