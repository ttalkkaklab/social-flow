import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { collectNovelSources, resolveNovelContext } from '../dist/novel-sources.js';

const require = createRequire(import.meta.url);
const { manageProject } = require('../../skills/_shared/project-settings.js');

function makeWorkspace() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sf-novel-src-')));
  const w = (rel, body) => {
    const abs = join(root, rel);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, body);
  };
  manageProject({ action: 'select', workspace: root, request: 'Select workspace for test' });
  manageProject({
    action: 'init',
    workspace: root,
    request: 'Init test workspace',
    profileMarkdown: '---\nname: Demo Channel\nslug: demo\nlanguage: ko\n---\n# Demo\n- 톤: 몰입감 있는 현대 판타지\n',
    settings: {
      project: { name: 'Demo Channel', channel: 'demo' },
      videoType: { id: 'documentary' },
      languages: { speech: 'ko', subtitles: ['ko'], review: ['ko'] },
      models: {
        music: { engine: 'none' },
        video: { engine: 'seedance', model: 'dreamina-seedance-2-0-260128', resolution: '720p' },
        speech: { engine: 'elevenlabs', model: 'eleven_v4' },
        image: { engine: 'host', model: 'host-managed', host: 'codex' },
      },
      style: { preset: 'webtoon', palette: 'ochre and blue' },
      production: { mode: 'video_50', renderRatioVersion: 1, format: 'shorts-9x16', previzRenderer: 'blender', episodeBudgetUsd: 5 },
      sns: Object.fromEntries(['threads', 'instagram', 'facebook', 'youtube'].map(p => [p, { enabled: false, status: 'disabled' }])),
    },
  });
  w('data/demo/assets/characters/minjae/identity.md', '# 민재\n- 역할: 주인공\n');
  return { root, w, clean: () => rmSync(root, { recursive: true, force: true }) };
}

describe('novel-sources', () => {
  it('enforces strict workspace, channel binding, and symlink guards without requiring novels/ upfront', () => {
    const f = makeWorkspace();
    try {
      const ctx = resolveNovelContext({ workspace: f.root, channel: 'demo' });
      assert.equal(ctx.channel, 'demo');

      assert.throws(() => resolveNovelContext({ workspace: 'relative/path' }), /novel_workspace_must_be_absolute/);
      assert.throws(() => resolveNovelContext({ workspace: f.root, channel: 'other' }), /novel_channel_mismatch/);

      const outside = mkdtempSync(join(tmpdir(), 'sf-novel-outside-'));
      try {
        symlinkSync(outside, join(f.root, 'data/demo/novels'));
        assert.throws(() => resolveNovelContext({ workspace: f.root }), /novel_path_symlink/);
      } finally {
        rmSync(outside, { recursive: true, force: true });
      }
    } finally {
      f.clean();
    }
  });

  it('requires explicit ordered episodes, detects contract/marker anomalies, strips HTML comments, and classifies sources', () => {
    const f = makeWorkspace();
    try {
      assert.throws(() => collectNovelSources({ workspace: f.root }), /novel_episodes_required/);

      // ep01: legacy prose with hidden comment
      f.w('data/demo/episodes/ep01-start/storyboard/storyboard.md', '---\ntitle: 첫 번째 만남\n---\n');
      f.w('data/demo/episodes/ep01-start/storyboard/scenario.md', '# 첫 번째 만남\n<!-- hidden note -->\n민재가 문을 열었다.\n');

      // ep02: malformed scenario-json fence
      f.w('data/demo/episodes/ep02-bad/storyboard/scenario.md', '# 깨진 계약\n```scenario-json\n{not valid json\n```\n');

      // ep03: unresolved {{dialogue:...}} without contract
      f.w('data/demo/episodes/ep03-unresolved/storyboard/scenario.md', '# 미치환\n{{dialogue:missing_line}}\n');

      // ep04: legacy scenes.js only (must not execute blindly)
      f.w('data/demo/episodes/ep04-board/storyboard/scenes.js', 'window.SCENES = [];');

      const packet = collectNovelSources({
        workspace: f.root,
        episodes: ['ep01-start', 'ep02-bad', 'ep03-unresolved', 'ep04-board', 'ep05-missing'],
      });
      assert.equal(packet.orderingBasis, 'explicit');
      assert.deepEqual(
        packet.episodes.map(e => [e.topic, e.classification]),
        [
          ['ep01-start', 'legacy_prose'],
          ['ep02-bad', 'invalid'],
          ['ep03-unresolved', 'invalid'],
          ['ep04-board', 'legacy_board_only'],
          ['ep05-missing', 'missing'],
        ],
      );
      assert.ok(!packet.episodes[0].scenarioProse.includes('hidden note'));
      assert.ok(packet.anomalies.some(a => a.code === 'hidden_html_comment'));
      assert.ok(packet.anomalies.some(a => a.code === 'malformed_scenario_contract'));
      assert.ok(packet.anomalies.some(a => a.code === 'unresolved_dialogue_marker'));
      assert.equal(packet.characters.length, 1);
      assert.equal(packet.characters[0].id, 'minjae');
    } finally {
      f.clean();
    }
  });
});
