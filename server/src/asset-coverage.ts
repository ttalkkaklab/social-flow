import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checkedAssetResearch, sheetRows, type SheetAsset } from './asset-research.js';
import { routingHash } from './routing-files.js';
import { readImageMetadata, verifyImageFile } from './image-media.js';

type Prop = SheetAsset & {id:string; kind?:string; wearerId?:string; quantity?:number; tracking?:string;
  references?: {path:string;version:string;condition?:string}[]; appearanceVersion?:string; imageUrl?:string; shotIds?:string[]};
type Mark = {picture?:string; visibleSubjects?:string[]; momentIds?:string[]};
type Card = {
  id:string; scene:number; type?:string; locationId?:string; summary?:string; pictureBeat?:string;
  performance?:{kind:string;text?:string;videoDirection?:string}[];
  moments?:{id:string;beatKey?:string;visible?:string;caption?:string}[];
  shot?:{videoDesign?:{action?:string;before?:string;after?:string};location?:{id?:string;zoneId?:string;route?:string[];manifestSha256?:string;staging?:{props?:{id:string}[]}}};
  visual?:{props?:string[];frames?:{endProps?:string[]};locationId?:string;character?:string|string[];characters?:string[];bystanders?:string[];guideFrames?:Mark[];
    references?:{role?:string;use?:string;path?:string}[];
    worn?:Record<string,string>; assetReview?:{basis:string;excluded?:Record<string,string>};
    propUsage?:{propId:string;visible?:boolean}[]};
};
type Place = SheetAsset & {panels?:Record<string,string>;imageUrl?:string;referenceImage?:string};
type InventoryBoard = {
  STORY?:{authoring?:string;shotVideoVersion?:number;assetInventoryVersion?:number};
  STRUCTURE?:{scenes?:{no:number;locationId?:string;pictureBeats?:{key:string;summary?:string;opening?:string}[]}[]};
  SCENES?:Card[]; SB_DOC?:{props?:Prop[];locations?:Place[];characters?:{id:string}[]};
};
type Snapshot={propId:string;errors:string[];visible:boolean;references:{path:string}[];before?:{holderId?:string;location?:string}};
const continuity=()=>createRequire(import.meta.url)('../../skills/storyboard/references/prop-continuity.js') as {
  snapshot(board:unknown,index:number,ids:string[],opts:{lenient:boolean}):Snapshot[];
};

export function currentPropPicture(board:unknown,card:unknown,row:unknown) {
  const entry=row as Prop;
  const index=(board as InventoryBoard).SCENES?.findIndex(c=>c.id===(card as Card)?.id)??-1;
  const snap=index>=0 && entry.references?.length ? continuity().snapshot(board,index,[entry.id],{lenient:true})[0] : undefined;
  return propPicture(entry,snap);
}
export function propPicture(entry:Prop, snapshot?:Pick<Snapshot,'references'>) {
  const refs=entry.references??[];
  return snapshot?.references[0]?.path ?? refs.find(r=>r.version===entry.appearanceVersion && !r.condition)?.path
    ?? entry.imageUrl ?? refs[0]?.path;
}

// Positive visual evidence only. Spoken prices and routine adjustments to clothes are not sheet changes.
function cues(text:string) {
  const found=new Set<string>();
  for (const clause of text.split(/[.!?;\n]/)) {
    const visible=clause.replace(/\b(?:no|without|not holding)\s+(?:any |visible |gold |silver )*(?:coins?|cash|money|banknotes?)\b|(?:동전|금화|은화|지폐|돈)(?:이|은|도)?\s*(?:한[닢장]|하나도)?\s*없/gi,'');
    if (/\b(?:coins?|banknotes?|dollar bills?)\b|(?:count|hand|offer|pass|slide|take|hold|pay)\w*\b.{0,30}\b(?:cash|money)\b|동전|지폐|금화|은화|(?:돈|현금)(?:을|으로)\s*(?:세|센|건네|내|건넨|쥐|민|밀|결제)/i.test(visible)) found.add('money');
    if (/예복|시착|거울.{0,10}옷|mirrored outfit|갈아\s*입|깃털\s*모자|꽉\s*끼는\s*정장|옷더미|(?:남색|자수).{0,14}재킷|잠옷 차림|\b(?:formal (?:suit|outfit|dress)|court (?:suit|outfit)|plumed hat|doublet|navy jacket|lace ruff)\b|\b(?:puts? on|tries? on|changes? into|dons?|pulls? out|slips? into)\b.{0,48}\b(?:clothes|outfit|costume|gown|suit|dress|jacket|uniform|cloak|robe|coat|hat)\b/i.test(visible)) found.add('costume');
    if (/\b(?:passports?|receipts?|certificates?|contracts?|deeds?)\b|계약서|증명서|영수증|여권|유언장/i.test(visible)) found.add('document');
  }
  return [...found];
}
const strings=(items:unknown[])=>items.filter((s):s is string=>typeof s==='string' && !!s.trim());
const separate=(values:string[])=>[...new Set(values)];

