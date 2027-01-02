'use strict';

const { STYLES, CHOICES, MODES, BANDS, PREVIZ_RENDERERS } = require('../storyboard/references/production-mode.js');
const { FORMATS } = require('../platform-guide/references/formats.js');
const hookFactors = require('../storyboard/references/hook-factors.js');
const localH3 = require('./local-h3.js');
const PLATFORMS = ['threads', 'instagram', 'facebook', 'youtube', 'tiktok'];
const TOKEN_FILES = { threads: 'threads_token', instagram: 'instagram_token', facebook: 'facebook_page_token', youtube: 'youtube-oauth-client.json', tiktok: 'tiktok-oauth.json' };
const PROJECT_FIELDS = ['project', 'style', 'production', 'sns', 'languages'];
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && !!value.trim();

function keys(value, allowed, label) {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) throw new Error(`Invalid ${label} fields; credentials must stay outside project settings`);
}

function credentialRef(channel, platform) {
  return '${SNS_TOKEN_DIR}/' + channel + '/' + TOKEN_FILES[platform];
}

function validateProjectFields(config) {
  if (config.languages !== undefined) {
    keys(config.languages, ['speech', 'subtitles', 'review'], 'languages');
    const valid = value => typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value);
    const l = config.languages;
    if (!valid(l.speech) || !Array.isArray(l.subtitles) || !Array.isArray(l.review) ||
        [...l.subtitles, ...l.review].some(value => !valid(value)) ||
        new Set(l.subtitles).size !== l.subtitles.length || new Set(l.review).size !== l.review.length)
      throw new Error('languages requires speech and unique subtitles/review arrays of BCP-47 tags');
  }
  if (config.project !== undefined) {
    keys(config.project, ['name', 'channel'], 'project');
    if (!text(config.project.name) || !SLUG.test(config.project.channel || '')) throw new Error('project requires name and a channel slug (1–64 lowercase letters, digits or hyphens)');
  }
  if (config.style !== undefined) {
    keys(config.style, ['preset', 'reference', 'world', 'materials', 'palette', 'lighting', 'camera'], 'style');
    if (!Object.hasOwn(STYLES, config.style.preset || '')) throw new Error('Choose a supported style.preset');
    if (Object.values(config.style).some(value => !text(value))) throw new Error('Style values must be nonempty text');
  }
  if (config.production !== undefined) {
    keys(config.production, ['mode', 'renderRatioVersion', 'format', 'previzRenderer', 'episodeBudgetUsd', 'musicDirection', 'h3BackgroundMusic', 'clicheUse', 'hookFactors'], 'production');
    const p = config.production;
    if (p.h3BackgroundMusic !== undefined && typeof p.h3BackgroundMusic !== 'boolean') throw new Error('production.h3BackgroundMusic must be a boolean');
    if (!CHOICES.includes(p.mode) || p.renderRatioVersion !== 1) throw new Error('Choose one of the six production modes and renderRatioVersion:1');
    if (!Object.hasOwn(FORMATS, p.format || '')) throw new Error('Choose a supported production.format');
    const issue = hookFactors.finding(p.hookFactors, 'production.hookFactors');
    if (issue) throw new Error(issue.where + ': ' + issue.what);
    if (p.previzRenderer !== undefined && !Object.hasOwn(PREVIZ_RENDERERS, p.previzRenderer)) throw new Error('Invalid production.previzRenderer');
    // What the user has said about music on this channel, one dated sentence each; story_music shows it at every spotting.
    if (p.musicDirection !== undefined && (!Array.isArray(p.musicDirection) || p.musicDirection.length > 20 ||
        p.musicDirection.some(note => typeof note !== 'string' || !note.trim() || note.length > 300)))
      throw new Error('production.musicDirection is up to 20 notes of at most 300 characters each');
    // The user's standing choice for researched clichés (cliche-use.md): on applies them on every type, off on none.
    if (p.clicheUse !== undefined && !['on', 'off'].includes(p.clicheUse)) throw new Error('production.clicheUse is "on" or "off"');
    if (p.episodeBudgetUsd !== undefined && (typeof p.episodeBudgetUsd !== 'number' || !Number.isFinite(p.episodeBudgetUsd) || p.episodeBudgetUsd < 0)) throw new Error('episodeBudgetUsd must be a finite nonnegative number');
  }
  if (config.sns !== undefined) {
    keys(config.sns, PLATFORMS, 'sns');
    for (const platform of PLATFORMS) {
      const account = config.sns[platform];
      // Existing four-platform projects remain valid until TikTok is configured.
      if (platform === 'tiktok' && account === undefined) continue;
      keys(account, ['enabled', 'status', 'accountId', 'handle', 'checkedAt', 'credentialRef'], `sns.${platform}`);
      if (typeof account.enabled !== 'boolean' || !['pending', 'connected', 'disabled'].includes(account.status)) throw new Error(`Invalid sns.${platform} enabled/status`);
      if ((account.status === 'disabled') !== !account.enabled) throw new Error(`sns.${platform} disabled status must match enabled:false`);
      for (const key of ['accountId', 'handle', 'checkedAt']) {
        if (account[key] !== undefined && !text(account[key])) throw new Error(`Invalid sns.${platform}.${key}`);
      }
      if (account.checkedAt !== undefined && !Number.isFinite(Date.parse(account.checkedAt))) throw new Error(`Invalid sns.${platform}.checkedAt`);
      if (account.status === 'connected' && (!text(account.accountId) || !text(account.checkedAt))) throw new Error(`Connected sns.${platform} requires the verified accountId and checkedAt`);
      if (!config.project || account.credentialRef !== credentialRef(config.project.channel, platform)) throw new Error(`sns.${platform}.credentialRef must reference the channel's external token file`);
    }
  }
  return config;
}

function missingProjectFields(config, { forNewVideo = false } = {}) {
  const missing = ['videoType', ...PROJECT_FIELDS.filter(key => key !== 'languages')].filter(key => config?.[key] === undefined);
  for (const kind of ['video', 'music', 'image', 'speech']) {
    if (config?.models?.[kind] === undefined) missing.push('models.' + kind);
  }
  if (forNewVideo && config?.models?.video) {
    missing.push(...localH3.missingLocalH3SetupFields(config.models.video));
  }
  return missing;
}

function options() {
  return {
    styles: Object.entries(STYLES).map(([id, value]) => ({ id, ...value })),
    productionModes: CHOICES.map(id => ({ id, label: MODES[id], percentBand: BANDS[id], upperExclusive: !['full_video', 'no_video'].includes(id) })),
    formats: Object.keys(FORMATS), previzRenderers: PREVIZ_RENDERERS, platforms: PLATFORMS,
    hookFactors: hookFactors.catalog,
    localH3: localH3.localH3Options(),
  };
}

module.exports = { PROJECT_FIELDS, PLATFORMS, SLUG, credentialRef, validateProjectFields, missingProjectFields, options };
