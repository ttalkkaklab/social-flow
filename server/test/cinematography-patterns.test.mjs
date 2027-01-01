import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const patternsMod = require('../../skills/storyboard/references/cinematography-patterns.js');
const glossaryMod = require('../../skills/_shared/episode-authoring/glossary.js');
const filmTechniques = require('../../skills/storyboard/references/film-techniques.js');

test('cinematography patterns catalogue maintains unique IDs, valid technique references and compact index', () => {
  const validTechIds = new Set(filmTechniques.entries.map(e => e.id));
  const seenIds = new Set();
  assert.equal(patternsMod.TOPICS.length, 10);
  assert.ok(patternsMod.PATTERNS.length >= 18);

  for (const p of patternsMod.PATTERNS) {
    assert.ok(!seenIds.has(p.id), `duplicate pattern id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(Array.isArray(p.topics) && p.topics.length >= 1, `${p.id}: missing topics`);
    for (const t of p.topics) assert.ok(patternsMod.TOPIC_IDS.includes(t), `${p.id}: unknown topic ${t}`);
    assert.ok(Array.isArray(p.compare) && p.compare.length >= 2, `${p.id}: needs at least 2 conditional comparisons`);
    assert.ok(p.formatNotes?.['16:9'] && p.formatNotes?.['9:16'], `${p.id}: missing 16:9 or 9:16 note`);
    assert.ok(Array.isArray(p.techniques) && p.techniques.length >= 1, `${p.id}: missing techniques`);
    for (const techId of p.techniques) assert.ok(validTechIds.has(techId), `${p.id}: invalid technique ${techId}`);
    assert.ok(Array.isArray(p.caseIds) && p.caseIds.every(id => /^#[0-9]{3}$/.test(id)), `${p.id}: invalid caseIds`);
  }

  const index = patternsMod.listPatternIndex();
  assert.equal(index.version, patternsMod.VERSION);
  assert.equal(index.topics.length, 10);
  assert.ok(index.topics.every(t => t.patternCount >= 2));
  assert.ok(Buffer.byteLength(JSON.stringify(index), 'utf8') < 1536, 'pattern index should stay under 1.5 KB');
});

test('queryPatterns bounds results, isolates requested format and rejects unknown inputs', () => {
  const index = patternsMod.queryPatterns({});
  assert.equal(index.topics.length, 10);

  const portrait = patternsMod.queryPatterns({ topic: 'relational_fracture', format: '9:16' });
  assert.equal(portrait.topic, 'relational_fracture');
  assert.equal(portrait.format, '9:16');
  assert.ok(portrait.patterns.length >= 1 && portrait.patterns.length <= 3);
  for (const p of portrait.patterns) {
    assert.equal(typeof p.formatNote, 'string');
    assert.equal('formatNotes' in p, false);
  }

  const capped = patternsMod.queryPatterns({ topic: 'relational_fracture', limit: 1 });
  assert.equal(capped.patterns.length, 1);
  assert.ok(capped.totalMatched >= 2);
  assert.ok(capped.patterns[0].formatNotes['16:9'] && capped.patterns[0].formatNotes['9:16']);

  assert.throws(() => patternsMod.queryPatterns({ topic: 'nonexistent' }), /glossary_pattern_topic_invalid/);
  assert.throws(() => patternsMod.queryPatterns({ topic: 'void_isolation', format: '4:3' }), /glossary_pattern_format_invalid/);
});

test('readGlossary preserves legacy {} payload exactly while supporting opt-in pattern lookup', () => {
  const legacyNoArg = glossaryMod.readGlossary();
  const legacyEmpty = glossaryMod.readGlossary({});
  assert.deepEqual(Object.keys(legacyNoArg), ['styles', 'techniques', 'guides', 'story', 'sound', 'composition']);
  assert.deepEqual(legacyEmpty, legacyNoArg);
  assert.ok(Array.isArray(legacyNoArg.story) && legacyNoArg.story.length >= 3);

  const index = glossaryMod.readGlossary({ section: 'patterns' });
  assert.equal(index.version, patternsMod.VERSION);
  assert.equal(index.topics.length, 10);
});
