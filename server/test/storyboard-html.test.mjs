import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';
import { createHash, webcrypto } from 'node:crypto';
import { runOpeningReview } from '../dist/opening-review.js';
const require = createRequire(import.meta.url);
const { FONT_ASSETS } = require('../../skills/channel/references/review-fonts.js');
const review = require('../../skills/storyboard/references/video-production.js');
const { storyboardHtml } = require('../../skills/storyboard/references/storyboard-html.js');

test('the final shot stays reachable when there is no room to scroll it to the top', () => {
  const script = readFileSync(new URL('../../skills/storyboard/references/episode-review-tabs.js',import.meta.url),'utf8');
  const locate = runInNewContext(script.slice(script.indexOf('function cyclePosition('),
    script.indexOf('function mountCycles(')) + '\ncyclePosition');
  const mark = top => ({open:true,getBoundingClientRect:()=>({top})});
  const entries = [0,500].map(y=>({group:mark(y),members:[{node:mark(y+50)},{node:mark(y+120)}]}));
  assert.equal(locate(entries,90,false).shot,entries[0].members[0]);
  assert.equal(locate(entries,90,true).shot,entries[1].members[1]);
  entries[1].body = {hidden:true};
  assert.equal(locate(entries,90,true).shot,undefined);
  entries[1].body.hidden = false;
  assert.equal(locate(entries,90,true).shot,entries[1].members[1]);
  entries[1].group.open = false;
  assert.equal(locate(entries,90,true).shot,undefined);
  const outro = {group:mark(660),members:[]};
  entries.push(outro);
  assert.equal(locate(entries,670,false).seen,outro);
  assert.equal(locate(entries,670,false).shot,undefined);
});

test('cycle exports follow linked turns, ignore micro changes and flag stale shot membership', t => {
  const {readCycles} = require('../../skills/storyboard/references/story-cycles.js');
  const dir = mkdtempSync(join(tmpdir(),'story-cycles-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  assert.deepEqual(readCycles(dir,{}).missingIntent,[]);
  const legacy = {SCENES:[{shot:{feel:'wait',info:'key'}},{shot:{}},{type:'outro'}]};
  assert.deepEqual(readCycles(dir,legacy).missingIntent,['#shot-2']);
  const board = {SCENES:['a','b','c'].map(id=>({id}))};
  assert.deepEqual(readCycles(dir,board).missingIntent,['a','b','c']);
  const turns = ['micro','cycle','major'].map((level,i)=>({level,question:'Now?',shots:[board.SCENES[i].id]}));
  assert.deepEqual(readCycles(dir,board,{turns}).cycles.map(c=>c.shotIds),[['a','b'],['c']]);
  turns[2].shots=['b'];
  assert.equal(readCycles(dir,board,{turns}).cycles,undefined);
  const step = {text:'A clue',shots:['a']};
  const cycle = {id:'c1',actor:'A',title:'<one>',shotIds:['a','b','c'],goal:step,attempt:step,discovery:step,judgment:step,choice:step,consequence:step};
  writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[cycle]}));
  assert.deepEqual(readCycles(dir,board).missingIntent,['a','b','c']);
  board.SCENES.reverse();
  assert.match(readCycles(dir,board).issue,/cycle_order/);
  board.SCENES = [{id:'a'},{id:'c'},{id:'b',type:'broll',after:0},{type:'outro'}];
  assert.deepEqual(readCycles(dir,board).cycles[0].shotIds,['a','b','c']);
  writeFileSync(join(dir,'story-cycles.json'),'{');
  assert.ok(readCycles(dir,board).issue);
});

test('cycle choices trace performed cues across cuts and flag missing or reversed evidence', t => {
  const {readCycles} = require('../../skills/storyboard/references/story-cycles.js');
  const dir = mkdtempSync(join(tmpdir(),'cycle-cues-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const cue = {kind:'action',key:'light',text:'A light appears.'};
  const response = {kind:'action',key:'knock',text:'She knocks.',requires:['light']};
  const events = [cue,response];
  const scenario = () => writeFileSync(join(dir,'scenario.md'),
    '```scenario-json\n' + JSON.stringify({beats:[{events}]}) + '\n```\n');
  const board = {STRUCTURE:{sequences:[{scenes:[1]}],scenes:[{no:1,
    pictureBeats:events.map(e=>({key:e.key,scenarioEvents:[e.key]}))}]},
    SCENES:events.map((e,i)=>({id:'s'+i,scene:1,duration:4,performance:[{...e}],
      moments:[{beatKey:e.key,readWindow:{start:1,end:2}}]}))};
  const [first,last] = board.SCENES;
  const cycles = events.map((e,i)=>{
    const step = {text:e.text,shots:['s'+i]};
    return {id:'c'+i,title:'The letter',actor:'Mina',shotIds:step.shots,goal:step,attempt:step,
      discovery:step,judgment:step,choice:{...step,events:[e.key]},consequence:step};
  });
  const read = () => {
    writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles}));
    scenario();
    return readCycles(dir,board);
  };
  const state = () => read().viewerLinks[0].state;
  assert.equal(state(),'planned');
  assert.deepEqual(read().choiceGaps.map(g=>g.key),['light']);
  first.performance.unshift(null);
  assert.equal(state(),'planned');
  first.performance.shift();
  last.edit = {out:1};
  assert.equal(state(),'check_read_window');
  delete last.edit;
  response.requires = [];
  assert.deepEqual(read().choiceGaps.map(g=>g.key),['light','knock']);
  response.requires = ['light'];
  cycles[1].choice.events = ['light'];
  assert.match(read().issue,/cycle_evidence/);
  cycles[1].choice.events = ['knock'];
  first.edit = {in:1.5};
  assert.equal(state(),'check_read_window');
  first.edit = {in:0,out:1.9};
  assert.equal(state(),'check_read_window');
  delete first.edit;
  first.visual = {video:{clip:'a.mp4'}};
  assert.equal(state(),'verify_playback');
  delete first.visual;
  first.performance[0].text = 'The room is dark.';
  assert.equal(state(),'check_action');
  first.performance[0].text = cue.text;
  first.moments.push(...last.moments);
  first.performance.push(...last.performance);
  board.SCENES.pop();
  cycles.splice(0,1);
  cycles[0].shotIds[0] = first.id;
  assert.equal(state(),'check_read_window');
  last.moments[0].readWindow = {start:2,end:3};
  assert.equal(state(),'planned');
  first.performance.reverse();
  first.performance.unshift({...cue,key:'decoy'});
  assert.equal(state(),'out_of_order');
  first.performance.push({...response});
  assert.match(read().issue,/cycle_evidence/);
});

test('a cycle keeps only the cited words and responses that survive the edit', t => {
  const {readCycles} = require('../../skills/storyboard/references/story-cycles.js');
  const dir = mkdtempSync(join(tmpdir(),'cycle-dialogue-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const cue = {kind:'dialogue',key:'order',character:'guard',to:'mina',text:'Run.'};
  const response = {kind:'action',key:'escape',text:'Mina runs.',requires:['order']};
  const save = () => writeFileSync(join(dir,'scenario.md'),'```scenario-json\n' +
    JSON.stringify({beats:[{events:[cue,response]}]}) + '\n```\n');
  save();
  const line = tts => ({tts,speaker:'guard',delivery:'off_screen',estimatedSeconds:1});
  const first = {id:'a',scene:1,duration:4,moments:[{beatKey:'order'}],
    narration:[line('Stay.'),line('Run.')],performance:[{...cue,group:1},{kind:'dialogue',character:'guard',to:'mina',group:2}]};
  const last = {id:'b',scene:1,duration:4,moments:[{beatKey:'escape'}],performance:[{...response,durationSeconds:1}]};
  const board = {SCENES:[first,last],STRUCTURE:{sequences:[{scenes:[1]}],
    scenes:[{no:1,pictureBeats:['order','escape'].map(key=>({key,scenarioEvents:[key]}))}]}};
  const step = {text:'The order',shots:['a']};
  const cycle = {id:'c',title:'Escape',actor:'Mina',shotIds:['a','b'],goal:step,attempt:step,
    discovery:step,judgment:step,choice:{text:'Run away',shots:['b'],events:['escape']},consequence:step};
  writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[cycle]}));
  const state = () => readCycles(dir,board).viewerLinks[0].state;
  assert.equal(state(),'check_speech');
  first.narration.reverse();
  assert.equal(state(),'planned');
  first.edit = {in:2,out:3};
  assert.equal(state(),'check_read_window');
  delete first.edit;
  last.edit = {in:3,out:4};
  assert.equal(state(),'check_read_window');
  delete last.edit;
  cue.text = 'Run now.';
  save();
  first.narration = [line('Run'),line('now.')];
  assert.equal(state(),'planned');
  first.edit = {out:1};
  assert.equal(state(),'check_read_window');
});

test('the scene heading shows the authored route or each distinct legacy route', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const code = template.slice(template.indexOf('  function sceneRenderHtml'),template.indexOf('  function sizeKey'));
  const heading = runInNewContext(code+'\nsceneRenderHtml', {renderTip:mode=>mode, renderTitle:mode=>mode,
    renderModeOf:(_,g)=>g.render.mode, T:{render:{},shotCap:n=>'Shot '+n}, renderIcon:()=>'', esc:String});
  const items = ['generated_video','motion_html','generated_video'].map((mode,i)=>({i,s:{},g:{render:{mode}}}));
  const modes = html => [...html.matchAll(/data-render-mode="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(modes(heading({render:{mode:'still_camera'}},items)), ['still_camera']);
  assert.deepEqual(modes(heading({},items)), ['generated_video','motion_html']);
  assert.match(heading({},items), /Shot 3/);
  assert.deepEqual(modes(heading({},[{i:0,s:{},g:{}}])), []);
  assert.deepEqual(modes(heading({render:{mode:'motion_html'}},[])), ['motion_html']);
});

test('the reference grid keeps untimed pose descriptions and the opening ahead of character sheets', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const code = template.slice(template.indexOf('  function shotPicturesHtml'),template.indexOf('  var REF_ROLE ='));
  const moments = ['Open palm','Passing the coin','Child looks up'].map((caption,i) =>
    ({id:'m'+i,caption,visible:caption,atFrame:i*48,referenceUse:i===1?'pose':'composition'}));
  const frames = moments.map((m,i)=>({momentIds:[m.id],triggers:[i?'continuity':'opening'],
    path:i+'.png',available:true,sha256:String(i),required:true}));
  const shot = {shotId:'s0001',frames};
  const take = {requestId:'try',shotId:shot.shotId,status:'completed',boardMatches:true,inputs:[{sha256:'1',changed:false}]};
  const window = {REVIEW_GUIDES:{parts:[{shots:[shot]}]},VIDEO_PRODUCTION:{candidates:[take],shotPictures:{
    s0001:{references:[{path:'cast.png',role:'character',character:'guest'}]}}}};
  const pictures = runInNewContext(code+'\nshotPicturesHtml',{window,LANG:'ko',WIDE:false,esc:String,reviewVideoSelection:()=>null,
    refName:()=> 'Guest',REF_ROLE:{character:['Face','Face']},safeSrc:value=>value});
  const render = () => pictures({id:'s0001',moments},'0.png','',{start:'guide',slots:5},src=>'large-'+src,'');
  const html = render();
  assert.match(html,/large-0.png.*ref-slots.*0.png.*1.png.*Passing the coin.*2.png.*Child looks up.*cast.png/s);
  assert.match(html,/aria-label="시작 이미지" aria-pressed="true" data-opening/);
  assert.match(html,/aria-label="Guest" aria-pressed="false"/);
  assert.equal(html.match(/class="ref-pick"/g).length,4);
  assert.match(html,/자세만 참고 · 전송 확인/);
  assert.doesNotMatch(html,/atFrame|\d+\s*(?:frames?|seconds?|초)|\d+:\d+/);
  take.shotIds=['s0000',shot.shotId];
  take.shotId='s0000';
  assert.match(render(),/자세만 참고 · 전송 확인/);
  take.stale=true;
  frames[2].available=false;
  assert.doesNotMatch(render(),/전송 확인/);
  assert.match(render(),/필수 그림 없음/);
  assert.equal(render().match(/class="ref-pick"/g).length,3);
});

test('the part card counts only representative shot openings under the hyphenated take key', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const stats = template.slice(template.indexOf('      var shotUnits ='),template.indexOf('      var scLen =',template.indexOf('      var shotUnits =')));
  const window = {SCENE_PARTS:require('../../skills/storyboard/references/scene-parts.js'),REVIEW_GUIDES:{parts:[
    {key:'3-B',openings:{present:2,total:3},present:4,pending:0},
    {key:'3-s1',openings:{present:1,total:1}},{key:'3-s2',openings:{present:0,total:1}}
  ]}};
  const count = context => runInNewContext(stats+'\nguideStats',{window,sc:{no:3},LANG:'ko',...context});
  assert.equal(count({SHOT_VIDEO_BOARD:false,grp:{scene:3,letter:'B',label:'3B'}}), ' · 샷 시작 이미지 2/3');
  // A shot-video board has one unit per shot: the scene band adds them up.
  assert.equal(count({SHOT_VIDEO_BOARD:true,grp:{scene:3,items:[{s:{id:'s1'}},{s:{id:'s2'}}]}}), ' · 샷 시작 이미지 1/2');
});

