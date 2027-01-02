// MCP tool definitions, routing and preflight checks. Provider calls stay offline.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { applyPlan, preparePlan } from '../../tools/install-local-plugin.mjs';

import {
  SNS_PLATFORMS,
  disabledToolPatterns,
  snsCredentialFile,
  snsTokenDir,
} from '../dist/config.js';
import { SERVER_INSTRUCTIONS, SNS_PLATFORM_BY_TOOL, TOOLS } from '../dist/tools.js';
import { ROUTES, apiErrorText, threadsTextLength } from '../dist/handlers.js';
import { ELEVENLABS_DIALOGUE_MAX_INPUTS } from '../dist/elevenlabs-client.js';
import { SEEDANCE_MODEL_SPECS, VALID_SEEDANCE_MODELS, seedanceImg2VideoSchema, seedanceReferenceSchema, seedanceText2VideoSchema } from '../dist/seedance-client.js';
import { resolveOutputFile } from '../dist/media-utils.js';

const byName = new Map(TOOLS.map((tool) => [tool.name, tool]));

/** Depth-first flattening of inputSchema.properties into (path, schema) pairs. */
function walkProperties(schema, prefix = '') {
  const out = [];
  for (const [key, value] of Object.entries(schema.properties ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    out.push([path, value]);
    if (value && typeof value === 'object') {
      if (value.type === 'object') out.push(...walkProperties(value, path));
      if (value.type === 'array' && value.items?.type === 'object') {
        out.push(...walkProperties(value.items, `${path}[]`));
      }
    }
  }
  return out;
}

describe('tool surface', () => {
  it('tools exist and names are unique', () => {
    assert.ok(TOOLS.length > 0, 'no tools at all');
    assert.equal(byName.size, TOOLS.length, 'duplicate tool name');
  });

  // The host API reads JSON Schema 2020-12 and drops a tool whose bound is a boolean or whose
  // tuple uses Draft-07 array-form `items` instead of `prefixItems` (story_scene and storyboard_scene
  // were dropped via lightingSpec.motivatedSources[].worldPosition).
  it('numeric bounds are numbers and tuples use prefixItems', () => {
    const walk = (node, where) => {
      if (!node || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node)) {
        if (key === 'exclusiveMinimum' || key === 'exclusiveMaximum') assert.equal(typeof value, 'number', where);
        if (key === 'items') assert.equal(Array.isArray(value), false, `${where}.items must be a single schema (use prefixItems for tuples)`);
        walk(value, where + '.' + key);
      }
    };
    for (const tool of TOOLS) walk(tool.inputSchema, tool.name);
  });

  // Host MCP loaders (such as Antigravity CLI) silently drop tools whose serialized inputSchema
  // exceeds 32 KiB: story_scene, storyboard_scene and storyboard_apply were omitted until compacted.
  it('input schemas stay within 32 KiB', () => {
    for (const tool of TOOLS) {
      const bytes = Buffer.byteLength(JSON.stringify(tool.inputSchema), 'utf8');
      assert.ok(bytes <= 32768, `${tool.name}.inputSchema is ${bytes} bytes (> 32768)`);
    }
  });

  // The model picks a tool by its description. Two tools with the same text leave it a coin
  // toss — acting_review, tts_review_acting and tts_review_final shared one until 0.118.3.
  it('descriptions are unique', () => {
    const seen = new Map();
    for (const tool of TOOLS) {
      assert.equal(seen.get(tool.description), undefined, `${tool.name} repeats ${seen.get(tool.description)}'s description`);
      seen.set(tool.description, tool.name);
    }
  });

  it('tools have a title and description that fit the client', () => {
    for (const { name, title, description } of TOOLS) {
      assert.ok(typeof title === 'string' && title.trim() && title.length <= 60, name + '.title');
      assert.ok(typeof description === 'string' && description.trim().length >= 40 && description.length <= 4096, name + '.description');
    }
  });

  it('input and output schemas declare their required properties', () => {
    for (const { name, inputSchema, outputSchema } of TOOLS) {
      assert.equal(inputSchema?.type, 'object', name + '.inputSchema');
      for (const key of inputSchema.required ?? []) {
        assert.ok(Object.hasOwn(inputSchema.properties ?? {}, key), name + '.inputSchema.required: ' + key);
      }
      if (!outputSchema) continue;
      assert.equal(outputSchema.type, 'object', name + '.outputSchema');
      const properties = outputSchema.properties ?? {};
      assert.ok(Object.keys(properties).length, name + '.outputSchema.properties is empty');
      for (const key of outputSchema.required ?? []) {
        assert.ok(Object.hasOwn(properties, key), name + '.outputSchema.required: ' + key);
      }
      for (const [key, property] of Object.entries(properties)) {
        assert.ok(typeof property.description === 'string' && property.description.trim(), name + '.outputSchema.' + key + '.description');
      }
    }
  });

  it('input enums have distinct choices and accept their defaults', () => {
    for (const { name, inputSchema } of TOOLS) {
      for (const [path, schema] of walkProperties(inputSchema)) {
        if (!Array.isArray(schema.enum)) continue;
        const field = name + '.' + path;
        assert.ok(schema.enum.length, field + ': empty enum');
        assert.equal(new Set(schema.enum).size, schema.enum.length, field + ': duplicate enum value');
        if (schema.default !== undefined) assert.ok(schema.enum.includes(schema.default), field + ': default outside enum');
      }
    }
  });

  it('tools declare consistent read and write hints', () => {
    for (const { name, annotations } of TOOLS) {
      assert.equal(typeof annotations?.readOnlyHint, 'boolean', name + '.readOnlyHint');
      assert.equal(typeof annotations.openWorldHint, 'boolean', name + '.openWorldHint');
      for (const hint of ['destructiveHint', 'idempotentHint']) {
        assert.equal(typeof annotations[hint], annotations.readOnlyHint ? 'undefined' : 'boolean', name + '.' + hint);
      }
    }
  });
});

