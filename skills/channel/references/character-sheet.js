#!/usr/bin/env node
'use strict';

// Read-only compiler: never changes the author's identity or invents missing fields.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { identityCharacter, direction, sheetPanelPrompt, requiresSpeech, isVoiceOnly } = require('../../_shared/character-identity.js');
const { identityVoice, voiceErrors } = require('../../_shared/character-voice.js');

function episodeVoiceOverride(win, tts) {
  const override = win?.PRODUCTION?.modelSettings?.overrides?.speech;
  return typeof override?.request === 'string' && override.request.trim().length > 0
    && typeof override.model === 'string' && override.model.trim().length > 0
    && override.engine === tts?.engine && override.model === tts?.model
    && voiceErrors(tts).length === 0;
}

function handoff(file, { requireSpeech = true, voiceOnly = false } = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const options = { ready: !voiceOnly };
  const character = identityCharacter(source, options);
  const name = /^#\s+(.+)$/m.exec(source)?.[1]?.trim();
  if (!name) throw new Error('identity.md needs a # Name heading');
  const id = path.basename(path.dirname(path.resolve(file)));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('Character folder needs a kebab-case id');
  const flow = require('../../_shared/flow-voice.js').sheetVoice(file);
  const tts = flow?.tts ?? identityVoice(source, { optional: !requireSpeech });
  return { id, name, character, tts, direction: direction(character, options), identitySha256: createHash('sha256').update(source).digest('hex'), ...(voiceOnly ? { voiceOnly: true } : {}), ...(flow || selectedVoiceReference(source, tts)) };
}

// Reuse the chosen audition's actual bytes, rather than an unrelated old voice.wav.
function selectedVoiceReference(source, tts, readAudition = file => fs.readFileSync(file, 'utf8')) {
  if (!tts) return {};
  const document = [...source.matchAll(/```json\s*\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1])).find(v => v?.character);
  const selection = document?.voiceSelection;
  if (!selection?.auditionPath) return selection ? {voiceSelection: selection} : {};
  try {
    const audition = JSON.parse(readAudition(selection.auditionPath));
    const chosen = audition.candidates?.find(c => c.id === selection.candidateId);
    const registration = selection.registration;
    const registered = registration?.engine === 'astra-genai' && registration.model === chosen?.tts?.model &&
      chosen?.tts?.engine === 'astra-genai' && typeof registration.request === 'string' && registration.request.trim() &&
      typeof registration.voiceId === 'string' && registration.voiceId.trim().toLowerCase() !== 'default' &&
      registration.audioSha256 === chosen?.audioSha256 &&
      isDeepStrictEqual({...chosen.tts, voiceId:registration.voiceId}, tts);
    if (!chosen || (!isDeepStrictEqual(chosen.tts, tts) && !registered) || chosen.audioSha256 !== selection.audioSha256 || !path.isAbsolute(chosen.audioPath))
      throw new Error('Selected voice sample no longer matches the pinned character voice');
    // Byte validation belongs to video_plan when this sample is actually an input.
    return {voiceSelection: selection, voiceReference:{path: chosen.audioPath, sha256: chosen.audioSha256, tts}};
  } catch (error) {
    // Missing optional samples must not block stills or ordinary TTS production.
    return {voiceSelection: selection, voiceReferenceWarning: error.message};
  }
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    // --panel face|front|side|back prints the identity words for that panel's image prompt.
    const view = args[1] === '--panel' && ['face', 'front', 'side', 'back'].includes(args[2]) ? args[2] : undefined;
    if (args.length !== 1 && !view) throw new Error('Usage: character-sheet.js <identity.md> [--panel face|front|side|back]');
    if (view) {
      const manifest = path.join(path.dirname(args[0]), 'panels.json');
      const front = ['side', 'back'].includes(view) && fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest, 'utf8')).panels?.front : undefined;
      const { text, skipped } = sheetPanelPrompt(identityCharacter(fs.readFileSync(args[0], 'utf8'), { ready: false }), view, undefined, front);
      if (skipped.length) console.error(`Not English, left out: ${skipped.join(', ')}`);
      console.log(text);
    } else console.log(JSON.stringify(handoff(args[0]), null, 2));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
function sourceErrors(win, boardDir) {
  const entries = win?.SB_DOC?.characters;
  const chars = (Array.isArray(entries) ? entries : Object.entries(entries || {}).map(([id,c]) => ({ ...c, id })))
    .filter(c => c?.character !== undefined || win?.SB_DOC?.characterSchemaVersion === 1);
  if (!chars.length) return [];
  let channel = path.resolve(boardDir);
  while (!fs.existsSync(path.join(channel, 'profile.md')) && path.dirname(channel) !== channel) channel = path.dirname(channel);
  const errors = [];
  for (const c of chars) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c?.id || '')) { errors.push('Invalid character id'); continue; }
    const file = path.join(channel, 'assets', 'characters', c.id, 'identity.md');
    try {
      const current = handoff(file, { requireSpeech: requiresSpeech(win, c.id), voiceOnly: isVoiceOnly(win, c.id) });
      const pinned = require('../../_shared/flow-voice.js').episodeVoice(boardDir,c.id);
      const voiceChanged = !pinned && JSON.stringify(current.tts) !== JSON.stringify(c.tts);
      if (current.identitySha256 !== c.identitySha256 || JSON.stringify(current.character) !== JSON.stringify(c.character)
        || (voiceChanged && !episodeVoiceOverride(win, c.tts)))
        errors.push(`Character ${c.id}: local identity changed; regenerate handoff and affected assets`);
    } catch (error) { errors.push(`Character ${c.id}: ${error.message}`); }
  }
  return errors;
}
module.exports = { handoff, sourceErrors, selectedVoiceReference };