test('a beat crossing scenes links both performed events and appears once at its result', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const window = {
    StoryPerformance: require('../../skills/storyboard/references/story-performance.js'),
    SCENES: [
      {id: 'door', performance: [{kind: 'action', text: 'The latch lifts.'}]},
      {id: 'visit', performance: [{kind: 'action', text: 'A child holds out the key.'}]},
    ],
    STORY: {beats: [{start: {shotId: 'door', event: 1}, end: {shot: 2, event: 1},
      change: 'The owner hands over the key.', question: 'Will the child stay?'}]},
  };
  const setup = template.slice(template.indexOf('  var beatReader'), template.indexOf('  var seqNo'));
  const context = {window, STORY_V2: true, LANG: 'en', copy: String, esc: String};
  const notes = runInNewContext(setup + '\nbeatNotes', context);
  assert.equal(notes({items: [{i: 0}]}), '');
  const html = notes({items: [{i: 1}]});
  assert.match(html, /href="#beat-event-1-1"/);
  assert.match(html, /href="#beat-event-2-1"/);
  assert.match(html, /Will the child stay\?/);
  const eventRow = template.slice(template.indexOf('    var cues = publicEvents.filter'), template.indexOf('    if (!hasSceneField && firstOfScene) h += sceneDesignNotes'));
  const target = runInNewContext('var h = "", no = 2;\n' + eventRow + '\nh', context);
  assert.match(target, /id="beat-event-2-1">A child holds out the key\./);
  window.SCENES[1].narration = [{tts:'Come in.', sub:'The accomplice calls.', delivery:'off_screen'}];
  window.SCENES[1].performance[0].withGroup = 1;
  window.SCENES[1].performance.push({kind:'dialogue',group:1,character:'accomplice',audience:{speaker:'Voice',listener:'Visitor'}});
  context.T = {speechDelivery:{off_screen:'Off-screen dialogue'}};
  const simultaneous = runInNewContext(setup + '\nvar h = "", no = 2;\n' + eventRow + '\nh', context);
  assert.match(simultaneous, /Voice → Visitor · Off-screen dialogue · Simultaneous with 2\.2/);
  assert.doesNotMatch(simultaneous, /accomplice/);
});

test('the offline opening review labels the selected hook and suppresses a verdict after the board changes', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'opening-board-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const file = join(dir, 'scenes.js');
  const story = {primaryHookType: 'cause_mystery', language: 'en'};
  const shot = {id: 's0001', type: 'generated', scene: 1, duration: 3, shot: {videoDesign: {before: 'One dumpling has split.'}}};
  story.hookFactors = ['visual_hook'];
  function save() {
    const src = 'window.STORY = ' + JSON.stringify(story) + ';\nwindow.SCENES = ' + JSON.stringify([shot]) + ';\n';
    writeFileSync(file, src);
    return createHash('sha256').update(src).digest('hex');
  }
  const board = {stage: 'storyboard', path: dir, expectedSha256: save()};
  const draft = await runOpeningReview({...board, action: 'prepare', surface: 'reels', audience: 'Home cooks'});
  const {direction, sourceRevision, packetDigest} = draft.packets[0];
  const verdicts = ['reader-a', 'reader-b', 'reader-c'].map(reviewerId => ({
    reviewerId, ratings: Array.from({length: 5}, () => ({score: 0})), reasonToStay: 'The split dumpling at 0 s invites a cause.',
  }));
  await runOpeningReview({...board, action: 'record', runId: draft.runId, direction, sourceRevision, packetDigest, policyVersion: draft.policyVersion, verdicts, eligibleForRestore:false, editorialFinding:'The promised cause never appears.'});
  storyboardHtml(dir);
  const template = readFileSync(join(dir, 'storyboard.html'), 'utf8');
  const start = template.indexOf('  async function currentOpeningReview()');
  const renderer = template.slice(start, template.indexOf('  // Character count', start));
  const strings = [...template.matchAll(/^      openingReview: \{[^]*?^      \},$/gm)].map(m => runInNewContext('({' + m[0].slice(0, -1) + '})').openingReview);
  const window = {crypto: webcrypto};
  function reload() {
    runInNewContext(readFileSync(file, 'utf8'), {window});
    runInNewContext(readFileSync(join(dir, 'review-files.js'), 'utf8'), {window});
  }
  const render = (lang, words) => runInNewContext(renderer + '\ncurrentOpeningReview().then(openingReviewRows)', {
    window, TextEncoder, LANG: lang, T: {openingReview: words}, esc: String,
  });
  reload();
  assert.equal(Object.keys(window.REVIEW_HOOK_LABELS).length, 18);
  for (const [index, lang] of ['en', 'ko'].entries()) {
    const html = await render(lang, strings[index]);
    assert.ok(html.includes(window.REVIEW_HOOK_LABELS.cause_mystery[lang]));
    assert.ok(html.includes(window.REVIEW_HOOK_FACTOR_LABELS.visual_hook[lang]));
    assert.ok(html.includes(strings[index].pass) && html.includes(strings[index].editorial));
    assert.ok(html.includes(strings[index].ineligible));
    assert.match(html, /The promised cause never appears\./);
    assert.match(html, /The split dumpling at 0 s invites a cause\./);
  }
  shot.shot.videoDesign.before = 'A cook walks into the empty shop.';
  save();
  reload();
  assert.match(await render('en', strings[0]), /Refresh the review export/);
  assert.doesNotMatch(await render('en', strings[0]), /Within ceiling/);
  storyboardHtml(dir);
  reload();
  assert.match(await render('en', strings[0]), /Opening changed since review/);
});

test('review durations preserve fractional seconds before switching to minutes', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  function durTxt(t)');
  const render = runInNewContext(template.slice(start, template.indexOf('  var root =', start)) + '\ndurTxt', {
    T: { sec: value => value + 's', min: value => value + 'm' },
  });
  assert.equal(render(7.75), '7.75s');
  assert.equal(render(0.1 + 0.2), '0.3s');
  assert.equal(render(150), '2.5m');
});

test('the offline header shows a numbered headline and its cue while legacy boards keep their display title', t => {
  const dir = mkdtempSync(join(tmpdir(), 'numbered-title-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  storyboardHtml(dir);
  const window = {};
  runInNewContext(readFileSync(join(dir, 'structure-contract.js'), 'utf8'), { window });
  const html = readFileSync(join(dir, 'storyboard.html'), 'utf8');
  const header = html.slice(html.indexOf('  var numberedTitle'), html.indexOf('  if (THEME.motionGraphicTheme)', html.indexOf('  var numberedTitle')));
  const escape = value => String(value).replaceAll('<', '&lt;');
  const render = (translations={}) => runInNewContext(header + '\nh', { window, LANG: 'en', h: '', copy: escape, esc: escape,
    CONTENT:{text:s => translations[s] || s}, DOC: { displayTitle: 'Old title' } });
  assert.match(render(), />Old title</);
  window.STORY = { titlePlan: { episodeNumber: 11, headline: 'Ba Mochi?', type: 'reason', thumbnailCue: 'Show <Mochi>', searchTerm: 'phỏng vấn' } };
  const output = render();
  for (const text of ['EP11 · Ba Mochi?', 'Reason', 'Show &lt;Mochi>', 'phỏng vấn']) assert.ok(output.includes(text));
  assert.match(render({'EP11 · Ba Mochi?':'EP11 · Is that Mochi?'}), />EP11 · Is that Mochi\?</);
  assert.match(render({'Ba Mochi?':'Is that Mochi?'}), />EP11 · Is that Mochi\?</);
});

test('cast cards show the episode wardrobe and continuity when reusing a character sheet', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const cast = template.slice(template.indexOf('  if (CAST.length) {'), template.indexOf('  // One strip handler for cast'));
  const character = {
    physical: { outfit: { status: 'confirmed', value: 'Old uniform' } },
    continuity: { invariants: { status: 'confirmed', value: ['Flashback only'] } },
  };
  const render = entry => runInNewContext(cast + '\nh', {
    h: '', T: {}, window: {}, CAST: [{ id: 'lead', character, ...entry }], SCENES: [], esc: String, mark: String,
  });
  const current = render({ outfit: 'Exam uniform', continuity: ['Carries the folded shirt'] });
  assert.ok(current.includes('Exam uniform') && current.includes('Carries the folded shirt'));
  assert.ok(!current.includes('Old uniform') && !current.includes('Flashback only'));
  const inherited = render({});
  assert.ok(inherited.includes('Old uniform') && inherited.includes('Flashback only'));
});

test('a story-first speaker portrait is the registered face panel; an older board keeps its PRODUCTION.cast image', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const source = template.slice(template.indexOf('  function portraitOf(id) {'), template.indexOf('  function speechHtml('));
  const portrait = (STORY, panels) => runInNewContext(source + '\nportraitOf("lead")', {
    CAST: [{ id: 'lead', panels }], window: { STORY, PRODUCTION: { cast: { lead: { image: 'images/cast-lead.png' } } } },
  });
  assert.equal(portrait({ authoring: 'story-first' }, { face: 'face.png' }), 'face.png');
  assert.equal(portrait({ authoring: 'story-first' }, {}), 'images/cast-lead.png');
  assert.equal(portrait(undefined, { face: 'face.png' }), 'images/cast-lead.png');
});