describe('routing consistency', () => {
  it('every defined tool has a handler', () => {
    const orphans = TOOLS.filter((tool) => typeof ROUTES[tool.name] !== 'function').map((t) => t.name);
    assert.deepEqual(orphans, [], `tools without a handler: ${orphans.join(', ')}`);
  });

  it('no handler is undefined as a tool', () => {
    const orphans = Object.keys(ROUTES).filter((name) => !byName.has(name));
    assert.deepEqual(orphans, [], `handlers without a tool definition: ${orphans.join(', ')}`);
  });

  it('the ListTools gate points only at tools that exist', () => {
    for (const name of Object.keys(SNS_PLATFORM_BY_TOOL)) {
      assert.ok(byName.has(name), `"${name}" from SNS_PLATFORM_BY_TOOL is not in the tool list`);
    }
  });
});

describe('refused arguments', () => {
  it('every entry point answers a bad call in the same words, thrown or returned', async () => {
    const said = async (name, args) => {
      try { const { isError, content } = await ROUTES[name](args); return [isError, content[0].text]; } catch (error) { return ['thrown', error.message]; }
    };
    for (const [name, args, how, pattern] of [
      ['storyboard_apply', { path: 'x', shotPatches: [{ id: 's0001', visual: {} }] }, 'thrown', /shotPatches\.0: unknown key\(s\): visual\. Accepted keys: id, patch/],
      ['storyboard_scene', { board: 'x', scenes: [] }, 'thrown', /Use path instead of board/],
      ['production_workflow', { action: 'complete', path: 'x' }, 'thrown', /episode/],
      ['flow_session', { action: 'image_batch', continueIndependent: true }, 'thrown', /continueIndependent belongs to action "batch"/],
      ['character_proportion', { action: 'check_gate', shotId: 's0001' }, true, /channelDir: Required/],
      ['commerce_parity', { action: 'check' }, true, /episodeDir: Required/],
      ['location_manage', { action: 'inspect', reviewLight: {} }, true, /unknown argument\(s\): reviewLight/],
      ['story_music', { path: 'x', cues: [{ id: 'm1', identity: { sourceScenes: [2] } }] }, 'thrown', /worldSource/],
    ]) {
      const [thrown, message] = await said(name, args);
      assert.equal(thrown, how, name);
      assert.match(message, /^Invalid arguments/, name);
      assert.match(message, pattern, name);
    }
  });

  it('the board reads accept exactly the arguments they publish', async () => {
    for (const name of ['storyboard_read', 'prompt_read']) {
      const { properties, required } = byName.get(name).inputSchema;
      const message = await ROUTES[name]({ bogus: 1 }).then(() => assert.fail('accepted'), error => error.message);
      assert.deepEqual(message.match(/This tool accepts: ([^.]+)\./)[1].split(', ').sort(), Object.keys(properties).sort(), name);
      assert.deepEqual([...message.matchAll(/^(?:Invalid arguments — )?(\w+): Required/gm)].map(match => match[1]), required, name);
    }
  });

  it('a damaged record or a refused edit is not reported as a bad argument', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'refused-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'scenes.js'), board = 'window.SCENES = [{"id":"s0001","type":"points"}];\n';
    writeFileSync(file, 'window.SCENES = [');
    await assert.rejects(ROUTES.storyboard_read({ path: dir, level: 'summary' }), error => !/Invalid arguments/.test(error.message));
    writeFileSync(file, board);
    await assert.rejects(ROUTES.storyboard_apply({ path: dir, expectedSha256: 'f'.repeat(64), shotPatches: [{ id: 's0001', patch: { title: 'x' } }] }), error => !/Invalid arguments/.test(error.message));
    assert.equal(readFileSync(file, 'utf8'), board);
  });
});

