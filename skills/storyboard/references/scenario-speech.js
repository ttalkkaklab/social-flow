'use strict';

const {orderedPerformance} = require('./story-performance.js');
const {playbackEntries} = require('./shot-direction.js');

// These scripts allow cuts between adjacent characters without a space. Keep
// space-delimited words intact elsewhere so “a part” cannot match “apart”.
const unspaced = /([\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}])/u;
function speechWords(text) {
  return (text.normalize('NFC').match(/[\p{L}\p{M}\p{N}]+|[^\s]/gu) || [])
    .flatMap(token => token.split(unspaced).filter(Boolean));
}

// A source line may supply an explicit pronunciation of a printed seat,
// name or number. Never derive one by rewriting the board's own words.
function spokenForm(event) {
  return typeof event.tts==='string' && event.tts.trim() ? event.tts : event.text;
}

// Match the words the soundtrack receives, including repeats. A change of shot may
// split a line; a delivery or speaker change may not silently absorb its words.
function compareScenarioSpeech(beats, board) {
  if (!beats.length || beats.some(beat => {
    if (beat?.item === 'CTA' && (beat.events == null || Array.isArray(beat.events) && !beat.events.length)) return false;
    return !Array.isArray(beat?.events) || !beat.events.length || beat.events.some(e => !e ||
      !['action','dialogue','narration'].includes(e.kind) || typeof e.text !== 'string' || !e.text.trim());
  })) return null;
  const expected = beats.flatMap((beat, i) => orderedPerformance(beat.events || [])
    .filter(({e}) => ['dialogue', 'narration'].includes(e.kind))
    .map(({e, j}) => ({beat:i + 1, event:j + 1, speaker:e.character, delivery:e.delivery, voiceoverKind:e.voiceoverKind, optional:beat.item === 'CTA', text:spokenForm(e)})));
  const narrator = board.SB_DOC?.narratorCharacterId;
  const spoken = playbackEntries(Array.isArray(board.SCENES) ? board.SCENES : [])
    .filter(({s, unscheduled}) => !unscheduled && s.type !== 'outro' && s.beat !== 'cta')
    .flatMap(({s, i}) => {
      const lines = Array.isArray(s.narration) ? s.narration : [];
      const groups = new Set((Array.isArray(s.performance) ? s.performance : [])
        .filter(e => ['dialogue','narration'].includes(e?.kind)).map(e => e.group));
      for (let g = 1; g <= lines.length; g++) groups.add(g);
      return [...groups].flatMap(group => {
        const n = lines[group - 1];
        if (typeof n?.tts !== 'string' || !n.tts.trim()) return [];
        const speaker = n.speaker || narrator;
        const delivery = n.delivery || (narrator && speaker === narrator ? 'voiceover' : 'on_screen');
        return [{shot:i + 1, shotId:s.id, speaker, delivery, voiceoverKind:n.voiceoverKind, text:n.tts}];
      });
    });
  const tokens = spoken.flatMap(line => speechWords(line.text).map(word => ({word, line})));
  const starts = new Map();
  for (const [i, token] of tokens.entries()) {
    if (!starts.has(token.word)) starts.set(token.word, []);
    starts.get(token.word).push(i);
  }
  let next = 0;
  const claimed = new Set(), findings = [];
  // Optional CTA words may account for otherwise extra speech but never consume
  // an occurrence needed by the narrative or move its order cursor.
  for (const line of [...expected.filter(l => !l.optional), ...expected.filter(l => l.optional)]) {
    const target = speechWords(line.text);
    const candidates = (starts.get(target[0]) || []).filter(start => target.every((word, offset) => {
      const token = tokens[start + offset];
      return token?.word === word && !claimed.has(start + offset) &&
        (!line.speaker || token.line.speaker === line.speaker) && (!line.delivery || token.line.delivery === line.delivery) &&
        (!line.voiceoverKind || token.line.voiceoverKind === line.voiceoverKind);
    }));
    const position = candidates.find(start => start >= next) ?? candidates[0];
    if (position === undefined) {
      if (!line.optional) findings.push({code:'missing_or_changed', ...line});
      continue;
    }
    if (!line.optional && position < next) findings.push({code:'out_of_order', ...line, shot:tokens[position].line.shot, shotId:tokens[position].line.shotId});
    for (let i = position; i < position + target.length; i++) claimed.add(i);
    if (!line.optional) next = Math.max(next, position + target.length);
  }
  const unmatched = new Set(tokens.filter((_, i) => !claimed.has(i)).map(token => token.line));
  for (const line of unmatched) findings.push({code:'unexpected_words', ...line});
  return {status:findings.length ? 'different' : 'matched', expected:expected.filter(line => !line.optional).length, recorded:spoken.length, findings};
}

function speechFindings(comparison) {
  return (comparison?.findings || []).map(row => ({
    level:'warn', where:row.shot ? 'shot ' + row.shot + (row.shotId ? ' (' + row.shotId + ')' : '') : 'scenario beat ' + row.beat + ', event ' + row.event,
    what:'scenario_speech.' + row.code + ' · ' + [row.speaker, row.delivery, row.text].filter(Boolean).join(' · '),
  }));
}

module.exports = {compareScenarioSpeech, speechFindings, speechWords, spokenForm};
