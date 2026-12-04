import { statSync } from 'node:fs';
import researchPath from 'node:path';
import { verifyImageFile } from './image-media.js';
import { nonEnglishOutsideQuotes } from './prompt-language.js';

export interface SheetAsset {
  id?: string; name?: string; description?: string; layout?: string; invariants?: unknown;
  researchRequired?: boolean; research?: unknown;
}

interface ResearchSource { url?: string; image?: string }
interface VisualResearch { query?: string; observed?: string; sources?: ResearchSource[] }

// These common sheet labels also cover older boards. Authors mark other recognizable
// objects explicitly, including a fixture known only by its local or fictional name.
const money = /\b(?:banknotes?|bank notes?|paper money|dollar bills?|won notes?|coins?|currency|cash|money)\b|지폐|동전|화폐|현금|원권/i;
const documentLabel = /\b(?:documents?|paperwork|deeds?|handwritten wills?|contracts?|certificates?|diplomas?|receipts?|passports?|id cards?)\b|문서|서류|유언장|계약서|증명서|영수증|신분증|여권|합격증|면허증/i;
const signage = /\b(?:signboards?|signage|(?:shop|storefront|street|road|station|neon|traffic|store|metal|illuminated|hanging|directional) signs?|signs? (?:above|over|on|reads?|mounted|hangs?))\b|간판|표지판|도로명판|이정표/i;
const namedObject = /(?:^|[-_ ])(?:signs?|bills?|wills?|돈)(?:$|[-_ 0-9])/i;
const objectLabels = [money, documentLabel, signage];
function depictsRealObject(field: unknown) {
  if (typeof field !== 'string') return false;
  const label = field.replace(/[-_]/g, ' ');
  return objectLabels.some(pattern => Array.from(label.matchAll(new RegExp(pattern.source, 'gi'))).some(match => {
    const before = label.slice(0, match.index);
    const after = label.slice(match.index! + match[0].length);
    return !/\b(?:no|without|free of)\s+(?:(?:any|a|an|visible)\s+)*$/i.test(before) &&
      !/^(?:이|가|은|는|도)?\s*(?:없는|없이|없음|없다)/u.test(after);
  }));
}

export function checkedAssetResearch(entry: SheetAsset, boardDir: string) {
  const names = [entry.id, entry.name].filter((v): v is string => typeof v === 'string');
  const depicted = [entry.description, entry.layout, ...(Array.isArray(entry.invariants) ? entry.invariants : [entry.invariants])];
  if (!entry.researchRequired && !names.some(name => namedObject.test(name) || depictsRealObject(name)) && !depicted.some(depictsRealObject)) return;
  const record = entry.research as VisualResearch | undefined;
  const missing = (detail: string): never => {
    throw new Error(`asset_research_required: ${entry.id} needs ${detail}. Search for the real item, open and save its picture, then record research {query, sources:[{url,image}], observed} on its sheet.`);
  };
  if (typeof record?.query !== 'string' || !record.query.trim()) return missing('the image search query');
  if (typeof record.observed !== 'string' || !record.observed.trim() || nonEnglishOutsideQuotes(record.observed))
    return missing('visual observations in English with any lettering in quotes');
  const pictures = [];
  for (const source of Array.isArray(record.sources) ? record.sources : []) {
    // A local product photo or a page without a picture can supplement a searched example.
    if (!source?.image || typeof source.url !== 'string' || !/^https?:\/\//i.test(source.url) || !URL.canParse(source.url)) continue;
    if (typeof source.image !== 'string' || researchPath.isAbsolute(source.image)) return missing('a storyboard-relative image path');
    const file = researchPath.resolve(boardDir, source.image);
    try {
      if (!statSync(file).isFile()) throw new Error('not an image file');
      pictures.push({ url: source.url, file, sha256: verifyImageFile(file).sha256 });
    } catch {
      return missing('a decodable real reference picture at ' + source.image);
    }
  }
  if (!pictures.length) return missing('a saved and viewed picture from the search');
  return { assetId: entry.id, query: record.query, observed: record.observed.trim(), pictures };
}

export function researchDirection(items: NonNullable<ReturnType<typeof checkedAssetResearch>>[]) {
  return items.map(item => `For visible details of ${item.assetId}, follow the observed appearance: ${item.observed} Keep the story's own wording and particulars.`).join(' ');
}