/*
 * Operator tool on/off — <SNS_TOKEN_DIR>/disabled-tools.json holds a JSON array of
 * tool-name patterns. A listed tool is hidden from ListTools AND refused by CallTool
 * (a stale client tool list must not bypass the switch). The file is read per
 * request, so edits apply without a server restart.
 */
describe('tool on/off (disabled-tools.json)', () => {
  it('reads a JSON string array; a missing or malformed file turns nothing off', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sf-disabled-tools-'));
    try {
      const file = join(dir, 'disabled-tools.json');
      assert.deepEqual(disabledToolPatterns(file), [], 'missing file must disable nothing');
      writeFileSync(file, JSON.stringify(['seedance_*', 'naver_search']));
      assert.deepEqual(disabledToolPatterns(file), ['seedance_*', 'naver_search']);
      writeFileSync(file, '{"seedance_*": false}'); // wrong shape — object, not array
      assert.deepEqual(disabledToolPatterns(file), [], 'malformed file must disable nothing');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

it('destructive tools warn that they require approval', () => {
  const destructive = TOOLS.filter(tool => tool.annotations.destructiveHint);
  assert.ok(destructive.length);
  for (const tool of destructive) {
    assert.match(tool.description, /⚠️/, tool.name + ': missing warning');
    assert.match(tool.description, /never call without|HITL/, tool.name + ': missing approval requirement');
  }
});

describe('YouTube upload safeguards', () => {
  const schema = byName.get('youtube_publish').inputSchema;
  const args = { videoFilePath: '/nonexistent/video.mp4', thumbnailFilePath: '/nonexistent/thumbnail.jpg', title: 'Title', caption: 'Caption' };

  it('requires a thumbnail and defaults to private with AI disclosure enabled', () => {
    assert.ok(schema.required.includes('thumbnailFilePath'));
    assert.equal(schema.properties.containsSyntheticMedia.default, true);
    assert.equal(schema.properties.privacyStatus.default, 'private');
  });

  it('rejects a public upload before reading the media', async () => {
    await assert.rejects(() => ROUTES.youtube_publish({ ...args, privacyStatus: 'public' }), /start private.*youtube_update/);
    for (const privacyStatus of ['unlisted', 'private', undefined]) {
      const result = await ROUTES.youtube_publish({ ...args, privacyStatus });
      assert.equal(result.isError, true);
      assert.match(result.content[0].text, /Cannot read video file/);
    }
  });

  it('enforces the description byte limit for multibyte text', async () => {
    await assert.rejects(() => ROUTES.youtube_publish({ ...args, caption: '가'.repeat(2000) }), /bytes/);
  });
});

describe('separate subtitle upload contract', () => {
  const yt = () => byName.get('youtube_publish');
  const fb = () => byName.get('facebook_publish');

  it('the captionWarning description blocks re-publishing', () => {
    // the publish APIs are non-idempotent — re-publish after a subtitle-only failure and posts pile up
    for (const [name, tool] of [['youtube_publish', yt()], ['facebook_publish', fb()]]) {
      assert.match(
        tool.outputSchema.properties.captionWarning.description,
        /do not re-upload|do not re-publish/,
        `${name}: no do-not-republish guidance`,
      );
    }
  });
});

describe('comment tool platform consistency', () => {
  // If the three places (COMMENT_PLATFORMS in sns-client, the tool enum, the
  // handler zod enum) drift apart, the schema passes yet the call leaks onto
  // another platform's token at runtime.
  const inboxEnum = byName.get('sns_comment_inbox').inputSchema.properties.platforms.items.enum;
  const replyEnum = byName.get('sns_comment_reply').inputSchema.properties.platform.enum;
  const moderateEnum = byName.get('sns_comment_moderate').inputSchema.properties.platform.enum;

  it('inbox and reply take the same platform set', () => {
    assert.deepEqual([...inboxEnum].sort(), [...replyEnum].sort());
  });

  it('hide/like do not take YOUTUBE', () => {
    // setModerationStatus means something other than "reversible hide" — no mapping
    assert.ok(!moderateEnum.includes('YOUTUBE'), 'YOUTUBE is in the hide targets');
  });
});

describe('supported speech surface', () => {
  it('Gemini, ElevenLabs v4 and character auditions are listed; ElevenLabs is pinned to v4', () => {
    for (const name of ['tts_generate', 'tts_multi_speaker', 'tts_gemini_38', 'tts_list_voices', 'tts_elevenlabs_generate', 'tts_elevenlabs_dialogue', 'tts_elevenlabs_voices', 'character_voice_audition']) {
      assert.ok(byName.has(name), name);
    }
    for (const name of ['tts_elevenlabs_generate', 'tts_elevenlabs_dialogue']) {
      const props = byName.get(name).inputSchema.properties;
      assert.deepEqual(props.model.enum, ['eleven_v4']);
      assert.equal(props.model.default, 'eleven_v4');
      assert.deepEqual(props.speed.enum, [1]);
      assert.ok(props.stability && props.similarity);
      assert.equal(props.style, undefined);
    }
  });
});

describe('speech lane separation (ElevenLabs)', () => {
  const generate = byName.get('tts_elevenlabs_generate');
  const dialogue = byName.get('tts_elevenlabs_dialogue');

  it('voiceId is required with no default on both synthesis tools — the premade set rotates', () => {
    for (const tool of [generate]) {
      assert.ok(tool.inputSchema.required.includes('voiceId'), `${tool.name} voiceId not required`);
      assert.ok(!('default' in tool.inputSchema.properties.voiceId), `${tool.name} has a default voice`);
      assert.match(tool.inputSchema.properties.voiceId.description, /tts_elevenlabs_voices/, 'no pointer to the listing');
    }
    const item = dialogue.inputSchema.properties.inputs.items;
    assert.ok(item.required.includes('voiceId') && item.required.includes('text'));
    assert.equal(dialogue.inputSchema.properties.inputs.maxItems, ELEVENLABS_DIALOGUE_MAX_INPUTS);
  });

});

/**
 * Pins the Seedance tool surface as contract. Seedance stays in the plugin only as
 * 2.x, whose reference lane takes a voice sample per speaker (2026-10-31).
 *
 * Enums must match the values derived from the seedance-client.ts capability
 * table — copy the list into the schema and only one side gets fixed when a
 * model is added.
 */
describe('Seedance 2.x tool surface', () => {
  const ref = byName.get('seedance_reference');

  /**
   * When the tool-surface default and the actually applied zod default split,
   * every normal call omitting the argument fails — the JSON-schema default is
   * advisory and the server never reads it. `seedance_reference` once
   * inherited a shared default it could not take and tripped its own validation. Eyeball
   * schema checks miss this, so it is verified **by parsing**.
   */
  it('a minimal call omitting arguments passes all three schemas', () => {
    const cases = [
      [seedanceText2VideoSchema, { prompt: 'x' }],
      [seedanceImg2VideoSchema, { prompt: 'x', sourceImagePath: '/tmp/a.png' }],
      [seedanceReferenceSchema, { prompt: 'x', referenceImagePaths: ['/tmp/a.png'] }],
    ];
    for (const [schema, args] of cases) {
      const parsed = schema.safeParse(args);
      assert.ok(parsed.success, `a defaults-only call was rejected: ${JSON.stringify(parsed.error?.issues)}`);
      assert.ok(VALID_SEEDANCE_MODELS.includes(parsed.data.model));
    }
  });

  /**
   * Reference audio (2026-08-29) — the only way to hand a character a fixed voice
   * inside a generated clip. The vendor's limits live in the capability table, and
   * the schema must reject before the call the combinations the API would fail
   * minutes later: audio-only on 2.0, too many clips, a non wav/mp3 file, and a
   * voice reference into a silent clip (our generateAudio default is false).
   */
  describe('reference audio', () => {
    const MODEL_25 = 'dreamina-seedance-2-5-260628';
    const MODEL_20 = 'dreamina-seedance-2-0-260128';

    it('reference video mirrors the model table, needs a Video 1 binding, and rejects the wrong shape', () => {
      for (const model of VALID_SEEDANCE_MODELS) {
        const video = SEEDANCE_MODEL_SPECS[model].referenceVideos;
        assert.notEqual(video, false, `${model} has no reference-video spec`);
        assert.ok(video.clipSeconds[0] >= 2 && video.totalSeconds >= video.clipSeconds[1], `${model} video limits are inconsistent`);
      }
      const prop = ref.inputSchema.properties.referenceVideoPaths;
      assert.ok(prop, 'seedance_reference has no referenceVideoPaths');
      assert.equal(prop.maxItems, Math.max(...VALID_SEEDANCE_MODELS.map((m) => SEEDANCE_MODEL_SPECS[m].referenceVideos.maxClips)));
      assert.match(prop.description, /previz|clay/i);
      assert.match(prop.description, /MEDIA_UPLOAD_URL/);
      assert.match(ref.description, /Video 1/);
      const bound = { prompt: 'Image 1 is the first frame. Use Video 1 for the camera only. Do not reference its visual content. The subject stays consistent.', model: MODEL_20, referenceImagePaths: ['/tmp/a.png'] };
      assert.ok(seedanceReferenceSchema.safeParse({ ...bound, referenceVideoPaths: ['/tmp/previz.mp4'] }).success);
      assert.ok(seedanceReferenceSchema.safeParse({ ...bound, referenceVideoUrls: ['https://host/previz.mp4'] }).success);
      // a video alone is a reference — nothing else is required
      assert.ok(seedanceReferenceSchema.safeParse({ prompt: bound.prompt, model: MODEL_25, referenceVideoUrls: ['https://host/previz.mp4'] }).success);
      const unbound = seedanceReferenceSchema.safeParse({ ...bound, prompt: 'A courtyard at dusk, the subject stays consistent.', referenceVideoPaths: ['/tmp/previz.mp4'] });
      assert.equal(unbound.success, false);
      assert.match(unbound.error.issues[0].message, /Video 1/);
      const tooMany = seedanceReferenceSchema.safeParse({ ...bound, referenceVideoPaths: ['/1.mp4', '/2.mp4', '/3.mp4', '/4.mp4'] });
      assert.equal(tooMany.success, false);
      assert.match(tooMany.error.issues[0].message, /at most 3 reference videos/);
      const badFormat = seedanceReferenceSchema.safeParse({ ...bound, referenceVideoPaths: ['/tmp/previz.webm'] });
      assert.equal(badFormat.success, false);
      assert.match(badFormat.error.issues[0].message, /mp4 or mov/);
      const badUrl = seedanceReferenceSchema.safeParse({ ...bound, referenceVideoUrls: ['previz.mp4'] });
      assert.equal(badUrl.success, false);
    });

    it('2.5 accepts an audio-only call; 2.0 needs an image alongside', () => {
      const audioOnly = { prompt: 'x', referenceAudioPaths: ['/tmp/v.wav'], generateAudio: true };
      assert.ok(seedanceReferenceSchema.safeParse({ ...audioOnly, model: MODEL_25 }).success);
      const rejected = seedanceReferenceSchema.safeParse({ ...audioOnly, model: MODEL_20 });
      assert.equal(rejected.success, false);
      assert.match(rejected.error.issues[0].message, /audio-only/);
      assert.ok(seedanceReferenceSchema.safeParse({ ...audioOnly, model: MODEL_20, referenceImagePaths: ['/tmp/a.png'] }).success);
    });

    it('clip count, file format, silent output, and no reference at all are rejected before the call', () => {
      const base = { prompt: 'x', model: MODEL_20, referenceImagePaths: ['/tmp/a.png'], generateAudio: true };
      const tooMany = seedanceReferenceSchema.safeParse({ ...base, referenceAudioPaths: ['/1.wav', '/2.wav', '/3.wav', '/4.wav'] });
      assert.equal(tooMany.success, false);
      assert.match(tooMany.error.issues[0].message, /at most 3 reference audio/);
      const badFormat = seedanceReferenceSchema.safeParse({ ...base, referenceAudioPaths: ['/tmp/v.ogg'] });
      assert.equal(badFormat.success, false);
      assert.match(badFormat.error.issues[0].message, /wav or mp3/);
      const silent = seedanceReferenceSchema.safeParse({ ...base, generateAudio: false, referenceAudioPaths: ['/tmp/v.wav'] });
      assert.equal(silent.success, false);
      assert.deepEqual(silent.error.issues[0].path, ['generateAudio']);
      const nothing = seedanceReferenceSchema.safeParse({ prompt: 'x' });
      assert.equal(nothing.success, false);
      assert.match(nothing.error.issues[0].message, /At least one reference/);
    });
  });

  it('cross constraints are rejected before the call — before a paid call is created', () => {
    // 2.5 got 1080p on 2026-08-17 — the tier the discount campaign covers, so it must pass
    assert.equal(
      seedanceText2VideoSchema.safeParse({ prompt: 'x', model: 'dreamina-seedance-2-5-260628', resolution: '1080p' }).success,
      true,
    );
    // Standard 2.5 now also outputs 4K.
    assert.equal(
      seedanceText2VideoSchema.safeParse({ prompt: 'x', model: 'dreamina-seedance-2-5-260628', resolution: '4k' }).success,
      true,
    );
    // the 2.0 duration cap is 15 seconds
    assert.equal(seedanceText2VideoSchema.safeParse({ prompt: 'x', durationSeconds: 20 }).success, false);
  });

  it('a Korean direction outside quotes is rejected on every model', () => {
    // The prompt body reads Chinese or English. Korean is not refused by the vendor — it is
    // ignored, so the shot comes back wrong after a paid wait. Reject it while it is free.
    const korean = 'the column across the middle third, very slow dolly in. 손이 미끄러진다.';
    assert.equal(seedanceText2VideoSchema.safeParse({ prompt: korean }).success, false);
    assert.equal(
      seedanceImg2VideoSchema.safeParse({ prompt: korean, sourceImagePath: '/tmp/a.png' }).success,
      false,
    );
    assert.equal(
      seedanceReferenceSchema.safeParse({ prompt: korean, referenceImagePaths: ['/tmp/a.png'] }).success,
      false,
    );
    // video prompts are English on every model, 2.5 included
    assert.equal(
      seedanceText2VideoSchema.safeParse({ prompt: korean, model: 'dreamina-seedance-2-5-260628' }).success,
      false,
    );
    // dialogue inside quotes is spoken, so it stays
    assert.equal(
      seedanceText2VideoSchema.safeParse({ prompt: 'the man leans in and says "딸깍" once.' }).success,
      true,
    );
    // and the message says what to do instead
    const issue = seedanceText2VideoSchema.safeParse({ prompt: korean }).error.issues
      .find((i) => i.path[0] === 'prompt');
    assert.match(issue.message, /video_prompt_language/);
  });

});

describe('generated file path safety', () => {
  it('rejects file names containing path separators', () => {
    // path.join normalizes ../ away, so it must be blocked before assembly
    for (const bad of ['../escape.wav', 'sub/dir.wav', '..\\escape.wav', 'a/../../b.mp4']) {
      assert.throws(() => resolveOutputFile('/tmp', bad, 'audio'), /bare file name|Path traversal/);
    }
  });

  it('rejects disallowed extensions', () => {
    assert.throws(() => resolveOutputFile('/tmp', 'payload.sh', 'audio'), /not allowed/);
    assert.throws(() => resolveOutputFile('/tmp', 'clip.wav', 'video'), /not allowed/);
  });
});

describe('Threads length counting', () => {
  it('counts emoji as UTF-8 bytes (removes the undercount of .length)', () => {
    // 🎬 is 2 UTF-16 units but 4 UTF-8 bytes — the platform counts bytes
    assert.equal('🎬'.length, 2, 'premise: JS .length counts 2');
    assert.equal(threadsTextLength('🎬'), 4);
    assert.equal(threadsTextLength('안녕하세요'), 5, 'Korean counts as 1 per code point');
    assert.equal(threadsTextLength('abc'), 3);
  });
});

/**
 * Multi-channel token resolution — a safety property preventing wrong-account
 * publishing, so it is pinned statically. snsTokenDir is fixed at module load,
 * so no env swapping: its value anchors the path relations verified here
 * (default ≠ channel scope).
 */
describe('multi-channel token resolution', () => {
  it('with a channel set, only that channel directory is used — no fallback to the default tokens', () => {
    for (const platform of SNS_PLATFORMS) {
      const scoped = snsCredentialFile(platform, 'brand-a');
      const fallback = snsCredentialFile(platform);
      assert.equal(dirname(scoped), join(snsTokenDir, 'brand-a'), `${platform} channel-scoped path`);
      assert.notEqual(scoped, fallback, `${platform}: a channel falling back to the default path publishes to another brand's account`);
      assert.equal(basename(scoped), basename(fallback), 'the file-name convention holds inside channel directories too');
    }
  });

  it('rejects path-traversal and convention-breaking slugs', () => {
    const rejected = ['..', '../etc', '.', 'a/b', 'a\\b', '/abs', 'UPPER', '-lead', 'dot.dot', 'with space', 'a'.repeat(65)];
    for (const channel of rejected) {
      assert.throws(
        () => snsCredentialFile('THREADS', channel),
        /Invalid channel slug/,
        `"${channel}" must be rejected — it feeds path assembly, so letting it pass escapes the token directory`,
      );
    }
  });
});

/**
 * With tool search on, Claude Code loads only tool names and these instructions at session
 * start, and it cuts the instructions at 4,096 characters. A tool name the server no longer
 * ships would send the model searching for nothing.
 */
describe('server instructions', () => {
  it('fit in what Claude Code loads at session start', () => {
    assert.ok(SERVER_INSTRUCTIONS.length > 0);
    assert.ok(SERVER_INSTRUCTIONS.length <= 4096, `${SERVER_INSTRUCTIONS.length} chars`);
  });

  it('name only tools the server ships', () => {
    const named = [...SERVER_INSTRUCTIONS.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)].map((m) => m[1]);
    assert.ok(named.length > 0, 'instructions name no tools');
    for (const name of named) assert.ok(byName.has(name), `instructions name unknown tool ${name}`);
  });
});

describe('apiErrorText', () => {
  it('warns that a failed publish may already be live on 5xx', () => {
    assert.match(apiErrorText({ ok: false, status: 504, body: 'Request timed out' }), /may already be live/);
  });
});

it('bundled MCP server announces the package version and dispatches reference payloads above 10 MiB', { timeout: 20_000 }, async (t) => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../dist/bundle.js', import.meta.url))], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines = createInterface({ input: child.stdout });
  const exited = new Promise(resolve => child.once('exit', resolve));
  t.after(async () => { lines.close(); child.kill(); await exited; });
  child.stderr.resume();
  const responses = lines[Symbol.asyncIterator]();
  const send = message => child.stdin.write(JSON.stringify(message) + '\n');
  const receive = async () => {
    const line = await responses.next();
    assert.equal(line.done, false, 'server closed before responding');
    return JSON.parse(line.value);
  };
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'transport-test', version: '1' },
  } });
  const initialized = await receive();
  assert.equal(initialized.id, 1);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(initialized.result.serverInfo.version, pkg.version);
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  // An unknown tool proves dispatch without invoking a provider or spending money.
  const request = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: {
    name: 'transport_test_unknown', arguments: {
      sourceImagesBase64: Array(3).fill(Buffer.alloc(3 * 1024 * 1024).toString('base64')),
    },
  } };
  assert.ok(Buffer.byteLength(JSON.stringify(request)) > 10 * 1024 * 1024);
  send(request);
  const response = await receive();
  assert.equal(response.id, 2);
  assert.equal(response.error.code, -32602);
  send({ jsonrpc: '2.0', id: 3, method: 'ping' });
  assert.deepEqual(await receive(), { jsonrpc: '2.0', id: 3, result: {} });
});