export function assetCoverage(board:unknown,dir:string,shotIds?:string[],decoded?:Map<string,string>) {
  const {STORY,SCENES:cards=[],SB_DOC:doc={},STRUCTURE}=board as InventoryBoard;
  const props=sheetRows(doc.props), locations=sheetRows(doc.locations), people=new Set(sheetRows(doc.characters).map(c=>c.id));
  const worn=new Map<string,string>();
  const evidence:Record<string,string>={};
  const research=new Map<SheetAsset,string>();
  const reports=[];
  const strict=STORY?.assetInventoryVersion===1;
  const v2=STORY?.shotVideoVersion===2;
  const managed=!!STORY?.shotVideoVersion || STORY?.authoring==='story-first' || strict;
  function inspect(entry:SheetAsset, root=dir) {
    if (!research.has(entry)) {
      try {
        const proof=checkedAssetResearch(entry,root,dir);
        for (const picture of proof?.pictures??[]) evidence[picture.file]=picture.sha256;
        research.set(entry,'');
      } catch (error) { research.set(entry,(error as Error).message); }
    }
    return research.get(entry);
  }
  for (const [index,card] of cards.entries()) {
    const v=card.visual??{};
    for (const [actor,id] of Object.entries(v.worn??{})) {
      if (id==='default') worn.delete(actor); else worn.set(actor,id);
    }
    if (!card.id || card.type==='outro' || card.type==='broll' || shotIds && !shotIds.includes(card.id)) continue;
    const owner=STRUCTURE?.scenes?.find(s=>s.no===card.scene);
    const design=card.shot?.videoDesign;
    const marks=v.guideFrames??[], moments=card.moments??[];
    const beats=owner?.pictureBeats?.filter(b=>b.key && (b.key===card.pictureBeat || moments.some(m=>m.beatKey===b.key)))??[];
    const words=separate(strings([card.summary,design?.before,design?.action,design?.after,
      ...beats.flatMap(b=>[b.summary,b.opening]),...moments.flatMap(m=>[m.visible,m.caption]),
      ...(card.performance??[]).filter(a=>a.kind==='action').flatMap(a=>[a.text,a.videoDirection]),...marks.map(m=>m.picture)]));
    const cast=strings([v.character,v.characters,v.bystanders].flat().map(c=>typeof c==='object' && c ? (c as {id?:string}).id : c));
    const staged=card.shot?.location?.staging?.props?.map(p=>p.id)??[];
    const linked=separate([...(v.props??[]),...(v.frames?.endProps??[])]), seen=marks.flatMap(m=>m.visibleSubjects??[]);
    const active=[...worn].filter(([actor])=>cast.includes(actor)||seen.includes(actor));
    const location=card.locationId??v.locationId??owner?.locationId??card.shot?.location?.id;
    const attachments=(v.references??[]).filter(r=>r.use==='video'||r.use==='both');
    const attachedProps=attachments.filter(r=>r.role==='prop');
    const attachedPlaces=attachments.filter(r=>r.role==='background'||r.role==='location');
    const pin=card.shot?.location;
    const basis=routingHash({attachments,zone:pin?.zoneId,route:pin?.route,siteRevision:pin?.zoneId?pin.manifestSha256:undefined,id:card.id,words,cast,staged,active,location,linked,usage:v.propUsage,subjects:marks.map(m=>m.visibleSubjects)});
    const current=v.assetReview?.basis===basis;
    const issues:string[]=[];
    if ((strict || v.assetReview) && !current) issues.push('record visual.assetReview.basis after reviewing this shot');
    const expected=separate([...linked,...staged,...props.filter(p=>p.shotIds?.includes(card.id)||seen.includes(p.id)).map(p=>p.id),
      ...active.map(([,id])=>id),...(v.propUsage??[]).filter(u=>u.visible!==false).map(u=>u.propId)]);
    const hidden=(id:string)=>v.propUsage?.some(u=>u.propId===id && u.visible===false);
    const matches=(kind:string, ids:string[])=>props.some(p=>ids.includes(p.id)&&linked.includes(p.id)&&!hidden(p.id)&&p.kind===kind);
    const detected=cues(words.join('\n'));
    for (const kind of detected) {
      if (current && strings([v.assetReview?.excluded?.[kind]]).length) continue;
      if (!matches(kind,linked)) issues.push('register and link '+kind);
      else for (const [n,mark] of marks.entries()) {
        const markWords=strings([mark.picture,...moments.filter(m=>mark.momentIds?.includes(m.id)).map(m=>m.visible)]);
        if (mark.visibleSubjects && cues(markWords.join('\n')).includes(kind) && !matches(kind,mark.visibleSubjects))
          issues.push('include '+kind+' in guide '+(n+1)+' visibleSubjects');
      }
    }
    for (const [actor,id] of active) {
      if (!props.some(p=>p.id===id && p.kind==='costume' && p.wearerId===actor)) issues.push('bind costume '+id+' to '+actor);
      if (hidden(id)||marks.some(m=>m.visibleSubjects?.includes(actor)&&!m.visibleSubjects.includes(id)))
        issues.push('show '+id+' with '+actor+' or explicitly change visual.worn');
    }
    const registeredPictures=new Set<string>();
    for (const id of expected) {
      const p=props.find(item=>item.id===id);
      if (!p) { issues.push('unknown prop '+id); continue; }
      if (props.filter(item=>item.id===id).length!==1) issues.push('ambiguous prop '+id);
      if (!linked.includes(id)) issues.push('add '+id+' to visual.props');
      if (hidden(id) && !seen.includes(id) && !staged.includes(id)) continue;
      if (marks.length && marks.every(m=>m.visibleSubjects) && !seen.includes(id)) issues.push('place '+id+' in the visible guide');
      if (p.kind==='costume' && (!p.wearerId || !people.has(p.wearerId))) issues.push('set registered wearerId on '+id);
      if (p.kind==='costume' && p.wearerId && cast.includes(p.wearerId) && worn.get(p.wearerId)!==id &&
          !Object.hasOwn(v.worn??{},p.wearerId)) issues.push('identify the outfit worn by '+p.wearerId+' in visual.worn');
      if (p.kind==='money' && (p.tracking!=='continuity' || !Number.isSafeInteger(p.quantity) || Number(p.quantity)<1))
        issues.push('track '+id+' with quantity and custody');
      const error=inspect(p);
      if (error) issues.push(error);
      try {
        const [snap]=continuity().snapshot(board,index,[id],{lenient:true});
        if (!snap.visible || (strict || v2 || p.kind==='money') && snap.errors.length || p.kind==='money' && (!snap.before || snap.before.holderId==='unknown' || !snap.before.location || snap.before.location==='unknown'))
          issues.push('check propUsage and custody for '+id);
        const picture=propPicture(p,snap);
        if (!picture) throw Error();
        const file=path.resolve(dir,picture);
        if (!evidence[file]) {
          // Reuse a successful decode only for identical bytes in this inspection.
          const prior=decoded?.get(file);
          evidence[file]=prior && readImageMetadata(file).sha256===prior ? prior : verifyImageFile(file).sha256;
          decoded?.set(file,evidence[file]);
        }
        registeredPictures.add(file);
      } catch { issues.push('provide a decodable sheet image for '+id); }
    }
    if (managed || linked.length) {
      for (const ref of attachedProps) {
        if (!ref.path || !registeredPictures.has(path.resolve(dir,ref.path)))
          issues.push('bind the video prop reference to a visible registered sheet');
      }
    }
    if (managed && attachedPlaces.length && !location) issues.push('identify the referenced background');
    if (strict && !location) issues.push('identify the background for this shot');
    if (location) {
      let entry=locations.find(p=>p.id===location),root=dir;
      if (!entry && /^[a-z0-9_-]+$/i.test(location) && path.basename(path.dirname(path.dirname(dir)))==='episodes') {
        root=path.resolve(dir,'../../../assets/locations',location);
        const shared=path.join(root,'background.json');
        if (existsSync(shared)) entry=JSON.parse(readFileSync(shared,'utf8'));
      }
      if (entry) {
        if (entry.id && entry.id!==location) issues.push('background ID mismatch for '+location);
        const panels=pin?.zoneId ? strings((pin.route??[pin.zoneId]).flatMap(zone=>['front','back'].map(side=>entry.panels?.[zone+'-'+side])))
          : strings([entry.imageUrl,entry.referenceImage,...Object.values(entry.panels??{})]);
        for (const ref of attachedPlaces) {
          if (!ref.path || !panels.some(file=>path.resolve(root,file)===path.resolve(dir,ref.path!)))
            issues.push('bind the video background reference to a registered panel of '+location);
        }
        const error=inspect(entry,root);
        if (error) issues.push(error);
      } else if (v2 || strict || managed && attachedPlaces.length) issues.push('register background '+location);
    }
    reports.push({id:card.id,basis,detected,location,props:expected,worn:Object.fromEntries(active),issues:separate(issues)});
  }
  return {reports,evidence};
}

export function requireAssets(board:unknown,dir:string,ids:string[]) {
  const locations=createRequire(import.meta.url)('../../skills/storyboard/references/location-assets.js');
  locations.requireSites(board,dir,ids);
  const {reports,evidence}=assetCoverage(board,dir,ids);
  const gaps=reports.filter(r=>r.issues.length);
  if (gaps.length) throw Error('asset_coverage_required: '+gaps.map(r=>r.id+' '+r.issues.join(', ')).join(' / '));
  return evidence;
}
