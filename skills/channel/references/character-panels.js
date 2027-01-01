'use strict';

// Media diagnostics, not a creative approval gate. Never infer a slot from a scene image.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { identityCharacter } = require('../../_shared/character-identity.js');
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const SLOT_LABELS = { front: '정면', side: '측면', back: '후면', face: '얼굴' };
const SPECS = { front: { ratio: 2 / 3, min: .80, max: .90 }, side: { ratio: 2 / 3, min: .80, max: .90 }, back: { ratio: 2 / 3, min: .80, max: .90 }, face: { ratio: 1, min: .60, max: .75 } };
const sheetViews = ['face', 'front', 'side', 'back'];
function localFile(folder, name) {
  if (typeof name !== 'string' || !name || path.isAbsolute(name)) return null;
  const file = path.resolve(folder, name);
  try {
    const relative = path.relative(fs.realpathSync(folder), fs.realpathSync(file));
    return relative && !relative.startsWith('..') && !path.isAbsolute(relative) && fs.statSync(file).isFile() ? file : null;
  } catch { return null; }
}
// Originals may be registered below the character root. A nested image
// belongs to the root only when its manifest names that exact local file.
function panelRegistration(file) {
  const parent = path.dirname(file);
  let folder = parent;
  while (path.basename(path.dirname(folder)) !== 'characters' || path.basename(path.dirname(path.dirname(folder))) !== 'assets') {
    if (path.dirname(folder) === folder) { folder = parent; break; }
    folder = path.dirname(folder);
  }
  try {
    const {panels} = JSON.parse(fs.readFileSync(path.join(folder, 'panels.json'), 'utf8'));
    for (const [view, panel] of Object.entries(panels ?? {})) {
      const source = localFile(folder, panel?.file);
      if (source && fs.realpathSync(source) === fs.realpathSync(file))
        return {folder, view, wardrobe:panel.wardrobe};
    }
  } catch { /* An unregistered file keeps its legacy handling. */ }
}
function dimensions(file) {
  const data = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] }));
  const { width, height } = data.streams?.[0] || {};
  if (!(width > 0 && height > 0)) throw new Error('Unreadable image dimensions');
  return { width, height };
}
function inspectPanels(folder, fallback = {}) {
  const findings = [], slots = {}, measurements = {};
  const warn = (domain, message, messageKo) => findings.push({ domain, message, messageKo });
  let manifest;
  const manifestFile = path.join(folder, 'panels.json');
  if (fs.existsSync(manifestFile)) {
    try {
      const safe = localFile(folder, 'panels.json');
      if (!safe) throw new Error('unsafe manifest path');
      manifest = JSON.parse(fs.readFileSync(safe, 'utf8'));
      if (manifest?.schemaVersion !== 1 || !manifest.panels || typeof manifest.panels !== 'object' || Array.isArray(manifest.panels)) throw new Error('expected schemaVersion:1 and panels');
    } catch (error) { warn('image-purpose', 'Invalid panels.json: ' + error.message, '이미지 등록 정보를 읽을 수 없습니다. 공용 참조 용도를 확인하세요.'); manifest = { panels: {} }; }
  } else warn('image-purpose', 'No panels.json: legacy filenames do not verify shared-character purpose', '이미지는 있지만 공용 캐릭터 참조로 등록되었는지 확인하지 않았습니다.');
  for (const [slot, spec] of Object.entries(SPECS)) {
    const entry = manifest?.panels?.[slot];
    const name = manifest ? entry?.file : fallback[slot];
    if (slot === 'side' && !entry && !name) {
      warn('image-slot', 'side: missing shared side reference (make all four panels for a new character; existing sheets ask before drawing)', '측면: 공용 측면 참조 이미지가 없습니다 (신규 캐릭터는 4개 패널을 모두 만들고, 기존 시트는 생성 전에 계속 여부를 확인합니다).');
      continue;
    }
    const file = localFile(folder, name);
    if (!file) { warn('image-slot', slot + ': missing or unsafe shared reference', SLOT_LABELS[slot] + ': 공용 참조 이미지가 없거나 경로가 잘못되었습니다.'); continue; }
    if (manifest && (entry.purpose !== 'character_reference' || entry.view !== slot)) {
      warn('image-purpose', slot + ': expected character_reference with matching view; image not assigned', SLOT_LABELS[slot] + ': 이미지 용도나 촬영 방향이 달라 이 칸에 표시하지 않습니다.'); continue;
    }
    slots[slot] = path.relative(folder, file).split(path.sep).join('/');
    const hash = sha(file);
    try {
      const size = dimensions(file); measurements[slot] = size;
      if (Math.abs(size.width / size.height - spec.ratio) > .01) warn('image-ratio', `${slot}: ${size.width}x${size.height}; expected ${slot === 'face' ? '1:1' : '2:3'}`, `${SLOT_LABELS[slot]}: 원본 ${size.width}×${size.height}, 권장 비율 ${slot === 'face' ? '1:1' : '2:3'}`);
    } catch { warn('image-ratio', slot + ': dimensions unavailable; not verified', SLOT_LABELS[slot] + ': 원본 크기를 읽지 못해 비율을 확인하지 않았습니다.'); }
    const framing = entry?.framing;
    const box = framing?.subjectBox;
    if (framing?.status !== 'measured' || framing.sha256 !== hash || !Array.isArray(box) || box.length !== 4 || !box.every(v => typeof v === 'number' && Number.isFinite(v)) || box[0] < 0 || box[1] < 0 || box[2] <= 0 || box[3] <= 0 || box[0] + box[2] > 1 || box[1] + box[3] > 1) {
      warn('image-framing', slot + ': subject size not reviewed or measurement stale', SLOT_LABELS[slot] + ': 인물 크기를 아직 확인하지 않았거나 확인 후 이미지가 바뀌었습니다.');
    } else {
      measurements[slot] = { ...measurements[slot], subjectHeight: box[3] };
      if (box[3] < spec.min || box[3] > spec.max) warn('image-framing', `${slot}: subject height ${Math.round(box[3] * 100)}%; expected ${spec.min * 100}–${spec.max * 100}%`, `${SLOT_LABELS[slot]}: 인물 높이 ${Math.round(box[3] * 100)}%, 권장 ${spec.min * 100}~${spec.max * 100}%`);
    }
  }
  const front = measurements.front;
  for (const [slot, nameEn, nameKo] of [['side', 'side', '측면'], ['back', 'back', '후면']]) {
    const other = measurements[slot];
    if (front && other && Math.abs(front.width / front.height - other.width / other.height) > .01) warn('image-ratio', `Front/${nameEn} aspect ratios differ`, `정면과 ${nameKo}의 원본 비율이 다릅니다.`);
    if (front?.subjectHeight !== undefined && other?.subjectHeight !== undefined && Math.abs(front.subjectHeight - other.subjectHeight) > .03) warn('image-framing', `Front/${nameEn} subject heights differ by more than 3 percentage points`, `정면과 ${nameKo}의 인물 높이가 3%p 넘게 차이 납니다.`);
  }
  return { slots, findings, measurements };
}
// Lightweight four-view registration status without ffprobe or file hashing.
// Accepts v1 manifests and legacy manifests that omitted schema/purpose/view tags,
// matching readPanelSheets while rejecting wrong-purpose, wrong-view, traversal and symlink paths.
function sheetPanelStatus(folder) {
  const registered = {};
  const manifestFile = localFile(folder, 'panels.json');
  let manifest;
  if (manifestFile) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      if ((parsed?.schemaVersion === undefined || parsed.schemaVersion === 1) && parsed?.panels && typeof parsed.panels === 'object' && !Array.isArray(parsed.panels)) {
        manifest = parsed;
      }
    } catch { /* Unreadable manifest leaves all slots missing. */ }
  }
  for (const view of sheetViews) {
    const panel = manifest?.panels?.[view];
    const file = localFile(folder, panel?.file);
    if (!file) continue;
    if (panel?.purpose !== undefined && panel.purpose !== 'character_reference') continue;
    if (panel?.view !== undefined && panel.view !== view) continue;
    registered[view] = path.relative(folder, file).split(path.sep).join('/');
  }
  return { views: [...sheetViews], registered, missing: sheetViews.filter(view => !registered[view]) };
}
function boardPanelFindings(win, boardDir, channelDir) {
  const entries = win?.SB_DOC?.characters || [];
  const chars = Array.isArray(entries) ? [...entries] : Object.entries(entries).map(([id, c]) => ({ ...c, id }));
  for (const id of Object.keys(win?.PRODUCTION?.cast || {})) {
    if (!chars.some(c => c?.id === id)) chars.push({ id });
  }
  const findings = [];
  const sceneFiles = (win?.SCENES || []).flatMap(s => [s.visual?.bg, s.visual?.source, s.bg]).filter(s => typeof s === 'string');
  const sceneHashes = new Set(sceneFiles.map(name => localFile(boardDir, name)).filter(Boolean).map(sha));
  for (const c of chars) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c?.id || '')) continue;
    const folder = path.join(channelDir, 'assets', 'characters', c.id);
    if (!localFile(channelDir, path.relative(channelDir, path.join(folder, 'identity.md')))) findings.push({ characterId: c.id, domain: 'character-source', messageKo: '공용 캐릭터 설정이 없습니다. 캐스팅 전에 캐릭터 시트를 구성하세요.', message: 'Shared identity.md missing; prepare the character sheet before casting' });
    let registered;
    const manifestFile = localFile(channelDir, path.relative(channelDir, path.join(folder, 'panels.json')));
    if (manifestFile) {
      try { registered = JSON.parse(fs.readFileSync(manifestFile, 'utf8')).panels || {}; } catch { registered = {}; }
    }
    for (const [slot, entry] of Object.entries(registered || {})) {
      if (slot === 'msr' || slot === 'side') continue; // Read from the sheet by the video call, never linked on a board.
      const source = entry?.purpose === 'character_reference' && entry.view === slot && localFile(folder, entry.file);
      const linked = c.panels?.[slot] || (slot === 'front' && c.panels?.body);
      if (source && !(typeof linked === 'string' && linked.trim())) findings.push({
        characterId: c.id, domain: 'image-reference-missing', slot, source,
        field: `SB_DOC.characters.${c.id}.panels.${slot}`,
        messageKo: `${c.id} 배역의 ${slot} 참조가 비어 있습니다. 공용 이미지: ${source}`,
        message: `${c.id}: shared ${slot} image exists at ${source}, but storyboard panels.${slot} is empty`,
      });
    }
    for (const [slot, name] of Object.entries(c.panels || {})) {
      const file = typeof name === 'string' ? path.resolve(boardDir, name) : '';
      const shared = file && localFile(channelDir, path.relative(channelDir, file)) && localFile(folder, path.relative(folder, file));
      const view = slot === 'body' ? 'front' : slot;
      const entry = registered?.[view];
      const matches = registered === undefined || (entry?.purpose === 'character_reference' && entry.view === view && localFile(folder, entry.file) === shared);
      if (!shared || !matches || sceneHashes.has(sha(shared))) findings.push({ characterId: c.id, domain: 'image-purpose', messageKo: '장면 이미지이거나 공용 시트에 등록한 용도·방향과 다른 이미지가 연결되어 있습니다.', message: `${slot}: episode scene, non-shared image or mismatched registered slot linked as a character reference` });
    }
  }
  return findings;
}
function episodeCast(boardDir) {
  const castFile = path.join(boardDir, 'cast.json');
  if (!fs.existsSync(castFile)) return [];
  const value = JSON.parse(fs.readFileSync(castFile, 'utf8')).characters;
  return Array.isArray(value) ? value : Object.entries(value || {}).map(([id, entry]) => ({ ...entry, id }));
}
// Resolve ownership from the episode cast, never from a transport filename or a scene image.
function readPanelSheets(boardDir, ids, requiredViews, cast = episodeCast(boardDir), optionalBody = false) {
  return new Map(ids.map(id => {
    const entry = cast.find(c => c.id === id);
    let folder;
    if (entry?.source) {
      const identity = path.resolve(boardDir, entry.source);
      folder = path.dirname(identity);
      if (path.basename(identity) !== 'identity.md' || path.basename(folder) !== id
        || path.basename(path.dirname(folder)) !== 'characters' || path.basename(path.dirname(path.dirname(folder))) !== 'assets')
        throw new Error(`cast_source_missing: ${id} needs its own assets/characters/${id}/identity.md`);
    }
    else for (let dir = boardDir; ; dir = path.dirname(dir)) {
      const candidate = path.join(dir, 'assets', 'characters', id);
      if (fs.existsSync(path.join(candidate, 'panels.json'))) { folder = candidate; break; }
      if (path.dirname(dir) === dir) break;
    }
    if (folder && fs.existsSync(folder) && path.basename(fs.realpathSync(folder)) !== id)
      throw new Error(`cast_source_missing: ${id} needs its own character folder`);
    if (!folder || !fs.existsSync(path.join(folder,'panels.json')))
      throw Object.assign(new Error(`character_sheet_missing: ${id} needs its shared panels.json`), {absentManifest:true});
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(path.join(folder, 'panels.json'), 'utf8')); }
    catch { throw new Error(`character_sheet_missing: ${id} has an unreadable panels.json`); }
    const panels = {};
    for (const view of requiredViews?.get(id) ?? ['face', 'front', 'back']) {
      const panel = manifest.panels?.[view];
      const file = localFile(folder, panel?.file);
      // Older manifests omitted these tags; an explicitly different tag is never a character panel.
      if ((manifest.schemaVersion !== undefined && manifest.schemaVersion !== 1)
        || (panel?.purpose !== undefined && panel.purpose !== 'character_reference')
        || (panel?.view !== undefined && panel.view !== view) || (!file && (view === 'face' || view !== 'side' && !optionalBody))) {
        throw Object.assign(new Error(`character_panel_missing: ${id} has no ${view} panel with a valid character-reference registration`),
          {invalidPanel:file});
      }
      if (file) panels[view] = path.relative(boardDir, file).split(path.sep).join('/');
    }
    return [id, { folder, paths: panels, entries: manifest.panels }];
  }));
}
// Which of the four views each character lacks, and what the user already answered for this episode.
// A sheet that loses another view after an answer is asked about again.
const decisionsFile = boardDir => path.join(boardDir, 'sheet-decisions.json');
function readSheetDecisions(boardDir) {
  const file = decisionsFile(boardDir);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).continueWith ?? {} : {};
}
// Without ids it covers the whole episode cast. A character with no sheet folder is reported by the cast check.
function incompleteSheets(boardDir, ids) {
  const cast = episodeCast(boardDir), decisions = readSheetDecisions(boardDir);
  return [...new Set(ids ?? cast.map(entry => entry.id))].flatMap(id => {
    try { readPanelSheets(boardDir, [id], new Map([[id, []]]), cast); }
    catch (error) { if (/^cast_source_missing/.test(error.message)) return []; }
    if (cast.find(entry => entry.id === id)?.voiceOnly) return [];
    const missing = sheetViews.filter(view => {
      try { return !readPanelSheets(boardDir, [id], new Map([[id, [view]]]), cast).get(id).paths[view]; }
      catch (error) {
        if (!/^character_(sheet|panel)_missing/.test(error.message)) throw error;
        return true;
      }
    });
    return missing.length ? [{character:id, missing, required:missing.filter(view => view !== 'side'),
      accepted:missing.every(view => decisions[id]?.includes(view))}] : [];
  });
}
function acceptIncompleteSheets(boardDir, rows) {
  const continueWith = {...readSheetDecisions(boardDir), ...Object.fromEntries(rows.map(row => [row.character, row.missing]))};
  const file = decisionsFile(boardDir), temp = file + '.' + process.pid;
  fs.writeFileSync(temp, JSON.stringify({continueWith}, null, 2) + '\n');
  fs.renameSync(temp, file);
}
function sheetPanels(boardDir, ids, views) {
  return new Map([...readPanelSheets(boardDir, ids, views)].map(([id, sheet]) => [id, sheet.paths]));
}
// A missing body view must not disqualify the registered face on a video call.
function videoPanels(boardDir, ids) {
  return readPanelSheets(boardDir, ids, new Map(ids.map(id => [id, sheetViews])), episodeCast(boardDir), true);
}
// Keep the originals intact. The filename also identifies the exact input
// for cached plans and for providers which approve each portrait separately.
const stillViews = ['face', 'front', 'back'];
// Seedance, MiniMax and Kling refuse a reference wider than 2.5:1. Four views need a taller strip than three.
// The three-view layout keeps its key and pixels so approved sheets stay valid.
const SHEET_LAYOUTS = {
  3: { version: 'sheet-v1', height: 1024, face: 768, body: 640 },
  4: { version: 'sheet-v2', height: 1152, face: 1024, body: 608 },
};
function compositePath(boardDir, id, {folder, paths}, preview) {
  const views = sheetViews.filter(view => paths[view]);
  const files = views.map(view => path.resolve(boardDir, paths[view]));
  if (new Set(files.map(file => fs.realpathSync(file))).size !== views.length)
    throw new Error('character_panel_missing: ' + id + ' requires separate files for ' + views.join(', '));
  const layout = SHEET_LAYOUTS[views.length];
  const key = () => createHash('sha256').update(JSON.stringify([layout.version, id, ...files.map(file => [path.relative(folder,file),sha(file)])])).digest('hex');
  const digest = key();
  const name = 'sheet-' + digest + '.png';
  const target = path.join(folder, name);
  const stamp = target + '.sha256';
  if (!preview && (!localFile(folder, name) || !localFile(folder, name + '.sha256') || fs.readFileSync(stamp, 'utf8') !== sha(target))) {
    const temp = path.join(folder, '.' + require('node:crypto').randomUUID() + '.png');
    const filters = views.map((view,i) => {
      const size = (view === 'face' ? layout.face : layout.body) + ':' + layout.height;
      return `[${i}:v]scale=${size}:force_original_aspect_ratio=decrease,setsar=1,format=rgb24,pad=${size}:(ow-iw)/2:(oh-ih)/2:color=0xe8e8e8[p${i}]`;
    });
    try {
      execFileSync('ffmpeg', ['-nostdin','-v','error','-filter_complex_threads','1', ...files.flatMap(file => ['-i',file]),
        '-filter_complex', [...filters,views.map((_,i) => `[p${i}]`).join('') + 'hstack=inputs=' + views.length].join(';'), '-frames:v','1',temp], {timeout:30000,stdio:'pipe'});
      if (key() !== digest) throw new Error('source panels changed while building the sheet');
      fs.writeFileSync(temp + '.sha256', sha(temp), {flag:'wx'});
      fs.renameSync(temp, target);
      fs.renameSync(temp + '.sha256', stamp);
    } catch (error) {
      throw new Error(`character_sheet_build_failed: ${id} ${error.message}`);
    } finally {
      fs.rmSync(temp, {force:true});
      fs.rmSync(temp + '.sha256', {force:true});
    }
  }
  return path.relative(boardDir, target).split(path.sep).join('/');
}

