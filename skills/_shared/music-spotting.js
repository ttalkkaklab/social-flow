'use strict';

// Each span as the cards it plays over. An entrance at a card's end starts on the next card.
function spanRanges(board) {
  const shots = Array.isArray(board?.SCENES) ? board.SCENES : [];
  const spans = Array.isArray(board?.MUSIC?.$timeline) ? board.MUSIC.$timeline : [];
  const {order} = compareSpans(shots);
  const at = id => shots.findIndex(shot => shot?.id === id);
  return spans.flatMap(span => {
    let first = at(span?.start?.shotId), last = at(span?.end?.shotId);
    if (first < 0 || last < 0) return [];
    if (span.start.atSeconds === 'end') first++;
    if (span.end.atSeconds === 0) last--;
    return [{ cue: span.cue, first, last, span }];
  }).sort((a, b) => order(a.span,b.span));
}

// Keep shot context local. Start/end anchors are half-open, including at a cut.
function intentTrace(board) {
  const shots = board.SCENES ?? [];
  const rows = shots.map(card => ({
    shotId:card.id, scene:card.scene, feel:card.shot?.feel || null, info:card.shot?.info || null,
    missing:['feel','info'].filter(key => !card.shot?.[key]?.trim?.()),
    dialogue:(Array.isArray(card.narration) ? card.narration : []).map(line => line?.tts).filter(Boolean),
    locationSound:card.sound?.diegetic, effects:card.sound?.effects,
    take:card.visual?.video?.clip ?? card.visual?.reuse?.clip ?? card.visual?.clip,
  }));
  const passages = spanRanges(board).map(({span,first,last}) => ({
    id:span.id, cue:span.cue, perspective:span.perspective, audienceChange:span.audienceChange,
    trigger:span.trigger, section:span.section, sourceStartSeconds:span.sourceStartSeconds ?? 0,
    placement:anchorState(span), before:rows[first-1]?.shotId, after:rows[last+1]?.shotId,
    rows:rows.slice(first,last+1).map((row,i) => ({
      ...row, from:row.shotId === span.start.shotId ? span.start.atSeconds : 0,
      to:row.shotId === span.end.shotId ? span.end.atSeconds : 'end',
      action:i ? 'continue or vary within the same recording' : 'enter',
    })),
  }));
  return { rows, passages, soundTiming:'Shot context only. Locate speech and effects in the selected take.' };
}

function compareSpans(shots) {
  const index = new Map(shots.map((shot,i) => [shot.id,i]));
  const edge = a => [index.get(a.shotId) + Number(a.atSeconds === 'end'), a.atSeconds === 'end' ? 0 : a.atSeconds];
  const compare = (a,b) => edge(a)[0] - edge(b)[0] || edge(a)[1] - edge(b)[1];
  return {compare, order:(a,b) => compare(a.start,b.start) || compare(a.end,b.end) ||
    (a.id === b.id ? 0 : a.id < b.id ? -1 : 1)};
}

function sceneCueLookup(board) {
  const shots = Array.isArray(board?.SCENES) ? board.SCENES : [];
  const ranges = spanRanges(board);
  return no => {
    const cards = shots.flatMap((shot, index) => shot?.scene === no ? [index] : []);
    return [...new Set(ranges.filter(range => cards.some(index => index >= range.first && index <= range.last)).map(range => range.cue))];
  };
}

// How far a span's anchors are settled. A span with a trigger that sits on cuts is a plan: no take
// is measured yet, and its entrance and release inside those shots follow the trigger.
function anchorState(span) {
  if (span?.coverage === 'whole_scene') return 'whole_scene';
  const onCut = anchor => anchor?.atSeconds === 0 || anchor?.atSeconds === 'end';
  return onCut(span?.start) && onCut(span?.end) ? 'planned' : 'measured';
}
const PLACEMENT = {
  whole_scene: 'whole scene',
  measured: 'measured',
  planned: 'planned: it holds whole shots until the take is measured, and the entrance and release inside them follow the trigger',
};

