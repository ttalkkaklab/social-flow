import { test } from 'node:test';
import assert from 'node:assert/strict';
import plan from '../../skills/_shared/episode-authoring/synopsis-plan.js';
import functions from '../../skills/_shared/episode-authoring/beat-functions.json' with {type:'json'};
import { synopsisFixture } from './workflow-fixture.mjs';

test('a synopsis delivery needs ordered visible evidence and a reading of this candidate', () => {
  const {option,document,presentation,revision} = synopsisFixture({displayLanguage:'ko'});
  const read = input => plan.assessSynopsis(input);
  const saved = plan.savedSynopsis(document);
  assert.equal(saved.presentation,presentation);
  assert.ok(plan.sameStoryStages(option.storyStages,{...option.storyStages,choice:' ' + option.storyStages.choice + ' '}));
  const legacy = {...option,storyStages:undefined};
  const archive = input => plan.assessSynopsis(input,{archived:true});
  legacy.reading = {...option.reading,revision:archive({...legacy,reading:undefined}).packet.revision};
  const historical = archive(legacy).document;
  assert.ok(plan.savedSynopsis(historical).presentation);
  assert.ok(plan.savedSynopsis(historical,{archived:false}).findings.some(f => f.code === 'story_stages_required'));
  assert.ok(read({...option,text:option.text+'\n\n<!-- Editor notes:'}).findings.some(f => f.code === 'synopsis_display'));
  const folded = {...option,text:option.text+'\n\n<details>\n<summary>Working title</summary>'};
  assert.ok(read(folded).findings.some(f => f.code === 'synopsis_display'));
  const styled = {...option,text:'<style>h2,p{display:none}</style>\n\n' + option.text + '\n\n<details><summary>Notes</summary>Private note</details>'};
  const reviewed = read({...styled,reading:{...option.reading,revision:read({...styled,reading:undefined}).packet.revision}});
  assert.ok(reviewed.presentation.includes('Notes'));
  assert.doesNotMatch(reviewed.presentation,/<style>|<details>|Private note/);
  assert.equal(plan.savedSynopsis(reviewed.document).presentation,reviewed.presentation);
  assert.equal(saved.revision,revision);
  for (const section of ['결핍','목표','장애물','선택','변화','비트 시트','선택의 대가']) assert.ok(presentation.includes(section));
  for (const key of ['lack','goal','obstacle','choice','change']) {
    const unplanned = structuredClone(option);
    delete unplanned.storyStages[key];
    assert.ok(read(unplanned).findings.some(f => f.code === 'story_stages_required' && f.what.includes(key)));
    const draft = structuredClone(option);
    delete draft.reading.stages[key];
    assert.equal(read(draft).presentation,undefined);
  }
  assert.equal(read({...option,text:option.text+' Rain falls.'}).findings[0].code,'synopsis_read_incomplete');
  assert.equal(read({...option,reading:{...option.reading,unresolved:['Only the rescuer chose.']}}).presentation,undefined);
  assert.equal(read({...option,beats:[{...option.beats[0],quote:'secret'}],text:option.text+' <!-- secret -->'}).findings[0].code,'synopsis_beat_quote');
  assert.equal(read({...option,reading:undefined}).packet.audienceText,option.text);
  assert.equal(plan.savedSynopsis('She goes to work, attends a meeting, goes home.').presentation,undefined);
  assert.equal(plan.savedSynopsis(document.replace('One bus fare','Two bus fares')).presentation,undefined);
});

test('full sheets cover the fifteen functions while short sheets can share one performed passage', () => {
  const {option} = synopsisFixture();
  const sheet = [
    ['A potter sweeps shards off her stall.', 'The stall opens with nothing to sell.'],
    ['Her son asks who repairs the broken ones.', 'The boy sees a use for the shards.'],
    ['She measures the last lump of clay.', 'Only one new bowl can be made.'],
    ['A customer returns a cracked wedding bowl.', 'An old bowl brings a new order.'],
    ['She puts the bowl beside the bin, then draws it back.', 'Replacing it would erase the old pattern.'],
    ['She reopens her shutter and sets out glue.', 'She commits to a repair.'],
    ['The customer traces the missing curve with his finger.', 'He remembers what the missing piece looked like.'],
    ['They match glazed shards against the gap.', 'Her discarded stock becomes useful.'],
    ['The repaired bowl holds water.', 'They believe the work is finished.'],
    ['A dark line creeps down the seam.', 'Water exposes another crack.'],
    ['The handle drops into the sink.', 'It cannot carry its own weight.'],
    ['She wraps the fragments in his wedding cloth.', 'He folds the cloth around the handle to take it away.'],
    ['Her son props the broken handle upright in wet clay.', 'The pieces could stand together as a planter.'],
    ['She flattens her last lump into a base and sets the bowl in it.', 'Saving it costs her only new bowl.'],
    ['A seedling stands in the cracked pot on her stall.', 'The pot now holds soil and the wedding pattern survives.'],
  ];
  const beats = functions.map(([id,en],i) => ({functions:[id],name:en,quote:sheet[i][0],turn:sheet[i][1]}));
  const candidate = {...option,beatModel:'snyder15',reading:undefined,text:beats.map(b=>b.quote).join(' '),beats};
  assert.ok(plan.assessSynopsis(candidate).packet);
  assert.ok(plan.assessSynopsis({...candidate,beats:beats.map(b => ({...b,turn:'The pressure rises.'}))})
    .findings.some(f => f.code === 'synopsis_beat_turn'));
  assert.equal(plan.assessSynopsis({...candidate,beats:[{...option.beats[0],quote:candidate.text,functions:functions.map(([id])=>id)}]}).packet,undefined);
  for (const changed of [beats.slice(1),[...beats.slice(0,7),...beats.slice(8)],beats.toReversed()]) {
    assert.equal(plan.assessSynopsis({...candidate,beats:changed}).packet,undefined);
  }
  const whole = {functions:['opening_image','catalyst','finale','final_image'],quote:option.text,name:'The fare',turn:'She gives the child her fare.'};
  assert.ok(plan.assessSynopsis({...option,beats:[whole]}).findings.some(f => f.code === 'synopsis_compact_beats'));
  assert.ok(plan.assessSynopsis(option).presentation);
});

