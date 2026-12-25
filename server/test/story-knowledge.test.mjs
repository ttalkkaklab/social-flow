import {test} from 'node:test';
import assert from 'node:assert/strict';
import knowledge from '../../skills/storyboard/references/story-knowledge.js';

const {assessKnowledge} = knowledge;
const events = data => data.beats[0].events;
const codes = report => report?.findings.map(f=>f.code) ?? [];
const evidence = (e,via) => ({source:e.key,via,quote:e.text});
const unknown = 'Whether the clock is accurate.';
function relay() {
  const cue = {key:'dial',kind:'action',text:'A private display reads 12:54.',witnesses:['pilot'],privateDetails:['12:54']};
  const tell = {key:'tell',kind:'dialogue',character:'pilot',to:'guide',text:'My display reads 12:54.',
    requires:['dial'],knowledge:{stance:'fact',unknown,evidence:[evidence(cue,'seen')]}};
  const reply = {key:'reply',kind:'dialogue',character:'guide',to:'pilot',text:'Write down 12:54.',
    requires:['tell'],knowledge:{stance:'fact',unknown,evidence:[evidence(tell,'heard')]}};
  return {kind:'fiction',cast:['pilot','guide','clerk'].map(id=>({id})),beats:[{events:[cue,tell,reply]}]};
}

test('private information must reach the actual listener before use, even with a claimed motive',()=>{
  const data=relay(), [cue,tell,reply]=events(data);
  data.pacing={version:2,motives:[{at:'reply',actor:'guide',source:'tell',access:'The guide heard the time.'}]};
  assert.equal(assessKnowledge(data).status,'provisional');
  for (const change of [{to:'clerk'},{to:'self'},{delivery:'voiceover'},{voiceoverKind:'inner_thought'},{kind:'narration'}]) {
    const copied=structuredClone(data);
    Object.assign(events(copied)[1],change);
    assert.ok(codes(assessKnowledge(copied)).includes('knowledge_access'));
  }
  tell.text='Hurry!';
  reply.knowledge.evidence=[evidence(tell,'heard')];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_detail'));
  events(data).splice(1,1);
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_source'));
  reply.requires=['dial'];
  reply.knowledge.evidence=[evidence(cue,'seen')];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_access'));
  delete data.pacing;
  reply.knowledge={stance:'ordinary'};
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_detail'));
  delete reply.knowledge;
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_required'));
});

test('a silent use of a protected value needs access even without a dependency, and a separate discovery works',()=>{
  const data=relay(), [cue,tell]=events(data);
  const silent={kind:'action',key:'set',text:'The guide sets the alarm to 12:54.',character:'guide'};
  data.beats[0].events=[cue,silent,tell];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_required'));
  delete silent.character;
  silent.requires=['dial'];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_actor'));
  silent.text='The guide enters twice the secret number.';
  for (const viewers of [undefined,[],['pilot']]) {
    silent.witnesses=viewers;
    assert.ok(codes(assessKnowledge(data)).includes('knowledge_actor'));
  }
  silent.environmental=true;
  silent.text='The display goes dark.';
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  delete silent.witnesses;
  assert.deepEqual(codes(assessKnowledge(data)),['knowledge_actor']);
  delete silent.environmental;
  silent.text='The guide sets the alarm to 12:54.';
  silent.witnesses=['pilot'];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_actor'));
  delete silent.witnesses;
  const second={kind:'action',key:'public',text:'The platform clock shows 12:54.',witnesses:['guide']};
  events(data).splice(1,0,second);
  silent.character='guide';
  silent.requires=['public'];
  silent.knowledge={stance:'fact',unknown,evidence:[evidence(second,'seen')]};
  second.character='clerk';
  second.witnesses=['clerk','guide'];
  second.text='The clerk writes 12:54 on an envelope.';
  silent.knowledge.evidence=[evidence(second,'seen')];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_required'));
  delete second.character;
  second.text='The platform clock shows 12:54.';
  second.independentObservation='The station clock is visible to the guide.';
  silent.knowledge.evidence=[evidence(second,'seen')];
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  second.character='guide';
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  second.requires=['dial'];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_required'));
  delete second.requires;
  second.witnesses=['clerk'];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_access'));
});