// What each span plays over, for the spotter to read against its reason: the cards, the spoken
// lines under the music and the bars of the recording it asks for.
function spanPlays(board) {
  const shots = Array.isArray(board?.SCENES) ? board.SCENES : [];
  return spanRanges(board).map(({ cue, first, last, span }) => {
    const cards = shots.slice(first, last + 1);
    const card = shot => [shot?.id, shot?.summary, shot?.sound?.diegetic ? `[sound: ${shot.sound.diegetic}]` : ''].filter(Boolean).join(' ');
    return { span: span.id, cue, scenes: [...new Set(cards.map(shot => shot?.scene).filter(Number.isInteger))],
      from: span.start, to: span.end, placement: PLACEMENT[anchorState(span)], ...(span.trigger ? { trigger: span.trigger } : {}),
      shots: cards.length, opensOn: card(cards[0]), ...(cards.length > 1 ? { closesOn: card(cards[cards.length - 1]) } : {}),
      underLines: cards.flatMap(shot => (Array.isArray(shot?.narration) ? shot.narration : [])
        .filter(line => typeof line?.tts === 'string' && line.tts.trim()).map(line => `${shot.id} ${line.speaker ?? 'narrator'}: ${line.tts.trim()}`)),
      bars: span.section ?? (span.sourceStartSeconds ? `from ${span.sourceStartSeconds}s of the recording` : "from the recording's first bar"),
      fadeInSeconds: span.fadeInSeconds ?? 0, fadeOutSeconds: span.fadeOutSeconds ?? 0 };
  });
}

// Use the downloaded bytes that were auditioned with the picture, including on
// the library review page. Symlinks must still resolve inside this storyboard.
function selectedRecording(cue, directory) {
  const fs = require('node:fs'), path = require('node:path'), {createHash} = require('node:crypto');
  const {songId, file: relative, sha256} = cue.recording;
  const provider = cue.recording.provider === 'lyria' ? 'Lyria' : 'ACE';
  if (cue.asset || typeof songId !== 'string' || !songId.trim() || typeof relative !== 'string' || path.isAbsolute(relative))
    throw new Error(`Invalid selected ${provider} recording`);
  const root = fs.realpathSync(directory), file = fs.realpathSync(path.resolve(root, relative));
  if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile() ||
      createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== sha256)
    throw new Error(`Selected ${provider} file changed or is outside the storyboard`);
  return file;
}

// A named in-world recording is added in the edit. The take supplies its physical cause and reaction.
function sceneMusicSources(board, scene) {
  if (!board?.MUSIC || !Number.isInteger(scene)) return [];
  const used = new Set(sceneCueLookup(board)(scene));
  const sources = new Set(Object.entries(board.MUSIC)
    .filter(([name, cue]) => cue?.identity?.worldSource && (used.has(name) || cue.identity.sourceScenes?.includes(scene)))
    .map(([, cue]) => cue.identity.worldSource));
  return [...sources];
}

function sourceMusicDirection(board, scene) {
  return sceneMusicSources(board, scene).map(source => `For ${source}, capture the physical handling and listener reactions. Leave its song silent for the editor.`).join(' ');
}