test('offline review shows the selected Veo asset slots before and after a tool is recorded', t => {
  const directory = mkdtempSync(join(tmpdir(), 'reference-board-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  storyboardHtml(directory);
  const window = {};
  runInNewContext(readFileSync(join(directory, 'review-files.js'), 'utf8'), {window});
  runInNewContext(readFileSync(join(directory, 'production-mode.js'), 'utf8'), {window});
  const template = readFileSync(join(directory, 'storyboard.html'), 'utf8');
  const select = template.slice(template.indexOf('  function reviewVideoSelection'), template.indexOf('  function clipPromptOf'));
  const lanes = template.slice(template.indexOf('  var REF_LANE_NAMES ='), template.indexOf('  var REF_ROLE ='));
  const context = {window, LANG: 'en', shot: {id: 's1', visual: {video: {}}}, fp: {mode: 'reference'}};
  window.REVIEW_VIDEO_SNAPSHOT = {engine: 'ltx-api', model: 'ltx-2-5-pro'};
  const video = {engine: 'veo', model: 'veo-3.1-fast-generate-001', operation: 'reference'};
  window.PRODUCTION = {modelSettings: {overrides: [{scope: 'shot', shotId: 's1', video, request: 'Use Veo references'}]}};
  const lane = () => runInNewContext(select + lanes + '\nrefLane(shot, fp)', context);
  assert.equal(lane().name, 'Veo');
  assert.ok(lane().assetsOnly);
  assert.equal(lane().slots, 3);
  context.shot.visual.video.tool = 'veo_reference';
  assert.equal(lane().slots, 3);
  video.model = 'veo-3.1-lite-generate-001';
  assert.equal(lane().slots, 0);
});

test('prompt review uses matching plans and keeps production text out of storyboard controls', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const functions = template.slice(template.indexOf('  function sceneNoteHead'), template.indexOf("  /* The user's yes"));
  const first = { id: 's0001', duration: 2, timeline: { framing: 'Wide', action: 'Step left' },
    visual: { bgPrompt: 'Paint the plaza', video: { prompt: 'Earlier single-shot prompt' } } };
  const second = { id: 's0002', duration: 1, timeline: { action: 'Clap', transition: 'hard_cut' } };
  const plan = { sceneNo: 1, shotIds: [first.id, second.id], prompt: 'Saved <take>', requestId: 'take-1', stale: false };
  const context = { LANG: 'en', window: { VIDEO_PRODUCTION: { candidates: [plan] }, VIDEO_PRODUCTION_REVIEW: review },
    grp: { scene: 1, items: [first, second].map((s, i) => ({ s, i })) }, sc: { videoDirection: { sound: 'Street noise' } },
    first, second, WIDE: false, SHOT_VIDEO_BOARD: false, refLane: () => ({ name: 'Test model', slots: 0 }),
    safeSrc: () => '', esc: s => String(s).replaceAll('<', '&lt;'),
    T: { shotCap: n => 'Shot ' + n, sceneNamed: n => 'Scene ' + n }, DOC: {}, OFF_GLYPH: '' };
  const render = expression => runInNewContext(functions + '\n' + expression, context);
  const scene = () => render('sceneVideoPromptHtml(sc, grp)');
  const drawings = new Set();
  for (const mode of ['V2V','I2V','A2V','T2V']) {
    const icon = render('generationIcon("'+mode+'", "scene-mode-1", "plan")');
    assert.ok(icon.includes('aria-label="'+mode+'"'));
    assert.ok(icon.includes('class="generation-label">'+mode+'<'));
    drawings.add(icon.match(/<path d="([^"]+)"/)[1]);
  }
  assert.equal(drawings.size, 4);
  assert.equal(render('generationIcon("MSR", "old", "plan")'), '');
  assert.equal(render('generationIcon("reference", "old", "plan")'), '');
  assert.match(render('requestGenerationIcon({generationMode:"I2V",msrConditioning:true}, "V2V", "mode")'), /Subject references \(MSR\).*Saved request/);
  assert.doesNotMatch(render('requestGenerationIcon({generationMode:"V2V"}, "I2V", "mode")'), /MSR|aria-label="I2V"/);
  assert.match(scene(), /Saved request plan.*Request take-1<\/p><pre>Saved &lt;take><\/pre>/s);
  for (const candidate of [{ ...plan, stale: true }, { ...plan, stale: null }, { ...plan, shotIds: [second.id, first.id] }]) {
    context.window.VIDEO_PRODUCTION.candidates = [candidate];
    const html = scene();
    assert.equal(html, '');
    assert.doesNotMatch(html, /<details/);
    assert.doesNotMatch(html, /Saved &lt;take>/);
  }
  context.sc.videoDirection.prompt = 'Hold <here>.\nThen cut.';
  assert.match(scene(), /<pre>Hold &lt;here>\.\nThen cut\.<\/pre>/);
  delete context.sc.videoDirection.prompt;
  context.window.VIDEO_PRODUCTION.candidates = [plan];
  const notes = render('sceneNotesHtml(grp, "Cast and settings", "<b>Sound cues</b>", "Camera")');
  assert.equal(notes.match(/role="tab"/g).length, 3);
  assert.match(notes, /aria-controls="scene-notes-1-settings" aria-selected="true".*aria-controls="scene-notes-1-sound" aria-selected="false"/s);
  assert.match(notes, /role="tabpanel" id="scene-notes-1-sound"[^>]* hidden><div[^>]*><b>Sound cues<\/b>/);
  assert.doesNotMatch(notes, /-prompt|Saved &lt;take>/);
  assert.equal(render('sceneNotesHtml(grp, "Cast", "Sound only", "")').match(/role="tab"/g).length, 2);
  const card = render('shotBodyHtml(first, [], 1)');
  assert.doesNotMatch(card, /Image generation details|Paint the plaza/);
  assert.match(card, /Shot direction.*Step left/s);
  for (const key of ['story', 'lines', 'direction']) {
    const control = card.match(new RegExp('<button[^>]+aria-controls="(shot-content-1-' + key + ')"[^>]*>(.*?)</button>'));
    assert.ok(control);
    assert.match(control[2], /^<svg.*<\/svg>$/);
    assert.ok(card.includes('popover="manual" role="region"'));
    assert.ok(card.includes('id="' + control[1] + '"'));
  }
  assert.doesNotMatch(card,/role="tablist"|type="radio"/);
  assert.doesNotMatch(card, /Earlier single-shot prompt|>Prompt<|>Video prompt</);
  context.window.STRUCTURE = {scenes:[{no:1,speakers:[],frames:{start:'opening.png'}}]};
  context.window.STRUCTURE_CONTRACT = require('../../skills/storyboard/references/structure-contract.js');
  context.window.SCENES = [first, second];
  Object.assign(first,{scene:1,shot:{render:{mode:'generated_video'}}});
  Object.assign(second,{scene:1,shot:{render:{mode:'generated_video'}}});
  const sceneCard = () => render('shotBodyHtml(first, [], 1)');
  context.safeSrc = file => file;
  assert.match(sceneCard(),/Shot opening.*opening.png/s);
  const laterCard = render('shotBodyHtml(second, [], 2)');
  assert.match(laterCard,/Opening image pending/);
  assert.doesNotMatch(laterCard,/opening.png/);
  const graphic = render("shotBodyHtml({shot:{render:{mode:'data_graph'}}}, [], 3)");
  assert.doesNotMatch(graphic,/shot-frames|shot-refs/);
  first.referenceImage = 'guide.png';
  assert.match(sceneCard(),/Shot opening.*guide.png/s);
  assert.doesNotMatch(sceneCard(),/shot-refs|opening.png/);
  assert.match(sceneCard(), /class="shot-frames"/);
  context.WIDE = true;
  assert.match(sceneCard(), /class="shot-frames wide"/);
  const settings = () => render('sceneSettingsHtml(sc, grp, {defaults:{},shots:[{},{}]})');
  context.window.SCENE_DIRECTION = require('../../skills/storyboard/references/scene-direction.js');
  Object.assign(context, { castName: String, charsOf: () => [] });
  context.sc = { frames: { start: 'opening.png', end: 'closing.png' }, speakerReferences: [{character: 'actor', path: 'portrait.png'}] };
  context.window.FILM_TECHNIQUES = require('../../skills/storyboard/references/film-techniques.js');
  Object.assign(context,{guideShots:new Map(),copy:String});
  const thumbnails = settings();
  assert.match(thumbnails, /<figure class="landscape"><a href="opening\.png"/);
  assert.match(thumbnails, /<figure class="landscape"><a href="closing\.png"/);
  assert.match(thumbnails, /<figure><a href="portrait\.png"/);
});

test('offline direction icons identify inherited shots and show the middle override in both languages', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url),'utf8');
  const source = template.slice(template.indexOf('  function esc('), template.indexOf('  function copy(')) +
    template.slice(template.indexOf('  function detailControl'), template.indexOf('  function sceneVideoPromptHtml'));
  const sc = {directionDefaults:{camera:'camera.static', lighting:'Window "light" <left>', attention:'The clerk.'}, videoDirection:{emotion:'She relaxes.'}};
  const cards = [{}, {visual:{camera:{movement:'dolly in',target:'the letter',speed:'slow'}, expression:{mina:'Narrowed eyes.'}}}, {}];
  cards[1].shot = {techniques:[{id:'camera.rack-focus',from:'the ribbon',to:'the bell'}]};
  cards[1].visual.frames = {mode:'first_last',endState:'The raven closes its claw.'};
  cards[1].timeline = {action:'Inspect the parcel.'};
  cards[1].visual.video = {promptSource:{action:'Outdated archive.'}};
  cards[1].visual.action = 'Press the signet into the wax.';
  cards[1].shot.videoDesign = {motion:{beats:[{at:0.8,state:'A crack opens in the wax.'}]}};
  cards[1].narration = [{id:'l1',speaker:'mina',delivery:'on_screen',tts:'Not yet.',acting:{
    intent:'Hide the broken seal.',emotion:'Her fear subsides.',leadInSeconds:1.5,tailOutSeconds:0.75}}];
  const direction = require('../../skills/storyboard/references/scene-direction.js'), film = require('../../skills/storyboard/references/film-techniques.js');
  const rows = direction.resolve(sc,cards);
  for (const lang of ['ko','en']) {
    const context = {LANG:lang, sc, cards, rows, window:{SCENE_DIRECTION:direction,FILM_TECHNIQUES:film},
      camIcon:id=>'<svg data-camera="'+id+'"></svg>'};
    const render = expr => runInNewContext(source+'\n'+expr,context);
    const header = render('directionAttributes(sc,rows.defaults)');
    assert.match(header,/data-camera="camera.static"/);
    assert.match(header,/data-attribute="lighting"[^]*?Window &quot;light&quot; &lt;left&gt;/);
    assert.match(header,/data-attribute="emotion"/);
    assert.match(header,/class="scene-direction-icon"[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"[^>]*>[\s\S]*?popover="manual" role="tooltip" id="\1"/);

    const html = cards.map((_,i) => render('directionAttributes(sc,rows.shots['+i+'],cards['+i+'],false,'+(i+1)+')'));
    assert.equal(html.filter(value=>value.includes('camera.static')).length,2);
    for (const [index, row] of html.entries()) {
      const control = row.match(/<button[^>]*data-attribute="camera"[^>]*aria-controls="([^"]+)"[^>]*>(.*?)<\/button>/);
      assert.equal(control[1], 'shot-dir-' + (index + 1) + '-camera');
      assert.match(control[2], /^<svg.*<\/svg>$/);
      assert.ok(row.includes('popover="manual" role="tooltip" id="' + control[1] + '"'));
    }
    assert.match(html[1],/camera.dolly-in/); assert.match(html[1],/slow · the letter/);
    assert.ok(html[1].includes(lang==='ko'?'샷 예외':'Shot override'));
    assert.ok(html[2].includes(lang==='ko'?'씬 설정':'Scene setting'));
    assert.match(html[1],/data-attribute="expression"/);
    assert.match(html[1],/data-attribute="end".*The raven closes its claw/);
    assert.match(html[1],/data-attribute="action".*Inspect the parcel.*Press the signet/);
    assert.match(html[1],/data-attribute="beats".*At 0.8 s into this shot: A crack/);
    assert.match(html[1],/Hide the broken seal.*Her fear subsides.*Anticipation 1.5 seconds.*reaction 0.75 seconds/);
    assert.match(html[1],/The clerk/);
    assert.doesNotMatch(html[1],/Outdated archive/);
    assert.match(html[2],/The clerk/);
    assert.doesNotMatch(html[1],/camera.static/);
    const inherited = {directionDefaults:{camera:'camera.dolly-in'}};
    const camera = {path:'Slide past the near railing.'};
    const qualified = {visual:{camera}};
    Object.assign(context,{inherited,qualified});
    const override = () => render('directionAttributes(inherited,window.SCENE_DIRECTION.resolve(inherited,[qualified]).shots[0],qualified,false,1)');
    assert.ok(override().includes(lang==='ko'?'샷 예외':'Shot override'));
    Object.assign(camera,{end:'Finish on the hinge.',amplitude:'small'});
    assert.match(override(),/camera.dolly-in[^]*?small · Slide past the near railing\. · Finish on the hinge\./);
    const still = render('directionAttributes(sc,rows.shots[0],cards[0],true,1)');
    assert.match(still,/data-attribute="lighting"/);
    assert.doesNotMatch(still,/data-attribute="camera"/);
  }
});

test('the scroll that brings a keyboard-focused icon into view keeps its detail open', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = html.indexOf('    function viewportChanged(');
  const listeners = {}, calls = [];
  const window = { innerWidth: 375, innerHeight: 700, addEventListener: (type, fn) => { listeners[type] = fn; } };
  const rect = { top: 540, bottom: 584, left: 24, right: 68 };
  const button = { matches: selector => selector === ':focus-visible', getBoundingClientRect: () => rect };
  runInNewContext(html.slice(start, html.indexOf('  })();', start)), {
    window, box: {}, cur: button, position: r => calls.push(r), hide: () => calls.push('hidden'),
  });
  listeners.scroll({target: window});
  assert.deepEqual(calls, [rect]);
  rect.top = 720; rect.bottom = 764;
  listeners.scroll({target: window});
  assert.deepEqual(calls, [rect, 'hidden']);
});

test('a background export shows the saved scene prompt when the board matches and references are unchecked', t => {
  const episode = mkdtempSync(join(tmpdir(), 'scene-prompt-export-'));
  t.after(() => rmSync(episode, { recursive: true, force: true }));
  const dir = join(episode, 'storyboard'), plans = join(episode, '.work/video-routing/plans');
  mkdirSync(dir); mkdirSync(plans, { recursive: true });
  const sc = { no: 1, videoDirection: { openingPositions: [], camera: 'Hold the wide shot.' } };
  const s = { id: 's0001', scene: 1, duration: 2,
    visual: { frames: { mode: 'first', start: 'start.png' }, video: { engine: 'veo', model: 'veo-3.1-fast-generate-001' } } };
  writeFileSync(join(dir, 'scenes.js'), 'window.SCENES=' + JSON.stringify([s]) +
    ';window.STRUCTURE=' + JSON.stringify({ scenes: [sc] }) + ';');
  const revision = require('../../skills/_shared/video-selection.js').readVideoContext(episode, s.id, 1).revision;
  const id = 'c'.repeat(64), prompt = 'First line\n  indentation and <camera> preserved.';
  const plan = { id, episode, shotId: s.id, sceneNo: 1, shotIds: [s.id], requestId: 'saved-1',
    inputs: { [join(dir, 'start.png')]: 'd'.repeat(64) }, contextRevision: revision, args: { prompt } };
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const source = template.slice(template.indexOf('  function sceneNoteHead'), template.indexOf('  function shotBodyHtml'));
  function exportCard(record) {
    writeFileSync(join(plans, id + '.json'), JSON.stringify(record));
    require('../../skills/storyboard/references/video-production.js').write(episode);
    const snapshot = readFileSync(join(dir, 'video-production-data.js'), 'utf8');
    return runInNewContext(snapshot + source + '\nsceneVideoPromptHtml(sc, grp)', {
      window: { VIDEO_PRODUCTION_REVIEW: review }, sc, grp: { scene: 1, items: [{ i: 0, s }] }, LANG: 'en', T: { shotCap: n => 'Shot ' + n },
      esc: value => String(value).replaceAll('<', '&lt;'),
    });
  }
  assert.match(exportCard(plan), /Saved request · inputs unverified.*<pre>First line\n  indentation and &lt;camera> preserved\.<\/pre>/s);
  const outdated = exportCard({ ...plan, contextRevision: 'older' });
  assert.equal(outdated, '');
  assert.doesNotMatch(outdated, /First line/);
});