test('a number inside an unrelated price does not disclose a private code',()=>{
  const data=relay(), [cue,tell]=events(data);
  cue.text='The terminal flashes 47.';
  cue.privateDetails=['47'];
  tell.text='The price is 14700.';
  tell.character='guide';
  tell.to='pilot';
  tell.knowledge={stance:'ordinary'};
  delete tell.requires;
  events(data).pop();
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  tell.text='The code is 47.';
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_detail'));
});

test('a guess may motivate a test but cannot certify a fact, and a later result cannot justify an earlier claim',()=>{
  const data=relay(), [cue,tell,reply]=events(data);
  delete cue.privateDetails;
  const greeting = {key:'hello',kind:'dialogue',character:'pilot',to:'guide',text:'Hi!',knowledge:{stance:'ordinary'}};
  const heard = {...reply,text:'I heard the pilot greet me.',requires:['hello'],
    knowledge:{stance:'fact',unknown:'Why is the pilot here?',evidence:[evidence(greeting,'heard')]}};
  assert.deepEqual(codes(assessKnowledge({...data,beats:[{events:[greeting,heard]}]})),[]);
  tell.knowledge.stance='hypothesis';
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_certainty'));
  reply.knowledge.stance='test';
  const result={key:'result',kind:'action',environmental:true,text:'The station clock agrees.',requires:['reply'],witnesses:['guide']};
  const conclude={key:'answer',kind:'dialogue',character:'guide',to:'pilot',text:'Both clocks agree.',
    requires:['result'],knowledge:{stance:'fact',unknown:'Whether the train has left.',evidence:[evidence(result,'seen')]}};
  events(data).push(result,conclude);
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  // The question explains why she looks. The observation establishes her answer.
  tell.knowledge.stance='probe';
  conclude.requires.push(tell.key);
  conclude.knowledge.evidence.push(evidence(tell,'heard'));
  assert.deepEqual(codes(assessKnowledge(data)),[]);
  result.witnesses=[];
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_access'));
  result.witnesses=['guide'];
  result.withGroup=conclude.group=1;
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_source'));
  delete result.withGroup;
  events(data).reverse();
  assert.ok(codes(assessKnowledge(data)).includes('knowledge_source'));
});

test('the cold read must recover the whole source, certainty and actor, including spontaneous speech',()=>{
  const data=relay(), [cue,tell,reply]=events(data);
  events(data).push({key:'thanks',kind:'dialogue',character:'pilot',to:'guide',text:'Thanks.',knowledge:{stance:'ordinary'}});
  const check=reading=>assessKnowledge(data,{reading,required:true});
  assert.equal(check().status,'revise');
  const reading=events(data).slice(1).map(e=>({at:e.key,actor:e.character,quote:e.text,...e.knowledge,
    reason:'The pilot tells the guide what the display shows.',verdict:'supported'}));
  assert.equal(check(reading).status,'reviewed');
  for (const change of [{actor:'pilot'},{stance:'probe'},{quote:'12:54'},{verdict:'unclear'},{reason:'TBD'},
    {evidence:[evidence(cue,'seen')]},{evidence:[{...evidence(tell,'heard'),quote:'12:54'}]}]) {
    const changed=structuredClone(reading);
    Object.assign(changed[1],change);
    assert.ok(codes(check(changed)).includes('knowledge_read'));
  }
  const slips=structuredClone(reading);
  Object.assign(slips[1],{stance:'probe',evidence:[{...evidence(tell,'heard'),quote:'12:54'}]});
  const said=()=>check(slips).findings.find(f=>f.code==='knowledge_read').what;
  assert.match(said(),/stance probe, declared \w+; source tell not quoted whole/);
  slips[1].evidence[0].quote='The train has left.';
  assert.match(said(),/source tell quoted differently/);
  slips[1].evidence[0].via='seen';
  assert.match(said(),/source tell is "heard" in the declaration; source tell quoted differently/);
  slips[1].evidence[0].source='board';
  assert.match(said(),/source tell missing; source board is not declared/);
  assert.ok(codes(check(reading.slice(0,2))).includes('knowledge_read'));
  assert.ok(codes(check([...reading,reading[0]])).includes('knowledge_read'));
  reply.knowledge.evidence[0].quote='12:54';
  assert.ok(codes(check(reading)).includes('knowledge_quote'));
});

