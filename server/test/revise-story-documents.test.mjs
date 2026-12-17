import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import {storyStages} from './workflow-fixture.mjs';

const require = createRequire(import.meta.url);
const cli = require.resolve('../../skills/storyboard/references/revise-story-documents.js');
const { prepare } = require(cli);
const { version } = require('../../.claude-plugin/plugin.json');
const sha = content => createHash('sha256').update(content).digest('hex');
const run = promisify(execFile);
const wrappedCover = '![Library cover][cover]\n\n[cover]: cover.jpg "Library return slot\n  photographed from the counter"';

function board(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'story-docs-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, 'storyboard');
  mkdirSync(directory);
  const scenes = 'window.SCENES = [];\n';
  writeFileSync(path.join(directory, 'scenes.js'), scenes);
  writeFileSync(path.join(directory, 'index.html'), '<title>Preview</title>');
  writeFileSync(path.join(directory, 'cast.json'), JSON.stringify({ characters: [{ id: 'clerk', source: 'identity.md' }] }));
  writeFileSync(path.join(directory, 'identity.md'), 'The night clerk.');
  writeFileSync(path.join(root, 'research.md'), '## Verified\n| # | Claim | Source |\n|---|---|---|\n| 7 | The lock was changed. | Work order |\n');
  const plan = JSON.stringify(storyStages);
  writeFileSync(path.join(directory,'story-stages.json'),plan);
  return { directory, scenes, request: documents => ({ expectedStoryboardSha256: sha(scenes), expectedStoryStagesSha256:sha(plan), documents }) };
}

test('a cycle owns each shot once across production boundaries and can reuse evidence', t => {
  const {directory} = board(t);
  const shots = ['a','b','c'].map((id,i) => ({id,scene:i ? 3 : 8,shot:{info:id,feel:'wait'}}));
  const source = 'window.SCENES = ' + JSON.stringify([...shots,{id:'signoff',type:'outro'}]) + ';';
  writeFileSync(path.join(directory,'scenes.js'),source);
  const cycle = (id,shotIds) => ({id,shotIds,title:'The trip',actor:'Driver',
    ...Object.fromEntries(['goal','attempt','discovery','judgment','choice','consequence'].map(key =>
      [key,{text:key,shots:[shotIds[0]]}]))});
  const plan = {version:1,cycles:[cycle('first',['a','b']),cycle('second',['c'])]};
  const submit = () => prepare(directory,{expectedStoryboardSha256:sha(source),
    documents:[{name:'story-cycles.json',expectedSha256:null,content:JSON.stringify(plan)}]});
  assert.equal(submit().rows.length,1);
  plan.cycles[0].choice.shots = ['c'];
  assert.throws(submit,/cycle_evidence/);
  plan.cycles[0].choice.shots = ['a','b'];
  plan.cycles[1].shotIds.unshift('b');
  assert.throws(submit,/cycle_order/);
  plan.cycles.pop();
  assert.throws(submit,/cycle_unassigned/);
});

function scenario(character = 'clerk', claim = 7) {
  const data = {
    kind: 'fiction', expression: 'visual', engine: 'curiosity', primaryHookType: 'in_medias_res', reveal: 'none',
    premise: 'A key fails.', message: 'A familiar key can mislead.', viewerExperience: 'Recognize the new lock.',
    endingReason: 'The clerk finds the work order.', difference: 'The lock provides the answer.',
    cast: [{ id: character, role: 'Keeper', want: 'Enter', voice: 'Quiet', reason: 'Owns the key' }], setups: [],
    beats: [{ item: 'Lock', expectation: 'The key fits', change: 'It stops', necessity: 'Prompts a search',
      events: [{ kind: 'action', character, text: 'The clerk traces the new lock.', basis: 'fact', claims: [claim] }] }],
  };
  return '---\nversion: scenario-v2\nchannel: test\ntopic: key\ndirection: D1\n---\n```scenario-json\n' + JSON.stringify(data) + '\n```\n';
}