test('localized copy is escaped while media attributes and source stay unchanged', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const source = template.slice(template.indexOf('  function esc(s)'), template.indexOf('  function strip(s)'));
  const CONTENT = require('../../skills/storyboard/references/review-localization.js').reader({ version: 1, sourceLanguage: 'vi', languages: ['vi', 'ja'], entries: [
    { source: 'Xin chào', translations: { ja: '<img src=x onerror=alert(1)>' } },
    { source: '../speech.wav', translations: { ja: 'wrong-path' } },
  ] }, 'ja');
  const result = runInNewContext(source + '\n[copy("Xin chào"), esc("../speech.wav")]', { CONTENT });
  assert.equal(result[0], '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(result[1], '../speech.wav');
});

test('review language survives source typography and prepares the selected font', async () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  window.ReviewTypography.apply(DOC, SCENES);');
  const source = template.slice(start, template.indexOf('  if (fontFailures.length)', start));
  const node = { lang: '', setAttribute(key, value) { this[key] = value; } };
  runInNewContext(source, {
    DOC: { contentLanguage: 'vi' }, SCENES: [], CONTENT: { language: 'ja' },
    app: { querySelectorAll: () => [node] },
    window: { ReviewTypography: { apply: () => { node.lang = 'vi'; } } },
  });
  assert.equal(node.lang, 'ja');
  const loaded = [];
  const context = { document: { documentElement: { lang: 'en' }, fonts: { load: async font => { loaded.push(font); return [{}]; } } } };
  context.window = context;
  runInNewContext(readFileSync(new URL('../../skills/channel/references/review-assets/review-typography.js', import.meta.url), 'utf8'), context);
  await context.ReviewTypography.prepare({ contentLanguage: 'vi' }, [], ['ja', 'zh-Hans']);
  assert.ok(loaded.some(font => font.includes('Noto Sans JP')));
  assert.ok(loaded.some(font => font.includes('Noto Sans SC')));
});

test('bound video displays before assembly, while explicit edit cuts retain their ranges', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  function productionCutsHtml(s)');
  const source = template.slice(start, template.indexOf('  function camOf(s)', start));
  const render = shot => runInNewContext(source + '\nproductionCutsHtml(shot)', {
    shot, LANG: 'en', WIDE: true,
    esc: v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
  });
  const shot = { duration: 2, visual: { video: { clip: '../.work/video/native.mp4' } } };
  for (const productionPlan of [undefined, { cuts: [] }]) {
    const html = render({ ...shot, productionPlan });
    assert.match(html, /<video src="\.\.\/\.work\/video\/native\.mp4" controls/);
    assert.match(html, /class="production-cut-error" hidden/);
    assert.doesNotMatch(html, /ontimeupdate=/); // Full source, never truncate to the authored estimate.
  }
  shot.visual.video.clip = '/Volumes/data/replacement.mp4';
  assert.match(render(shot), /src="\/Volumes\/data\/replacement\.mp4"/);
  shot.productionPlan = { cuts: [
    { kind: 'generated_video', path: '../edit/a.mp4', start: 1, seconds: 2 },
    { kind: 'generated_video', path: '../edit/b.mp4', start: 0, seconds: 3 },
  ] };
  const edit = render(shot);
  assert.equal((edit.match(/<video /g) || []).length, 2);
  assert.equal((edit.match(/preload="none"/g) || []).length, 2);
  const handlers = [...edit.matchAll(/onloadedmetadata="([^"]+)"/g)];
  const seeks = [];
  for (const [index, start] of [1, 0].entries()) {
    const video = { duration: 4, dataset: { start, end: 3 },
      get currentTime() { return 0; }, set currentTime(value) { seeks.push(value); } };
    runInNewContext('(function(){' + handlers[index][1].replaceAll('&lt;', '<') + '}).call(video)', { video });
  }
  assert.deepEqual(seeks, [1]);
  assert.match(edit, /data-start="1" data-end="3"/);
  assert.doesNotMatch(edit, /replacement\.mp4/);
  shot.productionPlan.cuts[0].seconds = undefined;
  assert.match(render(shot), /class="production-cut-error">/); // Invalid explicit ranges stay visible.
  assert.equal(render({ visual: { video: { prompt: 'planned only' } } }), '');
  for (const path of ['javascript:evil.mp4', ' https://example.test/x.mp4', '\njavascript:alert(1)//.svg',
    'h\nttps://example.test/x.mp4', '\\\\example.test\\x.mp4', '/\\example.test/x.svg']) {
    assert.doesNotMatch(render({ visual: { video: { clip: path } } }), /<(?:video|a|img)\b/);
    assert.doesNotMatch(render({ productionPlan: { cuts: [{ path, start: 0, seconds: 1 }] } }), /<(?:video|a|img)\b/);
  }
});