test('the board must still perform the exchange in order with its listener and evidence intact',()=>{
  const data=relay();
  const board={STORY:{authoring:'story-first'},STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,
    pictureBeats:events(data).map(e=>({key:e.key,scenarioEvents:[e.key]}))}]},
    SCENES:events(data).map((e,i)=>({id:'s000'+(i+1),scene:1,pictureBeat:e.key,duration:4,
      ...(i===0 ? {visual:{action:e.text}} : {narration:[{speaker:e.character,delivery:'on_screen',tts:e.text}],
        performance:[{kind:'dialogue',character:e.character,to:e.to,group:1}]})}))};
  const report=()=>assessKnowledge(data,{board});
  assert.deepEqual(codes(report()),[]);
  const cta={key:'invite',kind:'dialogue',character:'pilot',to:'audience',text:'Join us next time.',knowledge:{stance:'ordinary'}};
  data.beats.push({item:'CTA',events:[cta]});
  assert.deepEqual(codes(report()),[]);
  board.STRUCTURE.scenes[0].pictureBeats.push({key:'close',scenarioEvents:['invite']});
  board.SCENES.push({id:'end',scene:1,beat:'cta',pictureBeat:'close',visual:{action:'A clock reads 12:54.'},
    narration:[{speaker:'pilot',to:'audience',delivery:'on_screen',tts:cta.text}]});
  assert.deepEqual(codes(report()),[]);
  const borrowed=structuredClone(data);
  const [dial,line,answer]=events(borrowed);
  borrowed.beats=[{events:[dial]},{item:'CTA',events:[line]},{events:[answer]}];
  assert.ok(codes(assessKnowledge(borrowed)).includes('knowledge_source'));
  board.SCENES.pop();
  board.STRUCTURE.scenes[0].pictureBeats.pop();
  data.beats.pop();
  board.SCENES.push({id:'cutaway',type:'broll',after:0,visual:{action:'The guide enters 12:54.'}});
  assert.ok(codes(report()).includes('knowledge_detail'));
  board.SCENES.pop();
  const [cue,tell,reply]=board.SCENES;
  const insert={key:'turn',kind:'action',text:'The guide turns away.',character:'guide',knowledge:{stance:'ordinary'}};
  events(data).splice(1,0,insert);
  const extra={id:'extra',scene:1,duration:3,pictureBeat:'turn',visual:{action:insert.text}};
  const beat={key:'turn',scenarioEvents:['turn']};
  board.SCENES.splice(1,0,extra);
  board.STRUCTURE.scenes[0].pictureBeats.splice(1,0,beat);
  assert.deepEqual(codes(report()),[]);
  extra.visual.action='The guide enters 12:54.';
  beat.scenarioEvidence={turn:extra.visual.action};
  assert.ok(codes(report()).includes('knowledge_detail'));
  beat.scenarioEvidence.turn=insert.text;
  extra.visual.action=insert.text+' The guide enters 12:54.';
  assert.ok(codes(report()).includes('knowledge_detail'));
  events(data).splice(1,1);
  board.STRUCTURE.scenes[0].pictureBeats.splice(1,1);
  board.SCENES.splice(1,1);
  for (const shots of [[cue,reply],[cue,reply,tell],[tell,reply]]) {
    board.SCENES=shots;
    assert.ok(codes(report()).includes('knowledge_placement'));
  }
  board.SCENES=[cue,tell,reply];
  cue.edit={in:3.9,out:4};
  assert.ok(codes(report()).includes('knowledge_placement'));
  cue.edit.in=0;
  assert.deepEqual(codes(report()),[]);
  delete cue.edit;
  tell.performance[0].to='clerk';
  assert.ok(codes(report()).includes('knowledge_placement'));
  tell.performance[0].to='guide';
  tell.edit={in:3,out:4};
  assert.ok(codes(report()).includes('knowledge_placement'));
});
