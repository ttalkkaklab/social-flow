import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { config, disabledToolPatterns } from './config.js';
import { readImageMetadata } from './image-media.js';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
import { atomicJson, routingHash, withinDirectory } from './routing-files.js';
import { resolveToolGate } from './tool-gate.js';

export interface SheetAsset {
  id?: string; name?: string; description?: string; layout?: string; invariants?: unknown;
  researchRequired?: boolean; research?: unknown;
}

interface ResearchSource { url?: string; image?: string; observed?: string }
interface VisualResearch { query?: string; observed?: string; sources?: ResearchSource[] }
export type SearchDecision = { action:'restore' } | {
  action:'skip'; hostSearchUnavailable:true; confirmWithoutSearch:true; reason:string; userReply:string;
};
const filled = (s:unknown):s is string => typeof s==='string' && !!s.trim();
const consentFile = (dir:string) => path.join(dir,'.asset-search.json');

export function assetSearchStatus(dir:string) {
  const enabled = (name:string) => resolveToolGate(name,{jsonPatterns:disabledToolPatterns()}).enabled;
  const available = (filled(config.serpApiKey) && enabled('serp_image_search')) ||
    (filled(config.naverClientId) && filled(config.naverClientSecret) && enabled('naver_search'));
  const file=consentFile(dir);
  const saved=existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : undefined;
  const waived=!!(saved?.directory===realpathSync(dir) && saved.action==='skip' && saved.hostSearchUnavailable===true &&
    saved.confirmWithoutSearch===true && filled(saved.reason) && filled(saved.userReply));
  return {available, waived, next:waived ? 'continue_without_search' :
    available ? 'search' : 'use_host_search_or_ask_user_once'};
}

// The server can inspect its own tools. Only the host knows whether it also offers image search.
export function saveSearchDecision(dir:string, decision:SearchDecision) {
  const file=consentFile(dir);
  if (decision.action==='restore') { rmSync(file,{force:true}); return; }
  if (decision.action!=='skip' || assetSearchStatus(dir).available || decision.hostSearchUnavailable!==true || decision.confirmWithoutSearch!==true ||
      !filled(decision.reason) || !filled(decision.userReply))
    throw Error('asset_search_consent_required: use available search first. Only an explicit user reply when no search tool is available permits skipping.');
  atomicJson(file,{...decision,directory:realpathSync(dir),at:new Date().toISOString()});
}

// Cache only the normalized visual sample, keyed by the bytes we just read.
const samples=new Map<string,Buffer>();
function sample(file:string, hash:string) {
  const hit=samples.get(hash);
  if (hit) return hit;
  const pixels=execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-abort_on','empty_output',
    '-protocol_whitelist','file,pipe','-i',file,'-frames:v','1','-vf','scale=32:32:flags=area','-pix_fmt','rgb24',
    '-f','rawvideo','pipe:1'],{timeout:30000,stdio:['ignore','pipe','pipe']});
  if (pixels.length!==32*32*3) throw Error('empty frame');
  if (samples.size>=512) samples.clear();
  samples.set(hash,pixels);
  return pixels;
}
function nearDuplicate(a:Buffer,b:Buffer) {
  let distance=0;
  for (let i=0;i<a.length;i++) distance+=Math.abs(a[i]-b[i]);
  return distance/a.length<3;
}

export function checkedAssetResearch(entry: SheetAsset, boardDir: string, decisionDir=boardDir) {
  const record = entry.research as VisualResearch | undefined;
  const missing = (detail: string): never => {
    throw new Error('asset_research_required: '+entry.id+' needs '+detail+
      '. Search and inspect three distinct real pictures per prop, outfit or background. Record query, sources[{url,image,observed}] and observed. If no search tool exists, check storyboard_read level=assets and ask once before saving assetSearch.');
  };
  if ((entry.research===undefined || entry.research==='none') && assetSearchStatus(decisionDir).waived) return;
  if (!filled(record?.query)) return missing('the image search query');
  if (!filled(record.observed) || nonEnglishOutsideQuotes(record.observed))
    return missing('visual observations in English with any lettering in quotes');
  const pictures: {url:string;file:string;sha256:string;observed:string}[]=[];
  const views:Buffer[]=[];
  const root=realpathSync(boardDir);
  const channel=path.basename(path.dirname(path.dirname(root)))==='episodes' ?
    path.resolve(root,'../../../assets') : undefined;
  for (const source of Array.isArray(record.sources) ? record.sources : []) {
    if (!filled(source?.image) || !filled(source.url) || !/^https?:\/\//i.test(source.url) || !URL.canParse(source.url)) continue;
    if (path.isAbsolute(source.image)) return missing('a sheet-relative image path');
    const url=new URL(source.url);
    url.hash='';
    if (url.username || url.password) return missing('a public page URL');
    let file:string, sha256:string, pixels:Buffer;
    try {
      file=realpathSync(path.resolve(root,source.image));
      if ((!withinDirectory(root,file) && !(channel && withinDirectory(channel,file))) || !statSync(file).isFile()) throw Error();
      const meta=readImageMetadata(file);
      sha256=meta.sha256;
      pixels=sample(file,sha256);
    } catch { return missing('a decodable real reference picture at '+source.image); }
    if (!filled(source.observed)) return missing('an observation from each inspected picture');
    if (views.some(view=>nearDuplicate(view,pixels))) continue;
    views.push(pixels);
    pictures.push({url:url.href,file,sha256,observed:source.observed.trim()});
  }
  if (pictures.length<3) return missing('three distinct inspected web images ('+pictures.length+'/3)');
  return {assetId:entry.id,query:record.query,observed:record.observed.trim(),pictures};
}

export function sheetRows<T extends SheetAsset>(rows?:T[]):T[] {
  if (Array.isArray(rows)) return rows;
  return Object.entries(rows??{}).map(([id,row])=>({...row as T,id}));
}

export function checkSheetChanges(previous:unknown, next:unknown, dir:string) {
  type Sheets = {props?:SheetAsset[];locations?:SheetAsset[]};
  const before=previous as Sheets|undefined, after=next as Sheets|undefined;
  for (const kind of ['props','locations'] as const) {
    const old=new Map(sheetRows(before?.[kind]).map(s=>[s.id,routingHash(s)]));
    for (const entry of sheetRows(after?.[kind])) {
      if (!filled(entry?.id)) throw Error('asset_id_required: '+kind);
      if (old.get(entry.id)!==routingHash(entry)) checkedAssetResearch(entry,dir);
    }
  }
}

export function researchDirection(items: NonNullable<ReturnType<typeof checkedAssetResearch>>[]) {
  return items.map(item => 'For visible details of '+item.assetId+', follow the observed appearance: '+item.observed+
    ' Keep the story’s own wording and particulars.').join(' ');
}
