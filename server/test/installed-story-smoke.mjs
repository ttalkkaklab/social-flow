// Run from the test harness against a plugin installation, optionally with a real episode.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import scenarioContract from '../../skills/storyboard/references/scenario-v2.js';
import { setupProject, storyStages, synopsisFixture } from './workflow-fixture.mjs';
import { manageProject } from '../dist/project.js';

const [installed, existing] = process.argv.slice(2);
if (!installed) throw Error('Usage: node installed-story-smoke.mjs INSTALLED_PLUGIN [EPISODE]');
const root = resolve(installed);
const json = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const manifest = json('.codex-plugin/plugin.json');
assert.match(readFileSync(join(root, manifest.skills, 'story/SKILL.md'), 'utf8'), /^name: story$/m);
assert.match(readFileSync(join(root, 'agents/episode-writer.md'), 'utf8'), /^name: episode-writer$/m);
const server = json(manifest.mcpServers).mcpServers['social-flow'];
const temp = mkdtempSync(join(tmpdir(), 'installed-story-'));
const client = new Client({name:'installed-story-check', version:'1'});
try {
  let episode = existing && resolve(existing);
  if (!episode) {
    setupProject(temp);
    ({episode} = manageProject({action:'episode', workspace:temp, topic:'ep02'}));
    const dir = join(episode,'storyboard');
    writeFileSync(join(dir,'story-stages.json'), JSON.stringify(storyStages));
    writeFileSync(join(dir,'synopsis.md'), 'The guard returns the ring.\n');
    writeFileSync(join(dir,'cast.json'), JSON.stringify({characters:[{id:'guard',source:'guard.md'}]}));
    writeFileSync(join(dir,'guard.md'),'The gatekeeper.');
    const event = {key:'answer',kind:'dialogue',character:'guard',to:'audience',text:'It was mine.',basis:'invented'};
    const data = {primaryHookType:'in_medias_res',cast:[{id:'guard',role:'Keeper',want:'Enter',voice:'Plain',reason:'Duty'}],
      beats:[{item:'Gate',events:[event]}]};
    writeFileSync(join(dir,'scenario.md'), '---\nversion: scenario-v2\nchannel: c\ntopic: ep02\ndirection: D1\n---\n## 1. Gate\n\n{{dialogue:answer}}\n\n```scenario-json\n' +
      JSON.stringify(data) + '\n```\n');
  }
  await client.connect(new StdioClientTransport({command:server.command, args:server.args,
    cwd:resolve(root, server.cwd), stderr:'pipe'}));
  assert.equal(client.getServerVersion().version, manifest.version, 'Manifest and runtime versions differ');
  const {tools} = await client.listTools();
  for (const name of ['story_read', 'story_write']) assert.ok(tools.some(tool => tool.name === name), name);
  async function call(name, args = {}) {
    const result = await client.callTool({name, arguments:{episode, ...args}});
    assert.ok(!result.isError, result.content[0].text);
    return JSON.parse(result.content[0].text);
  }
  const start = await call('story_read');
  assert.ok(start.synopsis.content);
  const preview = await call('story_write', {expectedStoryboardSha256:start.boardSha256, expectedStoryStagesSha256:start.storyStagesSha256, dryRun:true,
    synopsis:{expectedSha256:start.synopsis.sha256, content:start.synopsis.content + '\nThe guard waits.\n'}});
  assert.equal(preview.files[0].status, 'wouldWrite');
  const {beats} = scenarioContract.readContract(start.detail.content);
  const beat = beats.findIndex(row => row.events.some(e => e.kind === 'dialogue'));
  assert.ok(beat >= 0, 'Choose an episode with spoken dialogue');
  const event = beats[beat].events.findIndex(e => e.kind === 'dialogue');
  const dialogue = await call('story_write', {expectedStoryboardSha256:start.boardSha256, expectedStoryStagesSha256:start.storyStagesSha256, expectedSynopsisSha256:start.synopsis.sha256,
    dryRun:true, detail:{expectedSha256:start.detail.sha256,lineEdit:{beat:beat+1,event:event+1,text:'The guard waits.'}}});
  assert.equal(dialogue.files[0].status,'wouldWrite');
  assert.deepEqual(await call('story_read'), start);
  if (!existing) {
    const catalog = await call('story_return_review',{action:'catalog'});
    assert.equal(catalog.motives.length,10);
    ({episode} = manageProject({action:'episode',workspace:temp,topic:'return-story'}));
    const recognition={beat:1,quote:'One bus fare'}, change={beat:2,quote:'walks home'};
    const candidate=synopsisFixture({
      promises:{version:1,continuity:'standalone',main:{question:'Who walks?',setup:recognition,payoff:change}},
      returnPlan:{version:1,primary:'character',recognition,change,repeat:'She puts others first.',
        variation:'This time it costs her a ride.',reason:'What would she sacrifice next?'},
    });
    const checked=await client.callTool({name:'scenario_check',arguments:{synopses:[candidate.option]}});
    assert.ok(!checked.isError,checked.content[0].text);
    const {handoffs,returnCoverage}=JSON.parse(checked.content[0].text);
    assert.equal(returnCoverage.D1.tier,'preview');
    const stages=await call('story_write',{expectedStoryboardSha256:null,expectedStoryStagesSha256:null,storyStages});
    await call('story_write',{expectedStoryboardSha256:null,expectedStoryStagesSha256:stages.files[0].afterSha256,
      synopsis:{content:handoffs.D1.document,expectedSha256:null}});
    const persisted=await call('story_read');
    assert.equal(persisted.returnCoverage.tier,'informal');
    assert.deepEqual(persisted.returnCoverage.plan,candidate.option.returnPlan);
  }
  console.log('Installed story skill and MCP read/write preview passed:', root);
} finally {
  await client.close();
  rmSync(temp, {recursive:true, force:true});
}