test('the installed command previews, writes and resumes a partially applied document request', t => {
  const { directory, scenes, request } = board(t);
  const original = 'Original scene plan\n';
  writeFileSync(path.join(directory, 'storyboard.md'), original);
  const documents = [
    { name: 'scenario.md', content: scenario(), expectedSha256: null },
    { name: 'storyboard.md', content: 'Revised scene plan\n', expectedSha256: sha(original) },
    { name: 'script.md', content: 'The key sticks.\n', expectedSha256: null },
    { name: 'review-localization.json', content: JSON.stringify({ version: 1, sourceLanguage: 'en', languages: ['en', 'ko'],
      entries: [{ source: 'The key sticks.', translations: { ko: '열쇠가 걸린다.' } }] }), expectedSha256: null },
  ];
  const json = JSON.stringify(request(documents));
  const invoke = (input, ...flags) => {
    const result = spawnSync(process.execPath, [cli, directory, input, ...flags], { input: json, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const filesBefore = readdirSync(directory).sort();
  const preview = invoke('-', '--dry-run');
  assert.equal(preview.pluginVersion, version);
  assert.equal(preview.boardSha256, sha(scenes));
  assert.equal(preview.dryRun, true);
  assert.deepEqual(preview.files, documents.map(doc => ({ path: path.join(directory, doc.name),
    beforeSha256: doc.expectedSha256, afterSha256: sha(doc.content), status: 'wouldWrite' })));
  assert.deepEqual(readdirSync(directory).sort(), filesBefore);
  assert.equal(readFileSync(path.join(directory, 'storyboard.md'), 'utf8'), original);

  writeFileSync(path.join(directory, 'scenario.md'), documents[0].content);
  const file = path.join(path.dirname(directory), 'request.json');
  writeFileSync(file, json);
  const saved = invoke(file);
  assert.equal(saved.dryRun, false);
  assert.deepEqual(saved.files.map(row => row.status), ['current', 'written', 'written', 'written']);
  for (const doc of documents) assert.equal(readFileSync(path.join(directory, doc.name), 'utf8'), doc.content);
  assert.ok(invoke('-').files.every(row => row.status === 'current' && row.beforeSha256 === row.afterSha256));
  assert.equal(readFileSync(path.join(directory, 'scenes.js'), 'utf8'), scenes);
  assert.equal(readFileSync(path.join(directory, 'index.html'), 'utf8'), '<title>Preview</title>');
});

test('preflight rejects stale heads, out-of-scope names, symlinks and invalid episode inputs', t => {
  const { directory, request } = board(t);
  const draft = { name: 'storyboard.md', expectedSha256: null, content: 'First revision.' };
  const attempts = [
    { ...request([draft]), expectedStoryboardSha256: '0'.repeat(64) },
    request([draft, { name: 'script.md', content: 'Stale', expectedSha256: '0'.repeat(64) }]),
    request([draft, draft]),
    ...['../file', 'scenes.js', 'index.html'].map(name => request([{ ...draft, name }])),
    request([draft, { name: 'scenario.md', content: scenario('outsider'), expectedSha256: null }]),
    request([draft, { name: 'scenario.md', content: scenario('clerk', 8), expectedSha256: null }]),
    request([draft, { name: 'review-localization.json', content: '{}', expectedSha256: null }]),
  ];
  for (const attempt of attempts) assert.throws(() => prepare(directory, attempt));
  symlinkSync(path.join(directory, 'index.html'), path.join(directory, 'script.md'));
  assert.throws(() => prepare(directory, request([draft, { ...draft, name: 'script.md' }])));
  assert.ok(!readdirSync(directory).includes('storyboard.md'));
});

test('concurrent commands with the same expected hashes commit one complete revision', async t => {
  const { directory, request } = board(t);
  const names = ['storyboard.md', 'script.md'];
  const writers = ['First', 'Second'].map(content => {
    const input = path.join(path.dirname(directory), content + '.json');
    writeFileSync(input, JSON.stringify(request(names.map(name => ({ name, content, expectedSha256: null })))));
    return run(process.execPath, [cli, directory, input], { encoding: 'utf8' });
  });
  const finished = await Promise.allSettled(writers);
  assert.equal(finished.filter(result => result.status === 'fulfilled').length, 1);
  const conflict = finished.find(result => result.status === 'rejected');
  assert.match(JSON.parse(conflict.reason.stderr).error, /head_moved/);
  const contents = names.map(name => readFileSync(path.join(directory, name), 'utf8'));
  assert.equal(contents[0], contents[1]);
  assert.ok(['First', 'Second'].includes(contents[0]));
});

test('a synopsis can be written before scenes.js and the scenario follows the synopsis', t => {
  const {directory} = board(t);
  rmSync(path.join(directory,'scenes.js'));
  const doc = {name:'scenario.md', expectedSha256:null, content:scenario()};
  const request = {expectedStoryboardSha256:null, expectedStoryStagesSha256:sha(JSON.stringify(storyStages)), documents:[doc]};
  assert.throws(() => prepare(directory,request), /save the synopsis/);
  const draft = {name:'synopsis.md',expectedSha256:null,content:'An old key meets a new lock.'};
  for (const content of [wrappedCover, 'Synopsis\n  ========\n', '![][cover]\n\n[cover]: cover.png\n', '# Title only', '# Outline\n1. \n2.', '[source]: https://example.org', '<div data-role="draft"></div>'])
    assert.throws(() => prepare(directory,{...request, documents:[{...draft,content},doc]}));
  for (const content of [wrappedCover, 'Synopsis\n  ========\n', '![][cover]\n\n[cover]: cover.png\n']) {
    const file = path.join(directory, 'synopsis.md');
    writeFileSync(file, content);
    assert.throws(() => prepare(directory, request), /save the synopsis/);
    rmSync(file);
  }
  const save = input => execFileSync(process.execPath,[cli,directory,'-'],{input:JSON.stringify(input)});
  save({...request, documents:[draft]});
  const workflow = path.join(path.dirname(directory),'.work');
  mkdirSync(workflow);
  writeFileSync(path.join(workflow,'model-settings.json'), JSON.stringify({authoringVersion:1}));
  assert.throws(() => prepare(directory,request), /expected_revision_required/);
  const oldRequest = {...request, expectedSynopsisSha256:sha(draft.content)};
  const revised = {...draft,expectedSha256:sha(draft.content),content:'The lock sticks until the clerk lifts the door.'};
  save({...request, documents:[revised]});
  const stale = spawnSync(process.execPath, [cli,directory,'-'], {input:JSON.stringify(oldRequest), encoding:'utf8'});
  assert.equal(stale.status,1);
  assert.match(JSON.parse(stale.stderr).error,/head_moved/);
  assert.ok(!readdirSync(directory).includes('scenario.md'));
  const received = {...request, expectedSynopsisSha256:sha(revised.content)};
  save(received);
  assert.throws(() => prepare(directory,oldRequest), /head_moved/);
  const batch = {...received, documents:[{...draft, expectedSha256:sha(revised.content)},doc]};
  save(batch);
  assert.ok(JSON.parse(save(batch)).files.every(file => file.status === 'current'));
  assert.equal(readFileSync(path.join(directory,'synopsis.md'),'utf8'),draft.content);
  assert.equal(readFileSync(path.join(directory,'scenario.md'),'utf8'),doc.content);
});

const storyReader = require('../../skills/_shared/episode-authoring/story.js');

test('story drafts need visible body text after Markdown and HTML formatting', () => {
  const empty = [
    'Synopsis\n  ========\n',
    '> First line\n> second line\n>   ---',
    '- > ## Outline\n- [x]\n- [ ]',
    '![][cover]\n\n[cover]: cover.png\n',
    '![Map][cover]\n\n[cover]:\n  cover.png\n  "A caption"',
    '![cover][]\n\n[cover]: cover.png',
    '[![cover]](https://example.org)\n\n[cover]: cover.png',
    '![[a map]](assets/cover(2).png)',
    '![](assets/cover.png "cover ) title")',
    '[](/map(2)) <https://example.org> <writer@example.org>',
    '<div hidden><div>Draft</div>text</div>',
    '<span style="display: none">metadata</span><!-- note -->',
    '<h2 title="x > y">Heading</h2>\n<script>metadata</script>',
    '- > ```sh\n  > echo metadata\n  > ```',
    '> ~~~~js\n> const metadata = 5;\n> ~~~~~',
    '    config: true\n\n> # Outline',
    '---\ntitle: Manuscript\n---\n\n***\n&nbsp; &#x200B;',
  ];
  assert.equal(storyReader.synopsisProse('> ```js\n> let x = 1;\n\nShe opens the door.'), 'She opens the door.');
  for (const markdown of empty) {
    assert.equal(storyReader.synopsisProse(markdown), '', markdown);
    assert.equal(storyReader.scenarioProse(markdown), '', markdown);
  }
  for (const markdown of [
    '1. **문이 열린다.**\n2) 그는 열쇠를 숨긴다.',
    '2026년에 그가 돌아왔다.', '0', '3.14',
    '> # The door\n>\n> She *turns* the key.',
    'The door opens.\n\n---\n\n# Epilogue',
    '<span title="a hidden detail">A key.</span>',
    '---\nThe key turns.',
    '[열쇠][map]\n\n[map]: /map',
    '<div hidden>private</div>\n그가 기다린다.',
    'OR-2', '`<key>`', '&#54620;', 'The [unresolved] mark.',
  ]) assert.equal(storyReader.synopsisProse(markdown), markdown);
});

test('wrapped titles contribute no prose while visible link labels keep their authored Markdown', () => {
  for (const title of ['"Return slot\n  after closing"', "'반납함\n  마감 후'", '(Return slot\n  after closing)']) {
    const definition = '\n\n[cover]: <library cover.jpg>\n  ' + title;
    for (const markdown of [
      '![Library cover][cover]' + definition,
      '![cover][]' + definition,
      '![cover]' + definition,
      '[![Library cover][cover]](/library)' + definition,
      '[](/library ' + title + ')',
      '![](/library ' + title + ')',
      '[][cover]' + definition,
      definition.trim(),
    ]) {
      assert.equal(storyReader.synopsisProse(markdown), '', markdown);
      assert.equal(storyReader.scenarioProse(markdown), '', markdown);
    }
    for (const markdown of ['[반납함][cover]' + definition, '[The return slot](/library ' + title + ')',
      wrappedCover + '\n\n사서가 문을 닫는다.']) {
      assert.equal(storyReader.synopsisProse(markdown), markdown);
    }
  }
});

test('scenario review matches formatted manuscript lines and retains missing events in order', () => {
  const contract = events => '\n\n```scenario-json\n' + JSON.stringify({ beats: [{ item: 'Lock', events }] }) + '\n```';
  const manuscript = '# Lock\n\nShe **turns** the key.';
  const events = [
    { kind: 'action', text: 'She turns the key.' },
    { kind: 'dialogue', character: 'Clerk', text: '열렸다.' },
    { kind: 'narration', character: 'Courier', text: 'At last.' },
  ];
  assert.equal(storyReader.scenarioProse(manuscript + contract(events)),
    manuscript + '\n\n## Lock\n\nClerk — 열렸다.\n\nCourier — At last.');
  assert.equal(storyReader.scenarioProse(manuscript + contract(events.slice(0, 1))), manuscript);
  for (const [open, close] of [['<!--', '-->'], ['<template>', '</template>'], ['~~~~', '~~~~']])
    assert.equal(storyReader.scenarioProse(open + contract(events) + '\n' + close), '');
  assert.equal(storyReader.scenarioProse(contract([{ kind: 'action', text: '![][cover]\n\n[cover]: cover.png' }])), '');
});

test('one dialogue event supplies a referenced speaker and words; conflicting legacy quotes stay visible as findings', () => {
  const contract = events => '\n\n```scenario-json\n' + JSON.stringify({beats:[{item:'Gate',events}]}) + '\n```\n';
  const event = {kind:'dialogue',character:'guard',key:'gate-answer',text:'I kept the key.',audience:{speaker:'Guard'}};
  const linked = '## 1. Gate\n\n{{dialogue:gate-answer}}' + contract([event]);
  const revised = storyReader.editScenarioLine(linked,{beat:1,event:1,text:'I returned it.',speaker:{character:'clerk',label:'Clerk'}});
  assert.match(storyReader.scenarioProse(revised), /Clerk — “I returned it\.”/);
  assert.doesNotMatch(storyReader.scenarioProse(revised), /Guard|kept|\{\{dialogue/);
  const legacy = '## 1. Gate\n\nThe guard answers. “I kept the key.”' + contract([event]);
  assert.match(storyReader.scenarioProse(storyReader.editScenarioLine(legacy,{beat:1,event:1,text:'I lost it.'})), /“I lost it\.”/);
  const conflict = storyReader.scenarioDocument(legacy.replace('“I kept the key.”','“I never had the key.”'));
  assert.deepEqual(conflict.findings[0], {code:'dialogue_mismatch',scene:'Gate',key:'gate-answer',character:'guard',
    manuscript:['I never had the key.'],eventText:'I kept the key.'});
  assert.doesNotMatch(conflict.prose, /I kept the key/);
  assert.equal(storyReader.scenarioDocument(linked.replace('dialogue:gate-answer','dialogue:missing')).findings[0].code,'invalid_dialogue_reference');
});

test('edits require whole quotations and references owned by the prose scene', () => {
  const events = ['No','Yes'].map((text,i) => ({kind:'dialogue',character:'guard',key:'key'+i,text}));
  const contract = '\n\n```scenario-json\n' + JSON.stringify({beats:events.map((event,i) => ({item:'Gate '+i,events:[event]}))}) + '\n```';
  const edit = {beat:1,event:1,text:'Hold'};
  assert.throws(() => storyReader.editScenarioLine('## 1. Gate\n“Nobody allowed”'+contract, edit), /unambiguously/);
  assert.throws(() => storyReader.editScenarioLine('## 1. Gate\n“No” {{dialogue:key0}}'+contract, edit), /duplicate/);
  const twoLines = '\n\n```scenario-json\n' + JSON.stringify({beats:[{item:'Gate',events}]}) + '\n```';
  for (const quotation of ['“No Yes”', '“**No**”']) {
    const doubled = '## 1. Gate\n' + quotation + ' {{dialogue:key0}} {{dialogue:key1}}' + twoLines;
    assert.throws(() => storyReader.editScenarioLine(doubled,edit), /duplicate/);
  }
  const mixed = '## 1. Gate\n“Wait” {{dialogue:key0}}'+contract;
  assert.equal(storyReader.scenarioDocument(mixed).findings[0].code,'dialogue_mismatch');
  const swapped = '## 1. Gate\n{{dialogue:key1}}\n## 2. Inside\n{{dialogue:key0}}'+contract;
  assert.deepEqual(storyReader.scenarioDocument(swapped).findings.map(f => f.code),Array(2).fill('invalid_dialogue_reference'));
});