// What each role asks of the recording. The cue's own direction opens the brief and these follow it. The spot decides where it plays.
const ROLE_BRIEF = {
  leitmotif: cue => `Leitmotif for ${cue.identity.motifSubject}: state one short motif of three to six notes early and keep its rhythm and timbre recognizable.`,
  ostinato: () => 'Ostinato: one repeating figure of one or two bars; add or drop layers to shift tension and end cleanly.',
  underscore: () => 'Underscore: supports the scene behind the action without taking focus.',
  feature: () => 'Feature: leads a passage without lines from the foreground.',
  stinger: () => 'Stinger: isolated one-shot accents hitting on the first sample and decaying cleanly to silence within three seconds, with two seconds of silence between them. No intro or bed.',
};
// Role cues kept in the provider prompt. Underscore and feature govern mix placement rather than adding stock filler.
const SCORE_ROLE_BRIEF = {
  leitmotif: () => 'State one short recognizable motif early and preserve its rhythm and timbre on each return.',
  ostinato: () => 'Repeating 1-2 bar rhythmic figure; add or drop layers to shift tension and end cleanly.',
  stinger: () => 'Isolated one-shot accents hitting immediately and decaying cleanly within three seconds, separated by two seconds of silence. No intro or bed.',
};
const DIRECTION_LABELS = { style: 'Style', instruments: 'Instruments', tempo: 'Tempo', mood: 'Mood', shape: 'Shape', dialogueSpace: 'Room for speech' };
const stop = text => /[.!?]$/.test(text.trim()) ? text.trim() : text.trim() + '.';
// The board adds one short speech-clearance note only when no authored dialogueSpace already says it.
const speechRoom = (board, name) => {
  const cue = board.MUSIC[name];
  if (cue.lyrics || (typeof cue.direction?.dialogueSpace === 'string' && cue.direction.dialogueSpace.trim())) return '';
  return spanPlays(board).some(play => play.cue === name && play.underLines.length)
    ? 'Leave the vocal range clear under spoken lines.' : '';
};
// Who is heard. The words of a sung cue travel as lyrics, apart from the brief.
const voiceLine = ({ lyrics, direction }) => lyrics ? `Sung${direction?.vocal ? ': ' + stop(direction.vocal) : '.'} The words are supplied as lyrics.` : 'Instrumental only, no singing or spoken words.';
// A sung cue, or one whose role is to lead, plays in front: the builder renders its spans near the level of the film's own sound.
const inFront = cue => Boolean(cue?.lyrics || cue?.identity?.roles?.includes('feature'));

// The music brief of a storyboard cue as the spotting report shows it: its direction, what its roles need, then its sections.
function cueBrief(board, name) {
  const cue = board?.MUSIC?.[name];
  if (!cue || typeof cue !== 'object' || String(name).startsWith('$')) return null;
  const roles = (cue.identity?.roles ?? []).filter(role => ROLE_BRIEF[role]);
  const source = cue.identity?.worldSource;
  // The bars each entrance names, once each, so one recording holds every return the story plays.
  const entrances = spanRanges(board).filter(range => range.cue === name);
  const sections = entrances.some(({span}) => span.section)
    ? entrances.map(({span}) => span.section || 'the opening bars') : [];
  const prompt = [...Object.entries(DIRECTION_LABELS).flatMap(([key, label]) => typeof cue.direction?.[key] === 'string' ? [`${label}: ${stop(cue.direction[key])}`] : []),
    ...Object.keys(ROLE_BRIEF).filter(role => roles.includes(role)).map(role => ROLE_BRIEF[role](cue)), source ? `Heard in the scene from ${source}.` : '',
    speechRoom(board, name),
    sections.length ? `Sections of the one recording, in story order: ${sections.map((text, i) => `(${i + 1}) ${text.trim().replace(/[.!?]$/, '')}`).join('; ')}.` : '',
    cue.lyrics || (roles.length && !source) ? voiceLine(cue) : ''].filter(Boolean).join(' ');
  return prompt ? { roles, prompt, ...(cue.recording ? { recording: cue.recording } : {}) } : null;
}

// Frozen on 2026-12-24. Audition evidence ids hash this text (music-evidence.js), so a reworded brief would send
// every auditioned passage back to unverified. Do not edit: Lyria gets cueBrief and scorePrompt below.
const EVIDENCE_ROLES = {
  leitmotif: cue => `Leitmotif for ${cue.identity.motifSubject}: state one short motif of three to six notes alone in the opening bars and keep its pitches, rhythm and instrument recognizable to the end.`,
  ostinato: () => 'Ostinato: one figure of one or two bars repeated from the first beat with no new melody. Add or drop layers to change the tension and end on a clean stop.',
  // A bed that carries a motif keeps it out of the voices' way; a bed alone has no lead line at all.
  underscore: cue => cue.identity.roles.includes('leitmotif')
    ? 'Underscore: where lines are spoken the motif continues as a restrained bed, played softly and outside the vocal range.'
    : 'Underscore: a restrained bed that stays under speech, with no lead melody in the vocal range and even dynamics that hold through a fade at either end.',
  stinger: () => 'Stinger: isolated one-shot accents, each starting on its first sample and decaying to silence within three seconds, with two seconds of silence between them. No intro, bed or rhythm.',
};
const EVIDENCE_LABELS = { mood: 'Mood', instruments: 'Instruments', tempo: 'Tempo', shape: 'Shape', dialogueSpace: 'Room for speech' };

