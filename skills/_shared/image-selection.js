'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const settings = require('./model-settings.js');
const { evaluateWindowScript } = require('./scenes-vm.js');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

function findImageWorkspace(directory) {
  let dir = directory;
  for (;;) {
    if (fs.existsSync(path.join(dir, settings.SETTINGS_FILE))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
/** Snapshot wins over workspace edits. Explicit scoped changes replace the complete choice. */
function readImageContext(directory, assetId) {
  const root = fs.realpathSync(directory);
  const snapshotFile = path.join(root, settings.SNAPSHOT_FILE);
  const workspace = findImageWorkspace(root);
  let selection, source, snapshotRevision;
  if (fs.existsSync(snapshotFile)) {
    const snap = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
    settings.validateConfig(snap.config, true);
    if (snap.version !== 1 || snap.revision !== hash(snap.config) || typeof snap.source !== 'string') throw new Error('Invalid image snapshot');
    selection = snap.config.models.image; source = 'snapshot'; snapshotRevision = snap.revision;
  } else if (workspace) {
    const config = settings.readSettings(workspace).config;
    if (!config) throw new Error('image_setup_required');
    selection = config.models?.image; source = 'workspace';
  }
  const boardFile = path.join(root, 'storyboard/scenes.js');
  const board = fs.existsSync(boardFile) ? evaluateWindowScript(fs.readFileSync(boardFile, 'utf8'), { filename: boardFile }) : {};
  const production = board.PRODUCTION || {};
  if (!selection && production.modelSettings?.models?.image) {
    selection = production.modelSettings.models.image; source = 'board';
  }
  const overrides = production.modelSettings?.overrides || [];
  for (const change of overrides) {
    if (!change.image) continue;
    if (!['episode', 'shot'].includes(change.scope) || typeof change.request !== 'string' || !change.request.trim() || (change.scope === 'shot' && typeof change.shotId !== 'string')) throw new Error('image_override_invalid');
    settings.validateModels({ image: change.image }, true);
  }
  for (const scope of ['episode', 'shot']) {
    for (const change of overrides) {
      if (!change.image || change.scope !== scope || (scope === 'shot' && String(change.shotId) !== assetId)) continue;
      if (typeof change.request !== 'string' || !change.request.trim()) throw new Error('image_override_requires_request');
      selection = change.image; source = scope + '_override';
    }
  }
  if (!selection) throw new Error('image_setup_required: save image model settings or an explicit board choice');
  settings.validateModels({ image: selection }, true);
  const authFile = path.join(root, '.social-flow/image-authorization.json');
  const authorization = production.imageAuthorization ?? (fs.existsSync(authFile) ? JSON.parse(fs.readFileSync(authFile, 'utf8')) : undefined);
  const doc = board.SB_DOC || {};
  const entries = rows => Array.isArray(rows) ? rows : Object.entries(rows || {}).map(([id,row]) => ({...row,id}));
  const props = entries(doc.props);
  const locations = entries(doc.locations);
  const sheets = [...props.filter(p => p?.id === assetId), ...locations.filter(p => p?.id &&
    [p.id, p.id + '-front', p.id + '-back'].includes(assetId))];
  let sheetDirectory = path.dirname(boardFile);
  const group = path.basename(path.dirname(root)), sharedId = path.basename(root);
  if (['locations','props'].includes(group) && path.basename(path.dirname(path.dirname(root))) === 'assets') {
    const sharedFile = path.join(root, group === 'locations' ? 'background.json' : 'prop.json');
    if (!fs.existsSync(sharedFile)) throw new Error('asset_research_required: register the shared sheet before generation');
    sheets.push({ ...JSON.parse(fs.readFileSync(sharedFile, 'utf8')), id: sharedId });
    sheetDirectory = root;
  }
  // A channel sheet can be used within one episode without granting channel-wide consent.
  if (!sheets.length && path.basename(path.dirname(root)) === 'episodes' && fs.existsSync(boardFile) &&
      /^[a-z0-9_-]+$/i.test(assetId)) {
    for (const id of new Set([assetId, assetId.replace(/-(front|back)$/, '')])) {
      const folder = path.resolve(root, '../../assets/locations', id);
      const file = path.join(folder, 'background.json');
      if (!fs.existsSync(file)) continue;
      const record = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (record.id && record.id !== id) throw new Error('asset_research_required: mismatched shared background');
      sheets.push({...record,id});
      sheetDirectory = folder;
      break;
    }
  }
  const stagedShots = (board.SCENES ?? []).filter(s => s?.shot?.location?.staging || s?.visual?.stagingPreview)
    .map(s => s.id).filter(id => /^s[0-9]{4,}$/.test(id));
  const managedBoard = Boolean(board.STORY?.shotVideoVersion || board.STORY?.authoring === 'story-first');
  const cards = (board.SCENES ?? [])
    .filter(s => s?.id && !['broll', 'outro'].includes(s.type) && (managedBoard || /^s[0-9]{4,}$/.test(s.id)));
  const managedShots = cards.map(s => String(s.id).toLowerCase());
  // A splice has its own ID. A slide can name several pictures independently
  // of the card that presents them. Only accept identities the board declares.
  const nonShotAsset = (board.SCENES ?? []).some(s =>
    s?.type === 'broll' && s.id === assetId && !s.shot?.location?.staging && !s.visual?.stagingPreview ||
    Array.isArray(s?.visual?.slide?.arts) && s.visual.slide.arts.some(art =>
      art?.id === assetId || art?.assetId === assetId || typeof art?.file === 'string' && path.parse(art.file).name === assetId));
  // A board can point outside images/ after an import. Protect the actual
  // bindings too, including a guide or shared scene endpoint.
  const pictures = row => [row?.frames?.start, row?.frames?.end];
  const shotOutputs = [...cards.flatMap(s => [s.referenceImage, s.visual?.bg, ...pictures(s.visual),
    ...(s.visual?.guideFrames ?? []).map(g => g?.path)]),
    ...(board.STRUCTURE?.scenes ?? []).flatMap(s => [...pictures(s), ...(s.parts ?? []).flatMap(pictures)])]
    .filter(p => typeof p === 'string' && p && !/^[a-z]+:/i.test(p)).map(p => path.resolve(root,'storyboard',p));
  return { directory: root, assetId, selection, source, authorization, sheets, sheetDirectory,
    decisionDirectory: fs.existsSync(boardFile) ? path.dirname(boardFile) : sheetDirectory,
    ...(stagedShots.length ? { stagedShots } : {}),
    ...(nonShotAsset ? { nonShotAsset } : {}),
    ...(managedShots.length ? { managedShots, shotOutputs, managedEpisode: managedBoard || path.basename(path.dirname(root)) === 'episodes' } : {}),
    revision: hash({ selection, source, snapshotRevision, authorization, overrides }) };
}
module.exports = { readImageContext, findImageWorkspace };
