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

// The event or board line a compared row came from. Hidden from a spread, so findings keep their shape.
const from = (row, source) => Object.defineProperty(row, 'source', {value:source});

// Match the words the soundtrack receives, including repeats. A change of shot may
// split a line; a delivery or speaker change may not silently absorb its words.
function align(beats, board) {
  if (!beats.length || beats.some(beat => {
    if (beat?.item === 'CTA' && (beat.events == null || Array.isArray(beat.events) && !beat.events.length)) return false;
    return !Array.isArray(beat?.events) || !beat.events.length || beat.events.some(e => !e ||
      !['action','dialogue','narration'].includes(e.kind) || typeof e.text !== 'string' || !e.text.trim());
  })) return null;
  const expected = beats.flatMap((beat, i) => orderedPerformance(beat.events || [])
    .filter(({e}) => ['dialogue', 'narration'].includes(e.kind))
    .map(({e, j}) => from({beat:i + 1, event:j + 1, speaker:e.character, delivery:e.delivery, voiceoverKind:e.voiceoverKind, optional:beat.item === 'CTA', text:spokenForm(e)}, e)));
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
        return [from({shot:i + 1, shotId:s.id, speaker, delivery, voiceoverKind:n.voiceoverKind, text:n.tts}, n)];
      });
    });
  const tokens = spoken.flatMap(line => speechWords(line.text).map(word => ({word, line})));
  const starts = new Map();
  for (const [i, token] of tokens.entries()) {
    if (!starts.has(token.word)) starts.set(token.word, []);
    starts.get(token.word).push(i);
  }
  let next = 0;
  const claimed = new Set(), findings = [], links = new Map();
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
    links.set(line, new Set(tokens.slice(position, position + target.length).map(token => token.line)));
    if (!line.optional) next = Math.max(next, position + target.length);
  }
  const unmatched = new Set(tokens.filter((_, i) => !claimed.has(i)).map(token => token.line));
  for (const line of unmatched) findings.push({code:'unexpected_words', ...line});
  return {expected, spoken, findings, links};
}

function compareScenarioSpeech(beats, board) {
  const found = align(beats, board);
  return found && {status:found.findings.length ? 'different' : 'matched', expected:found.expected.filter(line => !line.optional).length,
    recorded:found.spoken.length, findings:found.findings};
}

function speechFindings(comparison) {
  return (comparison?.findings || []).map(row => ({
    level:'warn', where:row.shot ? 'shot ' + row.shot + (row.shotId ? ' (' + row.shotId + ')' : '') : 'scenario beat ' + row.beat + ', event ' + row.event,
    what:'scenario_speech.' + row.code + ' · ' + [row.speaker, row.delivery, row.text].filter(Boolean).join(' · '),
  }));
}

// All writer delivery notes on a spoken event, in priority order, deduplicated.
function deliveryNotes(event) {
  return [...new Set(
    [event?.acting?.vocal, event?.acting?.direction, event?.direction]
      .filter(value => typeof value === 'string' && value.trim())
      .map(value => value.trim())
  )];
}

// How the writer wants a spoken event said. Older manuscripts keep it on the event itself.
function deliveryNote(event) {
  return deliveryNotes(event)[0];
}

// Summarize the voice direction recorded on a single board line, or null when missing.
function boardDelivery(line) {
  const parts = [line?.acting?.direction, line?.acting?.vocal]
    .filter(value => typeof value === 'string' && value.trim())
    .map(value => value.trim());
  if (Array.isArray(line?.acting?.tags) && line.acting.tags.length) {
    const tags = line.acting.tags.filter(t => typeof t === 'string' && t.trim()).map(t => t.trim());
    if (tags.length) parts.push('[' + tags.join(', ') + ']');
  }
  return parts.length ? [...new Set(parts)].join(' / ') : null;
}

// Find the writer's delivery notes where any matched line lacks its direction,
// and pair each noted event with its matched board lines (or an empty list when a
// required line is missing on the board) so directors and reviewers can verify that
// the intended tone survived. Split and repeated lines stay visible.
// Unmatched events are not counted in `noted` or `open`.
function openDelivery(beats, board) {
  const found = align(beats, board);
  const noted = found?.expected.filter(row => deliveryNotes(row.source).length);
  if (!noted?.length) return null;
  const signature = row => (row.speaker || '') + '\0' + speechWords(row.text).join(' ');
  const counts = new Map();
  for (const row of found.expected) {
    const sig = signature(row);
    counts.set(sig, (counts.get(sig) || 0) + 1);
  }
  const open = [], pairs = [];
  let matched = 0;
  for (const row of noted) {
    const lines = [...(found.links.get(row) || [])];
    const sourceNotes = deliveryNotes(row.source);
    if (lines.length || !row.optional) {
      pairs.push({
        beat: row.beat,
        event: row.event,
        ...(row.source.key ? {key: row.source.key} : {}),
        speaker: row.speaker,
        sourceNotes,
        lines: lines.map(line => ({shot: line.shotId, line: line.source.id ?? null, boardDirection: boardDelivery(line.source)})),
        repeated: (counts.get(signature(row)) || 0) > 1,
      });
    }
    if (!lines.length) continue;
    matched++;
    // Count a split event once and point the director to its first undirected line.
    const missing = lines.find(({source}) => typeof source.acting?.direction !== 'string' || !source.acting.direction.trim());
    if (missing)
      open.push({shot:missing.shotId, line:missing.source.id, ...(row.source.key ? {key:row.source.key} : {}), speaker:row.speaker, note:sourceNotes[0]});
  }
  return {noted:matched, open, pairs};
}

module.exports = {compareScenarioSpeech, speechFindings, speechWords, spokenForm, openDelivery, deliveryNote, deliveryNotes, boardDelivery};