function evidenceBrief(board, name) {
  const cue = board?.MUSIC?.[name];
  if (!cue || typeof cue !== 'object' || String(name).startsWith('$')) return null;
  const roles = (cue.identity?.roles ?? []).filter(role => EVIDENCE_ROLES[role]);
  const source = cue.identity?.worldSource;
  const stop = text => /[.!?]$/.test(text.trim()) ? text.trim() : text.trim() + '.';
  // The bars each entrance names, once each, so one recording holds every return the story plays.
  const entrances = spanRanges(board).filter(range => range.cue === name);
  const sections = entrances.some(({span}) => span.section)
    ? entrances.map(({span}) => span.section || 'the opening bars') : [];
  const prompt = [...Object.keys(EVIDENCE_ROLES).filter(role => roles.includes(role)).map(role => EVIDENCE_ROLES[role](cue)), source ? `Heard in the scene from ${source}.` : '',
    ...Object.entries(EVIDENCE_LABELS).flatMap(([key, label]) => typeof cue.direction?.[key] === 'string' ? [`${label}: ${stop(cue.direction[key])}`] : []),
    sections.length ? `Sections of the one recording, in story order: ${sections.map((text, i) => `(${i + 1}) ${text.trim().replace(/[.!?]$/, '')}`).join('; ')}.` : '',
    roles.length && !source ? 'Instrumental, no voices.' : ''].filter(Boolean).join(' ');
  return prompt ? { roles, prompt, ...(cue.recording ? { recording: cue.recording } : {}) } : null;
}

// The music brief of a planned audience effect, found by its sound name or its effect id: the words
// its plan recorded, as the board read hands them over.
function audienceBrief(board, name) {
  for (const shot of Array.isArray(board?.SCENES) ? board.SCENES : []) for (const effect of Array.isArray(shot?.sound?.effects) ? shot.sound.effects : []) {
    if (!effect?.audience || (effect.sfx !== name && effect.id !== name)) continue;
    const entry = Object.hasOwn(board.SFX || {}, effect.sfx) ? board.SFX[effect.sfx] : undefined;
    const prompt = entry?.prompt || effect.description;
    if (typeof prompt === 'string' && prompt.trim())
      return { prompt: prompt.trim(), effect: { shotId: shot.id, id: effect.id, sfx: effect.sfx }, ...(entry?.recording ? { recording: entry.recording } : {}) };
  }
  return null;
}

module.exports = { intentTrace, compareSpans, spanRanges, sceneCueLookup, spanPlays, anchorState, selectedRecording, sceneMusicSources, sourceMusicDirection, cueBrief, evidenceBrief, inFront, audienceBrief };

