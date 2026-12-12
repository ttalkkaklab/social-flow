import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backgroundAction, backgroundAdvice, backgroundLine, clearBackgroundLines } from '../dist/background-action.js';

test('the director decides whether visible people act, hold or are absent', () => {
  const cue = 'A guest lowers her glass.';
  const shot = {backgroundAction:{mode:'motion',cue}};
  const cards = [{id:'a',visual:{bystanders:['helper']}}, {id:'b'}, {id:'c',shot}, {id:'d',shot:{backgroundAction:{mode:'absent'}}}];
  assert.deepEqual(backgroundAdvice(cards,undefined,true,['','A violinist stands beside him.']).map(a=>a.detail[0]),['a','b']);
  assert.deepEqual(backgroundAdvice(cards,undefined,false).map(a=>a.code),['background_action_unchecked','background_action_manual']);
  assert.deepEqual(backgroundAdvice([{id:'lead'}],undefined,true,['The guest looks up.']),[]);
  for (const cue of ['A guest replies hello.','A guest addresses the king aloud.','Two servants rush in.','An extra joins the crowd.',
    'Two more waiters step into frame.', 'A guest calls for help.', 'A guest cries hello!', 'The next shot cuts to the empty hallway.',
    'A guest recites the toast.', 'Another man steps out of the frame.', 'The guest turns. Scene 2 begins.',
    'A guest answers yes.', 'A guest answered yes.', 'She responded no.', 'He replied yes.', 'A servant walks in carrying a tray.', 'A guest nods for three seconds.',
    'One of the guests responds yes.', 'One of the guests responds with yes.', 'A waiter walks into the ballroom.'])
    assert.equal(backgroundAction.safeParse({mode:'motion',cue}).success,false);
  assert.equal(backgroundLine(cards[3]),'');
  assert.equal(backgroundLine(cards[1]),'');
  assert.throws(()=>backgroundAction.parse({mode:'motion',cue:'The dancers stand still.'}),/Use hold/);
  for (const cue of ['The guests do not move.', 'Guests hold their poses.', 'Nobody moves.', 'The diners stay completely still.'])
    assert.equal(backgroundAction.safeParse({mode:'motion',cue}).success,false);
  for (const action of [cue,'The pair hold hands and dance.'])
    assert.throws(()=>backgroundAction.parse({mode:'hold',cue:action}),/hold still/);
  for (const cue of ['A guest responds with a raised glass.', 'She responds with a small nod.', 'He replies by raising his glass.', 'The guests move in opposite directions.', 'One guest turns to watch the departing knight while a second lowers his gaze.'])
    assert.equal(backgroundAction.parse({mode:'motion',cue}).mode,'motion');
  assert.equal(backgroundAction.parse({mode:'hold',cue:'The guests wait for the verdict.'}).mode,'hold');
  assert.throws(()=>backgroundAction.parse({mode:'absent',cue}));
  const line = backgroundLine({shot});
  assert.equal(clearBackgroundLines('  '+line+' \r\nA bell rings.\n'+line),'A bell rings.\n');
  assert.throws(()=>clearBackgroundLines('A bell rings. '+line),/background_action_scope/);
  assert.throws(()=>clearBackgroundLines(line.replace(' (existing people only)','')),/background_action_scope/);
});
