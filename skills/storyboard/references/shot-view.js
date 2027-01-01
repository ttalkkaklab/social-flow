'use strict';

// One opening view for authoring, the set camera and the model prompt. Left/right name
// the visible side of the subject, not the side of the output image.
const BEARINGS = {front:0, 'three-quarter-left':45, 'three-quarter-right':-45, 'profile-left':90, 'profile-right':-90, rear:180};
const MODES = [...Object.keys(BEARINGS), 'ots', 'pov'];
const PERSPECTIVES = ['objective', 'direct', 'voyeuristic', 'reflection', 'diegetic', 'inside-object'];
const SCHEMA = {type:'object',additionalProperties:false,required:['subject','reason','crop','mode'],properties:{
  subject:{type:'string',minLength:1,description:'English: what the audience must read, including the owner of a body detail.'},
  reason:{type:'string',minLength:1,description:'Why this evidence or reaction matters in this shot; editorial guidance, not provider text.'},
  crop:{type:'string',minLength:1,description:'English: visible boundaries, e.g. only Mina’s clenched right hand and the key fill the frame.'},
  subjectType:{type:'string',enum:['person','object','detail'],description:'What the crop measures. Person keeps anatomical shot-size boundaries; object/detail uses subject-relative framing. Defaults to person with cast, detail for insert/ecu or an explicit target, otherwise object.'},
  mode:{type:'string',enum:MODES,description:'Opening viewpoint. Left/right name the visible side of the subject. Independent of shot.angle (height).'},
  perspective:{type:'string',enum:PERSPECTIVES,description:'Optional viewpoint perspective axis (defaults to objective when omitted).'},
  perspectiveDetail:{type:'string',minLength:1,description:'English: concrete framing detail for a non-objective perspective, e.g. through half-open blinds, rearview mirror, security monitor.'},
  subjectId:{type:'string',minLength:1,description:'Blocked actor or set object to frame. Defaults to the shot cast for ordinary person shots; ots needs subjectId or target, and a pov of something no id stands for leaves it out.'},
  viewerId:{type:'string',minLength:1,description:'Blocked observer for pov/ots; required for those modes.'},
  target:{type:'object',additionalProperties:false,required:['point','span'],description:'Exact body/detail crop in a built set. Use the actual opening blocking, never a guessed face-height substitute.',properties:{
    point:{type:'array',minItems:3,maxItems:3,items:{type:'number'},description:'World-space target [x,y,z] in metres, taken from the staged opening pose.'},
    span:{type:'number',exclusiveMinimum:0,description:'Visible vertical extent in metres around the target; controls detail magnification.'}
  }}
}};
function validate(view) {
  if(!view||typeof view!=='object'||Array.isArray(view))return ['view must be an object'];
  const errors=Object.keys(view).filter(k=>!Object.hasOwn(SCHEMA.properties,k)).map(k=>'unknown view field '+k);
  for(const key of ['subject','reason','crop','mode'])if(typeof view[key]!=='string'||!view[key].trim())errors.push('view.'+key+' is required');
  if(!MODES.includes(view.mode))errors.push('unknown view mode');
  if(view.perspective!==undefined&&!PERSPECTIVES.includes(view.perspective))errors.push('unknown view perspective');
  if(view.perspective==='direct'&&!['front','three-quarter-left','three-quarter-right'].includes(view.mode))errors.push('view.perspective direct requires front or three-quarter mode');
  if(view.perspectiveDetail!==undefined){
    if(typeof view.perspectiveDetail!=='string'||!view.perspectiveDetail.trim())errors.push('invalid view.perspectiveDetail');
    else if(!view.perspective||view.perspective==='objective')errors.push('view.perspectiveDetail requires a non-objective view.perspective');
  }
  if(view.subjectType!==undefined&&!['person','object','detail'].includes(view.subjectType))errors.push('unknown view subjectType');
  for(const key of ['subjectId','viewerId'])if(view[key]!==undefined&&(typeof view[key]!=='string'||!view[key].trim()))errors.push('invalid view.'+key);
  if(['ots','pov'].includes(view.mode)&&!view.viewerId)errors.push('view.viewerId is required for ots/pov');
  // OTS frames a staged subject or detail target past the observer's shoulder. POV shows whatever the observer
  // sees: a staged actor, set object, detail target, or something no id stands for, which subject alone describes.
  if(view.mode==='ots'&&!view.subjectId&&!view.target)errors.push('view.subjectId or view.target is required for ots');
  if(view.viewerId&&view.viewerId===view.subjectId)errors.push('the observer and subject must differ');
  if(view.target!==undefined){
    const t=view.target;
    if(!t||typeof t!=='object'||Object.keys(t).some(k=>!['point','span'].includes(k))||!Array.isArray(t.point)||t.point.length!==3||!t.point.every(Number.isFinite)||!Number.isFinite(t.span)||t.span<=0)errors.push('view.target needs a finite point and positive span');
  }
  return errors;
}
function checked(view) {
  if(view===undefined)return undefined;
  const errors=validate(view);
  if(errors.length)throw new Error('shot_view_invalid: '+errors.join('; '));
  return view;
}
const WORDS={
  front:'frontal view of the subject; gaze follows the action, not automatically the lens',
  'three-quarter-left':'the left side of the subject is visible in three-quarter view, facing camera-left',
  'three-quarter-right':'the right side of the subject is visible in three-quarter view, facing camera-right',
  'profile-left':'the left profile of the subject is visible, facing camera-left',
  'profile-right':'the right profile of the subject is visible, facing camera-right',
  rear:'the subject is seen from behind',
  ots:'over the named observer’s shoulder toward the subject',
  pov:'through the named observer’s eyes toward the subject'
};
const PERSPECTIVE_WORDS={
  direct:'direct-to-camera address',
  voyeuristic:'voyeuristic view',
  reflection:'reflected view',
  diegetic:'diegetic camera view',
  'inside-object':'inside-object view'
};
const PERSPECTIVE_LOCKS={
  direct:'Maintain direct eye contact with the camera lens throughout the take',
  voyeuristic:'Keep the foreground framing obstruction intact throughout the take',
  reflection:'Keep the subject framed in the reflective surface throughout the take',
  diegetic:'Stay inside the diegetic screen or device view throughout the take',
  'inside-object':'Keep the camera inside the enclosing object throughout the take'
};
const MOVING_PERSPECTIVE_LOCKS=new Set(['reflection','diegetic','inside-object']);
const DETAIL_PREP=/^(?:through|from|in|on|into|via|past|behind|across|inside|looking|over|under|by|with|at)\b/i;
function instructions(view, options = {}) {
  if(!checked(view))return '';
  const modeWord=view.mode==='front'&&view.perspective==='direct'
    ?'frontal view of the subject looking directly into the camera lens'
    :WORDS[view.mode];
  const detail=view.perspectiveDetail?view.perspectiveDetail.trim().replace(/\.+$/,''):'';
  const perspective=!options.omitPerspective&&view.perspective&&view.perspective!=='objective'
    ?' Perspective: '+PERSPECTIVE_WORDS[view.perspective]+(detail?(DETAIL_PREP.test(detail)?' '+detail:' ('+detail+')'):'')+'.'
    :'';
  const viewpointPart=options.omitOts&&view.mode==='ots'
    ?''
    :' Opening viewpoint: '+modeWord+(view.viewerId?' (observer '+view.viewerId+(view.subjectId?', looking toward '+view.subjectId:'')+')':'')+'.';
  return 'Opening attention: '+view.subject+'. Opening crop: '+view.crop+'.'+viewpointPart+perspective;
}
function viewpointLock(view, options = {}) {
  if(!view||typeof view!=='object')return '';
  const moving=Boolean(options.moving);
  const parts=[];
  const observer=view.viewerId?view.viewerId+"'s":"the observer's";
  if(!moving){
    if(view.mode==='ots')parts.push('Keep '+observer+' soft foreground shoulder anchored at the frame edge throughout the take.');
    else if(view.mode==='pov')parts.push('Stay locked to '+observer+' first-person eye line throughout the take.');
    else if(view.mode==='rear')parts.push('Keep the camera behind the subject throughout the take.');
  }
  if(view.perspective&&view.perspective!=='objective'&&PERSPECTIVE_LOCKS[view.perspective]&&(!moving||MOVING_PERSPECTIVE_LOCKS.has(view.perspective))){
    const detail=typeof view.perspectiveDetail==='string'?view.perspectiveDetail.trim().replace(/\.+$/,''):'';
    if(detail&&DETAIL_PREP.test(detail)&&view.perspective==='voyeuristic')
      parts.push('Keep the view framed '+detail+' throughout the take.');
    else
      parts.push(PERSPECTIVE_LOCKS[view.perspective]+(detail?' ('+detail+')':'')+'.');
  }
  return parts.join(' ');
}
// Only explicit framing statements are checked here, not the story's artistic suitability.
// Negative statements and incidental body parts are not crop declarations.
function openingFraming(timeline) {
  const opening = [];
  for (const sentence of timeline.split(/[.!?;]\s*/)) {
    const [first, later] = sentence.split(/\b(?:then|before (?:the camera|we) (?:pull|zoom|move|push)|ending on|settling on)\b/i, 2);
    if (/\b(?:at|by) the end(?: of (?:the|this) (?:shot|move|take))?(?=\s*(?:$|,|as\b|when\b))|\b(?:closing (?:frame|view)|end frame|later in the shot)\b/i.test(first)) break;
    opening.push(first);
    if (later !== undefined) break;
  }
  return opening.join('. ');
}
function framingConflicts(size,view,scene='',noPerson=false) {
  const aliases={ws:'ls'}, chosen=aliases[size]||size;
  const known=['els','ls','fs','mfs','ms','mcu','cu','choker','ecu','insert'];
  if(!known.includes(chosen))return [];
  const rules=[
    [/\b(?:head[- ]to[- ]toe|full[- ]body)\b/i,['els','ls','fs']],
    [/\bwaist[- ]up\b/i,['ms']],
    [/\b(?:chest[- ]up|frame bottom at mid[- ]chest)\b/i,['mcu']],
    [/\b(?:face only|only (?:the |[\w’'-]+ )?face|forehead to chin)\b/i,['cu','choker']],
  ];
  const person=(view?.subjectType||((noPerson||view?.target||['insert','ecu'].includes(chosen))?'detail':'person'))==='person';
  const parts=[['view.crop',openingFraming(view?.crop || '')],['scene',scene]];
  const out=[];
  for(const [field,text] of parts)for(const sentence of text.split(/[.!?;]\s*/)){
    if(/\b(?:no|not|without|never|avoid)\b/i.test(sentence))continue;
    // In scene prose only a leading shot declaration is a second camera instruction.
    // "She examines a full-body portrait" must not be mistaken for a camera crop.
    if(field==='scene'&&!/^\s*(?:(?:a|an|the)\s+)?(?:extreme |medium |big |tight |wide |full |close[- ]up|head[- ]to[- ]toe|waist[- ]up|chest[- ]up)/i.test(sentence))continue;
    const label=field==='view.crop' && sentence.match(/^\s*(els|ls|ws|fs|mfs|ms|mcu|cu|ecu|choker)\s+(?:view|shot|framing|crop)\b/i);
    if(label) {
      const code=label[1].toLowerCase(), stated=aliases[code]||code;
      if(stated!==chosen&&!(chosen==='insert'&&['cu','ecu'].includes(stated)))out.push(field+' says '+label[1]+' but shot.size is '+size);
    }
    const shot=sentence.match(/\b(extreme (?:wide|long) shot|medium close[- ]up|medium (?:full|long) shot|extreme close[- ]up|(?:big|tight) close[- ]up|wide (?:(?:establishing|full[- ]figure) )?shot|long shot|full shot|medium shot|close[- ]up)\b/i);
    if(shot){
      const label=shot[1].toLowerCase().replace(/-/g,' ');
      const stated=label.startsWith('extreme wide')||label.startsWith('extreme long')?'els':label==='medium close up'?'mcu':/^medium (full|long)/.test(label)?'mfs':label==='extreme close up'?'ecu':/^(big|tight) close up$/.test(label)?'choker':/^(wide (?:(?:establishing|full[- ]figure) )?|long )shot$/.test(label)?'ls':label==='full shot'?'fs':label==='medium shot'?'ms':'cu';
      if(stated!==chosen&&!(chosen==='insert'&&['cu','ecu'].includes(stated)))out.push(field+' says '+shot[1]+' but shot.size is '+size);
    }
    if(person)for(const [pattern,allowed] of rules){
      const match=sentence.match(pattern);
      if(match&&!allowed.includes(chosen))out.push(field+' says '+match[0]+' but shot.size is '+size);
    }
  }
  return out;
}
function detailOnly(shot) {
  const visual = shot.visual ?? {};
  const view = visual.camera?.view;
  const plan = shot.shot ?? {};
  if (view?.target && require('./shot-moments.js').measuredPortrait(shot,view.subjectId)) return false;
  return ['object','detail','space'].includes(view?.subjectType) || plan.cutType === 'insert' ||
    (plan.cutRole === 'insert' || plan.size === 'insert' || !!view?.target) && view?.subjectType !== 'person' ||
    Array.isArray(visual.locationFrame?.headed) && !visual.locationFrame.headed.length ||
    !!visual.characterInputs?.length && visual.characterInputs.every(spec => spec.visibility === 'hands_only');
}

function withoutPeople(card) {
  const v = card.visual || {}, cast = v.character ?? v.characters;
  if ((Array.isArray(cast) ? cast.length : cast) || v.bystanders?.length || String(v.extras || '').trim()) return false;
  return cast !== undefined || Boolean(v.camera?.view);
}
function subjectKind(view, size, noPerson, cutRole) {
  return view?.subjectType || (noPerson ? 'object' : view?.target || cutRole === 'insert' || ['insert','ecu'].includes(size) ? 'detail' : 'person');
}
module.exports={openingFraming,detailOnly,withoutPeople,subjectKind,BEARINGS,MODES,PERSPECTIVES,SCHEMA,validate,checked,instructions,viewpointLock,framingConflicts};