const detailOnly = shot => require('../../storyboard/references/shot-view.js').detailOnly(shot);

function rearOpening(shot) {
  const camera = shot.visual?.camera;
  if (camera?.view?.mode) return camera.view.mode === 'rear';
  return camera?.rear || shot.shot?.size === 'back' || shot.shot?.techniques?.some(item => item?.id === 'camera.rear');
}

// The saved view describes the opening. A performance can expose the other
// side before the shot ends. Discard negated moves and distinguish turning
// a prop from turning one's body.
function changesOrientation(action, after, rear) {
  const normalize = text => String(text ?? '').toLowerCase()
    .replace(/\b(?:\w+ly|now|again)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const motion = normalize(action)
    .replace(/\b(?:not|never|without|doesn't|don't|no) (?:turn|pivot|spin|rotat|orbit)\w*/g, '');
  // A visible face anywhere in the motion matters even if the last pose is rear.
  const clauses = [motion, normalize(after)].flatMap(text => text.split(/[.,;!?]|\b(?:then|but|before|after)\b/));
  const held = /\b(?:back (?:still |always )?(?:stays|remains|is still|faces|facing|towards?|to the camera)|keep(?:s|ing)? (?:\w+ )?back (?:to|towards?|facing)|(?:stays?|remains?|still) (?:\w+ ){0,2}(?:rear[- ]facing|facing away|seen from behind)|face (?:stays|remains) (?:hidden|unseen|out of view)|never turns)\b/;
  const gaze = /\b(?:fac(?:e[sd]?|ing)|look(?:s|ing|ed)?|gaz(?:e[sd]?|ing)|star(?:e[sd]?|ing)|smil(?:e[sd]?|ing)) (?:(?:back|up|down|straight|right|out|forward|at|into|to|towards?|the|our) ){0,5}(?:camera|viewer|lens|front)\b/;
  const reveal = /\b(?:front[- ](?:view|facing)|(?:see|show\w*|reveal\w*|expose\w*) (?:\w+ ){0,3}face|face (?:in (?:full|view)|(?:is |becomes |comes into )?(?:visible|revealed|view))|look\w* over (?:\w+ )?shoulder)\b/;
  const hidden = /\b(?:never|not|without|hidden|unseen|out of view)\b/;
  if (rear && clauses.some(text => !held.test(text) && !hidden.test(text) && (gaze.test(text) || reveal.test(text)))) return true;

  // An explicit rotation outweighs the closing pose. For ambiguous verbs,
  // keep the held view and exclude phrasal verbs such as turning on a lamp.
  const fixed = rear && clauses.some(text => held.test(text));
  // A rotation noun can describe the amount of motion applied to a prop.
  // Require a performer cue for that form when the rear view is held.
  const amount = /\b(?:half|quarter|full|(?:90|180|270|360)(?:[- ]degrees?|°)?)[- ](?:turn|rotation|spin)\b/g;
  for (const rotation of motion.matchAll(amount)) {
    const lead = motion.slice(0,rotation.index).trimEnd();
    if (/\b(?:make[sd]?|made|take[sn]?|took|complete[sd]?|perform(?:s|ed)?|execute[sd]?|do|does|did|pivot\w*|spin\w*|turn\w*) (?:a |one )?$/.test(lead + ' ')) return true;
    if (!fixed && !/\b(?:give[sn]?|gave|turn\w*|rotat\w*|spin\w*) (?:\w+ ){1,5}$/.test(lead + ' ')) return true;
  }
  const movement = /\b(?:turn(?:s|ing|ed)?|pivot(?:s|ing|ed)?|spin(?:s|ning)?|spun|rotat(?:e[sd]?|ing)|orbit(?:s|ing|ed)?)\b/g;
  const verbs = motion.replace(amount, 'rotation');
  for (const match of verbs.matchAll(movement)) {
    const next = verbs.slice(match.index + match[0].length).trimStart();
    if (/^(?:(?:by|through|a full) )?\d+(?:°|[- ]degrees?\b)/.test(next) ||
        /^(?:around|round|halfway|on (?:\w+ ){0,2}(?:heels?|feet|spot|axis)|in (?:place|a circle|(?:\w+ )?chair)|(?:his|her|their|its|the) (?:head|body|torso|shoulders)(?! of\b))\b/.test(next)) return true;
    if (!fixed && (!next || /^[.,;:!?]|^(?:away|towards?|to|back|from|at|left|right|clockwise|counterclockwise|and|as|until|while|so|(?:his|her|their|its) back)\b/.test(next))) return true;
  }
  return false;
}

// A shot has one action string for all performers. Keep a named subject's
// clauses together, including a continuation such as "then turns around".
// A joint subject or a camera move can still affect everyone in the shot.
function performerMotion(visual, id, action, after) {
  const ids = new Set([id, ...[].concat(visual?.character ?? visual?.characters ?? [], visual?.bystanders ?? [],
    visual?.characterInputs ?? []).map(row => typeof row === 'string' ? row : row?.character ?? row?.id).filter(Boolean)]);
  if (ids.size < 2) return [action,after];
  const names = [...ids].filter(name => typeof name === 'string').sort((a,b) => b.length-a.length);
  let owner;
  const select = text => {
    const clauses = String(text ?? '').split(/[.,;:!?]+|\b(?:and|but|while|whereas|when|as|then|before|after)\b/i);
    let joint = false;
    return clauses.filter(clause => {
      const words = clause.trim().toLowerCase().replace(/^(?:(?:the|a|an|both|finally|meanwhile|now)\s+)*/, '')
        .replace(/^[{@\[]/, '').replace(/-/g,' ');
      const actor = names.find(name => words.startsWith(name.replace(/-/g,' ')) && !/[a-z0-9]/.test(words[name.length] ?? ''));
      if (actor) owner = joint ? undefined : actor;
      else if (/^(?:camera|both|they|everyone)\b/.test(words)) owner = undefined;
      joint = !!actor && words.length === actor.length;
      return !owner || owner === id;
    }).join('. ');
  };
  return [select(action),select(after)];
}

function videoView(shot, id) {
  const camera = shot.visual?.camera, plan = shot.shot ?? {};
  const work = plan.cameraWork ?? shot.cameraWork;
  const input = shot.visual?.characterInputs?.find(person => person.character === id);
  const view = camera?.view;
  const otsObserver = view?.mode === 'ots' && view.viewerId === id;
  if (!otsObserver && (detailOnly(shot) || input?.visibility === 'hands_only')) return 'face';
  const targeted = !view?.subjectId || view.subjectId === id;
  const rear = input?.bodyView === 'back' || input?.bodyView !== 'front' &&
    (otsObserver || targeted && rearOpening(shot));
  const design = plan.videoDesign ?? shot.videoDesign ?? {};
  const action = design.action || shot.visual?.action || '';
  const [motion,after] = performerMotion(shot.visual,id,action,design.after);
  const orbit = ['camera.arc','camera.orbit'].includes(work?.technique) ||
    !work?.technique && plan.techniques?.some(item => item?.id === 'camera.arc');
  if (orbit || changesOrientation(motion,after,rear)) return 'sheet';
  // A performer can face the lens between two rear poses, even when the
  // action summary omits the turn. Keep each named performer's own cues.
  if (shot.moments?.length) {
    const states = shot.moments.map(moment => moment.visible).join('. ');
    const [poses] = performerMotion(shot.visual,id,states);
    if (changesOrientation(poses,'',rear)) return 'sheet';
  }
  if (rear) return 'back';
  return ['cu','choker','ecu','reaction','close-up','extreme-close-up'].includes(plan.size) ? 'face' : 'sheet';
}

// Body direction and face visibility are independent for a look over the shoulder.
function portraitHidden(shot, id) {
  const visibility = shot.visual?.characterInputs?.find(person => person.character === id)?.visibility;
  if (visibility === 'face_visible' ||
      require('../../storyboard/references/shot-moments.js').measuredPortrait(shot,id) === 'face' ||
      require('../../storyboard/references/screen-layout.js').laterAppearance(shot,id)) return false;
  const headed = shot.visual?.locationFrame?.headed;
  return visibility === 'hands_only' || visibility === 'body_only' || detailOnly(shot) ||
    videoView(shot,id) === 'back' || Array.isArray(headed) && !headed.includes(id);
}

// One picture per person: the sheet with every registered view, or the face when a body panel is missing.
// The storyboard uses the same filenames for revisions but never renders a composite.
function videoReferences(boardDir, shotId, ids, use, options) {
  const cards = [].concat(options.shot);
  return [...videoPanels(boardDir, ids)].map(([id, {folder, paths, entries}]) => {
    const hidden = options.identityOnly || cards.every(card => portraitHidden(card,id));
    const framing = hidden ? 'Keep the face outside the crop.' : 'Follow the shot framing and expression.';
    const ref = {character:id, role:'character', use};
    if (options.faceOnly || !paths.front || !paths.back)
      return {...ref, id:shotId+'-'+id+'-face', path:paths.face, purpose:id+' facial identity and hair only. '+framing};
    const fitting = ['front','side','back'].some(view => entries[view]?.wardrobe === 'fitting');
    return {...ref, id:shotId+'-'+id+'-sheet', path:compositePath(boardDir,id,{folder,paths},options.preview),
      purpose:id+' is ONE person. Left to right: face and hair, full front, '+(paths.side ? 'full side, ' : '')+'full back. '+
        'Match the face and build. Never draw the panel layout or duplicates. '+framing+' '+
        (fitting ? 'Ignore the fitting clothes and use the scene wardrobe.' : 'Match the outfit unless the scene changes it.')};
  });
}

function panelPurpose(id, view, fitting) {
  return view === 'face' ? `${id}'s face and hair` : fitting
    ? `${id}'s build and proportions, ${view}. Ignore the fitting clothes and use the scene wardrobe`
    : `${id}'s body and outfit, ${view}`;
}

// Existing boards can have the generated still panels saved for both media.
// Match the exact owner, shot, view and standard wording (including any
// identity detail appended by the storyboard writer), never a filename alone.
function generatedPanel(ref, shotId, id) {
  if (ref.role !== 'character' || ref.character && ref.character !== id) return false;
  return stillViews.some(view => {
    if (ref.id !== `${shotId}-${id}-${view}`) return false;
    const purpose = panelPurpose(id,view,ref.wardrobe === 'fitting');
    return ref.purpose === purpose || ref.purpose?.startsWith(purpose + ': ');
  });
}

function canonicalReferences(boardDir, shotId, ids, use, options = {}) {

  if (ids.length > 4) throw new Error('msr_subject_limit: at most four subject images');
  if (options.shot && use !== 'image') return videoReferences(boardDir, shotId, ids, use, options);
  const sheets = readPanelSheets(boardDir, ids);
  if (options.combined) return ids.map(id => {
    const { folder, paths: sources, entries } = sheets.get(id);
    const entry = entries.msr;
    const file = localFile(folder, entry?.file);
    if (!file || entry.purpose !== 'character_reference' || entry.view !== 'msr')
      throw new Error(`character_msr_reference_missing: ${id} needs a registered unified identity/outfit reference`);
    if (entry.sha256 !== sha(file) || ['face', 'front'].some(view => entry.sourceHashes?.[view] !== sha(path.resolve(boardDir, sources[view]))))
      throw new Error(`character_msr_reference_stale: ${id} unified reference or its canonical sources changed`);
    const fitting = (entry.wardrobe ?? entries.front.wardrobe) === 'fitting';
    return { id: `${shotId}-${id}-msr`, path: path.relative(boardDir, file).split(path.sep).join('/'),
      role: 'character', use, purpose: fitting ? `${id}: ONE person, exact face, hair and physique. Match the scene wardrobe` : `${id}: ONE person, exact face, hair, physique and outfit` };
  });
  // Video calls keep one face each for a group. A still asks for groupBodies: without the front panel nothing shows a
  // person's build, and a child in a group came out too small.
  let views = ids.length > 2 && !options.groupBodies ? ['face'] : ids.length === 1 ? ['face', 'front', 'back'] : ['face', 'front'];
  if (options.maxPictures && ids.length) {
    views = views.slice(0, Math.floor(options.maxPictures / ids.length));
    if (ids.length === 1 && options.bodyView === 'back') views[1] = 'back';
  }
  // A board may have the panels but no structured cast snapshot yet. Read the usual outfit from its owner.
  const outfits = new Map();
  for (const [id, { folder, entries }] of sheets) {
    if (!views.some(view => entries[view].wardrobe === 'fitting')) continue;
    const source = localFile(folder, 'identity.md');
    if (!source) continue;
    try {
      const outfit = identityCharacter(fs.readFileSync(source, 'utf8'), { ready: false }).physical.outfit;
      if (outfit?.status === 'confirmed') outfits.set(id, outfit.value);
    } catch { /* Older identities may contain prose only. Use the scene description. */ }
  }
  return views.flatMap(view => ids.map(id => {
    const { paths, entries } = sheets.get(id);
    const fitting = view !== 'face' && entries[view].wardrobe === 'fitting';
    return { id: `${shotId}-${id}-${view}`, path: paths[view], role: 'character', use,
      ...(fitting ? { wardrobe: 'fitting' } : {}),
      ...(fitting && outfits.has(id) ? { defaultOutfit: outfits.get(id) } : {}),
      purpose: panelPurpose(id, view, fitting) };
  }));
}
// Resolve the character's appearance before an engine chooses its wire format.
function missingAppearance(shot, character, role, message) {
  const error = new Error('character_input_required: ' + shot.id + ' ' + character + ' ' + role + ': ' + message);
  error.report = {stage:'character_inputs', code:'character_input_required', shotId:shot.id, character, role,
    executable:false, videoSubmitted:false, message:error.message};
  return error;
}
function resolveShotCharacterInputs(shot, boardDir, seedance = false, characters, sceneSpeakers, cropped = []) {
  const visual = shot.visual || {}, view = visual.camera?.view;
  const cast = [].concat(visual.character || []).map(c => typeof c === 'string' ? c : c.id);
  const lines = require('../../storyboard/references/scene-direction.js').orderedSpeech(shot);
  const explicit = visual.characterInputs;
  if (!explicit && detailOnly(shot) && !lines.some(line => line.delivery === 'on_screen' && line.tts?.trim())) return shot;
  let registry;
  if (seedance) {
    const people = lines.filter(line => line.delivery === 'on_screen' && line.tts?.trim()).map(line => line.speaker);
    if (view?.subjectId && !view.subjectType) {
      registry = episodeCast(boardDir);
      const named = Array.isArray(characters) ? characters.some(c => c.id === view.subjectId)
        : Object.hasOwn(characters ?? {}, view.subjectId);
      if (named || registry.some(c => c.id === view.subjectId)) people.push(view.subjectId);
    }
    if (view?.subjectType === 'person') people.push(view.subjectId);
    if (view?.mode === 'ots') people.push(view.viewerId);
    for (const id of people) if (id && !cast.includes(id) && (!sceneSpeakers || sceneSpeakers.includes(id))) cast.push(id);
  }
  const bodyForView = id => {
    if (view?.mode === 'ots' && view.viewerId === id) return 'back';
    if (view?.subjectId ? view.subjectId !== id : cast.length !== 1) return;
    if (['detail', 'object', 'space'].includes(view?.subjectType)) return;
    if (rearOpening(shot)) return 'back';
    if (['front', 'three-quarter-left', 'three-quarter-right', 'profile-left', 'profile-right'].includes(view?.mode)) return 'front';
  };
  if (explicit === undefined && (seedance ? !cast.length : visual.frames?.mode !== 'reference' || !cast.some(bodyForView))) return shot;
  const specs = explicit ?? cast.map(character => ({ character }));
  if (!Array.isArray(specs) || !specs.length) throw new Error('character_inputs_invalid: specify the visible cast');
  const views = new Map(), hands = new Set();
  for (const spec of specs) {
    const id = spec?.character;
    if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || views.has(id) ||
        Object.keys(spec).some(key => !['character', 'faceTaskId', 'faceReviewPath', 'bodyView', ...(seedance || spec.visibility === 'hands_only' ? ['visibility'] : [])].includes(key)))
      throw new Error('character_inputs_invalid: use distinct cast IDs and supported character input fields');
    if (spec.faceTaskId !== undefined && (typeof spec.faceTaskId !== 'string' || !/^cgt-[A-Za-z0-9_-]{1,120}$/.test(spec.faceTaskId)))
      throw new Error('character_face_source_invalid: specify a Seedance generation task ID');
    if (spec.faceReviewPath !== undefined && (!spec.faceTaskId || typeof spec.faceReviewPath !== 'string'))
      throw new Error('character_face_source_invalid: a face review must identify the selected original');
    const body = spec.bodyView ?? bodyForView(id);
    if (seedance || spec.visibility === 'hands_only') {
      if (spec.visibility !== undefined && !['face_visible','body_only','hands_only'].includes(spec.visibility))
        throw missingAppearance(shot,id,'visibility','select face_visible, body_only or hands_only');
      if (spec.visibility === 'hands_only') {
        if (lines.some(line => line.speaker === id && line.delivery === 'on_screen' && line.tts?.trim()))
          throw missingAppearance(shot,id,'face','a hands-only insert with audible dialogue needs off-screen delivery');
        if (spec.faceTaskId || spec.bodyView) throw missingAppearance(shot,id,'hands','remove the face and body sources for this insert');
        hands.add(id);
        views.set(id, []);
        continue;
      }
      if (seedance && body !== 'back' && !spec.bodyView && !spec.faceTaskId &&
          spec.visibility !== 'body_only' && videoView(shot,id) === 'face') {
        views.set(id,['face']);
        continue;
      }
      if (!body && !spec.faceTaskId && !spec.visibility && !detailOnly(shot)) {
        try {
          readPanelSheets(boardDir,[id]);
          views.set(id,['face','front']);
          continue;
        } catch { /* Keep the missing view diagnostic for legacy boards. */ }
      }
      if (!body) throw missingAppearance(shot,id,'face','no face binding; specify this character’s visibility and front/back body view');
      if (spec.visibility === 'body_only' || !spec.visibility && !spec.faceTaskId && bodyForView(id) === 'back') {
        if (spec.faceTaskId) throw missingAppearance(shot,id,'body','a body-only view cannot use a facial original');
        views.set(id,[body]);
        continue;
      }
    }
    if (!['front', 'back'].includes(body)) throw new Error('character_body_view_required: select front or back for ' + id);
    views.set(id, spec.faceTaskId ? [body] : ['face', body]);
  }
  const omitted = cast.find(id => !views.has(id));
  if (seedance && omitted) throw missingAppearance(shot,omitted,'face','include the visible performer in characterInputs');
  if (cast.length && (cast.some(id => !views.has(id)) || specs.some(spec =>
    !cast.includes(spec.character) && !(hands.has(spec.character) && cropped.includes(spec.character)))))
    throw new Error('character_inputs_invalid: specify each visible principal in visual.character');
  let sheets;
  try { sheets = readPanelSheets(boardDir, [...views.keys()].filter(id => !hands.has(id)), views, registry); }
  catch (error) {
    if (!seedance) throw error;
    const id = [...views.keys()].find(id => error.message.includes(': ' + id + ' '));
    if (!id) throw error;
    throw missingAppearance(shot,id,views.get(id).includes('face') ? 'face' : 'body',error.message);
  }
  const faces = [], bodies = [], contracts = [], replacedFaces = new Set();
  for (const { character, faceTaskId, faceReviewPath, visibility } of specs) {
    if (hands.has(character)) continue;
    const sheet = sheets.get(character);
    if (faceTaskId) {
      for (const slot of ['face', 'msr']) {
        const name = sheet.entries[slot]?.file;
        if (typeof name === 'string') replacedFaces.add(path.resolve(sheet.folder, name));
      }
    }
    const bodyView = views.get(character).find(view => view !== 'face'), bodyPath = sheet.paths[bodyView];
    const face = faceTaskId ? { taskId: faceTaskId, ...(faceReviewPath ? {reviewPath:faceReviewPath} : {}) } : sheet.paths.face ? { path: sheet.paths.face } : undefined;
    const voiceRequired = lines.some(line => line.speaker === character && line.tts?.trim() && ['on_screen', 'off_screen'].includes(line.delivery));
    contracts.push({ character, ...(visibility ? {visibility} : {}), ...(face ? {face} : {}), ...(bodyView ? {bodyView, bodyPath} : {}), voiceRequired });
    const ref = { character, role: 'character', use: 'video' };
    if (face?.path) faces.push({ ...ref, id: shot.id+'-'+character+'-face', path: face.path, purpose: character+' facial identity and hair.' });
    if (!bodyView) continue;
    const fitting = sheet.entries[bodyView].wardrobe === 'fitting';
    bodies.push({ ...ref, id: shot.id+'-'+character+'-'+bodyView, path: bodyPath, ...(fitting ? { wardrobe:'fitting' } : {}),
      purpose: character+' '+bodyView+' physique. ' + (face ? 'Show one complete person using the face reference. ' : '') +
        (fitting ? 'Use the scene wardrobe.' : 'Match the outfit unless the scene changes it.') });
  }
  const pending = new Map([...faces, ...bodies].map(ref => [path.resolve(boardDir, ref.path), ref]));
  const references = [], ids = new Set();
  for (const authored of visual.references || []) {
    const file = authored.path && path.resolve(boardDir, authored.path);
    if (replacedFaces.has(file) && authored.use !== 'image')
      throw new Error('character_face_source_conflict: remove the superseded face from video references');
    const selected = pending.get(file);
    if (selected && authored.use !== 'image') {
      if (authored.character && authored.character !== selected.character) throw missingAppearance(shot,selected.character,'owner','reference is assigned to '+authored.character);
      references.push({ ...authored, character:selected.character, role:'character', purpose:[authored.purpose, selected.purpose].filter(Boolean).join(' ') });
      pending.delete(file);
    } else references.push(authored);
    ids.add(authored.id);
  }
  for (const ref of pending.values()) {
    let id = ref.id;
    while (ids.has(id)) id += '-video';
    references.push({ ...ref, id, ...(seedance ? {resolvedPanel:true} : {}) });
    ids.add(id);
  }
  if (!contracts.length) return shot;
  const normalized = { ...visual, characterInputs:contracts, frames:visual.frames ?? { mode:'reference' }, references };
  const videoPaths = refs => refs.filter(ref => ['both','video'].includes(ref.use)).map(ref => ref.path);
  const slot = require('../../storyboard/references/production-mode.js').videoSlot(shot);
  if (slot?.referenceImagePaths !== undefined) {
    if (JSON.stringify(slot.referenceImagePaths) !== JSON.stringify(videoPaths(visual.references || [])))
      throw new Error('image_plan_invalid: legacy paths disagree with authored references');
    const referenceImagePaths = videoPaths(references);
    if (shot.type === 'quote' && visual.clip) normalized.clip = { ...visual.clip, referenceImagePaths };
    else if (shot.type === 'broll' && visual.referenceImagePaths) normalized.referenceImagePaths = referenceImagePaths;
    normalized.video = { ...slot, referenceImagePaths };
  }
  return { ...shot, visual:normalized };
}
module.exports = { detailOnly, videoView, portraitHidden, panelRegistration, generatedPanel, readPanelSheets, incompleteSheets, acceptIncompleteSheets, videoPanels, resolveShotCharacterInputs, SPECS, dimensions, inspectPanels, sheetPanelStatus, boardPanelFindings, sheetPanels, canonicalReferences, panelPurpose };
