import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRehearsalKinds, matchesRehearsalUnit, rehearse, rehearsalSchema } from '../dist/action-rehearsal.js';

const gateway={tool:'astra_genai_scene',model:'minimax-h3',kind:'directed'};
const beat={id:'turn',rhythm:'drive',motion:'The carrier plants a foot beside the post.'};
const card={id:'s0001',duration:6,beats:[beat]};
const run = input => rehearse(rehearsalSchema.parse({...gateway,shots:[card],...input}));

test('a grouped rehearsal needs the resolved part and its two shots in order',()=>{
  const pair={grouped:true,shots:[card,{...card,id:'s0002'}]};
  const shotIds=pair.shots.map(s=>s.id);
  assert.equal(matchesRehearsalUnit(pair,{shotIds}),false);
  assert.equal(matchesRehearsalUnit(pair,{part:'group',shotIds:[...shotIds].reverse()}),false);
  assert.equal(matchesRehearsalUnit(pair,{part:'group',shotIds}),true);
});

test('a conflict stops the whole rehearsal, including the other side of a cut',()=>{
  for(const [tool,model] of [['veo_reference','veo-3.1-lite-generate-001'],['kling_reference','kling-4.5-preview'],['kling_draft_upgrade','kling-4.0']])
    assert.equal(run({tool,model}).route.status,'unsupported');
  assert.throws(()=>run({standalone:true,shots:[{...card,duration:121}]}));
  assert.match(run({shots:[{...card,beats:[{...beat,incidental:true}]}]}).review[0].coaching,/incidental/);
  const accidental=run({shots:[{...card,beats:[{...beat,incidental:true}]}]});
  assert.doesNotMatch(accidental.coaching+accidental.review[0].coaching,/aim|strike|target plane/);
  assert.throws(()=>run({resetReason:' '}));
  assert.throws(()=>checkRehearsalKinds({kind:'collision',shots:[{...card,beats:[{...beat,kind:'directed'}]}]},'collision'),/action_changed/);
  assert.throws(()=>checkRehearsalKinds({kind:'directed'},'stillness'),/action_changed/);
  const pincer={...beat,kind:'collision',motion:'Both runners close from opposite sides at once.'};
  const shots=[{...card,beats:[pincer]}];
  assert.equal(run({shots}).proposals[0].moments[0].visible,pincer.motion);
  assert.deepEqual(run({shots,conflict:'The route would serialize the pincer.'}).proposals,[]);
  assert.throws(()=>run({shots:[card,card]}),/duplicate/i);
  for(const motion of ['At 2 seconds the runner turns.','Cut to a close-up of the rail.','He says "Stop!"','그는 넘어진다.', '@Image1','<Picture 1>'])
    assert.throws(()=>run({shots:[{...card,beats:[{...beat,motion}]}]}),motion);
  const transfer={...beat,tracks:[{key:'rail',before:'free',after:'left'}]};
  const slip={...beat,id:'slip',rhythm:'hold',tracks:[{key:'rail',before:'right',after:'free'}]};
  assert.deepEqual(run({shots:[{...card,beats:[transfer]},{...card,id:'s0002',beats:[slip]}]}).proposals,[]);
  const previous=run({shots:[{...card,beats:[transfer]}]});
  const next=run({initialTracks:previous.finalTracks,shots:[{...card,beats:[beat,slip]}]});
  assert.deepEqual(next.proposals,[]);
  assert.equal(next.actionPace,'authored');
  assert.ok(next.findings.some(f=>f.code==='track_gap'));
  assert.ok(next.findings.some(f=>f.code==='track_mismatch'));
  const rush=run({pace:'continuous',shots:[{...card,reservedSeconds:4.5,beats:[beat,{...beat,id:'two'},{...beat,id:'three'}]}]});
  assert.ok(rush.findings.some(f=>f.code==='density'));
  assert.deepEqual(run({shots:[{...card,speechFloorSeconds:7}]}).proposals,[]);
  assert.equal(run({shots:[{...card,beats:[{...beat,response:'He falls.'}]}]}).review[0].response,'He falls.');
  assert.equal(run({tool:'google_flow_ingredients',model:'Veo 3.1 - Lite [Lower Priority]'}).route.status,'authorable');
  assert.equal(run({tool:'google_flow_ingredients',model:'Unknown Flow Model'}).route.status,'unsupported');
});
