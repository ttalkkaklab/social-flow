#!/usr/bin/env node
'use strict';
// Read-only quotes. Reuse the production router and ledger calculator, never UI subscription prices.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const cost = require('./cost-preview.js');
const mode = require('../../storyboard/references/production-mode.js');
const { DEFAULT_MODEL } = require('../../produce/references/seedance-route.js');
const { hostedSelection } = require('../../_shared/hosted-video-forecast.js');
const PRICES = path.join(__dirname, 'prices.tsv');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

function pricedRows(scenes, production) {
  const rows = cost.forecastRows(cost.videoSlots(scenes, production));
  const priced = rows.filter(row => !row.liveQuoteRequired);
  const tsvLines = priced.flatMap(r => {
    if (Array.isArray(r.components) && r.components.length) {
      return r.components.map(c => [c.key, c.qty, r.memo].join('\t'));
    }
    return [[r.key, r.qty, r.memo].join('\t')];
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'production-cost-'));
  try {
    const file = path.join(dir, 'quote.tsv');
    fs.writeFileSync(file, tsvLines.join('\n') + (tsvLines.length ? '\n' : ''));
    const report = tsvLines.length ? cost.runReport(file) : { exit: 0, total: 0, items: [], unresolved: [] };
    if (report.exit) throw new Error('Price unavailable: ' + report.unresolved.join('; '));
    return { totalUsd: report.total, rows: rows.map(r => {
      if (r.liveQuoteRequired) return {shot:r.slot.shot,sceneNo:r.slot.sceneNo,seconds:r.qty,key:null,unitUsd:null,usd:null,generation:r.slot.plan};
      if (Array.isArray(r.components) && r.components.length) {
        const pricedComponents = r.components.map(c => {
          const item = report.items.find(i => i.key === c.key);
          return { key: c.key, qty: c.qty, unitUsd: item.unitUsd, usd: +(item.unitUsd * c.qty).toFixed(6) };
        });
        const totalRowUsd = +pricedComponents.reduce((sum, c) => sum + c.usd, 0).toFixed(6);
        return {
          shot: r.slot.shot, seconds: r.qty, key: r.key, unitUsd: pricedComponents[0].unitUsd,
          usd: totalRowUsd, components: pricedComponents, generation: r.slot.plan || null,
        };
      }
      const item = report.items.find(i => i.key === r.key);
      return { shot: r.slot.shot, seconds: r.qty, key: r.key, unitUsd: item.unitUsd,
        usd: +(item.unitUsd * r.qty).toFixed(6), generation: r.slot.plan || null };
    }) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function buildQuote(win, { krwPerUsd, legacy, attempts }) {
  if (!Number.isFinite(krwPerUsd) || krwPerUsd <= 0) throw new Error('krwPerUsd must be positive');
  const p = win.PRODUCTION || {};
  const reuseErrors = (win.SCENES || []).flatMap(mode.reuseErrors);
  if (reuseErrors.length) throw new Error(reuseErrors.join('; '));
  const reusedClips = (win.SCENES || []).filter(mode.reused).length;
  const inputs = (win.SCENES || []).filter(s => mode.eligible(s) && !mode.reused(s));
  // Under the host lane (owner directive 2026-09-07) the comparison is the CLI's own image_to_video at $0;
  // the astra lane is our own LTX-2.5 box, also $0 — it spends wall clock, which this quote does not
  // price. The Seedance planning fields exist only on the API lane.
  const hostVideo = p.videoProvider === 'host', astraVideo = p.videoProvider === 'astra';
  const ownBox = hostVideo || astraVideo;
  const model = p.comparison?.model || DEFAULT_MODEL;
  const resolution = comparisonResolution(win);
  const candidate = inputs.map(s => {
    const selected = hostedSelection(p, s);
    if (selected) return { ...s, type: 'points', visual: { ...s.visual, video: { ...s.visual?.video, ...selected } } };
    return { type: 'points', duration: s.duration, visual: { video: ownBox ? { engine: hostVideo ? 'host' : 'astra', resolution, generateAudio: false }
      : { engine: 'seedance', model, modelReason: 'HITL comparison', realFaceInput: false, resolution, generateAudio: false } } };
  });
  const selectedHybrid = p.comparison?.hybridShots || inputs.slice(0, 2).map((_, i) => i + 1);
  if (!Array.isArray(selectedHybrid) || selectedHybrid.length < (inputs.length ? 1 : 0) || selectedHybrid.length > 2 ||
      new Set(selectedHybrid).size !== selectedHybrid.length || selectedHybrid.some(n => !Number.isInteger(n) || n < 1 || n > inputs.length))
    throw new Error('comparison.hybridShots must name 1–2 distinct eligible shots, numbered from 1');
  const options = {};
  for (const key of legacy ? ['full_video','video_50','video_30','hook_only', ...(p.mode === 'hybrid' ? ['hybrid'] : [])] : [...mode.CHOICES, ...(['hybrid','hook_only'].includes(p.mode) ? [p.mode] : [])]) {
    const provisional = key !== p.mode || (!reusedClips && !inputs.some(s => s.visual?.video || s.type === 'broll'));
    const hookIndex = inputs.indexOf(mode.hookScene(win.SCENES || []));
    // Ratios run over cuts (production-mode.js newCut); b-roll is outside the ratio but billed all the same.
    const cutIndexes = inputs.map((s, i) => (s.type === 'broll' ? -1 : i)).filter(i => i >= 0);
    const brollIndexes = inputs.map((s, i) => (s.type === 'broll' ? i : -1)).filter(i => i >= 0);
    const planned = key === 'hybrid' ? candidate.filter((_, i) => selectedHybrid.includes(i + 1))
      : ['video_lt10', 'no_video'].includes(key) ? []
      : key === 'hook_only' ? candidate.filter((_, i) => i === hookIndex)
      : cutIndexes.slice(0, Math.ceil(cutIndexes.length * mode.RATIOS[key])).concat(brollIndexes).map(i => candidate[i]);
    const scenes = provisional ? planned : win.SCENES;
    const estimate = pricedRows(scenes, p);
    const pendingCreditScenes = estimate.rows.filter(r=>r.generation?.liveQuoteRequired).map(r=>r.sceneNo);
    options[key] = { label: legacy ? ({full_video: '100% 이상', video_50: '50% 이상', video_30: '30% 이상', hook_only: '훅만 영상', hybrid: '혼합 제작 (기존 승인)'}[key]) : mode.MODES[key], provisional, clips: estimate.rows.length,
      ...(reusedClips ? { reusedClips } : {}),
      generatedSeconds: estimate.rows.reduce((sum, r) => sum + r.seconds, 0),
      firstPassUsd: estimate.totalUsd, retryLowUsd: +(estimate.totalUsd * Math.min(2, attempts)).toFixed(6),
      retryHighUsd: +(estimate.totalUsd * attempts).toFixed(6), maxAttempts: attempts,
      firstPassKrw: Math.round(estimate.totalUsd * krwPerUsd),
      retryLowKrw: Math.round(estimate.totalUsd * Math.min(2, attempts) * krwPerUsd),
      retryHighKrw: Math.round(estimate.totalUsd * attempts * krwPerUsd), rows: estimate.rows };
    if (pendingCreditScenes.length) Object.assign(options[key], {pendingCreditScenes, knownUsdSubtotal:estimate.totalUsd,
      firstPassUsd:null,retryLowUsd:null,retryHighUsd:null,firstPassKrw:null,retryLowKrw:null,retryHighKrw:null});
  }
  const hostedEngines = new Set(Object.values(options).flatMap(option => option.rows.map(row => row.generation?.engine)).filter(engine => ['gemini-omni', 'veo', 'ltx-api', 'ltx-desktop-local', 'higgsfield', 'muse', 'wan', 'kling'].includes(engine)));
  const rawPrices = fs.readFileSync(PRICES, 'utf8');
  let applicablePrices = hostedEngines.has('muse') ? rawPrices : rawPrices.replace(/^muse\.[^\n]*\n/gm, '');
  if (!hostedEngines.has('wan')) applicablePrices = applicablePrices.replace(/^wan\.[^\n]*(?:\n|$)/gm, '');
  if (!hostedEngines.has('kling')) applicablePrices = applicablePrices.replace(/^kling\.[^\n]*(?:\n|$)/gm, '');
  applicablePrices = applicablePrices.replace(/^music\.lyria-4[^\n]*(?:\n|$)/gm, '');
  const result = { version: 1, selected: p.mode || null, videoProvider: hostVideo ? 'host' : astraVideo ? 'astra' : 'api', planSignature: mode.signature(win),
    priceDigest: digest(applicablePrices), krwPerUsd, exchangeRateIsAssumption: true,
    scope: 'Video API generation only; images, narration, music, editing, tax and payment fees excluded.',
    priceSource: 'skills/autoproduce/references/prices.tsv',
    vendorSource: 'https://docs.byteplus.com/docs/ModelArk/1099320', options };
  if (hostedEngines.size) {
    result.videoProvider = hostedEngines.size === 1 ? [...hostedEngines][0] : 'mixed';
    result.vendorSource = [...hostedEngines].map(engine => engine === 'higgsfield' ? 'Higgsfield MCP estimate_video_cost via video_plan' : engine === 'gemini-omni' ? 'https://aistudio.google.com/docs/models/gemini-omni-flash' : engine === 'veo' ? 'https://cloud.google.com/model-garden/pricing' : engine === 'muse' ? 'https://dev.meta.ai/docs/pricing-rate-limits' : engine === 'wan' ? 'https://fal.ai/models/alibaba/happy-wan' : engine === 'kling' ? 'https://fal.ai/models/kling/v4' : engine === 'ltx-desktop-local' ? 'Local Desktop GPU' : 'https://docs.ltx.io/pricing').join(' ');
  }
  result.quoteFingerprint = digest(JSON.stringify(result));
  return result;
}
function quote(win, { krwPerUsd = 1400, legacy = false } = {}) {
  const p = win.PRODUCTION || {};
  const attempts = p.maxAttempts ?? 3;
  const priorAttempts = Number.isInteger(attempts) && attempts >= 1 && attempts <= 5 ? attempts : null;
  const limit = mode.SCENE_VIDEO_ATTEMPT_LIMIT;
  const current = buildQuote(win, { krwPerUsd, legacy, attempts: legacy ? priorAttempts ?? limit : limit });
  const approved = p.approval?.quoteFingerprint;
  if (legacy || !approved || approved === current.quoteFingerprint) return current;

  // Resume only an exact match to the approved quote from before the scene limit.
  if (priorAttempts !== null && priorAttempts !== limit) {
    const previous = buildQuote(win, { krwPerUsd, legacy: false, attempts: priorAttempts });
    if (previous.quoteFingerprint === approved) return previous;
  }
  if (p.renderRatioVersion === undefined && priorAttempts !== null) {
    const previous = buildQuote(win, { krwPerUsd, legacy: true, attempts: priorAttempts });
    if (previous.quoteFingerprint === approved) return previous;
  }
  return current;
}
function comparisonResolution(win) {
  const p = win.PRODUCTION || {};
  return p.comparison?.resolution || (p.videoProvider === 'host' ? '720p'
    : p.videoProvider === 'astra' ? mode.astraResolution(win) : '1080p');
}

const HELP = [
  'usage: production-cost.js <storyboard dir|scenes.js> [--json] [--krw-per-usd 1400]',
  '       production-cost.js --seconds <1-3600> [--clip-seconds <4-12>] [--json]',
  '',
  'Read-only video-generation cost estimate. Runs with Node, needs no provider keys,',
  'and prints the same option breakdown the approval flow quotes.',
  '',
  'examples:',
  '  duration only  node skills/autoproduce/references/production-cost.js --seconds 90',
  '  storyboard     node skills/autoproduce/references/production-cost.js <storyboard dir>',
  '',
  'options:',
  '  --seconds N        quote a duration-only plan of N seconds (1-3600)',
  '  --clip-seconds N   clip length used by --seconds (4-12, default 5)',
  '  --json             print the quote as JSON instead of the human summary',
  '  --krw-per-usd N    won per dollar used for the KRW column (default 1400)',
  '  --help             print this help and exit',
].join('\n');

function main() {
  const args = process.argv.slice(2), value = name => args[args.indexOf(name) + 1];
  if (args.includes('--help')) return console.log(HELP);
  let win;
  if (args.includes('--seconds')) {
    const seconds = Number(value('--seconds')), clip = args.includes('--clip-seconds') ? Number(value('--clip-seconds')) : 5;
    if (!(seconds > 0 && seconds <= 3600 && clip >= 4 && clip <= 12)) throw new Error('Use --seconds 1–3600 and --clip-seconds 4–12');
    win = { SCENES: Array.from({ length: Math.ceil(seconds / clip) }, (_, i) =>
      ({ type: 'points', duration: Math.min(clip, seconds - i * clip), visual: {} })) };
  } else {
    const target = args[0];
    if (!target || target.startsWith('--')) throw new Error('usage: production-cost.js <storyboard dir|scenes.js> [--json] or --seconds 75');
    win = cost.readScenes(fs.statSync(target).isDirectory() ? path.join(target, 'scenes.js') : target);
  }
  const result = quote(win, { krwPerUsd: args.includes('--krw-per-usd') ? Number(value('--krw-per-usd')) : 1400 });
  if (args.includes('--json')) return console.log(JSON.stringify(result, null, 2));
  console.log('영상 제작 방식 · API 영상 생성비 예상 (이미지·음성·편집·세금 제외)');
  const routes = [...new Set(Object.values(result.options).flatMap(o => o.rows.map(r => {
    const g = r.generation;
    return g ? `${g.model} · ${g.resolution} · ${g.generateAudio ? '음성 포함' : '무음'}` : r.key;
  })))];
  console.log('생성 조건: ' + routes.join(' / '));
  for (const option of Object.values(result.options)) {
    if (option.pendingCreditScenes) {
      console.log(option.label + ' · ' + option.generatedSeconds + 's · Higgsfield credit quote pending for scenes ' + option.pendingCreditScenes.join(', '));
      continue;
    }
    console.log(
    `${option.label}: ${option.clips}개 / 생성 ${option.generatedSeconds}초 · 최초 $${option.firstPassUsd.toFixed(2)} (약 ${option.firstPassKrw.toLocaleString('ko-KR')}원)` +
    ` · 평균 ${Math.min(2, option.maxAttempts)}–${option.maxAttempts}회 시도 $${option.retryLowUsd.toFixed(2)}–$${option.retryHighUsd.toFixed(2)} (약 ${option.retryLowKrw.toLocaleString('ko-KR')}–${option.retryHighKrw.toLocaleString('ko-KR')}원)` +
    (option.provisional ? ' · 장면 확정 전 추산' : ' · 현재 장면 계획 기준'));
  }
  console.log(`원화는 1달러=${result.krwPerUsd}원 가정. 모델·해상도·생성 시간은 --json의 rows에 표시합니다.`);
}
module.exports = { quote, pricedRows, digest, comparisonResolution };
if (require.main === module) {
  try { main(); } catch (e) { console.error('production-cost: ' + e.message); process.exitCode = 1; }
}