test('a player for one scene part leaves the other part’s shot videos available', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const exitIcons = template.slice(template.indexOf('  var JOIN_SECONDS'), template.indexOf('  function joinTitle'));
  const partReader = template.slice(template.indexOf('  function sceneNoteHead'), template.indexOf('  function shotBodyHtml')) +
    template.slice(template.indexOf('  function reviewShotRange('),template.indexOf('  var beatReader'));
  const loop = template.slice(template.indexOf('    var parent = hasSceneField'),template.indexOf('    var narr =', template.indexOf('  function renderSceneCard')));
  const shot = template.slice(template.indexOf('      var shotPlayer ='), template.indexOf('      // The same note is not repeated'));
  const cards = ['first', 'second'].map(id => ({id,scene:2}));
  const grp = {scene:2,items:cards.map((s,i) => ({s,i,g:{scene:2}}))};
  const sc = {no:2,place:'Desk',frames:{start:'first.png'},directionDefaults:{cameraPolicy:'Follow the letter to the desk.'},videoDirection:{prompt:'First draft'},
    parts:[{from:'second',frames:{start:'second.png'},videoDirection:{prompt:'Second draft'}}]};
  const window = {SCENE_PARTS:require('../../skills/storyboard/references/scene-parts.js'),SCENE_DIRECTION:require('../../skills/storyboard/references/scene-direction.js'),
    VIDEO_PRODUCTION:{sceneModes:{'2-A':'I2V','2-B':'V2V'},selectedPartVideos:{
      '2-A':{shotIds:['first'],sources:[{generationId:'picked-A',receiptPath:'a.json',submittedPrompt:'First take only'}]},
      '2-B':{shotIds:['other'],sources:[{generationId:'stale-B'}]},
    }},VIDEO_PRODUCTION_REVIEW:{
      scenePlayback: (report, stored, scene, ids, part) => part === 'A' ? 'part-a.mp4' : undefined, render: () => '',
    }};
  const render = (promptCards = []) => runInNewContext(exitIcons + partReader + '\nvar h = ""; [grp].forEach(function (grp) {' + loop +
    shot + '}); if (hasSceneField) h += "</div></details>"; } h', {
    promptCards,sceneRenderHtml:()=>'<span data-render-mode="generated_video"></span>',sc,grp,SCENES:cards,sceneExitPlan:{exits:new Map([[2,{transition:'end'}]])},stScene:()=>sc,hasSceneField:true,DOC:{},window,LANG:'en',CONTENT:{},WIDE:true,SHOT_VIDEO_BOARD:false,ownCall:false,esc:String,copy:String,
    guideShots:new Map(),camIcon:id=>'<svg data-move="'+id+'"></svg>',safeSrc:v=>v||'',T:{shotCap:n=>'Shot '+n,shotsN:n=>n+' shots',sceneNamed:n=>'Scene '+n,sceneKicker:'Scene'},
    castName:String,charsOf:()=>[],clicheLane:()=>'',sceneOutHtml:()=>'',sceneDesignNotes:()=>'',audiencePlan:{scenes:[]},
    musicCard:()=>'',audienceCard:()=>'',beatNotes:()=>'',productionCutsHtml:s=>'<video src="'+s.id+'.mp4"></video>',
  });
  window.STAGING_ANIMATICS=[{scope:'2',clip:'scene-2.mp4',ranges:[{id:'first',start:0,end:2},{id:'second',start:2,end:5}],
    parts:[{ids:['first'],clip:'scene-2-A.mp4'},{ids:['second'],sheet:'sheet-2B.png',still:'second-start.png',moves:[{id:'second',clip:'second-move.mp4'}]}]}];
  window.FILM_TECHNIQUES = require('../../skills/storyboard/references/film-techniques.js');
  window.SHOT_DIRECTION = require('../../skills/storyboard/references/shot-direction.js');
  const prompts = [];
  const page = render(prompts);
  assert.doesNotMatch(page,/First draft|Second draft|First take only|scene-video-prompt/);
  assert.match(prompts[0].video,/First take only.*First draft/s);
  assert.doesNotMatch(prompts[0].video,/Second draft/);
  assert.match(prompts[1].video,/Second draft/);
  assert.doesNotMatch(prompts[1].video,/First draft|First take only/);
  const outro = runInNewContext(partReader + '\nsceneMediaHtml(grp, [])', {
    grp:{items:[{s:{type:'outro',visual:{video:{clip:'../../../assets/outro/default.mp4'}}}}]},
    window:{},LANG:'en',WIDE:true,safeSrc:v=>v||'',esc:String,T:{sceneNamed:n=>'Scene '+n,shotsN:n=>n+' shots'},
  });
  assert.match(outro, /Actual video<\/h3><\/div><video[^>]*src="\.\.\/\.\.\/\.\.\/assets\/outro\/default\.mp4"/);
  assert.match(outro, /Blender previz[^]*Uses the existing channel outro/);
  assert.equal((page.match(/Actual video/g)||[]).length,2);
  // The previz is a tile in the same gallery as the scene's video: a reel where every shot has a clip,
  // else the contact sheet with one button per moving-camera clip.
  assert.equal((page.match(/class="scene-take-gallery"/g)||[]).length,2);
  assert.match(page,/class="take-latest">[^]*?class="take-previz">[^]*?data-take-src="scene-2-A\.mp4"/);
  assert.match(page,/class="take-tile take-sheet"[^>]*data-take-image="sheet-2B\.png" data-take-rows="Shot 2"[^]*?<img[^>]*src="second-start\.png"/);
  assert.match(page,/class="take-moves"><button[^>]*data-take-src="second-move\.mp4"[^>]*>▶ Shot 2 camera move/);
  assert.doesNotMatch(page,/src="scene-2\.mp4/);
  assert.match(page, /src="part-a\.mp4"[\s\S]*src="second\.mp4"/);
  assert.doesNotMatch(page, /src="first\.mp4"/);
  cards[0].productionPlan = {cuts:[{path:'part-a.mp4'}]};
  assert.doesNotMatch(render(), /src="first\.mp4"/);
  cards[0].productionPlan.cuts = [{path:'part-a.mp4',start:2,seconds:2}];
  assert.match(render(), /src="first\.mp4"/);
  cards[0].productionPlan.cuts = [{path:'part-a.mp4',seconds:2}];
  assert.match(render(), /src="first\.mp4"/);
  const playback = window.VIDEO_PRODUCTION_REVIEW.scenePlayback;
  window.VIDEO_PRODUCTION_REVIEW.scenePlayback = (report, stored, scene, ids, part) => part === 'A' ? 'part-a.mp4' : 'part-b.mp4';
  cards[0].productionPlan.cuts = [{path:'part-b.mp4'}];
  assert.match(render(), /src="first\.mp4"/);
  window.VIDEO_PRODUCTION_REVIEW.scenePlayback = playback;
  cards[0].productionPlan.cuts[0].path = 'first.mp4';
  assert.match(render(), /src="part-a\.mp4"[\s\S]*src="first\.mp4"[\s\S]*src="second\.mp4"/);
  delete cards[0].productionPlan;
  assert.doesNotMatch(page,/class="scene-camera-route"/);
  assert.equal((page.match(/data-render-mode="generated_video"/g) || []).length,1);
  const [route, cardsHtml] = page.split('id="part-2A"');
  assert.match(route, /class="scene-overview-head"[^]*?data-transition="end"[^>]*><svg/);
  assert.doesNotMatch(route,/Follow the letter to the desk/);
  assert.doesNotMatch(route,/class="camera-shots"/);
  const [first,second] = ('id="part-2A"' + cardsHtml).split('id="part-2B"');
  assert.match(first,/id="scene-notes-2-A-camera"[^]*?Follow the letter to the desk/);
  assert.doesNotMatch(second,/Follow the letter to the desk/);
  assert.doesNotMatch(first, /class="scene-exit"/);
  assert.match(first, /data-part-join="cut"/);
  assert.doesNotMatch(second, /data-part-join/);
  assert.match(second, /class="scene-exit" data-transition="end"[^>]*><svg[\s\S]*Scene exit · edit · End on this shot/);
  assert.match(first, /data-attribute="I2V"[^>]*aria-controls="scene-mode-2-A"/);
  assert.match(second, /data-attribute="V2V"[^>]*aria-controls="scene-mode-2-B"/);
  assert.match(first, /id="part-2A"><summary class="scene-band-head".*class="scene-band-body"><section class="scene-take-gallery".*Latest video.*data-take-src="part-a\.mp4".*All takes.*scene-notes-2-A-settings.*first\.png/s);
  assert.doesNotMatch(first, /picked-A|a\.json|Selected video ID/);
  assert.match(second, /<summary class="scene-band-head".*scene-notes-2-B-settings.*second\.png/s);
  assert.doesNotMatch(second, /first\.png|picked-A|stale-B/);
  sc.directionDefaults = {cameraMoves:[]};
  const [partA,partB] = render().split('id="part-2B"');
  assert.match(partA,/id="scene-notes-2-A-settings-tab"[^]*?id="scene-notes-2-A-camera-tab"[^]*?id="scene-notes-2-A-sound-tab"/);
  const panel = partA.split('role="tabpanel" id="scene-notes-2-A-camera"')[1].split('role="tabpanel"')[0];
  assert.equal((panel.match(/data-attribute="camera"/g)||[]).length,1);
  assert.match(panel,/data-move="camera.static"/);
  assert.match(panel,/class="camera-range" href="#shot-1"><b class="camera-range-part">2A<\/b> · Shot 1<\/a>/);
  assert.match(panel,/class="camera-range" href="#shot-2"><b class="camera-range-part">2B<\/b> · Shot 2<\/a>/);
  assert.doesNotMatch(partB,/id="scene-notes-2-B-camera|class="scene-camera-plan"/);
  window.VIDEO_PRODUCTION_REVIEW.scenePlayback = (report, stored, scene, ids, part) => part ? undefined : 'whole.mp4';
  assert.match(render(), /src="whole\.mp4"/);
  assert.doesNotMatch(render(), /src="(?:first|second)\.mp4"/);
  window.REVIEW_SCENE_TAKES={'2-A':{shotIds:['first'],takes:[
    {clip:'new.mp4',scope:'take'},{clip:'picked.mp4',scope:'take',selected:true}
  ]}};
  const updated=render().split('id="part-2B"')[0];
  assert.match(updated,/class="take-latest".*Final video.*data-take-src="picked.mp4".*class="take-history".*data-take-src="new.mp4".*data-take-src="picked.mp4".*Final selection/s);
  assert.equal((updated.match(/data-take-src="picked.mp4"/g)||[]).length,2);
  grp.reviewNo = 1;
  const reorderedPrompts = [];
  const reordered = render(reorderedPrompts);
  assert.deepEqual(reorderedPrompts.map(card => [card.target,card.scene]), [['part-1A',2],['part-1B',2]]);
  assert.match(reordered, /data-production-scene="2" id="scene-1"/);
  assert.match(reordered, /id="part-1A".*class="scene-shot-range">Shot 01<.*aria-label="Scene 1A".*data-take-src="picked.mp4".*data-take-src="scene-2-A.mp4"/s);
  assert.match(reordered, /id="part-1B".*class="scene-shot-range">Shot 02<.*data-take-image="sheet-2B.png"/s);
  assert.doesNotMatch(reordered, /id="part-2[AB]"/);
});

test('a stale scene edit cannot become the latest shot or a final video by matching a fallback path', t => {
  const dir = mkdtempSync(join(tmpdir(),'scene-edit-gallery-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const edit = {path:'mix.mp4',shots:['first','second'],sha256:createHash('sha256').update('mix').digest('hex'),
    sourceSha256:['a'.repeat(64),'b'.repeat(64)]};
  writeFileSync(join(dir,edit.path),'mix');
  const DOC = {scenePlayback:{2:edit}}, SCENES = edit.shots.map(id => ({id,scene:2}));
  const report = review.read(dir,{SCENES,SB_DOC:DOC,STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:2}]}});
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url),'utf8');
  const section = (start,end) => template.slice(template.indexOf(start),template.indexOf(end,template.indexOf(start)));
  const gallery = section('  function sceneNoteHead','  function shotBodyHtml') +
    'var h = "", players = scenePlayers(grp, []);' +
    section('      var scLen = dir?.h3Pacing','      // A shot-video scene runs') +
    section('      var takes = shotUnits ?', '      var settings = sceneSettingsHtml') + 'h';
  const render = () => runInNewContext(gallery, {
    window:{VIDEO_PRODUCTION_REVIEW:review,VIDEO_PRODUCTION:report,REVIEW_SCENE_TAKES:report.sceneTakes,
      SCENE_PARTS:require('../../skills/storyboard/references/scene-parts.js')},
    grp:{scene:2,reviewNo:1,items:SCENES.map((s,i)=>({s,i}))},DOC,SCENES,dir:null,shotUnits:true,
    LANG:'en',WIDE:true,safeSrc:v=>v||'',esc:String,T:{sceneNamed:n=>'Scene '+n,shotCap:n=>'Shot '+n},
  });
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneTakes['2-first'].takes.push({clip:edit.path,scope:'scene'});
  report.candidates.push({sceneNo:2,shotIds:edit.shots,clip:edit.path,status:'completed',selected:true});
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneEdits = {2:structuredClone(edit)};
  assert.match(render(),/Final video.*data-take-src="mix\.mp4"/s);
  edit.sourceSha256.reverse();
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneTakes['2-first'].takes.push({clip:'earlier.mp4',scope:'previous'});
  assert.match(render(),/No video for the current scene edit.*class="take-history".*data-take-src="earlier\.mp4"/s);
  report.sceneTakes['2-second'].takes.push({clip:'current.mp4',scope:'take'});
  assert.match(render(),/Latest video.*data-take-src="current\.mp4".*class="take-history".*data-take-src="earlier\.mp4"/s);
  const first = report.sceneTakes['2-first'].takes;
  first.unshift({clip:'earlier.level1.mp4',scope:'upscale',previous:true});
  first.push({clip:'first-current.mp4',scope:'take'});
  assert.match(render(),/Latest video.*data-take-src="first-current\.mp4".*class="take-history"/s);
  first.unshift({clip:'first-current.level1.mp4',scope:'upscale'});
  assert.match(render(),/Latest video.*data-take-src="first-current\.level1\.mp4".*class="take-history"/s);
  first.at(-1).selected = true;
  assert.match(render(),/Final video.*data-take-src="first-current\.mp4".*class="take-history"/s);
});

test('the scene camera tab groups techniques and links their actual shot ranges and guides', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const code = template.slice(template.indexOf('  function detailControl('),template.indexOf('  // A scene longer than one model call'));
  const window = {SHOT_DIRECTION:require('../../skills/storyboard/references/shot-direction.js'),SCENE_DIRECTION:require('../../skills/storyboard/references/scene-direction.js'),FILM_TECHNIQUES:require('../../skills/storyboard/references/film-techniques.js')};
  const cards = [{id:'hand',pictureBeat:'reach',visual:{guideFrames:[
    {cameraAnchor:'start',picture:'Hand by the sill',path:'sill.png'},
    {cameraAnchor:'via',picture:'Halfway to the drawer',path:'middle.png'},
    {cameraAnchor:'end',picture:'Hand on the pull',path:'missing.png'}
  ],camera:{movement:'truck parallel to the subject',cue:'On the reach',end:'Stop at the pull.'}}},
    {id:'read',visual:{camera:{movement:'static'}}},{id:'answer',visual:{camera:{movement:'locked-off'}}},{id:'old'}];
  const group = {scene:1,items:cards.map((s,i)=>({s,i}))};
  const esc = text=>String(text).replaceAll('<','&lt;').replaceAll('>','&gt;');
  const render = (scene={}, lang='en')=>runInNewContext(code+'\nsceneCameraPanel(scene,[group])',{
    group,scene,window,LANG:lang,esc,copy:esc,safeSrc:s=>s,SHOT_VIDEO_BOARD:false,
    camIcon:id=>'<svg data-move="'+id+'"></svg>',guideShots:new Map([['hand',{frames:[{path:'missing.png',available:false}]}]]),
    T:{shotCap:n=>'Shot '+n}
  });
  const page = render();
  assert.equal((page.match(/data-attribute="camera"/g)||[]).length,3);
  for (const button of page.matchAll(/<button[^>]*data-attribute="camera"[^>]*>(.*?)<\/button>/g)) assert.match(button[1],/^<svg[^>]*>.*<\/svg>$/);
  assert.match(page,/data-move="camera.side-tracking"[^]*?On the reach[^]*?Stop at the pull[^]*?sill.png[^]*?middle.png[^]*?Hand on the pull/);
  assert.doesNotMatch(page,/missing\.png/);
  assert.match(page,/href="#shot-2"[^]*?href="#shot-3"[^]*?class="camera-range" href="#shot-2">Shot 2–3<\/a>/);
  cards.push({id:'return',visual:{camera:{movement:'static'}}});
  group.items.push({s:cards.at(-1),i:4});
  assert.match(render(),/Shot 2–3<\/a><a class="camera-range" href="#shot-5">Shot 5<\/a>/);
  assert.match(render({},'ko'),/무빙 미정/);
  const move = {pictureBeat:'reach',technique:'camera.pan-right',target:'the pull',cue:'When the bell rings',path:'Pan <right>',end:'Land on the hand.'};
  const planned = render({directionDefaults:{cameraMoves:[move]}});
  assert.match(planned,/data-move="camera.pan-right"[^]*?When the bell rings[^]*?Pan &lt;right&gt;[^]*?Land on the hand/);
  assert.doesNotMatch(planned,/On the reach|Stop at the pull|Move not set/);
  // Each shot shows its camera state; a micro dolly shows its staged size change and both ends of the crop.
  const pushed = {pictureBeat:'reach',technique:'camera.dolly-in',target:'the pull',cue:'When the bell rings',amplitude:'micro',scale:1.06};
  cards[0].visual = {cameraGuide:{role:'end',path:'images/camera-guides/hand-crop.png',scale:1.06},
    stagingPreview:{camera:{sizePercent:106,travelM:0.14,rotationDeg:0}}};
  cards[0].referenceImage = 'hand.png';
  cards[1].pictureBeat = 'read'; cards[2].pictureBeat = 'answer';
  const states = render({pictureBeats:[{key:'reach'},{key:'read'},{key:'answer'}],
    directionDefaults:{cameraMoves:[pushed],cameraHolds:[{pictureBeat:'read',reason:'The letter has to be read.'}],cameraRest:'unset'}});
  assert.match(states,/data-camera-state="micro"><b>Camera state<\/b> · Micro move · scale 1\.06 · 106% · 0\.14 m · 0°/);
  assert.match(states,/Move start[^]*?src="hand\.png"[^]*?Landing[^]*?src="images\/camera-guides\/hand-crop\.png"[^]*?Cropped from the shot picture at scale 1\.06/);
  assert.match(states,/data-camera-state="hold"><b>Camera state<\/b> · Reasoned hold · The letter has to be read\./);
  assert.match(states,/data-camera-state="unset"><b>Camera state<\/b> · Left to the model/);
  assert.match(render({pictureBeats:[{key:'reach'}],directionDefaults:{cameraMoves:[]}},'ko'),/data-camera-state="locked"><b>카메라 상태<\/b> · 고정 \(이유 없음\)/);
  assert.doesNotMatch(states,/class="camera-pacing"/);
  window.PRODUCTION = {videoModel:{model:'minimax-h3'}};
  assert.match(render(),/class="camera-pacing">H3 paces the cuts/);
  delete window.PRODUCTION;
  cards[0].shot = {render:{mode:'still_camera',camera:{effect:'pan'}}};
  assert.match(render(),/Still effect · Pan/);
  assert.doesNotMatch(render({render:{mode:'motion_html'}}),/class="camera-range"|data-attribute="camera"/);
});

