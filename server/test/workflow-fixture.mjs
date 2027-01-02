import synopsisPlan from '../../skills/_shared/episode-authoring/synopsis-plan.js';
import { manageProject } from '../dist/project.js';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { evaluateWindowScript } from '../../skills/_shared/scenes-vm.js';
import { cameraReviewPacket, recordSceneCameraReview } from '../dist/scene-camera-review.js';

// A v2 approval answers for each frame. Tests about something else take these answers.
export const attended = review => ({...review,assessments:review.assessments.map(row => ({attention:{
  first:'The lit subject of '+row.shotIds.join(' and ')+'.',change:'It moves on the cue in '+row.shotIds.join(' and ')+'.',rival:'The dim wall behind it stays soft.'},...row}))});

// Media and routing fixtures start after editorial review. Use the production receipt format
// so those tests still exercise its revision and shot coverage checks.
export function reviewedFixture(episode, board, sceneNo) {
  const filename = join(episode,'storyboard','scenes.js');
  board ??= evaluateWindowScript(readFileSync(filename,'utf8'), {filename});
  const scenes = sceneNo === undefined ? new Set((board.SCENES || []).map(shot => shot.scene).filter(Number.isInteger)) : [sceneNo];
  for (const no of scenes) {
    const packet = cameraReviewPacket(episode, board, no);
    if (packet.status === 'ready') continue;
    const unresolved = new Set(packet.cameraCoverage.unresolvedShotIds);
    const assessments = packet.shots.map(shot => {
      const conflicts = [...new Map((shot.conflicts ?? []).map(c => [[c.code,c.momentId].join('/'), c])).values()];
      return {
        shotIds:[shot.id],
        observation:'The opening and landing match the fixture action on '+shot.id+'.',
        alternative:'A held shot would keep the opening composition.',
        reason:unresolved.has(shot.id) ? 'Preserve the legacy fixture’s model-directed shot.' : 'Keep the camera coverage specified by this test.',
        ...(unresolved.has(shot.id) && packet.cameraCoverage.allowsModelDiscretion ? {modelDiscretion:true} : {}),
        ...(conflicts.length ? {
          conflictResolutions: conflicts.map(({code,momentId}) => ({
            code,momentId,
            justification: `Preserve synthetic media-routing fixture staging on ${shot.id} (${code}/${momentId ?? 'setup'}) to test downstream compilation.`,
          })),
        } : {}),
      };
    });
    recordSceneCameraReview(episode, board, no, packet.revision, attended({
      reviewer:'Independent fixture reviewer', independent:true, verdict:'ready', assessments,
      ...(packet.lastReview?.verdict === 'needs_changes' ? {corrections:'Verified updated fixture staging.'} : {}),
    }));
  }
}
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
export function setupProject(root, models = {}, channel = 'c') {
  manageProject({ action: 'select', workspace: root, request: 'Use this fixture directory' });
  return manageProject({ action:'init', workspace:root, request:'Use these fixture choices', profileMarkdown:'---\nname: Fixture\nslug: '+channel+'\n---\n# Fixture channel\n', settings:{
    project:{name:'Fixture',channel}, videoType:{id:'drama'},
    models:{image:{engine:'host',host:'codex',model:'host-managed'},video:{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'720p'},speech:{engine:'none'},music:{engine:'none'},...models},
    style:{preset:'webtoon'},production:{mode:'video_50',renderRatioVersion:1,format:'shorts-9x16',episodeBudgetUsd:5},
    sns:Object.fromEntries(['threads','instagram','facebook','youtube'].map(p=>[p,{enabled:false,status:'disabled'}])),
  }});
}

export const storyStages = {
  lack:'The courier has one fare left.', goal:'She wants to catch the last bus.',
  obstacle:'The child ahead of her has lost his fare.', choice:'She pays for him and gives up her seat.',
  change:'He rides home and she walks.',
};

// A complete short handoff for tests that begin at the director or prompt writer.
export function synopsisFixture(overrides = {}) {
  const opening = 'One bus fare, two riders;';
  const resolution = 'she pays his, walks home.';
  const text = overrides.text || opening + ' ' + resolution;
  const option = {storyStages,direction:'D1',primaryHookType:'in_medias_res',...overrides,text,
    beats:[
      {name:'The last fare',functions:['opening_image','catalyst'],quote:opening,turn:'Two riders share a single fare.'},
      {name:'The walk',functions:['finale','final_image'],quote:resolution,turn:'The courier gives up her ride.'},
    ]};
  const {packet} = synopsisPlan.assessSynopsis(option);
  const answers = {lack:['One coin for the trip.','One bus fare',1],goal:['Catch the bus.','bus fare',1],
    obstacle:['The other rider also needs a fare.','two riders',1],choice:['She sacrifices her ride.','she pays his',2],
    change:['The child can ride and she walks.','walks home',2]};
  option.reading = {revision:packet.revision,readerId:'fixture-reader',unresolved:[],cost:'walks home',
    knowledge:{actor:'courier',beat:1,quote:'two riders',stance:'fact',access:'She sees the other rider.',
      unknown:'Whether anyone else will offer a fare.'},
    stages:Object.fromEntries(Object.entries(answers).map(([key,[answer,quote,beat]]) => [key,{answer,quote,beat}]))};
  const ready = synopsisPlan.assessSynopsis(option);
  if (!ready.document) throw Error(JSON.stringify(ready.findings));
  const events = [{key:'fare',kind:'action',text:opening,basis:'invented'},
    {key:'gift',kind:'action',text:resolution,requires:['fare'],basis:'invented'}];
  const fiction = {kind:'fiction',cast:[{id:'courier'}],beats:[{item:'Fare',events:[
    {...events[0],witnesses:['courier']},
    {...events[1],character:'courier',knowledge:{stance:'fact',unknown:'Will anyone else help?',
      evidence:[{source:'fare',via:'seen',quote:opening}]}},
  ]}]};
  return {option,events,fiction,...ready};
}