test('a different sacrifice cannot inherit the selected synopsis revision', () => {
  const {document} = synopsisFixture();
  const selected = plan.savedSynopsis(document);
  const [opening,resolution] = selected.option.beats.map(row => row.quote);
  const detail = (first, last, anchors) => {
    const contract = {...synopsisFixture().fiction,primaryHookType:selected.option.primaryHookType, synopsisRevision:selected.revision,
      synopsisBeatEvents:['fare','gift'], synopsisBeatAnchors:anchors};
    contract.beats[0].events[0].text=first;
    contract.beats[0].events[1].text=last;
    return ['---','version: scenario-v2','direction: D1','---','```scenario-json',JSON.stringify(contract),'```'].join('\n');
  };
  assert.throws(() => plan.scenarioBeatKeys(selected,detail(opening,'A baker pawns his bicycle and walks home.',['One bus fare','walks home'])),
    /synopsis_choice_changed/);
  assert.throws(() => plan.scenarioBeatKeys(selected,detail('An old bus fare.',resolution,['bus fare','walks home'])),
    /synopsis_lack_changed/);
  assert.throws(() => plan.scenarioBeatKeys(selected,detail(opening,'Instead she pays his, drives off.',['One bus fare','she pays his'])),
    /synopsis_change_changed/);
  assert.equal(plan.scenarioBeatKeys(selected,detail(opening,resolution))[1].priceEvidence,true);
});

test('a translated shot needs the reader to compare the actual action and its price', () => {
  const row = {key:'fare',sourceAction:'기사는 아이에게 동전을 건넨다.',passages:['The driver hands the child the coin.']};
  const review = {key:row.key,sourceQuote:row.sourceAction,shotQuote:row.passages[0],equivalent:true,
    reason:'The driver gives the child the same coin in both.'};
  assert.doesNotThrow(() => plan.requireAdaptationRead([row],[review]));
  assert.throws(() => plan.requireAdaptationRead([row]),/adaptation_read_required/);
  for (const change of [{shotQuote:'The child gives it back.'},{sourceQuote:'A different action.'},{equivalent:false},{reason:''}]) {
    assert.throws(() => plan.requireAdaptationRead([row],[{...review,...change}]),/adaptation_mismatch/);
  }
});

test('the decision needs an earlier cue that reaches the same actor with the same certainty',()=>{
  const {option,events,document,revision} = synopsisFixture();
  const {knowledge} = option.reading;
  for (const bad of [undefined,{...knowledge,beat:2,quote:'walks home'},{...knowledge,quote:'private notes'},
    {...knowledge,unknown:knowledge.access},{...knowledge,access:'TBD'},{...knowledge,unknown:'unknown'},
    {...knowledge,stance:'ordinary'}]) {
    const result=plan.assessSynopsis({...option,reading:{...option.reading,knowledge:bad}});
    assert.ok(result.findings.some(f=>f.code==='synopsis_knowledge'));
  }
  const archived={...option,reading:{...option.reading,knowledge:undefined}};
  assert.ok(plan.assessSynopsis(archived,{archived:true}).presentation);
  const chosen=plan.savedSynopsis(document);
  const data={kind:'fiction',primaryHookType:option.primaryHookType,synopsisRevision:revision,
    synopsisBeatEvents:['fare','gift'],beats:[{events}]};
  const check=()=>plan.scenarioBeatKeys(chosen,['---','version: scenario-v2','direction: D1','---',
    '```scenario-json',JSON.stringify(data),'```'].join('\n'));
  const [cue,gift]=events;
  assert.throws(check,/synopsis_knowledge_actor/);
  cue.witnesses=['courier'];
  gift.character='courier';
  gift.knowledge={stance:'fact',unknown:knowledge.unknown,evidence:[{source:'fare',via:'seen',quote:cue.text}]};
  assert.equal(check().length,2);
  gift.knowledge.stance='hypothesis';
  assert.throws(check,/synopsis_knowledge_actor/);
  gift.knowledge.stance='fact';
  gift.knowledge.evidence=[];
  assert.throws(check,/synopsis_knowledge_changed/);
});