describe('install-local-plugin host transforms', () => {
  const reviewerSource = [
    '---',
    'name: brand-reviewer',
    'description: Reviews brand assets.',
    'tools: [Read, Grep, Glob, Bash]',
    '---',
    '# Brand Reviewer',
    'Body example kept intact:',
    'tools: [Read, Grep, Glob, Bash]',
    '',
  ].join('\n');
  const writerSource = [
    '---',
    'name: episode-writer',
    'tools: [Read, Grep, Glob, Bash]',
    '---',
    '# Episode Writer',
    '',
  ].join('\n');

  it('strips reviewer tools frontmatter only for .gemini/.antigravity targets, stays idempotent, and rejects concurrent edits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sf-installer-'));
    try {
      const source = join(dir, 'build');
      const geminiTarget = join(dir, '.gemini', 'config', 'plugins', 'social-flow');
      const claudeTarget = join(dir, '.claude', 'plugins', 'social-flow');
      const stateDir = join(dir, 'state');

      mkdirSync(join(source, 'agents'), { recursive: true });
      mkdirSync(join(geminiTarget, 'agents'), { recursive: true });
      mkdirSync(claudeTarget, { recursive: true });

      writeFileSync(join(source, 'agents', 'brand-reviewer.md'), reviewerSource);
      writeFileSync(join(source, 'agents', 'episode-writer.md'), writerSource);
      // Pre-populate raw copy in .gemini to verify migration of an existing installation.
      writeFileSync(join(geminiTarget, 'agents', 'brand-reviewer.md'), reviewerSource);
      writeFileSync(join(geminiTarget, 'agents', 'episode-writer.md'), writerSource);

      const firstPlan = preparePlan(source, [geminiTarget, claudeTarget], stateDir);
      const firstReport = applyPlan(firstPlan, stateDir);
      assert.equal(firstReport.installations[0].updatedFiles, 1);
      assert.ok(firstReport.installations[0].backup);
      assert.equal(firstReport.installations[1].updatedFiles, 2);

      const installedGeminiReviewer = readFileSync(join(geminiTarget, 'agents', 'brand-reviewer.md'), 'utf8');
      assert.ok(!installedGeminiReviewer.startsWith('---\nname: brand-reviewer\ndescription: Reviews brand assets.\ntools:'));
      assert.match(installedGeminiReviewer, /Body example kept intact:\ntools: \[Read, Grep, Glob, Bash\]/);
      assert.equal(readFileSync(join(geminiTarget, 'agents', 'episode-writer.md'), 'utf8'), writerSource);
      assert.equal(readFileSync(join(claudeTarget, 'agents', 'brand-reviewer.md'), 'utf8'), reviewerSource);

      // Repeating prepare + apply is a zero-write no-op.
      const secondPlan = preparePlan(source, [geminiTarget, claudeTarget], stateDir);
      const secondReport = applyPlan(secondPlan, stateDir);
      assert.equal(secondReport.installations[0].updatedFiles, 0);
      assert.equal(secondReport.installations[0].backup, null);
      assert.equal(secondReport.installations[1].updatedFiles, 0);
      assert.equal(secondReport.installations[1].backup, null);

      // Concurrent mutation after prepare is refused before applying changes.
      const thirdPlan = preparePlan(source, [geminiTarget], stateDir);
      writeFileSync(join(geminiTarget, 'agents', 'episode-writer.md'), writerSource + 'drift\n');
      assert.throws(() => applyPlan(thirdPlan, stateDir), /Target changed/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