// Simulate the complete edit before the board writer takes its revision lock.
// Derive ownership from actual intervals, including on older hand-edited boards.
function passageEdit(board, batch, legacySpots) {
  const shots = board.SCENES ?? [];
  const {compare,order} = compareSpans(shots);
  const ranges = timeline => spanRanges({SCENES:shots, MUSIC:{$timeline:timeline}}).map(({span,first,last}) => ({
    span, owners:[...new Set(shots.slice(first,last+1).map(card => card.scene))],
  }));
  const current = board.MUSIC?.$timeline ?? [];
  const old = ranges(current);
  if ((legacySpots?.length || batch) && (old.length !== current.length || new Set(current.map(s=>s.id)).size !== current.length))
    throw new Error('story_music: resolve invalid existing anchors or duplicate IDs first');
  const fail = message => { throw new Error('story_music: '+message); };
  if (!batch) {
    const changed = new Set();
    for (const spot of legacySpots ?? []) {
      for (const no of spot.scenes) {
        if (changed.has(no) && (!spot.id || (legacySpots ?? []).some(other => !other.id && other.scenes.includes(no))))
          fail('use replacePassages for multiple edits to one scene');
        changed.add(no);
      }
      const hits = old.filter(r => r.owners.some(no => spot.scenes.includes(no)));
      if (hits.some(r => r.owners.length > 1 || board.MUSIC[r.span.cue]?.recording) ||
          (!spot.id && hits.length > 1)) fail('use replacePassages for shared, recorded or multiple spans');
    }
    return;
  }
  const {removeIds = [], upserts = [], dryDecisions = []} = batch;
  const unique = ids => new Set(ids).size === ids.length;
  const ids = [...removeIds,...upserts.map(s => s.id)];
  if (!unique(ids) || !unique(dryDecisions.map(s => s.scene))) fail('duplicate passage or dry decision');
  if (removeIds.some(id => !current.some(s => s.id === id))) fail('unknown removal');
  const touched = new Set(dryDecisions.map(d => d.scene));
  for (const row of old) if (ids.includes(row.span.id)) for (const no of row.owners) touched.add(no);
  return {
    keep:current.filter(s => !ids.includes(s.id)),
    rebuild(scenes,timeline) {
      timeline.sort(order);
      const rows = ranges(timeline);
      if (rows.length !== timeline.length) fail('unresolved passage anchors');
      for (const [i,{span,owners}] of rows.entries()) {
        if (!owners.length || compare(span.start,span.end) >= 0) fail('empty or reversed span '+span.id);
        if (i && compare(rows[i-1].span.end,span.start) > 0) fail('overlapping passages '+rows[i-1].span.id+' and '+span.id);
        const input = upserts.find(s => s.id === span.id);
        if (!input) continue;
        if (JSON.stringify(input.scenes) !== JSON.stringify(owners)) fail('declared scenes differ from passage '+span.id);
        for (const no of owners) touched.add(no);
      }
      for (const no of touched) if (!scenes.some(s => s.no === no)) fail('unknown owner '+no);
      return scenes.map(scene => {
        if (!touched.has(scene.no)) return scene;
        const dry = dryDecisions.find(d => d.scene === scene.no);
        const owned = rows.filter(r => r.owners.includes(scene.no)).map(r => r.span);
        if (dry && owned.length) fail('dry decision conflicts with music in scene '+scene.no);
        if (dry) return {...scene,music:{decision:dry.decision,reason:dry.reason}};
        if (!owned.length) fail('missing decision for emptied scene '+scene.no);
        return {...scene,music:{decision:'score',reason:owned.map(s=>s.reason).join(' '),
          span:owned[0].id,spans:owned.map(s=>s.id)}};
      });
    },
  };
}
module.exports.passageEdit = passageEdit;