export function readFixture(revision) {
  const {option} = synopsisFixture();
  return {revision,readerId:'fixture-cold-reader',retelling:'The courier gives the child the fare and gives up her ride.',
    beatQuotes:option.beats.map(beat=>beat.quote),cost:'walks home',unresolved:[]};
}

export function fictionRead(revision,stage='story') {
  const read = readFixture(revision);
  const [cue,choice] = read.beatQuotes;
  const [from,to] = stage==='story' ? ['fare','gift'] : ['s0001','s0002'];
  const transitions = [{from,to,fromQuote:cue,toQuote:choice,verdict:'linked',
    reason:'The child needs the only fare so she must walk if she pays for him.'}];
  return {...read,transitions,knowledge:[{at:'gift',actor:'courier',quote:choice,stance:'fact',
    reason:'She sees the other rider.',unknown:'Will anyone help?',verdict:'supported',
    evidence:[{source:'fare',via:'seen',quote:cue}]}]};
}

export function cycle(id,shotIds) {
  const names=['goal','attempt','discovery','judgment','choice','consequence'];
  return {id,title:'Catch the bus',actor:'Courier',shotIds,...Object.fromEntries(names.map((name,i)=>
    [name,{text:name,shots:[shotIds[i<4?0:shotIds.length-1]]}]))};
}

export function ticketCutReview(count=1) {
  const {events}=synopsisFixture();
  return [{cycle:'first',stakes:'One rider will walk.',shorterVersion:'Start as she pays his fare.',
    earlierRevealCost:'We never wonder who gets to ride.',shots:[
      {id:'s0001',quote:events[0].text,change:'Two riders need the same coin.',loss:'Her choice would seem free.',verdict:'keep'},
      {id:'s0002',quote:events[1].text,change:'The child rides alone.',loss:'We would never see who pays.',verdict:'keep'},
    ].slice(0,count)}];
}

// Small V2 scene shared by the server, file checker and assembly tests.
export function dialogueBoard(groups = [['A','B'],['C']], path = false) {
  const scene={no:1,place:'Room',time:'Day',speakers:[...new Set(groups.flat())],
    render:{mode:'generated_video'},videoDirection:{fps:24},
    pictureBeats:groups.map((_,i)=>({key:'b'+i,setupId:'desk',opening:'The visitor waits at position '+i+'.'}))};
  const cards=groups.map((speakers,i)=>{
    const duration=speakers.length===2 ? 7 : 3;
    return {id:'s000'+(i+1),scene:1,type:'points',duration,
      shot:{size:'ms',angle:'eye',feel:'Doubt',info:'A visitor waits.',cameraWork:{technique:'camera.static',reason:'Hold on the listening visitor.'}},
      visual:{character:speakers,guideFrames:[{id:'opening',required:true,triggers:['opening'],momentIds:['m'+i],picture:scene.pictureBeats[i].opening}],...(path && {video:{path:'take-'+i+'.mp4'}})},
      boundaryBefore:{kind:i?'duration_cut':'scene_start',reason:'Keep each spoken turn intact.'},
      moments:[{id:'m'+i,beatKey:'b'+i,visible:scene.pictureBeats[i].opening,pictureNeed:'opening'}],
      narration:speakers.map((speaker,j)=>({speaker,delivery:'on_screen',tts:'Yes.',id:'line'+i+j,spokenSeconds:duration===7 && j===0?4:3}))};
  });
  return {STORY:{shotVideoVersion:2,language:'en'},FORMAT:'shorts-9x16',
    STRUCTURE:{scenes:[scene],sequences:[{id:'q1',scenes:[1]}]},SCENES:cards,
    PRODUCTION:{mode:'full_video',videoModel:{engine:'astra-genai',model:'minimax-h3'}}};
}
export const dialogueScript = board => Object.entries(board).map(([key,value])=>'window.'+key+'='+JSON.stringify(value)+';').join('\n');

export function durationBoard(path=false) {
  const board=dialogueBoard([['A'],['B']],path);
  board.PRODUCTION.videoModel={engine:'veo',model:'veo-3.1-generate-001'};
  board.SCENES.forEach((c,i)=>c.duration=c.narration[0].spokenSeconds=i?4:5);
  return board;
}

export function insertBoard(path=false, read=true) {
  const board=dialogueBoard([['A'],['B'],['C']],path);
  const [,insert,reply]=board.SCENES;
  insert.shot.cutRole='insert';
  insert.visual.character=[];
  insert.narration[0].delivery='off_screen';
  insert.narration[0].spokenSeconds=insert.duration=4;
  insert.boundaryBefore={kind:'setup_cut',reason:read?'The date settles the dispute.':'The printed date is too small to read in the shared view.'};
  reply.boundaryBefore={kind:'setup_cut',reason:'Return to the answer.'};
  const text='The contract date beside the signature.';
  insert.moments[0].visible=insert.visual.guideFrames[0].picture=board.STRUCTURE.scenes[0].pictureBeats[1].opening=text;
  if (read) Object.assign(insert.moments[0],{requiresRead:true,readWindow:{start:0,end:1.5}});
  return board;
}
