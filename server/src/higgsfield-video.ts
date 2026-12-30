/** A storyboard quote and its single paid job on the remote GenAI gateway. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { astraGenaiBaseUrl, requestGenai } from './astra-genai-client.js';
import { genaiUploadable, uploadGenaiFile } from './astra-genai-upload.js';
import { resolveOutputFile } from './media-utils.js';
import { probeVideo, verifySeedanceVideo } from './seedance-client.js';
import { recordVideoSubmission } from './video-events.js';
import { saveVendorOutput } from './vendor-video.js';
import type { ToolResult } from './handlers.js';

import {
  HIGGSFIELD_ORIGIN,
  quoteSchema,
  receiptSchema,
  type HiggsfieldQuote,
  type HiggsfieldReceipt,
  type HiggsfieldRole,
  type HiggsfieldScene,
} from './higgsfield-contract.js';
const route = '/v1/higgsfield/quotes';
const types: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
};
function gateway() {
  if (astraGenaiBaseUrl() !== HIGGSFIELD_ORIGIN)
    throw new Error('Higgsfield video requires the remote GenAI gateway at ' + HIGGSFIELD_ORIGIN);
}
export async function quoteHiggsfield(
  key: string,
  args: HiggsfieldScene,
  inputs: Record<string, string>,
): Promise<HiggsfieldQuote> {
  gateway();
  const medias: { role: HiggsfieldRole; uri: string; sha256: string }[] = [];
  for (const { role, sourcePath } of args.medias) {
    const mime = types[path.extname(sourcePath).toLowerCase()];
    if (!mime || statSync(sourcePath).size > 32 * 1024 * 1024)
      throw new Error(
        'Higgsfield gateway upload requires PNG, JPEG, WAV, M4A, MP3, OGG or MP4 up to 32 MiB: ' + sourcePath,
      );
    const bytes = readFileSync(sourcePath);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== inputs[sourcePath]) throw new Error('video_plan_stale: reference changed during upload');
    const uri = genaiUploadable(bytes, mime) && (await uploadGenaiFile(bytes, mime));
    if (!uri) throw new Error('Higgsfield reference upload unavailable: ' + path.basename(sourcePath));
    medias.push({ role, uri, sha256 });
  }
  const raw = await requestGenai(
    'POST',
    route,
    {
      key,
      model: args.model,
      ...(args.mode ? { mode: args.mode } : {}),
      prompt: args.prompt,
      duration: args.durationSeconds,
      generate_audio: args.generateAudio,
      resolution: args.resolution,
      aspect_ratio: args.aspectRatio,
      medias,
    },
    600_000,
  );
  const snapshot = receiptSchema.parse(raw);
  if (snapshot.status !== 'quoted')
    throw new Error(snapshot.detail ?? 'Higgsfield quote is already ' + snapshot.status + '. Refresh its request or create a fresh request ID.');
  const quote = quoteSchema.parse(snapshot);
  if (
    quote.request_key !== key ||
    quote.medias.length !== medias.length ||
    quote.medias.some((m, i) => m.role !== medias[i].role || m.sha256 !== medias[i].sha256)
  )
    throw new Error('Higgsfield quote changed the scene key, media content, roles or order');
  if (args.maxCredits !== undefined && quote.credits > args.maxCredits)
    throw new Error('higgsfield_credit_limit: quoted ' + quote.credits + ' credits exceeds ' + args.maxCredits);
  return quote;
}
export async function higgsfieldReceipt(quote: HiggsfieldQuote, submit = false) {
  gateway();
  const url = route + '/' + quoteSchema.parse(quote).id + (submit ? '/submit' : '');
  const receipt = receiptSchema.parse(await requestGenai(submit ? 'POST' : 'GET', url, undefined, 120_000));
  if (
    receipt.id !== quote.id ||
    receipt.request_key !== quote.request_key ||
    receipt.workspace_id !== quote.workspace_id ||
    receipt.quote_ref !== quote.quote_ref ||
    receipt.credits !== quote.credits ||
    JSON.stringify(receipt.medias) !== JSON.stringify(quote.medias)
  )
    throw new Error('Higgsfield receipt does not match the approved scene quote');
  return receipt;
}
export async function verifyHiggsfieldOutput(file: string, args: HiggsfieldScene) {
  await verifySeedanceVideo(file);
  const facts = await probeVideo(file);
  const [w, h] = args.aspectRatio.split(':').map(Number);
  const audio = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      'file:' + file,
    ],
    { encoding: 'utf8', timeout: 15000 },
  ).trim();
  if (args.generateAudio !== Boolean(audio))
    throw new Error('Higgsfield output soundtrack differs from the approved audio setting');
  if (
    !facts ||
    Math.abs(facts.seconds - args.durationSeconds) > Math.max(0.1, 2 / facts.fps) ||
    Math.abs(facts.width / facts.height / (w / h) - 1) > 0.025
  )
    throw new Error('Higgsfield output does not match the approved duration or aspect ratio');
  const tier = args.resolution === '4k' ? 2160 : Number.parseInt(args.resolution, 10);
  // A non-widescreen preset can keep the short edge or the pixel area of its 16:9 tier.
  const shortEdge = Math.min(facts.width, facts.height);
  const equivalent = Math.sqrt(facts.width * facts.height * 9 / 16);
  if (![shortEdge, equivalent].some(edge => Math.abs(edge - tier) <= Math.max(16, tier * 0.03)))
    throw new Error('Higgsfield delivered ' + facts.width + 'x' + facts.height + ' for the approved ' + args.resolution + ' tier');
  return facts;
}
export async function saveHiggsfieldOutput(receipt: HiggsfieldReceipt, args: HiggsfieldScene, expectedSha256?: string) {
  if (receipt.status !== 'completed' || !receipt.job_id || !receipt.result_url)
    throw new Error('Higgsfield returned no completed video');
  if (Object.keys(receipt.adjustments).length)
    return {
      success: false as const,
      providerId: receipt.job_id,
      terminal: false as const,
      error:
        'Higgsfield adjusted the approved request. Review the existing job: ' +
        JSON.stringify(receipt.adjustments),
    };
  const url = new URL(receipt.result_url);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Higgsfield result URL');
  const target = resolveOutputFile(args.outputPath, args.filename, 'video');
  let native: Awaited<ReturnType<typeof verifyHiggsfieldOutput>> | undefined;
  let sha256: string | undefined;
  const saved = await saveVendorOutput(
    {
      state: 'done',
      url: url.href,
      meta: {
        gatewayOrigin: receipt.gateway_origin,
        workspaceId: receipt.workspace_id,
        quoteId: receipt.id,
        quoteRef: receipt.quote_ref,
        credits: receipt.credits,
      },
    },
    target,
    receipt.job_id,
    async (file) => {
      sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
      if (expectedSha256 && sha256 !== expectedSha256)
        throw new Error('Higgsfield recovery returned different bytes for the original job');
      native = await verifyHiggsfieldOutput(file, args);
    },
  );
  if (saved.success)
    Object.assign(saved.meta, {
      model: args.model,
      promptSha256: createHash('sha256').update(args.prompt).digest('hex'),
      quotedResolution: args.resolution,
      native,
      sha256,
    });
  return saved;
}
export async function executeHiggsfield(quote: HiggsfieldQuote, args: HiggsfieldScene): Promise<ToolResult> {
  resolveOutputFile(args.outputPath, args.filename, 'video');
  let receipt = await higgsfieldReceipt(quote, true);
  const id = receipt.job_id;
  if (id) recordVideoSubmission(id);
  for (let i = 0; i < 60 && receipt.status === 'submitted'; i++) {
    if (i) await new Promise((resolve) => setTimeout(resolve, 5000));
    try {
      receipt = await higgsfieldReceipt(quote);
    } catch (error) {
      throw new Error('Higgsfield status unavailable; refresh the existing quote: ' + String(error));
    }
    if (!id || receipt.job_id !== id) throw new Error('Higgsfield job ID changed during polling');
  }
  if (receipt.status === 'completed') {
    const output = await saveHiggsfieldOutput(receipt, args);
    if (output.success) return { content: [{ type: 'text', text: JSON.stringify(output) }] };
    return { isError: true, content: [{ type: 'text', text: output.error }] };
  }
  return {
    isError: true,
    terminal: receipt.status === 'failed',
    content: [
      {
        type: 'text',
        text:
          receipt.detail ??
          'Higgsfield status ' + receipt.status + '. Refresh the original request with video_status.',
      },
    ],
  };
}