test('music lanes show one anchored span across scenes and label the score-free opening', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  var cueAt = []');
  const source = template.slice(start, template.indexOf('  var beatReader', start));
  const SCENES = [1, 2, 3].map(i => ({ id: 's000' + i }));
  const context = { SCENES, copy: String, sceneNoteHead: (kind, title, status) => status || '', MUSIC: { $timeline: [{ cue: 'piano', start: { shotId: 's0002', atSeconds: 0.8 }, end: { shotId: 's0003', atSeconds: 'end' } }] },
    LANG: 'en', esc: value => String(value), T: {}, window: { STORY: { authoring: 'story-first' } } };
  assert.match(runInNewContext(source + '\nmusicLane([{i:0,s:SCENES[0]}])', context), /No score/);
  // A scene header passes its scene: silence nobody decided reads undecided, a decision shows its reason.
  assert.match(runInNewContext(source + '\nmusicCard([{i:0,s:SCENES[0]}], {no:1})', context), /Music undecided/);
  assert.match(runInNewContext(source + '\nmusicCard([{i:0,s:SCENES[0]}], {no:1,music:{decision:"none",reason:"only the line"}})', context), /No score.*only the line/);
  assert.match(runInNewContext(source + '\nmusicCard([{i:1,s:SCENES[1]}], {no:2,music:{decision:"score",reason:"regret"}})', context), /Scored.*piano.*s0002 \+0.8s → s0003 end.*regret/);
  for (const index of [1, 2]) assert.match(runInNewContext(source + `\nmusicLane([{i:${index},s:SCENES[${index}]}])`, context), /piano \(s0002 \+0.8s → s0003 end\)/);
  context.MUSIC.piano = { asset: 'piano' };
  context.safeSrc = value => value;
  context.window.REVIEW_SCORE_SOURCES = { piano: { asset: 'piano', href: '../../../assets/piano.wav' } };
  context.MUSIC.$timeline[0].sourceStartSeconds = 4;
  SCENES.forEach(s => { s.duration = 2; });
  const sceneCard = (index) => runInNewContext(source + `\nmusicCard([{i:${index},s:SCENES[${index}]}], {}, 2)`, context);
  assert.match(sceneCard(1), /0.8–2 s.*left:40%;width:60%/);
  assert.match(sceneCard(2), /0–2 s.*left:0%;width:100%/);
  assert.match(sceneCard(1), /data-length="1.2" data-skip="0" data-source-start="4"/);
  assert.match(sceneCard(2), /data-length="2" data-skip="1.2" data-source-start="4"/);
  assert.match(sceneCard(2), /<audio preload="metadata" src="\.\.\/\.\.\/\.\.\/assets\/piano.wav"/);
  context.MUSIC.piano.identity = { roles: ['leitmotif', 'ostinato'], motifSubject: 'the king' };
  assert.match(sceneCard(1), /leitmotif \(the king\) · ostinato/);
  // A part the scene's span does not reach says where the music plays, and a span shows the bars it names.
  SCENES.forEach(s => { s.scene = 2; });
  context.MUSIC.$timeline[0].section = 'the closing bars';
  assert.match(runInNewContext(source + '\nmusicCard([{i:0,s:SCENES[0]}], {no:2,music:{decision:"score",reason:"regret"}})', context), /None in this part.*piano s0002 \+0.8s → s0003 end/);
  assert.match(sceneCard(1), /Bars of the recording · the closing bars/);
  context.MUSIC.piano.asset = 'changed';
  assert.doesNotMatch(sceneCard(2), /<audio /);
  assert.doesNotMatch(sceneCard(0), /score-track/);
  context.MUSIC.$timeline[0].end.atSeconds = 0;
  assert.doesNotMatch(sceneCard(1), /Continues into next scene/);
  assert.doesNotMatch(sceneCard(2), /score-track/);
  context.MUSIC.$timeline[0].end.atSeconds = 'end';
  context.MUSIC.$timeline[0].start.atSeconds = 2;
  assert.doesNotMatch(sceneCard(1), /score-track/);
  assert.doesNotMatch(sceneCard(2), /Continues from previous scene/);
  context.MUSIC.$timeline[0].start.atSeconds = 'end';
  assert.match(runInNewContext(source + '\nmusicLane([{i:1,s:SCENES[1]}])', context), /No score/);
});

test('offline score players resolve the assigned catalog asset and episode recording', t => {
  const channel = mkdtempSync(join(tmpdir(), 'review-music-'));
  t.after(() => rmSync(channel, {recursive:true,force:true}));
  const episode = join(channel, 'episodes', 'one'), dir = join(episode, 'storyboard');
  mkdirSync(dir, {recursive:true});
  mkdirSync(join(channel, 'assets', 'music'), {recursive:true});
  mkdirSync(join(episode, '.work'));
  writeFileSync(join(channel, 'assets/catalog.md'), '| bgm | original | music/score #1.mp3 | |\n');
  writeFileSync(join(channel, 'assets/music/score #1.mp3'), 'fixture');
  writeFileSync(join(episode, '.work/bgm-turn.wav'), 'fixture');
  mkdirSync(join(dir, 'audio'));
  writeFileSync(join(dir, 'audio/dance #1.wav'), 'fixture');
  const board = { MUSIC: { theme:{asset:'original'}, turn:{prompt:'A piano note'}, dance:{asset:'audio/dance #1.wav'}, missing:{asset:'absent'} } };
  const {content} = require('../../skills/storyboard/references/audience-review-data.js').exportData(board, dir, true);
  const window = {}; runInNewContext(content, {window});
  assert.equal(window.REVIEW_SCORE_SOURCES.theme.href, '../../../assets/music/score%20%231.mp3');
  assert.equal(window.REVIEW_SCORE_SOURCES.turn.href, '../.work/bgm-turn.wav');
  assert.equal(window.REVIEW_SCORE_SOURCES.dance.href, 'audio/dance%20%231.wav');
  assert.equal(window.REVIEW_SCORE_SOURCES.missing, undefined);
});

test('the scene links its audience cue to the starting shot and distinguishes a silent choice from pending timing', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const source = template.slice(template.indexOf('  var audienceRows ='), template.indexOf('  /* Music lane'));
  const words = [...template.matchAll(/^      audienceSound: (\{[^]*?\}),$/gm)].map(m => runInNewContext('(' + m[1] + ')'));
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const effect = { id: 'doubt', sfx: 'bowed-glass', trigger: 'her hand stills', atSeconds: 0.3,
    end: { shotId: 's0002', atSeconds: 'end' }, audience: { intent: 'doubt' } };
  const SCENES = [{ id: 's0001', scene: 1, sound: { effects: [effect] } }, { id: 's0002', scene: 2 }];
  const window = { SCENES, AUDIENCE_SPOTTING: require('../../skills/storyboard/references/audience-spotting.js'),
    STRUCTURE: { scenes: [{ no: 1 }, { no: 2, audienceSound: { decision: 'use', reason: '<hold her gaze>' } },
      { no: 3, audienceSound: { decision: 'none', reason: 'Keep her breath.' } }, { no: 4 }] } };
  const page = (i, labels) => runInNewContext(source + '\naudienceCard(' + (i + 1) + ',audiencePlan.scenes[' + i + '])', {
    SCENES, window, location: { href: 'file:///library/index.html?lang=en#scene-1' },
    sceneNoteHead: (kind, title, status) => title + ' / ' + status, T: { audienceSound: labels, shotCap: n => 'Shot ' + n }, esc, copy: esc,
  });
  assert.match(page(3, words[0]), /decision not recorded/);
  window.STORY = { audienceSoundVersion: 1 };
  assert.match(page(3, words[1]), /관객용 심리음 \/ 미정/);
  assert.match(page(1, words[0]), /use cue.*&lt;hold her gaze&gt;.*<a href="file:\/\/\/library\/index.html\?lang=en#shot-1">Shot 1 · doubt · timing unverified<\/a>/);
  assert.match(page(2, words[0]), /no cue.*Keep her breath/);
});

test('scene audition carries a bounded cue into the next scene and exports playable audio only for placed files', () => {
  const { previews } = require('../../skills/storyboard/references/audience-preview.js');
  const folder = mkdtempSync(join(tmpdir(), 'storyboard-preview-'));
  try {
    const file = join(folder, 'held.wav');
    execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','sine=frequency=220:sample_rate=48000:duration=1',file]);
    const effect = { id:'hesitation', sfx:'held', audience:{intent:'wait'}, atSeconds:.25,
      sourceStartSeconds:.1, end:{shotId:'s0002', atSeconds:.25}, fadeInSeconds:.05, fadeOutSeconds:.05 };
    const board = { SCENES:[
      { id:'s0001', scene:1, duration:.5, sound:{effects:[effect]} },
      { id:'s0002', scene:2, duration:.5 },
      { id:'s0003', scene:3, duration:.5, sound:{effects:[{id:'pending', audience:{intent:'pause'}}]} },
    ] };
    const rows = [{ id:effect.id, shotId:'s0001', status:'placed', source:{available:true,path:file,sha256:'fixture'} },
      { id:'pending', shotId:'s0003', status:'planned', source:{available:false} }];
    assert.equal(previews(board,folder,rows,true).changed.length,2);
    assert.equal(existsSync(join(folder,'audience-previews')), false);
    const { scenes } = previews(board,folder,rows,false);
    assert.deepEqual(Object.values(scenes).map(scene => scene.entries.map(e => [e.start,e.end])),[[[.25,.5]],[[0,.25]],[[undefined,undefined]]]);
    assert.equal(scenes[3].file,undefined);
    const broken = join(folder,'unfinished.wav');writeFileSync(broken,'');
    const pending = previews(board, folder, [{...rows[1], source:{available:true,path:broken}}], false);
    assert.equal(pending.scenes[3].entries[0].sourceHref,null);
    for (const [no, activeHalf] of [[1,1],[2,0]]) {
      const raw = execFileSync('ffmpeg',['-v','error','-i',join(folder,scenes[no].file),'-f','s16le','-']);
      assert.equal(raw.length,48000);
      assert.ok(raw.subarray(activeHalf*24000,activeHalf*24000+24000).some(Boolean));
      assert.ok(raw.subarray((1-activeHalf)*24000,(1-activeHalf)*24000+24000).every(v=>v===0));
    }
    assert.deepEqual(previews(board,folder,rows,true).changed,[]);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});

test('the scene player shows authored listening notes even before there is a playable cue', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const player = html.slice(html.indexOf('  function audiencePlayer('), html.indexOf('  /* Music lane'));
  const labels = [...html.matchAll(/^      audienceSound: (\{[^]*?\}),$/gm)].map(m => runInNewContext('(' + m[1] + ')'));
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const SCENES = [{ id: 's0001', scene: 1, sound: { audioSource: 'video', effects: [{ id: 'table', delivery: 'native' }] } }];
  const preview = { file: 'audience-previews/scene.wav', entries: [{ shotId: 's0001', id: 'smile', start: .3, end: 1 }] };
  const render = (row, p, lang = 0, previewCurrent = true, copy = esc) => runInNewContext(player + '\naudiencePlayer(1, row)', {
    row, SCENES, window: { AUDIENCE_PREVIEWS: { 1: p } }, previewCurrent, esc, copy, safeSrc: v => v || '',
    T: { audienceSound: labels[lang], sceneNamed: n => 'Scene ' + n, shotCap: n => 'Shot ' + n },
  });
  const row = { decision: 'use', perspective: 'Jin-su', shift: '  <his smile>  ', exit: 'Before the call' };
  for (const [lang, words] of labels.entries()) {
    const pending = render(row, undefined, lang);
    assert.ok(pending.includes('aria-label="' + words.preview + ' · Scene 1"><h4>' + words.preview + '</h4>'));
    for (const [key, text] of [['perspective', 'Jin-su'], ['shift', '&lt;his smile&gt;'], ['exit', 'Before the call']])
      assert.ok(pending.includes('<dt>' + words[key] + '</dt><dd>' + text + '</dd>'));
    assert.doesNotMatch(pending, /<audio|<button|data-cue-|table|<his smile>/);
  }
  const content = require('../../skills/storyboard/references/review-localization.js').reader({
    version: 1, sourceLanguage: 'en', languages: ['en', 'ko'],
    entries: [{ source: '<his smile>', translations: { ko: '<미소를 짓는다>' } }],
  }, 'ko');
  assert.match(render(row, undefined, 0, true, value => esc(content.text(value))), /<dd>&lt;미소를 짓는다&gt;<\/dd>/);
  const stale = render({ decision: 'use', shift: 'current direction', exit: ' ' }, preview, 0, false);
  assert.match(stale, /<dd>current direction<\/dd>/);
  assert.doesNotMatch(stale, /<audio|<button|Cue ending/);
  assert.equal(render({ decision: 'none', shift: 'old direction' }), '');
  assert.equal(render({ decision: 'use', shift: ' ' }), '');
  const legacy = render(undefined, preview);
  assert.match(legacy, /src="audience-previews\/scene\.wav"/);
  assert.match(legacy, /data-cue-start="0.3"/);
  assert.doesNotMatch(legacy, /<dl|table/);
});