// The author translates each turn into audible action. Local notes, names,
// dialogue, prop labels and raw section descriptions never become instructions.
function scorePrompt(board,name,turns) {
  const cue = board.MUSIC[name];
  const {roles = [], worldSource} = cue.identity;
  const pieces = Object.keys(SCORE_ROLE_BRIEF).filter(role=>roles.includes(role)).map(role => SCORE_ROLE_BRIEF[role](cue));
  if (worldSource) pieces.push('Source music heard within the scene.');
  const fields = Object.keys(DIRECTION_LABELS).flatMap(key=>cue.direction?.[key] ? [cue.direction[key]] : []);
  const passages = intentTrace(board).passages.filter(p=>p.cue === name);
  const phrases = [], lengths = [];
  const shots = new Map((board.SCENES ?? []).map(s=>[s.id,s]));
  const normalized = s=>s.normalize('NFKC').replace(/\s+/g,' ').trim();
  const privateWords = (board.SCENES ?? []).flatMap(s=>(s.narration ?? []).flatMap(l=>[l.tts,l.speaker]))
    .filter(s=>typeof s==='string' && s.trim()).map(s=>normalized(s).toLowerCase());
  const words = s=>normalized(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const unsafe = s=>typeof s !== 'string' || /[<>{}\[\]"“”‘「」『』«»\x00-\x1f\u200b-\u200f]|(?:^|\s)'[^']+'/u.test(s.normalize('NFKC')) ||
    privateWords.some(w=>{
      const phrase = words(w), text = words(s);
      if (!phrase) return false;
      return text === phrase || ((phrase.includes(' ') || phrase.length > 3) && (' '+text+' ').includes(' '+phrase+' '));
    });
  if ([...fields,...(cue.direction?.vocal ? [cue.direction.vocal] : [])].some(unsafe) || turns.some(t=>unsafe(t.action))) return {problem:'protected_text'};
  if (turns.some(t=>!passages.some(p=>p.id===t.spanId))) return {problem:'unknown_span'};
  for (const [index,p] of passages.entries()) {
    const entries = [];
    for (const t of turns.filter(t=>t.spanId===p.id)) {
      const i = p.rows.findIndex(row=>row.shotId===t.shotId);
      const row = p.rows[i];
      const limit = shots.get(t.shotId)?.duration;
      if (!row || (limit && row.to === 'end' && t.atSeconds >= limit) || t.atSeconds < row.from || (row.to !== 'end' && t.atSeconds >= row.to)) return {problem:'turn_outside_span'};
      const elapsed = p.rows.slice(0,i).reduce((n,r)=>n+(shots.get(r.shotId)?.duration ?? NaN)-r.from,0)+t.atSeconds-row.from;
      entries.push({i,t,elapsed});
    }
    entries.sort((a,b)=>a.i-b.i || a.t.atSeconds-b.t.atSeconds);
    if ((p.section || passages.length > 1 || p.rows.length > 1) && !entries.length) return {problem:'describe_occurrence'};
    // What the passage plays for, on the clock the board carries: the joined film's when music_plan names one.
    const seconds = p.rows.reduce((n,r)=>n+(r.to === 'end' ? shots.get(r.shotId)?.duration ?? NaN : r.to)-r.from,0);
    // A card nobody gave a length has none until its take is joined.
    lengths.push({span:p.id,use:entries[0]?.t.use ?? 'statement',...(Number.isFinite(seconds) ? {seconds:Number(seconds.toFixed(3))} : {}),sourceStartSeconds:p.sourceStartSeconds});
    if (entries.length) {
      const use = entries[0].t.use ?? 'statement';
      if ((index && !entries[0].t.use) || (!index && use !== 'statement') || entries.slice(1).some(e=>e.t.use)) return {problem:'invalid_return'};
      const label = use === 'replay' ? 'Reuse existing bars without composing another section' :
        use === 'variation' ? 'Vary the earlier phrase' : 'State the phrase';
      const actions = entries.map(({t,elapsed})=> (Number.isFinite(elapsed) ? 'around '+Number(elapsed.toFixed(3))+' s into this passage' : 'next')+', '+normalized(t.action));
      phrases.push(label+': '+actions.join('; ')+'.');
    }
  }
  const prompt = [...fields.map(s=>normalized(s).replace(/[.!?]*$/,'.')),...pieces,speechRoom(board,name),...phrases,voiceLine(cue)].filter(Boolean).join(' ');
  // The recording has to hold every statement and variation one after another, and any one passage from where it starts in the file.
  const composed = lengths.filter(l=>l.use !== 'replay').reduce((n,l)=>n+(l.seconds ?? NaN),0);
  const minimumSeconds = Math.max(composed,...lengths.map(l=>l.sourceStartSeconds+(l.seconds ?? NaN)));
  return {prompt,lengths:{passages:lengths.map(({sourceStartSeconds,...l})=>l),...(Number.isFinite(minimumSeconds) ? {minimumSeconds:Number(minimumSeconds.toFixed(3))} : {})}};
}
module.exports.scorePrompt = scorePrompt;
