import { OMNI_RATES } from './gemini-omni.js';
import { localVideoStrategy } from './local-video-models.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { priceOf } from './usage-ledger.js';
import { SEEDANCE_MODEL_SPECS, type SeedanceModel } from './seedance-client.js';
import { MINIMAX_MODELS, type MinimaxModel } from './minimax-video.js';
import { prepareMuseRequest, type PrepareMuseContext } from './muse-video.js';
import { prepareWanRequest, type PrepareWanContext } from './wan-video.js';
import { prepareKlingRequest, type PrepareKlingContext } from './kling-video.js';

const PRICE_FILE = fileURLToPath(new URL('../../skills/autoproduce/references/prices.tsv', import.meta.url));
const TOKEN_RATES: Record<string, number[]> = {
  'dreamina-seedance-2-5-260628': [10.7, 6.4, 11.7, 7, 4.7, 2.9],
  'dreamina-seedance-2-5-flash-261115': [7, 4.3],
  'dreamina-seedance-2-0-260128': [7, 4.3, 7.7, 4.7, 4, 2.4],
  'dreamina-seedance-2-0-fast-260128': [5.6, 3.3],
  'dreamina-seedance-2-0-mini-260615': [3.5, 2.1],
};
export interface VideoQuoteComponent {
  key: string;
  quantity: number;
  unitUsd: number;
}
export interface VideoQuote {
  reserveUsd: number;
  estimatedUsd: number;
  tokenRate?: number;
  components?: VideoQuoteComponent[];
  basis: string;
  revision: string;
}
const roundUp = (n: number) => Math.ceil(n * 1e6) / 1e6;
export function priceRateUsd(key: string): number {
  const prices = readFileSync(PRICE_FILE, 'utf8');
  const row = prices.split('\n').find(line => line.startsWith(key + '\t'))?.split('\t');
  if (!row || !['official', 'derived', 'measured'].includes(row[3]) || !Number.isFinite(Number(row[2])))
    throw new Error('Price unverified; no automatic zero-cost fallback: ' + key);
  return Number(row[2]);
}
export function quoteVideo(
  tool: string,
  args: Record<string, unknown>,
  providerCtx?: PrepareMuseContext | PrepareWanContext | PrepareKlingContext,
): VideoQuote {
  const prices = readFileSync(PRICE_FILE, 'utf8');
  // Adding Gemini, Muse, Wan or Kling rates must not invalidate existing approvals for other providers.
  const omni = tool.startsWith('gemini_omni_');
  const muse = tool.startsWith('muse_');
  const wan = tool.startsWith('wan_');
  const kling = tool.startsWith('kling_');
  let applicable = omni ? prices : prices.replace(/^(?:image\.gemini-|omni\.1\.2-flash\.)[^\n]*\n/gm, '');
  if (!muse) applicable = applicable.replace(/^muse\.[^\n]*\n/gm, '');
  if (!wan) applicable = applicable.replace(/^wan\.[^\n]*(?:\n|$)/gm, '');
  if (!kling) applicable = applicable.replace(/^kling\.[^\n]*(?:\n|$)/gm, '');
  const revision = createHash('sha256').update(applicable + JSON.stringify(TOKEN_RATES)).digest('hex');
  if (tool === 'higgsfield_scene' || tool.startsWith('astra_genai_')) {
    if (typeof args.reserveUsd !== 'number' || !Number.isFinite(args.reserveUsd) || args.reserveUsd < 0)
      throw new Error('genai_quote_required: supply an explicit reserveUsd; no published gateway price is assumed');
    return { reserveUsd: args.reserveUsd, estimatedUsd: args.reserveUsd, basis: 'Caller reservation; gateway pricing unverified, not a provider invoice cap', revision };
  }
  if (tool.startsWith('astra_') || tool.startsWith('ltx_desktop_') || localVideoStrategy(tool)) return { reserveUsd: 0, estimatedUsd: 0, basis: 'Self-hosted: no API charge; infrastructure excluded', revision };
  if (tool.startsWith('seedance_')) {
    const model = String(args.model), resolution = String(args.resolution);
    const spec = SEEDANCE_MODEL_SPECS[model as SeedanceModel];
    const hasVideo = ['referenceVideoPaths', 'referenceVideoUrls', 'referenceVideoTaskIds'].some(k => Array.isArray(args[k]) && args[k].length);
    const rates = TOKEN_RATES[model];
    const index = resolution === '4k' ? 4 : resolution === '1080p' ? 2 : 0;
    const tokenRate = rates?.[index + (hasVideo ? 1 : 0)];
    if (!spec || !Number.isFinite(tokenRate)) throw new Error('Price unavailable for selected Seedance deployment');
    const pixels = ({ '480p': 864 * 512, '720p': 1344 * 768, '1080p': 1984 * 1152, '4k': 3904 * 2240 } as Record<string, number>)[resolution];
    const seconds = args.durationSeconds === -1 ? spec.duration[1] : Number(args.durationSeconds);
    // Reserve the entire permitted reference duration, including remote clips we cannot measure.
    // This is an estimate bound against the pinned rate sheet, not a vendor-enforced dollar cap.
    const inputSeconds = hasVideo ? spec.referenceVideos.totalSeconds : 0;
    const estimatedUsd = roundUp((seconds + inputSeconds) * pixels * 24 / 1024 * tokenRate / 1e6);
    return { estimatedUsd, reserveUsd: estimatedUsd, tokenRate, revision,
      basis: 'BytePlus token rates checked 2026-11-22; padded pixel estimate and maximum reference duration; settle completion_tokens' };
  }
  if (muse) {
    const rate = (key: string) => {
      const row = prices.split('\n').find(line => line.startsWith(key + '\t'))?.split('\t');
      if (!row || !['official', 'derived', 'measured'].includes(row[3]) || !Number.isFinite(Number(row[2])))
        throw new Error('Price unverified; no automatic zero-cost fallback');
      return { usd: Number(row[2]), grade: row[3], note: row[4] };
    };
    const prepared = prepareMuseRequest(tool, args, providerCtx as PrepareMuseContext | undefined);
    const outRate = rate(prepared.billingInputs.outputPriceKey);
    const inRate = rate(prepared.billingInputs.inputPriceKey);
    const outUsd = prepared.billingInputs.outputSeconds * outRate.usd;
    const inReserved = prepared.billingInputs.reservedInputVideoSeconds * inRate.usd;
    const inMeasured = prepared.billingInputs.measuredInputVideoSeconds !== null
      ? prepared.billingInputs.measuredInputVideoSeconds * inRate.usd : inReserved;
    const estimatedUsd = roundUp(Math.round((outUsd + inMeasured) * 1e9) / 1e9);
    const reserveUsd = roundUp(Math.round((outUsd + inReserved) * 1e9) / 1e9);
    const components: VideoQuoteComponent[] = [
      { key: prepared.billingInputs.outputPriceKey, quantity: prepared.billingInputs.outputSeconds, unitUsd: outRate.usd },
      ...(prepared.billingInputs.reservedInputVideoSeconds > 0
        ? [{ key: prepared.billingInputs.inputPriceKey, quantity: prepared.billingInputs.measuredInputVideoSeconds ?? prepared.billingInputs.reservedInputVideoSeconds, unitUsd: inRate.usd }]
        : []),
    ];
    const inputNote = prepared.billingInputs.reservedInputVideoSeconds > 0
      ? `; input video ${prepared.billingInputs.measuredInputVideoSeconds === null ? 'conservative ceiling ' : ''}${prepared.billingInputs.reservedInputVideoSeconds} s × $${inRate.usd}/s`
      : '';
    return {
      estimatedUsd, reserveUsd, components, revision,
      basis: `${prepared.billingInputs.outputPriceKey}; ${outRate.grade}; ${prepared.billingInputs.outputSeconds} s × $${outRate.usd}/s${inputNote}`,
    };
  }
  if (wan) {
    const rate = (key: string) => {
      const row = prices.split('\n').find(line => line.startsWith(key + '\t'))?.split('\t');
      if (!row || !['official', 'derived', 'measured'].includes(row[3]) || !Number.isFinite(Number(row[2])))
        throw new Error('Price unverified; no automatic zero-cost fallback: ' + key);
      return { usd: Number(row[2]), grade: row[3], note: row[4] };
    };
    const prepared = prepareWanRequest(tool, args, providerCtx as PrepareWanContext | undefined);
    const outRate = rate(prepared.billingInputs.outputPriceKey);
    const inRate = rate(prepared.billingInputs.inputPriceKey);
    const components: VideoQuoteComponent[] = [
      { key: prepared.billingInputs.outputPriceKey, quantity: prepared.billingInputs.outputSeconds, unitUsd: outRate.usd },
      ...(prepared.billingInputs.measuredInputVideoSeconds > 0
        ? [{ key: prepared.billingInputs.inputPriceKey, quantity: prepared.billingInputs.measuredInputVideoSeconds, unitUsd: inRate.usd }]
        : []),
    ];
    const rawUsd = components.reduce((sum, c) => sum + c.quantity * c.unitUsd, 0);
    const estimatedUsd = roundUp(Math.round(rawUsd * 1e9) / 1e9);
    const inputNote = prepared.billingInputs.measuredInputVideoSeconds > 0
      ? `; input video ${prepared.billingInputs.measuredInputVideoSeconds.toFixed(2)} s × $${inRate.usd}/s`
      : '';
    return {
      estimatedUsd, reserveUsd: estimatedUsd, components, revision,
      basis: `${prepared.billingInputs.outputPriceKey}; ${outRate.grade}; ${prepared.billingInputs.outputSeconds} s × $${outRate.usd}/s${inputNote}`,
    };
  }
  if (kling) {
    const rate = (key: string) => {
      const row = prices.split('\n').find(line => line.startsWith(key + '\t'))?.split('\t');
      if (!row || !['official', 'derived', 'measured'].includes(row[3]) || !Number.isFinite(Number(row[2])))
        throw new Error('Price unverified; no automatic zero-cost fallback: ' + key);
      return { usd: Number(row[2]), grade: row[3], note: row[4] };
    };
    const prepared = prepareKlingRequest(tool, args, providerCtx as PrepareKlingContext | undefined);
    const components: VideoQuoteComponent[] = prepared.billingInputs.components.map(c => ({
      key: c.key,
      quantity: c.quantity,
      unitUsd: rate(c.key).usd,
    }));
    const rawUsd = components.reduce((sum, c) => sum + c.quantity * c.unitUsd, 0);
    const estimatedUsd = roundUp(Math.round(rawUsd * 1e9) / 1e9);
    const desc = components.map(c => `${c.key} (${c.quantity} s × $${c.unitUsd}/s)`).join(' + ');
    return {
      estimatedUsd, reserveUsd: estimatedUsd, components, revision,
      basis: `Kling fal.ai official; ${desc}`,
    };
  }
  const price = priceOf(tool, args);
  const rate = (key: string | null) => {
    const row = prices.split('\n').find(line => line.startsWith(key + '\t'))?.split('\t');
    if (!row || !['official', 'derived', 'measured'].includes(row[3]) || !Number.isFinite(Number(row[2])))
      throw new Error('Price unverified; no automatic zero-cost fallback');
    return { usd: Number(row[2]), grade: row[3], note: row[4] };
  };
  if (price.quantity === null) throw new Error('Price unverified; no automatic zero-cost fallback');
  const row = rate(price.key);
  let estimatedUsd = row.usd * price.quantity, extra = '';
  if (omni) {
    const images = Array.isArray(args.referenceImagePaths) ? args.referenceImagePaths.length : [args.sourceImagePath,args.lastImagePath].filter(Boolean).length;
    const input = Buffer.byteLength(String(args.prompt ?? '')) + images * 1120;
    estimatedUsd += (input * OMNI_RATES.input + 1024 * OMNI_RATES.text) / 1e6;
    extra = '; allowance for prompt bytes, 1120 tokens per picture and 1024 thinking tokens. Actual token use may differ';
  }
  // MiniMax bills input pictures past its free allowance (first/last frames and references alike).
  if (tool.startsWith('minimax_')) {
    const model = String(args.model ?? 'MiniMax-H3') as MinimaxModel;
    const images = [args.sourceImagePath, args.lastImagePath].filter(Boolean).length + (Array.isArray(args.referenceImagePaths) ? args.referenceImagePaths.length : 0);
    const paid = Math.max(0, images - (MINIMAX_MODELS[model]?.freeImages ?? 0));
    if (paid) { estimatedUsd += paid * rate(`minimax.${model.toLowerCase()}.image`).usd; extra = `; ${paid} paid input image(s)`; }
  }
  // Float sums (5 × 0.08 + 2 × 0.04) land a hair above the cent; trim that before rounding up.
  estimatedUsd = roundUp(Math.round(estimatedUsd * 1e9) / 1e9);
  return { estimatedUsd, reserveUsd: estimatedUsd, revision, basis: `${price.key}; ${row.grade}; ${price.note || row.note}${extra}` };
}