test('the cliché strip and scene lanes show what is in the story, the user\'s pick and a recommendation', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  var CLICHES = window.CLICHES');
  const source = template.slice(start, template.indexOf('  // Character count', start));
  // The page's own strings, English first and Korean second in the template.
  const strings = [...template.matchAll(/^      cliche: \{[^]*?^      \},$/gm)].map(m => runInNewContext('({' + m[0].slice(0, -1) + '})').cliche);
  assert.equal(strings.length, 2);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const page = (CLICHES, expression, T = strings[0], STRUCTURE) => runInNewContext(source + '\n' + expression, {
    window: { CLICHES, STRUCTURE }, T: { cliche: T }, esc, copy: esc, CONTENT: { text: s => s }, castName: id => id === 'jun' ? 'Jun' : id });
  const record = { version: 1, uses: [
    { id: 45, name: 'Cash envelope', layer: 'scene', need: 'obstacle', scenes: [3], shift: 'the mother is handed it', basis: 'default' },
    { name: '<img src=x onerror=alert(1)>', need: 'status', character: 'jun', basis: 'user' },
    { id: 9, name: 'Contract romance', need: 'bind', scenes: [3, 4], offered: true, caution: 'coercion', quote: true },
    null, 'x', { shift: 'no id and no name' }] };
  const lane = page(record, 'clicheLane(3)');
  assert.match(lane, /<b>#45 Cash envelope<\/b> <small>obstacle · by default<\/small> <span class="cliche-shift">changed — the mother is handed it<\/span>/);
  assert.match(lane, /class="cliche-chip offered caution"><b>#9 Contract romance<\/b> <small>kept together · recommended · not applied · caution · a quoted line<\/small>/);
  assert.equal(page(record, 'clicheLane(2)'), '');
  const strip = page(record, 'clicheStrip()');
  assert.match(strip, /Clichés <small>2 in the story · 1 recommended, waiting for your pick<\/small>/);
  assert.match(strip, /<b>&lt;img src=x onerror=alert\(1\)&gt;<\/b> <small>status · your pick<\/small><\/span><span>Jun<\/span>/);
  assert.match(strip, /<span>S#3, S#4<\/span>/);
  // A scene the board no longer has is marked, and a use with no recorded basis is not given one.
  const edited = page({ uses: [{ id: 5, name: 'Hand edit', scenes: [9, 3, 3, null, 'x', 1e21] }] }, 'clicheStrip()', strings[0], { scenes: [{ no: 3 }] });
  assert.match(edited, /<small>basis not recorded<\/small>/);
  assert.match(edited, /<span>S#3, S#9 <em class="cliche-missing">not on the board<\/em><\/span>/);
  assert.doesNotMatch(strip, /<img/);
  assert.equal((strip.match(/<li>/g) || []).length, 3, 'entries the page cannot read are skipped');
  // An open record, a declined one, and a board with no record at all.
  assert.match(page({ version: 1, uses: [] }, 'clicheStrip()'), /undecided — nothing is recorded yet/);
  assert.match(page({ version: 1, none: 'one quiet exchange', uses: [] }, 'clicheStatus()'), /^none used — one quiet exchange$/);
  assert.equal(page(undefined, 'clicheStrip()'), '');
  assert.equal(page('yes', 'clicheStrip()'), '');
  assert.match(page(record, 'clicheLane(4)', strings[1]), /한곳에 묶기 · 추천 · 적용 전 · 주의 · 실제 대사/);
  assert.match(page({ uses: [] }, 'clicheStatus()', strings[1]), /^미정/);
});

test('HTML creation and refresh keep one design while preserving episode metadata', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-board-html-'));
  try {
    // No scenes, credentials, or network are required to create the review shell.
    assert.equal(storyboardHtml(dir).length, 35 + FONT_ASSETS.length);
    assert.ok(existsSync(join(dir, 'shot-moments.js')));
    assert.ok(existsSync(join(dir, 'episode-review-tabs.js')));
    assert.ok(existsSync(join(dir, 'scene-takes-data.js')));
    assert.ok(existsSync(join(dir, 'story-performance.js')));
    const reviewWindow = {};
    runInNewContext(readFileSync(join(dir,'scene-acting.js'),'utf8'), {window:reviewWindow});
    assert.equal(typeof reviewWindow.SCENE_ACTING.planScenePerformance, 'function');
    assert.ok(existsSync(join(dir, 'scene-parts.js')));
    assert.ok(existsSync(join(dir,'audience-review-data.js')));
    assert.ok(existsSync(join(dir, 'ttalkkak-story.svg')));
    const file = join(dir, 'storyboard.html');
    const original = readFileSync(file, 'utf8');
    const title = '<title>Episode $& — 로컬 검토</title>';
    const metadata = '/* ✎ SB_DOC BEGIN */\nwindow.SB_DOC = { core: "$& keeps its text" };\n/* ✎ SB_DOC END */';
    const edited = original.replace(/^<title>[^]*?<\/title>/m, () => title)
      .replace(/\/\* ✎ SB_DOC BEGIN[^]*?\/\* ✎ SB_DOC END \*\//, () => metadata);
    writeFileSync(file, edited);
    assert.deepEqual(storyboardHtml(dir, true), []);
    writeFileSync(file, edited.replace('--bg: var(--ds-canvas)', '--bg: #000000'));
    writeFileSync(join(dir, 'render-routing.js'), 'stale runtime');
    assert.deepEqual(storyboardHtml(dir, true), ['storyboard.html', 'render-routing.js']);
    storyboardHtml(dir);
    assert.equal(readFileSync(file, 'utf8'), edited);
    assert.deepEqual(storyboardHtml(dir, true), []);
    writeFileSync(file, edited.replace('width=device-width', 'width=1920'));
    assert.deepEqual(storyboardHtml(dir, true), ['storyboard.html']);
    storyboardHtml(dir);
    assert.equal(readFileSync(file, 'utf8'), edited);
    assert.ok(readFileSync(file, 'utf8').includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
    assert.ok(!existsSync(join(dir, 'scenes.js')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('check is read-only and malformed existing metadata is preserved for repair', () => {
  const root = mkdtempSync(join(tmpdir(), 'sf-board-html-check-'));
  try {
    const dir = join(root, 'storyboard');
    assert.equal(storyboardHtml(dir, true).length, 35 + FONT_ASSETS.length);
    assert.equal(existsSync(dir), false);
    storyboardHtml(dir);
    const file = join(dir, 'storyboard.html');
    const broken = '<title>Keep this</title>\ncustom metadata without markers';
    writeFileSync(file, broken);
    assert.throws(() => storyboardHtml(dir), /SB_DOC/);
    assert.equal(readFileSync(file, 'utf8'), broken);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// Board values come from model output and web research; the review page opens in the owner's browser.
test('review HTML never turns javascript: or data: board values into links', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const safeSrc = runInNewContext('(' + template.match(/function safeSrc\(src\) \{[^\n]*\}/)[0] + ')');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:x', 'data:text/html,x', '//evil.example/a.png', 'a\u0000.png'])
    assert.equal(safeSrc(bad), '', bad);
  assert.equal(safeSrc('../media/room.png'), '../media/room.png');
  const start = template.indexOf('  function locationSheetsHtml(');
  const sheets = template.slice(start, template.indexOf('  h += locationSheetsHtml', start));
  const context = { window: {}, LANG: 'ko', esc: v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
    doc: { locations: [{ id: 'room', name: 'room', imageUrl: 'javascript:alert(1)', sheetPath: 'data:text/html,unsafe' }] }, shots: [] };
  const render = () => runInNewContext(sheets + '\nlocationSheetsHtml(doc, shots)', context);
  assert.doesNotMatch(render(), /(?:src|href)="(?:javascript|data):/);
  context.doc.locations[0].imageUrl = '../media/room.png';
  assert.match(render(), /src="\.\.\/media\/room\.png"/);
  context.doc.locations[0].panels = { front: '../media/front.png', back: '../media/back.png' };
  assert.match(render(), /src="\.\.\/media\/front\.png"/);
  assert.match(render(), /src="\.\.\/media\/back\.png"/);
  assert.doesNotMatch(render(), /src="\.\.\/media\/room\.png"/);
  context.doc.locations[0].panels.back = 'javascript:alert(1)';
  assert.doesNotMatch(render(), /(?:src|href)="javascript:/);

});

test('exported review inserts outlined scenes in declared order before any shot exists', t => {
  const dir = mkdtempSync(join(tmpdir(), 'outline-review-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  storyboardHtml(dir);
  const html = readFileSync(join(dir, 'storyboard.html'), 'utf8');
  const section = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
  const source = section('  var shotGroups = [];', '  var compositionPlanFindings') +
    section('  var ST = window.STRUCTURE || {};', '  var audienceRows =') +
    'JSON.stringify(shotGroups.map(g => [g.scene, g.items.length]))';
  const STRUCTURE = {scenes:[{no:1},{no:2},{no:3}], sequences:[{id:'q1',scenes:[2,1]},{id:'q2',scenes:[3]}]};
  for (const [SCENES, counts] of [[[],[0,0,0]], [[{scene:1},{scene:1}],[0,2,0]]]) {
    const directionOrder = require('../../skills/storyboard/references/shot-direction.js').playbackEntries(SCENES);
    const output = runInNewContext(source, {window:{STRUCTURE}, SCENES, directionOrder, grammarOf:s=>s, hasSceneField:true});
    assert.deepEqual(JSON.parse(output), [2,1,3].map((n,i)=>[n,counts[i]]));
  }
  assert.doesNotMatch(html, /Storyboard draft/);
  const SCENES=[{scene:1}, {scene:2}, {type:'broll',after:0}, {type:'broll',after:0}];
  const directionOrder = require('../../skills/storyboard/references/shot-direction.js').playbackEntries(SCENES);
  const groups = runInNewContext(section('  var shotGroups = [];','  var compositionPlanFindings') +
    '\nJSON.stringify(shotGroups.map(g => [g.scene, g.items.map(item => item.i + 1)]))',
    {SCENES, directionOrder, grammarOf:s=>({...s}), hasSceneField:true});
  assert.deepEqual(JSON.parse(groups), [[1,[1,3,4]], [2,[2]]]);
});

test('playback numbering keeps production keys, the shot ranges and the shared outro separate', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const section = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
  const source = section('  function sharedOutroClip', '  // The Blender previz') +
    section('  var playbackNumbering =', '  var compositionPlanFindings') +
    section('  function reviewLabel(', '  function sceneCameraPanel') +
    section('  function numberReviewScenes', '  var beatReader') +
    section('  var reviewNumbers =', '  h += clicheStrip(') +
    'JSON.stringify([shotGroups.map(g => [g.scene, reviewLabel(g), reviewShotRange(g.items)]),' +
    'reviewNumbers.get(14), reviewLabel({...shotGroups[0],letter:"B",label:"14B"}),outroEntry?.s.id])';
  const SCENES = [{scene:14,id:'s0155'}, {scene:14,id:'s0152'}, {scene:1,id:'s0001'},
    {id:'end',type:'outro',visual:{video:{clip:'channel.mp4'}}}];
  const render = reviewNumbering => JSON.parse(runInNewContext(source, {
    DOC:{reviewNumbering}, hasSceneField:true, SCENES, grammarOf:(s,i)=>({scene:s.scene ?? i+1}),
    directionOrder:require('../../skills/storyboard/references/shot-direction.js').playbackEntries(SCENES),
    T:{shotCap:n=>'Shot '+n}, safeSrc:String,
  }));
  assert.deepEqual(render('playback'), [[[14,'1','Shot 01–02'],[1,'2','Shot 03']],1,'1B','end']);
  assert.deepEqual(render(undefined), [[[14,14,'Shot 01–02'],[1,1,'Shot 03'],[4,4,'Shot 04']],null,'14B',null]);
});

test('the offline spatial checks use participant arrangement, viewpoint and cut role on photographic shots', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const source = html.slice(html.indexOf('  /* Frame space —'),html.indexOf('  /* Cast — an id'));
  const dirs=require('../../skills/storyboard/references/scene-direction.js');
  const contract=require('../../skills/storyboard/references/structure-contract.js');
  const findings=(shot, camera, person=false) => {
    const output=[];
    runInNewContext(source,{window:{SCENE_DIRECTION:dirs,STRUCTURE_CONTRACT:contract},SCENES:[{shot,visual:{camera}}],
      genStill:()=>true,recOf:()=>false,charsOf:()=>[],bannedSpaceHits:()=>[],spaceTextOf:()=>'',personOnScreen:()=>person,
      T:{shotCap:()=>''},flag:(_level,_at,what)=>output.push(what)});
    return output.join(' ');
  };
  assert.match(findings({size:'ms',arrangement:'two'}), /no shot.space.line/);
  assert.match(findings({size:'ms'},{view:{mode:'ots'}}), /no shot.space.line/);
  assert.doesNotMatch(findings({size:'cu',cutRole:'insert'}), /no shot.space.layout/);
  assert.doesNotMatch(findings({size:'ms'},{view:{mode:'pov'}},true), /no shot.space.facing/);
  assert.equal(findings({render:{mode:'data_graph'},size:'ms',arrangement:'two'}), '');
});

test('review export shows the synopsis before detailed events even before the board exists', t => {
  const root = mkdtempSync(join(tmpdir(), 'episode-text-review-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const channel = join(root,'channel');
  const dir = join(channel,'episodes','key','storyboard');
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(channel,'profile.md'),'---\nname: Keys\n---\n');
  const synopsis = 'A stranger returns a <key>.';
  writeFileSync(join(dir,'synopsis.md'), synopsis);
  const read = () => {
    storyboardHtml(dir);
    const win = {};
    runInNewContext(readFileSync(join(dir,'review-files.js'),'utf8'), {window:win});
    return win.EPISODE_AUTHORING;
  };
  assert.equal(read().nextTask,'story_stages');
  const stages = {lack:'An old lock.',goal:'Get home.',obstacle:'A key is bent.',choice:'Break the lock and pay for it.',change:'The door opens.'};
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(stages));
  assert.deepEqual({...read().storyStages},stages);
  assert.equal(read().nextTask,'detailed_story');
  const beats = [{item:'Door',events:[{key:'key',kind:'action',text:'The key bends.'}]}];
  writeFileSync(join(dir,'scenario.md'), '```scenario-json\n'+JSON.stringify({beats})+'\n```');
  const data = read();
  assert.equal(data.synopsis,synopsis);
  assert.match(data.scenario,/The key bends/);
  assert.doesNotMatch(data.scenario,/scenario-json/);
  assert.ok(data.storyRevision);
  assert.equal(data.boardRevision,null);
  const {exportChannel} = require('../../skills/channel/references/review-library.js');
  exportChannel(channel,{onlyBoard:'key'});
  assert.match(readFileSync(join(channel,'storyboards/key/index.html'),'utf8'), /<base href="\.\.\/\.\.\/episodes\/key\/storyboard\/">/);
  assert.deepEqual(exportChannel(channel,{onlyBoard:'key',check:true}).changed,[]);
  const work=join(dir,'../.work'),file=join(work,'pacing-timing.json');
  assert.equal(data.editPacing,undefined);
  mkdirSync(work,{recursive:true});
  writeFileSync(file,'{}');
  const plan={beats,pacing:{profile:'fast_serial_drama',estimates:{key:3},turns:[{at:'key',
    level:'cycle',change:'The key bends.',question:'Can he get in?',answer:'He is locked out.',stakes:'A cold night.'}]}};
  writeFileSync(join(dir,'scenario.md'), '\x60\x60\x60scenario-json\n'+JSON.stringify(plan)+'\n\x60\x60\x60');
  const stale=read();
  assert.equal(stale.editOutdated,true);
  writeFileSync(file,JSON.stringify({scenarioSha256:stale.pacing.scenarioSha256,source:'door-edit',durationSeconds:4,
    ends:{key:4},views:[{view:'lock',end:4}]}));
  const clip=read();
  assert.equal(clip.editPacing.clock,'measured');
  assert.equal(clip.pacing.clock,'rehearsal');
});

test('prompt cards follow shot calls in playback order without inheriting a scene or sibling prompt', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url),'utf8');
  const source = template.slice(template.indexOf('  function sceneNoteHead'),template.indexOf('  function sceneSettingsHtml'));
  const items = ['s0155','s0152'].map((id,i) => ({i,s:{id,scene:14,videoDirection:{prompt:'Draft ' + id}}}));
  const grp = {scene:14,items};
  const sc = {no:14,videoDirection:{prompt:'Shared draft'}};
  const candidates = [
    {shotIds:['s0152'],prompt:'Current take',requestId:'current',stale:false},
    {shotIds:['s0155'],prompt:'Old take',requestId:'old',stale:true},
    {shotIds:['s0155','s0152'],prompt:'Scene plan',requestId:'scene',stale:false},
  ].map(c => ({...c,sceneNo:14}));
  const window = {SHOT_VIDEO:require('../../skills/storyboard/references/shot-video.js'),
    SCENE_PARTS:require('../../skills/storyboard/references/scene-parts.js'), VIDEO_PRODUCTION_REVIEW:review,
    VIDEO_PRODUCTION:{candidates,sceneApprovals:{'14-s0152':{requestId:'current',at:'2026-12-12'}}}};
  const render = shotVideo => runInNewContext(source + '\npromptCardsFor(sc,grp)', {
    window,grp,sc,LANG:'en',hasSceneField:true,SHOT_VIDEO_BOARD:shotVideo,esc:String,DOC:{},SCENES:items.map(i=>i.s),durTxt:String,
  });
  const [first,second] = render(true);
  assert.equal(first.target,'shot-1');
  assert.match(first.video,/Shot video prompt.*Draft s0155/s);
  assert.doesNotMatch(first.video,/Old take|Shared draft|Scene plan|s0152/);
  assert.match(first.history,/Old take/);
  assert.doesNotMatch(first.history,/Current take|Scene plan/);
  assert.equal(second.target,'shot-2');
  assert.match(second.video,/Current take.*Approval record.*Draft s0152/s);
  assert.doesNotMatch(second.video + second.history,/s0155|Old take|Scene plan/);
  assert.equal(second.includeLegacy,false);
  window.VIDEO_PRODUCTION.cameraGroups=[{sceneNo:14,shotIds:items.map(i=>i.s.id),part:'group',cue:'A hand rises.',frames:158}];
  const paired=render(true);
  assert.match(paired[0].video,/Scene plan/);
  assert.match(paired[1].video,/Shots 1–2.*1 video call.*6.58.*Second view.*A hand rises/);
  assert.equal(paired[1].history,'');
  delete window.VIDEO_PRODUCTION.cameraGroups;
  const shared = render(false);
  assert.equal(shared.length,1);
  assert.equal(shared[0].target,'scene-14');
  assert.match(shared[0].video,/Scene plan.*Shared draft/s);
  assert.doesNotMatch(shared[0].video,/Draft s015/);
  Object.assign(grp,{letter:'B',ids:['s0152'],key:'14-B',label:'14B',scope:{videoDirection:{prompt:'Part draft'}},items:items.slice(1)});
  const [part] = render(false);
  assert.equal(part.target,'part-14B');
  assert.match(part.video,/Current take.*Part draft/s);
  assert.doesNotMatch(part.history,/Scene plan|Old take/);
});

test('prompt review keeps authored image roles separate from generated prompts and the scene video', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/episode-review-tabs.js', import.meta.url),'utf8');
  const items = runInNewContext(html + '\nshotPromptItems');
  const visual = {imagePromptDrafts:{start:'Draft open',end:'Draft close',scene_start:'Draft scene open',
    scene_end:'Draft scene close',shot_reference:'Draft reference'},bgPrompt:'Rendered open',endPrompt:'Rendered close',
    guideFrames:[{id:'start'},{id:'landing',prompt:'Last pose'}],video:{prompt:'Standalone video'}};
  const word = (_, en) => en;
  assert.deepEqual(Array.from(items(visual, false, word), pair => Array.from(pair)), [
    ['Shot opening image draft','Draft open'], ['Shot closing image draft','Draft close'],
    ['Scene opening image draft','Draft scene open'], ['Scene closing image draft','Draft scene close'],
    ['Shot reference image draft','Draft reference'], ['Generated opening image prompt','Rendered open'],
    ['Generated closing image prompt','Rendered close'],['Guide image · landing','Last pose'],
  ]);
  assert.equal(items(visual, true, word).at(-1)[1], 'Standalone video');
  assert.equal(items({imagePromptDrafts:{end:'  ',scene_start:'Before rendering'}},false,word).length, 1);
});

test('a fragment opens its owning review tab and the collapsed scene before moving focus', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/episode-review-tabs.js', import.meta.url),'utf8');
  const start = html.indexOf('  function followLocation()');
  const source = html.slice(start,html.indexOf('  const action =',start));
  const band = {tagName:'DETAILS',open:false};
  const target = {parentElement:band,hasAttribute:()=>false,scrollIntoView(){ assert.ok(band.open); },focus(){ this.focused=true; }};
  const prompt = {hasAttribute:()=>false,scrollIntoView(){},focus(){ this.focused=true; }};
  let shown;
  const scrolls = [];
  const location = {hash:'#shot-2'};
  const follow = runInNewContext(source + '\nfollowLocation', {keys:['story','storyboard','prompt','glossary'],
    window:{scrollTo:(x,y)=>scrolls.push([x,y])},
    panels:[null,target,prompt,null].map(child => ({contains:node=>node===child})),lastViewed:0,show:stage=>shown=stage,location,
    document:{getElementById:id=>id==='shot-2' && target,querySelector:selector=>selector==='[data-prompt-scene="14"]' && prompt}});
  follow();
  assert.equal(shown,1);
  assert.equal(target.focused,true);
  location.hash = '#prompt-scene-14';
  follow();
  assert.equal(shown,2);
  assert.equal(prompt.focused,true);
  for (const [fragment, expected] of [['storyboard',1],['board',1],['prompt',2],['prompts',2],['glossary',3],['settings',3]]) {
    location.hash = '#stage-' + fragment; follow(); assert.equal(shown,expected);
  }
  assert.deepEqual(scrolls,Array(6).fill([0,0]));
  location.hash = '#missing'; follow(); assert.equal(shown,0);
  location.hash = '#%'; follow(); assert.equal(shown,0);
});

test('returning from prompts keeps a scene heading clear of the sticky navigator', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html',import.meta.url),'utf8');
  const start = html.indexOf('    function measureNav()');
  const source = html.slice(start,html.indexOf("    document.getElementById('app').prepend(nav)",start));
  const nav = {offsetHeight:142}, offsets = new Map();
  const measure = runInNewContext(source + '\nmeasureNav', {nav,scheduleCurrent(){},
    document:{documentElement:{style:{setProperty:(name, value)=>offsets.set(name, value)}}}});
  measure();
  nav.offsetHeight = 0;
  measure();
  assert.equal(offsets.get('--shot-nav-offset'),'166px');
  nav.offsetHeight = 148;
  measure();
  assert.equal(offsets.get('--shot-nav-offset'),'172px');
});

test('storyboard-html-template STRINGS.en and STRINGS.ko maintain recursive key parity', () => {
  const html = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = html.indexOf('  var STRINGS = {');
  const end = html.indexOf('  function pickLang()', start);
  assert.ok(start > 0 && end > start, 'STRINGS dictionary block not found');
  const strings = runInNewContext(html.slice(start, end) + '\nSTRINGS', {});
  const keyPaths = (obj, prefix = '') => {
    const out = [];
    for (const key of Object.keys(obj).sort()) {
      const p = prefix ? `${prefix}.${key}` : key;
      const val = obj[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) out.push(...keyPaths(val, p));
      else out.push(p);
    }
    return out;
  };
  assert.deepEqual(keyPaths(strings.ko), keyPaths(strings.en));
});

test('review groups shots by production scene inside editorial ranges, including a continued scene',()=>{
  const script = readFileSync(new URL('../../skills/storyboard/references/episode-review-tabs.js',import.meta.url),'utf8');
  const {reviewSequences,sceneRuns}=runInNewContext(script+'\n({reviewSequences,sceneRuns})');
  const shots=[1,1,2,3].map((scene,i)=>({scene,id:'s'+i}));
  const plan=[{id:'a',scenes:[1,2]},{id:'b',scenes:[3]}];
  const groups=()=>Array.from(reviewSequences(plan,shots),g=>Array.from(g.shotIds));
  assert.deepEqual(groups(),[['s0','s1','s2'],['s3']]);
  plan[1].fromShot='s1';
  assert.deepEqual(groups(),[['s0'],['s1','s2','s3']]);
  assert.deepEqual(Array.from(sceneRuns(shots),r=>r.items.length),[2,1,1]);
  plan[1].fromShot='s3';
  assert.equal(reviewSequences([{id:'a',scenes:['1']},plan[1]],shots),undefined);
  assert.equal(reviewSequences([{id:'a',scenes:['1','2']},plan[1]],shots).length,2);
  plan[1].fromShot='stale';
  assert.equal(reviewSequences(plan,shots),undefined);
});
