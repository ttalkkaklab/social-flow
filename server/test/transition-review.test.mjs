import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transitionPacket, checkTransitions, recordConcerns, resolveConcerns} from '../dist/transition-review.js';

const action = (key,text) => ({key,kind:'action',text});
const source = (events,kind='fiction') => ['```scenario-json',JSON.stringify({kind,beats:[{events}]}),'```'].join('\n');
const revision = '1'.repeat(64);

test('unmarked actions still need both endpoints, including changes across a request', () => {
  const first = action('entry','She pays to enter the building.');
  const second = action('cup','She pours water into one cup.');
  const third = action('queue','She starts filling all the bottles.');
  const request = {key:'request',kind:'dialogue',text:'Could you fill mine too?'};
  const events = [first,second,request,third];
  const packet = transitionPacket(source(events,'adapted'),revision);
  assert.deepEqual(packet.pairs,[{from:'entry',to:'cup',between:[]},{from:'cup',to:'queue',between:['request']}]);
  const a = {from:'entry',to:'cup',fromQuote:first.text,toQuote:second.text,verdict:'ellipsis',reason:'Her arrival is clear.'};
  const b = {from:'cup',to:'queue',fromQuote:second.text,toQuote:third.text,bridgeQuote:request.text,
    verdict:'linked',reason:'Another customer asks her to continue.'};
  checkTransitions(packet,[a,b]);
  assert.throws(()=>checkTransitions(packet,[a]),/transition_coverage/);
  assert.throws(()=>checkTransitions(packet,[{...a,toQuote:'She pours water'},b]),/transition_quote/);
  assert.throws(()=>checkTransitions(packet,[a,a]),/transition_order/);
  assert.throws(()=>checkTransitions(packet,[{...a,bridgeQuote:request.text},b]),/transition_quote/);
  assert.throws(()=>checkTransitions(packet,[a,{...b,toQuote:'The woman refuses to help.'}]),/transition_quote/);
  assert.throws(()=>checkTransitions(transitionPacket(source([first,request,third]),revision),[a,b]),/transition_coverage/);
  assert.equal(transitionPacket(source(events,'evidence'),revision),undefined);
});

test('a cut can be questioned using its opening, but only retained evidence can close the issue after a merge', () => {
  const script=source([action('enter','An umbrella opens.')]);
  const shot = (id,scene,text) => ({id,scene,duration:2,performance:[action(id,text)],
    shot:{info:'Secret intent',videoDesign:{before:'A closed door.',after:'The door is ajar.'}}});
  const one=shot('one',1,'She knocks on the door.'), two=shot('two',2,'The visitor is inside.');
  const board={SCENES:[one,two],STORY:{authoring:'story-first'}};
  const packet=transitionPacket(script,revision,board);
  assert.deepEqual(packet.pairs,[{from:'one',to:'two',between:[]}]);
  assert.equal(packet.units[0].contextOnly.ending,'The door is ajar.');
  assert.doesNotMatch(JSON.stringify(packet),/Secret intent/);
  const issues=[];
  recordConcerns(packet,issues,'reader',[{at:'two',reason:'Who opened the door?',verdict:'missing'}]);
  const merged = transitionPacket(script,'2'.repeat(64),{...board,SCENES:[shot('merged',2,'The host opens the door and waves her inside.')]});
  const fix={id:issues[0].id,verdict:'repaired',at:'merged',quote:'The door is ajar.',reason:'The host lets her in.'};
  assert.throws(()=>resolveConcerns(merged,issues,'checker',[fix]),/transition_resolution/);
  resolveConcerns(merged,issues,'checker',[{...fix,quote:'The host opens the door and waves her inside.'}]);
  assert.equal(issues[0].at,'two');
  assert.equal(issues[0].resolution.at,'merged');
  assert.equal(issues[0].resolution.readerId,'checker');
});
