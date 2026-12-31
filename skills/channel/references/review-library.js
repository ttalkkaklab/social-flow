#!/usr/bin/env node
'use strict';

// Static, offline views of the existing channel data. Reads local files only.
const fs = require('node:fs');
const path = require('node:path');
const { channelProfile, listStoryboards, isStoryboardTopic, listNovels, listCharacters, characterDetail, insideReal } = require('./serve.js');
const locations = require('../../storyboard/references/location-assets.js');
const LOCATION_ASSETS = path.join(__dirname, '../../storyboard/references');
const MARKER = '<!-- social-flow:review-library:v1 -->';
const ASSETS = path.join(__dirname, 'review-assets');
const { FONT_ASSETS } = require('./review-fonts.js');
const ASSET_NAMES = ['design-system.css', 'review.css', 'review.js', 'ttalkkak-story.svg', ...FONT_ASSETS];
const digest = file => require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const t = (ko, en) => `<span data-ko="${esc(ko)}" data-en="${esc(en)}">${esc(ko)}</span>`;
const rel = (from, to) => path.relative(path.dirname(from), to).split(path.sep).map(part => encodeURIComponent(part)).join('/') || './';
const { GROUPS, identityCharacter, identityErrors, headsTall } = require('../../_shared/character-identity.js');
const { inspectPanels, boardPanelFindings } = require('./character-panels.js');
const label = { front: ['머리 없는 앞면', 'Headless front'], side: ['머리 없는 측면', 'Headless side'], back: ['머리 없는 뒷면', 'Headless back'], face: ['얼굴 클로즈업', 'Face close-up'] };
const short = { front: ['앞면', 'Front'], side: ['측면', 'Side'], back: ['후면', 'Back'], face: ['얼굴', 'Face'] };
const BASIC_PHYSICAL = ['heightCm', 'weightKg'];
// The specification cards: these groups only, some in part; identity.md keeps the rest.
const SHEET_GROUPS = ['personality', 'speech', 'story', 'continuity'];
const SHEET_FIELDS = { speech: ['register', 'habits', 'pace', 'accent'], story: ['background', 'past'] };
const SHEET_TITLES = { story: ['배경과 과거', 'Background and past'] };

function regular(root, file) {
  return fs.existsSync(file) && insideReal(root, file) && fs.statSync(file).isFile();
}
function sheetModelLinks(dir, folder, id, file) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,54}$/.test(id)) return '';
  const root = path.join(dir, 'assets', folder, id, 'previs');
  if (!fs.existsSync(root) || !insideReal(dir, root) || !fs.statSync(root).isDirectory()) return '';
  const links = fs.readdirSync(root).filter(v => /^v[1-9]\d*$/.test(v)).sort((a,b) => Number(b.slice(1))-Number(a.slice(1)))
    .filter(v => regular(dir,path.join(root,v,'asset.json')) && regular(dir,path.join(root,v,'source.blend')))
    .map(v => {
      const version = path.join(root, v);
      const editable = path.join(version, 'model.blend');
      const blend = regular(dir, editable) ? editable : path.join(version, 'source.blend');
      const cover = path.join(version, 'preview.png');
      const viewer = path.join(version, 'view.html');
      const preview = regular(dir, cover) ? zoomImage(file, cover, 'Blender ' + v) : '';
      const orbit = regular(dir, viewer) ? '<a href="' + rel(file, viewer) + '">' + t('3D로 돌려보기', 'Rotate model in 3D') + '</a> · ' : '';
      return '<div>' + preview + '<p>' + orbit + '<a download href="' + rel(file, blend) + '">Blender ' + v + ' (.blend)</a></p></div>';
    });
  return links.length ? '<section class="ds-card" id="previs"><h2>' + t('프리비즈 모델','Previsualization model') + '</h2>' + links.join('') + '</section>' : '';
}
function read(root, file) { return regular(root, file) ? fs.readFileSync(file, 'utf8') : ''; }
// The newest complete audition still awaiting the user's choice (made after any earlier selection).
function pendingAudition(root, folder, identitySource) {
  const dir = path.join(folder, 'voice-auditions');
  if (!fs.existsSync(dir)) return null;
  const selectedAt = Date.parse(/"voiceSelection"[\s\S]*?"at":\s*"([^"]+)"/.exec(identitySource || '')?.[1] || '') || 0;
  return fs.readdirSync(dir).map(name => path.join(dir, name, 'audition.json')).filter(file => regular(root, file))
    .map(file => { try { return { audition: JSON.parse(fs.readFileSync(file, 'utf8')), time: fs.statSync(file).mtimeMs }; } catch { return null; } })
    .filter(x => x && x.audition.status === 'ready' && x.time > selectedAt && x.audition.candidates?.length === 3 && x.audition.candidates.every(c => regular(root, c.audioPath)))
    .sort((a, b) => b.time - a.time)[0]?.audition || null;
}
function identityField(source, names) {
  const alternatives = names.join('|');
  const match = source.match(new RegExp('^\\s*(?:[-*]\\s+)?(?:\\*\\*)?(?:' + alternatives + ')(?:\\*\\*)?\\s*[:：]\\s*(.*)$', 'im'));
  return match ? match[1].trim() : '';
}
function panels(character) {
  const files = character.images.map(im => im.file);
  return {
    front: files.find(f => /^(body|front|front-body|real)\.(png|jpe?g|webp)$/i.test(f)),
    side: files.find(f => /^side\.(png|jpe?g|webp)$/i.test(f)),
    back: files.find(f => /^(back|rear)\.(png|jpe?g|webp)$/i.test(f)),
    face: files.find(f => /^(face|head|head-closeup)\.(png|jpe?g|webp)$/i.test(f)),
  };
}
function shell({ file, channelDir, channel, title, section, body }) {
  const assets = path.join(channelDir, 'assets', 'review');
  const sbTarget = path.join(channelDir, 'storyboards', 'index.html');
  const novelTarget = path.join(channelDir, 'storyboards', 'novels', 'index.html');
  const otherNav = [
    ['characters', '캐릭터 시트', 'Character sheets', path.join(channelDir, 'assets', 'characters', 'index.html')],
    ['props', '소품 시트', 'Prop sheets', path.join(channelDir, 'assets', 'props', 'index.html')],
    ['locations', '배경 시트', 'Background sheets', path.join(channelDir, 'assets', 'locations', 'index.html')],
  ];
  const sbNav = `<div class="review-nav-group"><a href="${rel(file, sbTarget)}"${section === 'storyboards' ? ' aria-current="page"' : ''}>${t('스토리보드', 'Storyboards')}</a><div class="review-subnav"><a class="review-sublink" href="${rel(file, novelTarget)}"${section === 'novels' ? ' aria-current="page"' : ''}>${t('소설', 'Novels')}</a></div></div>`;
  const navHtml = sbNav + otherNav.map(([key, ko, en, target]) => `<a href="${rel(file, target)}"${key === section ? ' aria-current="page"' : ''}>${t(ko, en)}</a>`).join('');
  return `<!doctype html>\n${MARKER}\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · ${esc(channel)}</title><link rel="stylesheet" href="${rel(file, path.join(assets, 'review.css'))}"></head><body class="review-page">
<a class="review-skip" href="#review-content">${t("본문으로", "Skip to content")}</a><aside class="review-sidebar"><a class="review-brand" href="${rel(file, path.join(channelDir, 'index.html'))}"><img src="${rel(file, path.join(assets, 'ttalkkak-story.svg'))}" width="167" height="50" alt="딸깍스토리 / Ttalkkak Story"></a><div class="review-channel">${esc(channel)}</div><nav aria-label="Navigation">${navHtml}</nav><footer>${t('로컬 라이브러리', 'Local library')}</footer></aside>
<main class="review-main" id="review-content" tabindex="-1"><select class="review-language" data-language aria-label="Language"><option value="ko">한국어</option><option value="en">English</option></select>${body}</main><script src="${rel(file, path.join(assets, 'review.js'))}"></script></body></html>\n`;
}

function renderNovelProseHtml(markdown) {
  return String(markdown || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => {
      if (/^(?:---+|\*\*\*+|___+)$/.test(block)) return '<hr>';
      return `<p>${esc(block).replace(/\n/g, '<br>')}</p>`;
    })
    .join('\n');
}
function heading(title, description) { return `<header class="review-header"><h1>${title}</h1><p>${description}</p></header>`; }
function field(name, value) { return `<div class="review-field"><dt>${name}</dt><dd>${esc(value || '—')}</dd></div>`; }
function empty(ko, en) {
  const shape = /이미지|커버|썸네일/.test(ko)
    ? '<rect x="8" y="10" width="32" height="28" rx="3"/><circle cx="18" cy="20" r="3"/><path d="m10 34 10-9 7 6 5-4 6 7"/>'
    : '<path d="M7 15h13l4 5h17v20H7z"/><path d="M7 15v-5h13l4 5h14v5"/>';
  return `<div class="review-empty"><svg class="review-empty-icon" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${shape}</svg>${t(ko, en)}</div>`;
}
// Section pictograms remain paired with visible labels, including without JS.
function characterIcon(kind) {
  const shapes = {
    appearance: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-5 4 3 3-4 4 6"/>',
    identity: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    physical: '<path d="M8 3H4v18h4M4 7h3m-3 5h3m-3 5h3"/><circle cx="15" cy="5" r="2"/><path d="M11 12v-2h8v2m-4-2v11m0-5h4"/>',
    personality: '<path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-4 5 2 10 8 15 6-5 12-10 8-15Z"/>',
    speech: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/>',
    acting: '<rect x="3" y="3" width="18" height="18" rx="6"/><path d="M7 9h1m8 0h1m-10 5a6 6 0 0 0 10 0"/>',
    story: '<path d="M12 5v16M12 5C9 2 5 3 2 4v16c3-1 7-2 10 1 3-3 7-2 10-1V4c-3-1-7-2-10 1Z"/>',
    continuity: '<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  };
  return `<svg class="character-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[kind] || shapes.identity}</svg>`;
}
function identityValue(f) {
  if (f.status !== 'confirmed') return `<span class="character-field-state">${f.status === 'pending' ? t('미정', 'Pending') : t('해당 없음', 'Not applicable')}</span><span class="character-field-reason">${esc(f.reason)}</span>`;
  return Array.isArray(f.value) ? `<ul>${f.value.map(value => `<li>${esc(value)}</li>`).join('')}</ul>` : esc(f.value);
}
function searchBox() { return `<div class="review-tools ds-card"><label>${t('검색', 'Search')} <input type="search" data-search></label></div>`; }
function zoomImage(file, target, alt) { return `<a data-image-preview href="${rel(file, target)}" aria-label="${esc(alt)} · 원본 보기 / View original">${image(file, target, alt)}<span class="review-image-action">${t("원본 보기", "View original")}</span></a>`; }
function image(file, target, alt, cover = false) { return `<img class="review-image${cover ? ' review-cover' : ''}" src="${rel(file, target)}" alt="${esc(alt)}" loading="lazy">`; }

// Keep the original files reachable even without JavaScript or a working 3D context.
function locationGallery(file, name, panels, fallback, set) {
  const frames = Object.entries(set?.frames || {});
  const pictures = new Map();
  for (const panel of panels) {
    const href = rel(file, panel.path);
    if (!pictures.has(href)) pictures.set(href, new Set());
    pictures.get(href).add(panel.caption);
  }
  if (!pictures.size && fallback && !frames.some(([, f]) => f.path === fallback))
    pictures.set(fallback, new Set([esc(name)]));
  let serial = 0;
  const slide = (href, caption, frame) => {
    const id = 'location-image-' + ++serial;
    const view = frame?.camera && Object.hasOwn(set.cameras || {}, frame.camera) && Object.hasOwn(set.states || {}, frame.stateId)
      ? ` data-camera="${esc(frame.camera)}" data-state="${esc(frame.stateId)}"` : '';
    return `<figure${view}><a href="${href}" aria-labelledby="${id}"><img loading="lazy" src="${href}" alt="${esc(name)}"></a><figcaption id="${id}">${caption}</figcaption></figure>`;
  };
  const strip = (id, title, items) => !items.length ? '' :
    `<section class="location-strip" id="${id}"><h2>${title}</h2><div class="location-track" tabindex="0">${items.join('')}</div></section>`;
  const photos = strip('location-images', t('배경 이미지', 'Images'),
    [...pictures].map(([href, labels]) => slide(href, [...labels].join(' · '))));
  const angles = strip('location-angles', t('세트 구도', 'Set views'),
    frames.filter(([, frame]) => !pictures.has(frame.path)).map(([key, frame]) => slide(frame.path, esc(key), frame)));
  return `<div class="location-gallery ds-card">${photos}${angles}<div class="location-pending"${photos || angles ? ' hidden' : ''}>${t('아직 등록한 배경 이미지가 없습니다.', 'No background images yet.')}</div></div>`;
}

function shotLinks(views) {
  const links = views.filter(v => !v.sheet && !v.error).flatMap(v => {
    const stills = Object.entries(v.frames || {}).map(([key, f]) => [key, f.path]);
    if (v.resultImage) stills.push(['result', v.resultImage]);
    return stills.map(([key, href]) =>
      `<li><a href="${esc(href)}">${esc(v.shotId)} · ${esc(v.title)} · ${esc(key)}</a></li>`);
  });
  return links.length ? `<noscript><h2>${t('샷 구도', 'Shot views')}</h2><ul>${links.join('')}</ul></noscript>` : '';
}

// Reference artwork is a preview, never evidence of a completed panel set.
function characterPreview(root, folder, character, slots) {
  if (slots.face) return { file: slots.face, reference: false, portrait: true };
  if (slots.front) return { file: slots.front, reference: false };
  const references = character.images.map(im => im.file)
    .filter(file => /^reference(?:-v\d+)?\.(png|jpe?g|webp)$/i.test(file))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const file = references.find(file => regular(root, path.join(folder, file)));
  return file ? { file, reference: true } : null;
}
function voicePreview(root, file, folder, character) {
  const voice = path.join(folder, 'voice.wav');
  const available = regular(root, voice);
  const id = 'voice-' + character.id;
  return `<div class="review-voice">${available ? `<audio id="${esc(id)}" preload="none" src="${rel(file, voice)}"></audio>` : ''}<button class="review-play" type="button" data-voice-name="${esc(character.name)}"${available ? ` data-audio-toggle="${esc(id)}"` : ' disabled'} aria-label="${esc(character.name)} · ${available ? '음성 재생' : '음성 샘플 없음'}" title="${available ? '음성 재생' : '음성 샘플 없음'}"><svg class="review-play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="review-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg></button></div>`;
}
const PROP_EVENTS = { transfer: ['소유 이전', 'Transfer'], lend: ['맡김', 'Lend'], return: ['돌려줌', 'Return'], pick_up: ['집어 듦', 'Pick up'], put_down: ['내려놓음', 'Put down'], lose: ['분실', 'Lose'], damage: ['파손', 'Damage'], repair: ['수선', 'Repair'], move: ['이동', 'Move'], correct: ['정정', 'Correct'] };
const localRef = (folder, ref) => typeof ref === 'string' && ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref) ? path.resolve(folder, ref) : null;
// One prop's sheet in the character sheet's layout: the reference stage with its condition
// variants, the identifying facts beside it, then continuity notes and the custody ledger.
function propSheet({ file, listFile, root, folder, entry, board, win, people, characterFile, storyLink }) {
  const name = entry.name || entry.id || '—';
  const who = id => {
    if (id === null || id === undefined) return t('없음', 'None');
    if (id === 'unknown') return t('모름', 'Unknown');
    const page = characterFile(id);
    return page ? `<a href="${rel(file, page)}">${esc(people.get(id) || id)}</a>` : esc(people.get(id) || id);
  };
  const row = (labelKo, labelEn, value, key) => value ? `<div class="character-field"${key ? ` data-prop-field="${esc(key)}"` : ''}><dt>${t(labelKo, labelEn)}</dt><dd>${value}</dd></div>` : '';
  const seen = new Set();
  // A registered reference keeps its condition label; imageUrl only fills in when it is not one of them.
  const listed = Array.isArray(entry.references) ? entry.references : [];
  const primary = localRef(folder, entry.imageUrl);
  const refs = [...listed.filter(ref => localRef(folder, ref?.path) === primary), entry.imageUrl, ...listed].map(ref => {
    const target = localRef(folder, typeof ref === 'string' ? ref : ref?.path);
    if (!target || !regular(root, target) || seen.has(target)) return null;
    seen.add(target);
    const version = ref?.version || entry.appearanceVersion || '';
    const [ko, en] = ref?.condition ? [ref.condition, ref.condition] : ['기본 참조', 'Base reference'];
    return { target, ko: version ? `${ko} · ${version}` : ko, en: version ? `${en} · ${version}` : en };
  }).filter(Boolean);
  let body = `<article class="character-sheet prop-sheet"><a class="review-crumb" href="${rel(file, listFile)}">${t('소품 시트 목록', 'Prop sheets')}</a>`;
  body += `<section class="character-hero ds-card ds-card-hero" id="appearance" aria-labelledby="prop-name">`;
  if (refs.length) {
    const [first] = refs;
    body += `<div class="character-stage" data-kind="prop"><a data-image-preview href="${rel(file, first.target)}" aria-label="${esc(name + ' ' + first.ko)} · 원본 보기 / View original">${image(file, first.target, name + ' ' + first.ko)}<span class="review-image-action">${t('원본 보기', 'View original')}</span></a><span class="character-pill">${t(first.ko, first.en)}</span></div>`;
    if (refs.length > 1) body += `<div class="character-strip" role="group" aria-label="${esc('참조 고르기 / Pick a reference')}">${refs.map((ref, k) => `<a class="character-thumb" data-kind="prop" href="${rel(file, ref.target)}" data-alt="${esc(name + ' ' + ref.ko)}" data-label-ko="${esc(ref.ko)}" data-label-en="${esc(ref.en)}"${k ? '' : ' aria-current="true"'}><span class="character-thumb-art"><img src="${rel(file, ref.target)}" alt="" loading="lazy"></span>${esc(ref.ko)}</a>`).join('')}</div>`;
  } else body += `<div class="character-stage character-stage-empty">${empty('참조 이미지 대기', 'Reference image pending')}</div>`;
  const tracking = entry.tracking === 'continuity' ? t('소유·상태 추적', 'Custody and condition') : entry.tracking ? t('외형만 유지', 'Appearance only') : '';
  body += `<div class="character-info"><header class="character-header" id="basics"><span class="ds-kicker">${t('기본 설정', 'Identity')}</span><h1 id="prop-name">${esc(name)} <code>${esc(entry.id || '')}</code></h1></header><dl class="character-fields character-basics">`
    + row('에피소드', 'Episode', esc(board.title), 'episode')
    + row('생김새', 'Appearance', esc(entry.description), 'description')
    + row('추적 방식', 'Tracking', tracking, 'tracking')
    + row('외형 버전', 'Appearance version', esc(entry.appearanceVersion), 'appearanceVersion')
    + row('처음 소유자', 'Initial owner', 'initialOwner' in entry ? who(entry.initialOwner) : '', 'initialOwner')
    + row('처음 위치', 'Initial location', esc(entry.initialLocation), 'initialLocation')
    + row('처음 상태', 'Initial condition', esc(entry.initialCondition), 'initialCondition')
    + `</dl><p class="prop-links">${storyLink}</p></div></section>`;
  const group = (icon, ko, en, rows) => rows ? `<details class="character-group ds-card" open><summary><h3><span class="ds-tile">${characterIcon(icon)}</span>${t(ko, en)}</h3><span class="ds-chevron" aria-hidden="true"></span></summary><dl class="character-fields">${rows}</dl></details>` : '';
  body += `<section class="character-specification" id="identity" aria-label="${esc('소품 상세 설정 / Prop specification')}">`;
  body += group('continuity', '설정 유지', 'Continuity', row('재사용 규칙', 'Reuse policy', esc(entry.reusePolicy)) + row('참조 메모', 'Reference note', esc(entry.referenceNote)) + row('검토 메모', 'Review note', esc(entry.visualReview)));
  const ledger = win?.SB_DOC?.propContinuity || {};
  const stamp = at => at ? `${t('극중', 'Day')} ${esc(at.day)} · ${esc(at.order)}` : '';
  const state = s => [['소유', 'Owner', 'ownerId', who], ['소지', 'Holder', 'holderId', who], ['위치', 'Location', 'location', esc], ['상태', 'Condition', 'condition', esc]]
    .filter(([, , key]) => s && key in s).map(([ko, en, key, show]) => `${t(ko, en)} ${show(s[key])}`).join(' · ');
  const initial = (ledger.initial || []).find(s => s?.propId === entry.id);
  const events = (ledger.events || []).filter(e => e?.propId === entry.id).sort((a, b) => (a.at?.day - b.at?.day) || (a.at?.order - b.at?.order));
  const shots = (win?.SCENES || []).filter(s => Array.isArray(s.visual?.props) && s.visual.props.includes(entry.id)).map(s => s.id);
  const history = (initial ? row('처음 상태', 'Initial state', `${stamp(initial.at)} · ${state(initial.state)}`) : '')
    + events.map(e => row(...(PROP_EVENTS[e.kind] || [e.kind, e.kind]), `${stamp(e.at)} · ${state(e.to)}${e.reason ? `<br>${esc(e.reason)}` : ''}${e.shotIds?.length ? ` <code>${esc(e.shotIds.join(', '))}</code>` : ''}`)).join('')
    + (shots.length ? row('등장 샷', 'Shots', `<code>${esc(shots.join(', '))}</code>`) : '');
  body += group('story', '이력과 등장 샷', 'History and shots', history);
  return body + '</section></article>';
}

function boardMeta(board) {
  const formats = { 'shorts-9x16': ['숏폼 · 9:16', 'Short form · 9:16'], 'youtube-long-16x9': ['롱폼 · 16:9', 'Long form · 16:9'] };
  const stages = { approved: ['승인', 'Approved'], produced: ['제작 완료', 'Produced'], published: ['게시 완료', 'Published'] };
  const status = stages[board.stage] ? t(...stages[board.stage])
    : board.status === 'draft' || !board.status ? t('초안', 'Draft') : esc(board.status);
  const format = formats[board.format] ? t(...formats[board.format]) : esc(board.format || '');
  return `<div class="review-status"><span>${status}</span>${format ? `<span>${format}</span>` : ''}</div>`;
}

function boardCover(file, channelDir, board) {
  const cover = board.cover && path.join(path.dirname(channelDir), decodeURIComponent(board.cover.replace(/^\/files\//, '')));
  return cover && regular(channelDir, cover)
    ? image(file, cover, board.title, true)
    : empty('썸네일 없음', 'No thumbnail');
}

function canLinkStoryboard(html) {
  return html && /<head[\s>]/i.test(html) && !/<base\b/i.test(html);
}

// Guard every output component, including symlinked parents. Exporting must never
// overwrite hand-authored HTML or follow a writable symlink outside the channel.
function safeOutput(root, target) {
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Output outside channel: ' + target);
  let cursor = root;
  for (const part of relative.split(path.sep)) {
    cursor = path.join(cursor, part);
    try {
      const st = fs.lstatSync(cursor);
      if (st.isSymbolicLink()) throw new Error('Refusing output symlink: ' + cursor);
      if (cursor !== target && !st.isDirectory()) throw new Error('Output parent is not a directory: ' + cursor);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

function exportChannel(channelDirectory, { check = false, onlyBoard, onlyCharacter, refreshShell = false } = {}) {
  const dir = path.resolve(channelDirectory);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('Missing channel directory: ' + dir);
  const root = path.dirname(dir), slug = path.basename(dir);
  const channel = channelProfile(root, slug);
  if (!channel) throw new Error('Not a channel: ' + dir);
  const chars = listCharacters(root, slug);
  // A production copy can have a direct review link without a card on either index.
  if (onlyBoard !== undefined && !isStoryboardTopic(dir, onlyBoard))
    throw new Error('Unknown storyboard library entry: ' + onlyBoard);
  // The first save publishes the requested HTML and both indexes together.
  const boards = listStoryboards(root, slug, { pendingHtml: refreshShell ? onlyBoard : undefined });
  const novels = listNovels(root, slug);
  const outputs = new Map();
  const boardAliases = new Map();
  let managedShell;
  const warnings = [];
  const contentWarnings = [], structuralWarnings = [];
  const contentWarning = (characterId, domain, detail) => {
    const message = characterId + ': ' + detail;
    warnings.push(message);
    contentWarnings.push({ characterId, domain, message });
  };
  const boardWindows = new Map();
  for (const board of onlyBoard === undefined ? boards : [{ topic: onlyBoard }]) {
    if (onlyCharacter !== undefined) break;
    const folder = path.join(dir, 'episodes', board.topic, 'storyboard');
    const scenes = path.join(folder, 'scenes.js');
    if (!regular(dir, scenes)) continue;
    try {
      const win = require('../../autoproduce/references/cost-preview.js').readScenes(scenes);
      boardWindows.set(board.topic, win);
      for (const f of boardPanelFindings(win, folder, dir)) contentWarning(f.characterId, f.domain, board.topic + ': ' + f.message);
    } catch (error) { contentWarning(board.topic, 'character-source', error.message); }
  }
  const put = (file, body) => outputs.set(file, Buffer.from(body));
  function queueStoryboard(topic) {
    const folder = path.join(dir, 'episodes', topic, 'storyboard');
    const sourceFile = path.join(folder, 'storyboard.html');
    const file = path.join(dir, 'storyboards', topic, 'index.html');
    const source = read(dir, sourceFile);
    let html = source;
    if (refreshShell && topic === onlyBoard) {
      safeOutput(dir, sourceFile);
      if (fs.existsSync(sourceFile)) {
        if (!source.includes('/* ✎ SB_DOC BEGIN') || !source.includes('./review-files.js'))
          throw new Error('Expected an exported storyboard template: ' + sourceFile);
        managedShell = { file: sourceFile, source };
      }
      const review = require('../../storyboard/references/storyboard-html.js');
      if (!source || !regular(dir, path.join(folder, 'review-files.js'))) {
        // First save. Include the offline dependencies in the same preflight as the indexes.
        const board = boards.find(row => row.topic === topic);
        const doc = { channel: slug, channelName: channel.name, topic, displayTitle: board?.title || topic,
          series: board?.series || '', status: board?.status || 'draft', created: board?.created || '' };
        for (const [name, content] of review.storyboardFiles(folder, true, doc).files) put(path.join(folder, name), content);
        html = outputs.get(sourceFile).toString('utf8');
      } else {
        const shell = review.reviewShell(source);
        html = shell.html;
        for (const [name, content] of shell.helpers) put(path.join(folder, name), content);
        put(sourceFile, html);
      }
    }
    if (canLinkStoryboard(html)) {
      // One renderer: copy the canonical shell, using a relative base for its unchanged
      // scenes.js, helper files and media. Works with both file:// and HTTP.
      const base = rel(file, path.join(folder, 'index.html')).replace(/index\.html$/, '');
      const baseTag = `<base href="${esc(base)}">`;
      boardAliases.set(file, { source, baseTag });
      put(file, html.replace(/<head([^>]*)>/i, `<head$1>\n${MARKER}\n${baseTag}`));
      return file;
    } else {
      const message = topic + ': missing/unsupported storyboard.html; run storyboard-html.js first';
      warnings.push(message); structuralWarnings.push(message);
    }
    return undefined;
  }
  function finishExport() {
    const changed = [];
    // Preflight every target before any write. Preserve unowned files even on refresh.
    for (const [file, content] of outputs) {
      safeOutput(dir, file);
      if (fs.existsSync(file)) {
        const old = fs.readFileSync(file);
        if (file.endsWith('.html')) {
          const html = old.toString('utf8');
          if (file === managedShell?.file) {
            if (html !== managedShell.source) throw new Error('Storyboard changed during export: ' + file);
          } else if (!html.includes(MARKER)) {
            // Older storyboard copies added just the relative base, sometimes at the end of the head.
            const alias = boardAliases.get(file);
            if (!alias || !html.includes(alias.baseTag + '\n') || html.replace(alias.baseTag + '\n', '') !== alias.source)
              throw new Error('Refusing to replace hand-authored HTML: ' + file);
          }
        }
        if (old.equals(content)) continue;
      }
      changed.push(file);
    }
    if (!check) for (const file of changed) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.' + process.pid + '.' + Math.random().toString(16).slice(2, 10) + '.tmp';
      try {
        fs.writeFileSync(tmp, outputs.get(file));
        fs.renameSync(tmp, file);
      } finally {
        if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
      }
    }
    return { checkScope: 'template freshness and media diagnostics; visual identity and framing require inspection', visualReview: 'not_reviewed', changed, warnings, contentWarnings, structuralWarnings, characters: chars.length, episodes: boards.length, novels: novels.length };
  }
  const render = (file, title, section, body) => put(file, shell({ file, channelDir: dir, channel: channel.name, title, section, body }));
  for (const name of ASSET_NAMES) {
    const file = path.join(dir, 'assets', 'review', name);
    if (onlyBoard === undefined || !regular(dir, file)) put(file, fs.readFileSync(path.join(ASSETS, name)));
  }
  const charIndex = path.join(dir, 'assets', 'characters', 'index.html');
  const characterSlots = new Map();
  const sheetCounts = {};
  if (onlyBoard !== undefined) {
    if (!queueStoryboard(onlyBoard)) throw new Error(structuralWarnings[0]);
    // Use the published sheet lists without regenerating any other sheet or episode.
    for (const kind of ['props', 'locations']) {
      const index = read(dir, path.join(dir, 'assets', kind, 'index.html'));
      sheetCounts[kind] = (index.match(/<article\b[^>]*\bdata-card\b/g) || []).length;
    }
    queueBoardNavigation();
    return finishExport();
  }
  let cards = '';
  for (const character of chars) {
    if (onlyCharacter !== undefined && character.id !== onlyCharacter) continue;
    const folder = path.join(dir, 'assets', 'characters', character.id);
    const file = path.join(folder, 'index.html');
    const detail = characterDetail(root, slug, character.id);
    const source = detail.identityText || '';
    const media = inspectPanels(folder, panels(character));
    const slots = media.slots;
    characterSlots.set(character.id, slots);
    for (const finding of media.findings) contentWarning(character.id, finding.domain, finding.message);
    // A symlinked image must not leak an out-of-channel file into an exported view.
    for (const key of Object.keys(slots)) if (slots[key] && !regular(dir, path.join(folder, slots[key]))) slots[key] = undefined;
    let role = identityField(source, ['역할', '설명', 'role']) || character.note || character.summary || '';
    let appearance = identityField(source, ['생김새', '외형', 'appearance']);
    let voice = null;
    let voiceError = '';
    try { voice = require('../../_shared/flow-voice.js').sheetVoice(path.join(folder,'identity.md'))?.tts || require('../../_shared/character-voice.js').identityVoice(source); }
    catch (error) { voiceError = error.message; contentWarning(character.id, 'voice', voiceError); }
    let characterIdentity = null, identityError = '';
    try { characterIdentity = identityCharacter(source, { ready: false }); identityError = identityErrors(characterIdentity).join("; "); if (identityError) contentWarning(character.id, 'identity', identityError); }
    catch (error) { identityError = error.message; contentWarning(character.id, 'identity', identityError); }
    // No panel shows the head on the body; the head count in proportions is what sizes one against the other.
    if (characterIdentity && !headsTall(characterIdentity)) contentWarning(character.id, 'head-count', 'no head count in physical.proportions (e.g. "7.5 heads tall", "3등신"), so nothing sizes the head against the body in a shot');
    if (characterIdentity) { role = characterIdentity.identity.role.value || role; appearance = characterIdentity.physical.appearance?.value || appearance; }
    let body = `<article class="character-sheet"><a class="review-crumb" href="../index.html">${t('캐릭터 시트 목록', 'Character sheets')}</a>`;
    // Photos on the left; the identity group ("기본 설정") reads on the right.
    const keys = ['face', 'front', 'side', 'back'].filter(key => slots[key]);
    // "기본 설정": the identity group plus height and weight, beside the photos.
    const [, groupKo, groupEn, identityFields] = GROUPS[0];
    const basicFields = [...identityFields.map(f => ['identity', ...f]), ...GROUPS.find(([g]) => g === 'physical')[3].filter(([key]) => BASIC_PHYSICAL.includes(key)).map(f => ['physical', ...f])];
    const basics = characterIdentity
      ? basicFields.filter(([group, key]) => characterIdentity[group][key]).map(([group, key, labelKo, labelEn]) => `<div class="character-field" data-character-field="${group}.${key}"><dt>${t(labelKo, labelEn)}</dt><dd>${identityValue(characterIdentity[group][key])}</dd></div>`).join('')
      : field(t('설명 · 역할', 'Description / role'), role) + field(t('외형', 'Appearance'), appearance);
    // The voice sample plays right under the identity rows.
    const voiceFile = path.join(folder, 'voice.wav');
    const hasVoice = regular(dir, voiceFile);
    const voiceId = 'voice-' + character.id;
    const voiceMeta = voice ? [voice.engine, voice.voiceId].filter(Boolean).join(' · ') : '';
    const sample = read(dir, path.join(folder, 'sample.txt')).trim();
    // One player: the sample plays in place; before it exists the button stays disabled.
    const player = (audio, id, label, meta) => `<div class="character-player ds-panel"${audio ? '' : ' data-empty'}>${audio ? `<audio id="${esc(id)}" preload="metadata" src="${rel(file, audio)}"></audio>` : ''}`
      + `<button class="review-play character-play" type="button" data-voice-name="${esc(character.name)}"${audio ? ` data-audio-toggle="${esc(id)}"` : ' disabled'} aria-label="${esc(character.name)} · ${audio ? '음성 재생' : '음성 샘플 없음'}" title="${audio ? '음성 재생' : '음성 샘플 없음'}"><svg class="review-play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="review-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg></button>`
      + `<div class="character-player-body"><div class="character-player-head"><b>${label}</b>${meta ? `<span>${esc(meta)}</span>` : ''}</div><div class="character-player-track" aria-hidden="true"><span data-audio-progress></span></div></div>`
      + `<span class="character-player-time" data-audio-time>${audio ? '0:00' : '–:––'}</span></div>`;
    let voiceHtml = `<section class="character-voice" id="voice" aria-labelledby="voice-title"><h2 id="voice-title"><span class="ds-tile">${characterIcon('speech')}</span>${t('캐릭터 목소리', 'Character voice')}</h2>`;
    voiceHtml += player(hasVoice && voiceFile, voiceId, t('샘플 목소리', 'Voice sample'), voiceMeta);
    // A ready audition still waiting for the user's choice plays its three candidates here; the choice is made in the conversation.
    const audition = voice?.engine === 'google-flow' ? null : pendingAudition(dir, folder, source);
    if (audition) {
      voiceHtml += `<div class="character-auditions"><p class="character-notice">${t('후보 음성 3개 — 대화창에서 번호를 알려 주면 그 목소리로 확정합니다.', 'Three candidate voices — name one in the conversation to confirm it.')}</p>`;
      voiceHtml += audition.candidates.map(c => player(c.audioPath, `audition-${character.id}-${c.id}`, t(`후보 ${c.id}`, `Candidate ${c.id}`), c.label)).join('') + '</div>';
    }
    const spoken = sample || audition?.sampleText || '';
    if (spoken) voiceHtml += `<blockquote class="character-sample"><p>${esc(spoken)}</p></blockquote>`;
    voiceHtml += '</section>';
    body += `<section class="character-hero ds-card ds-card-hero" id="appearance" aria-labelledby="character-name">`;
    if (keys.length) {
      const first = path.join(folder, slots[keys[0]]);
      body += `<div class="character-stage" data-kind="${keys[0]}"><a data-image-preview href="${rel(file, first)}" aria-label="${esc(character.name + ' ' + label[keys[0]][0])} · 원본 보기 / View original">${image(file, first, character.name + ' ' + label[keys[0]][0])}<span class="review-image-action">${t('원본 보기', 'View original')}</span></a><span class="character-pill">${t(...label[keys[0]])}</span></div>`;
      if (keys.length > 1) body += `<div class="character-strip" role="group" aria-label="${esc('패널 고르기 / Pick a panel')}">${keys.map((key, k) => `<a class="character-thumb" data-kind="${key}" href="${rel(file, path.join(folder, slots[key]))}" data-alt="${esc(character.name + ' ' + label[key][0])}" data-label-ko="${esc(label[key][0])}" data-label-en="${esc(label[key][1])}"${k ? '' : ' aria-current="true"'}><span class="character-thumb-art"><img src="${rel(file, path.join(folder, slots[key]))}" alt="" loading="lazy"></span>${t(...short[key])}</a>`).join('')}</div>`;
    } else body += `<div class="character-stage character-stage-empty">${empty('이미지 미등록', 'No image yet')}</div>`;
    body += `<div class="character-info"><header class="character-header" id="basics"><span class="ds-kicker">${t(groupKo, groupEn)}</span><h1 id="character-name">${esc(character.name)} <code>${esc(character.id)}</code></h1></header><dl class="character-fields character-basics">${basics}</dl>${voiceHtml}</div></section>`;
    // Extras skip the registered sheet panels and any copy of them (the v2/v3 files are often hard links).
    const seen = new Set(keys.map(key => digest(path.join(folder, slots[key]))));
    const extras = character.images.filter(im => {
      const target = path.join(folder, im.file);
      if (!regular(dir, target)) return false;
      const key = digest(target);
      return !seen.has(key) && seen.add(key);
    });
    if (extras.length) {
      // Native scroll-snap swipes without JS; review.js wires the buttons and the counter.
      const arrow = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
      body += `<section class="character-gallery ds-card" id="gallery" aria-labelledby="gallery-title" data-gallery><div class="character-gallery-head"><h2 id="gallery-title"><span class="ds-tile">${characterIcon('appearance')}</span>${t('추가 이미지', 'Additional images')}<span class="character-count">${extras.length}</span></h2>`;
      body += `<div class="character-gallery-controls" hidden><span class="character-gallery-index" data-gallery-index aria-live="polite">1 / ${extras.length}</span><button class="character-gallery-button" type="button" data-gallery-prev aria-label="이전 이미지 / Previous image">${arrow('m15 6-6 6 6 6')}</button><button class="character-gallery-button" type="button" data-gallery-next aria-label="다음 이미지 / Next image">${arrow('m9 6 6 6-6 6')}</button></div></div>`;
      body += `<div class="character-gallery-track" data-gallery-track tabindex="0" role="region" aria-label="${esc('추가 이미지 / Additional images')}">${extras.map(im => `<figure class="character-gallery-slide">${zoomImage(file, path.join(folder, im.file), im.file)}</figure>`).join('')}</div></section>`;
    }
    if (characterIdentity) {
      body += `<section class="character-specification" id="identity" aria-label="${esc('캐릭터 상세 설정 / Character specification')}">`;
      // Height and weight read in the identity block; the other body fields are not shown.
      for (const [group, groupKo, groupEn, groupFields] of GROUPS.filter(([group]) => SHEET_GROUPS.includes(group))) {
        const [ko, en] = SHEET_TITLES[group] || [groupKo, groupEn];
        // Optional fields left out of identity.md are left off the card; an empty card is skipped.
        const fields = (SHEET_FIELDS[group] ? groupFields.filter(([key]) => SHEET_FIELDS[group].includes(key)) : groupFields).filter(([key]) => characterIdentity[group]?.[key]);
        if (!fields.length) continue;
        const pending = fields.filter(([key]) => characterIdentity[group][key].status === 'pending').length;
        body += `<details class="character-group ds-card" open><summary><h3><span class="ds-tile">${characterIcon(group)}</span>${t(ko, en)}</h3>${pending ? `<span class="character-pending">${t('미정', 'Pending')} ${pending}</span>` : ''}<span class="ds-chevron" aria-hidden="true"></span></summary><dl class="character-fields">` + fields.map(([key, labelKo, labelEn]) => {
          const f = characterIdentity[group][key];
          return `<div class="character-field" data-character-field="${group}.${key}"><dt>${t(labelKo, labelEn)}</dt><dd>${identityValue(f)}</dd></div>`;
        }).join('') + '</dl></details>';
      }
      body += '</section>';
    }
    body += '</article>';
    let proportionHtml = '';
    const propManifestFile = path.join(folder, 'proportion-references.json');
    if (regular(dir, propManifestFile)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(propManifestFile, 'utf8'));
        const active = Array.isArray(manifest?.baselines) && manifest.baselines.find(b => b?.version === manifest.activeVersion && b?.status === 'approved');
        if (!active) {
          contentWarning(character.id, 'proportion-baseline', 'proportion-references.json has no active approved baseline');
        } else {
          const items = (Array.isArray(active.references) ? active.references : []).map(ref => {
            const target = typeof ref?.file === 'string' && !path.isAbsolute(ref.file) ? path.resolve(folder, ref.file) : null;
            if (!target || !insideReal(folder, target) || !regular(dir, target)) {
              contentWarning(character.id, 'proportion-baseline', `${active.version}/${ref?.id || 'ref'}: missing or unsafe proportion reference file`);
              return '';
            }
            if (ref.sha256 && digest(target) !== ref.sha256) {
              contentWarning(character.id, 'proportion-baseline', `${active.version}/${ref.id}: proportion reference bytes changed since approval`);
            }
            const m = ref.measurements || {};
            const metricParts = [
              m.headsTall ? `${m.headsTall} heads` : '',
              m.headWidthToShoulderWidth ? `head/shoulder ${Math.round(m.headWidthToShoulderWidth * 1000) / 10}%` : '',
            ].filter(Boolean).join(' · ');
            return `<figure>${zoomImage(file, target, `${character.name} ${active.version} ${ref.id}`)}<figcaption><code>${esc(active.version)}/${esc(ref.id)}</code> · ${esc(ref.framing)} · ${esc(ref.viewpoint)}${metricParts ? ' · ' + esc(metricParts) : ''}</figcaption></figure>`;
          }).filter(Boolean).join('');
          if (items) {
            proportionHtml = `<section class="ds-card" id="proportion-baselines"><h2>${t('승인 비율 기준 참조', 'Approved proportion baseline')} <code>${esc(active.version)}</code></h2><div class="character-gallery-track">${items}</div></section>`;
          }
        }
      } catch (error) {
        contentWarning(character.id, 'proportion-baseline', 'unreadable proportion-references.json: ' + error.message);
      }
    }
    render(file, character.name, 'characters', body + proportionHtml + sheetModelLinks(dir,'characters',character.id,file));
    if (onlyCharacter !== undefined) return finishExport();
    const preview = characterPreview(dir, folder, character, slots);
    cards += `<article data-card data-search="${esc((character.name + ' ' + character.id + ' ' + role).toLocaleLowerCase())}" class="review-card review-character ds-card"><a class="review-card-art review-character-art${preview?.portrait ? ' review-character-portrait' : ''}" href="${rel(charIndex, file)}" aria-label="${esc(character.name)}">${preview ? image(charIndex, path.join(folder, preview.file), character.name) : empty('이미지 없음', 'No image yet')}</a><div class="review-card-body"><div class="review-card-heading"><h2><a href="${rel(charIndex, file)}">${esc(character.name)}</a></h2>${voicePreview(dir, charIndex, folder, character)}</div>${preview?.reference ? `<span class="review-reference">${t('참고 이미지', 'Reference image')}</span>` : ''}<p class="review-role">${esc(role)}</p></div></article>`;
  }
  if (onlyCharacter !== undefined) throw new Error('Missing character sheet');
  render(charIndex, 'Characters', 'characters', heading(t('캐릭터 시트', 'Character sheets'), `${chars.length} ${t('명의 캐릭터', 'characters')}`) + searchBox() + `<div class="review-grid review-catalog review-character-catalog">${cards}</div><div data-no-results${chars.length ? ' hidden' : ''}>${empty(chars.length ? '검색 조건에 맞는 캐릭터가 없습니다.' : '등록된 캐릭터가 없습니다.', chars.length ? 'No characters match your search.' : 'No characters yet.')}</div>`);
  // Episode-owned sheets stay canonical in scenes.js; these are read-only catalogues.
  // A place every episode shares may instead live at assets/locations/<id>/background.json:
  // one SB_DOC.locations entry whose paths are relative to that folder. It lists first.
  const sharedRoot = path.join(dir, 'assets', 'locations');
  const shared = (fs.existsSync(sharedRoot) ? fs.readdirSync(sharedRoot).sort() : []).flatMap(id => {
    const folder = path.join(sharedRoot, id), source = path.join(folder, 'background.json');
    if (!regular(dir, source)) return [];
    try { return [{ board: { topic: '', title: '채널 공용', shared: true }, folder, entries: [{ ...JSON.parse(fs.readFileSync(source, 'utf8')), id }] }]; }
    catch (error) { const message = 'assets/locations/' + id + '/background.json: ' + error.message; warnings.push(message); structuralWarnings.push(message); return []; }
  });
  // Show a full site once even if the episode catalogue already references it.
  const sites = require('../../storyboard/references/whole-set.js').catalogue(sharedRoot,(p,e)=>warnings.push(path.relative(dir,p)+': '+e.message));
  const latestSites = new Map();
  const siteCameras = new Map();
  for (const site of sites) if (!latestSites.has(site.id)) latestSites.set(site.id,site);
  for (const site of latestSites.values()) {
    let group = shared.find(g=>g.entries[0].id===site.id);
    if (!group) {
      group = {board:{topic:'',title:'Channel',shared:true},folder:path.dirname(site.manifest),entries:[{}]};
      shared.push(group);
    }
    const entry = group.entries[0], root = group.folder;
    const m = JSON.parse(fs.readFileSync(site.manifest,'utf8'));
    const cameraId = locations.sheetCamera(m);
    siteCameras.set(site.id, cameraId);
    const survey = m.survey[cameraId] ?? m.survey.plan;
    const derived = {id:site.id,siteKey:site.key,name:site.name,description:m.description,
      layout:site.zones.map(z=>z.name).join(' · '), manifest:path.relative(root,site.manifest),
      imageUrl:path.relative(root,path.resolve(path.dirname(site.manifest),survey.path))};
    Object.assign(entry, {...derived, ...entry, id:site.id, siteKey:site.key});
  }
  for (const [kind, ko, en, anchor] of [
    ['props', '소품 시트', 'Prop sheets', 'props'],
    ['locations', '배경 시트', 'Background sheets', 'location-sheets'],
  ]) {
    const file = path.join(dir, 'assets', kind, 'index.html');
    let items = '', count = 0;
    const groups = boards.map(board => ({ board, folder: path.join(dir, 'episodes', board.topic, 'storyboard'), entries: boardWindows.get(board.topic)?.SB_DOC?.[kind] }));
    for (const { board, folder, entries: listed } of kind === 'locations' ? [...shared, ...groups] : groups) {
      const entries = Array.isArray(listed) ? listed : [];
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        const site = kind==='locations' && latestSites.get(entry.id);
        const usesSite = (e,base) => site && e?.id===site.id && e.siteKey===site.key &&
          sites.some(s=>s.id===site.id && localRef(base,e.manifest)===s.manifest);
        if (!board.shared && usesSite(entry,folder)) continue;
        const usage = site && board.shared ? groups.filter(g=>Array.isArray(g.entries) && g.entries.some(e=>usesSite(e,g.folder))) : [];
        count++;
        const name = entry.name || entry.id || '—';
        const sitePanels = [];
        if (kind === 'locations') {
          const seenPanel = new Set();
          const addPanel = (base, raw, view, caption, latest) => {
            const p = localRef(base, raw);
            if (!p || !regular(dir, p)) return;
            const key = view + '\0' + fs.realpathSync(p);
            if (seenPanel.has(key)) return;
            seenPanel.add(key);
            sitePanels.push({ view, path: p, caption, latest });
          };
          for (const view of site && board.shared ? Object.keys(entry.panels || {}) : ['front', 'back']) {
            addPanel(folder, entry.panels?.[view], view,
              site && board.shared ? esc(view) : view === 'front' ? t('전면 카메라', 'Front camera') : t('후면 카메라', 'Back camera'),
              !site || localRef(folder, entry.manifest) === site.manifest);
          }
          if (site && board.shared) {
            for (const g of usage) {
              const row = (g.entries || []).find(e => usesSite(e, g.folder));
              const rev = sites.find(s => s.id === site.id && localRef(g.folder, row?.manifest) === s.manifest);
              const revTag = rev ? ' · v' + rev.revision : '';
              const isLatest = rev?.manifest === site.manifest;
              for (const [view, raw] of Object.entries(row?.panels || {})) {
                addPanel(g.folder, raw, view, `${esc(view)} · ${esc(g.board.title)}${esc(revTag)}`, isLatest);
              }
            }
          }
        }
        const defaultCamera = site ? siteCameras.get(site.id) : null;
        const latestPanels = sitePanels.filter(p => p.latest);
        const pickedPanel = kind === 'locations'
          ? (latestPanels.find(p => p.view === defaultCamera) || latestPanels.find(p => p.view === 'front') || latestPanels[0]
            || sitePanels.find(p => p.view === defaultCamera) || sitePanels.find(p => p.view === 'front') || sitePanels[0])
          : null;
        const reference = (!pickedPanel && ((kind === 'locations' && entry.panels?.front) || entry.imageUrl || (Array.isArray(entry.references) ? entry.references.find(ref => ref && !ref.condition)?.path : ''))) || '';
        const target = pickedPanel ? pickedPanel.path : (typeof reference === 'string' && reference && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(reference) ? path.resolve(folder, reference) : null);
        const preview = target && regular(dir, target) ? image(file, target, name) : empty('참조 이미지 대기', 'Reference image pending');
        const surveyOnly = Boolean(kind === 'locations' && site && board.shared && !sitePanels.length);
        if (surveyOnly) warnings.push(`location ${entry.id}: no real place panels registered; showing 3D survey preview`);
        const fields = kind === 'locations' ? [['layout', '배치·동선', 'Layout / movement'], ['lighting', '시간·조명', 'Time / lighting'], ['invariants', '고정 요소', 'Invariants']] : [['tracking', '추적 방식', 'Tracking']];
        const details = fields.map(([key, labelKo, labelEn]) => field(t(labelKo, labelEn), Array.isArray(entry[key]) ? entry[key].join(' · ') : entry[key])).join('');
        const source = path.join(folder, 'storyboard.html');
        const link = board.shared ? '' : regular(dir, source) ? `<a href="${rel(file, source)}#${anchor}">${t('스토리보드에서 보기', 'View in storyboard')}</a>` : t('검토 HTML 미등록', 'Review HTML not supplied');
        let detailLink = '', detailHref = '';
        if (kind === 'locations') {
          const detailFile = path.join(dir, 'assets', 'locations', 'details', locations.detailFilename(board.topic, entry.id));
          const win = boardWindows.get(board.topic);
          const shotIds = new Set((win?.SCENES || []).filter(s => s.shot?.location?.id === entry.id || s.visual?.locationId === entry.id).map(s => s.id));
          const shots = board.shared && site ? usage.flatMap(g=>{
            const w=boardWindows.get(g.board.topic);
            const keys=new Set((w?.SCENES||[]).filter(s=>s.shot?.location?.id===entry.id).map(s=>s.id));
            return locations.preview(w||{},g.folder).filter(v=>keys.has(v.shotId))
              .map(v=>({...v,title:g.board.title+' · '+v.title,base:g.folder}));
          }) : locations.preview(win || {}, folder).filter(v => shotIds.has(v.shotId));
          const views = shots.map(({base,...v}) => {
            const folder=base || path.dirname(source);
            if (v.error) return v;
            return {...v, glb: rel(detailFile, path.resolve(folder, v.glb)),
              frames: Object.fromEntries(Object.entries(v.frames).map(([k,f]) => [k,{...f,path:rel(detailFile,path.resolve(folder,f.path))}])),
              spatialAsset: v.spatialAsset ? {...v.spatialAsset,path:rel(detailFile,path.resolve(folder,v.spatialAsset.path))} : null,
              resultImage: v.resultImage ? rel(detailFile,path.resolve(folder,v.resultImage)) : null};
          });
          // The sheet's own built set opens first, so a background is explorable before any shot binds it.
          const manifest = typeof entry.manifest === 'string' && entry.manifest && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(entry.manifest) ? path.resolve(folder, entry.manifest) : null;
          let blendSection = '';
          if (manifest && regular(dir, manifest)) {
            const { blend, ...set } = locations.sheetView(manifest);
            views.unshift(set.error ? set : {...set, glb: rel(detailFile, set.glb),
              frames: Object.fromEntries(Object.entries(set.frames).map(([k, f]) => [k, {...f, path: rel(detailFile, f.path)}]))});
            if (!set.error && blend && regular(dir, blend)) {
              blendSection = `<a class="location-download" id="previs" download href="${rel(detailFile, blend)}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>Blender v${esc(set.revision)} (.blend)</a>`;
            }
          }
          for (const name of ['location-review-runtime.js','location-review.css']) put(path.join(dir,'assets','review',name), fs.readFileSync(path.join(LOCATION_ASSETS,name)));
          const usageLinks = usage.map(g=>'<a href="'+rel(detailFile,path.join(g.folder,'storyboard.html'))+'#location-sheets">'+esc(g.board.title)+'</a>').join('');
          const master = views.find(v=>v.sheet);
          const gallery = locationGallery(detailFile, name, sitePanels, target && regular(dir,target) ? rel(detailFile,target) : null, master);
          const suffix = ` (Blender 3D v${master?.revision})`;
          const displayName = master?.revision && String(name).endsWith(suffix) ? name.slice(0,-suffix.length) : name;
          const viewer = views.length
            ? `<div id="location-viewer-host" class="ds-card ds-card-hero"><noscript>${t('3D 세트를 보려면 자바스크립트를 켜세요.', 'Enable JavaScript to explore the set.')}</noscript></div>`
            : `<p class="location-pending">${t('아직 이 배경에 연결한 3D 세트가 없습니다.', 'No 3D set linked to this background yet.')}</p>`;
          render(detailFile, name, 'locations',
            `<link rel="stylesheet" href="${rel(detailFile,path.join(dir,'assets/review/location-review.css'))}">`+
            `<article class="location-sheet"><header class="review-header"><a class="review-crumb" href="${rel(detailFile,file)}">‹  ${t('배경 시트 목록','Background sheets')}</a><h1>${esc(displayName)}</h1></header>`+
            viewer + gallery + shotLinks(views) +
            `<div class="location-resources"><details class="ds-card"><summary>${t('공간 정보', 'Location details')}<span class="ds-chevron"></span></summary>`+
            (entry.description ? `<p>${esc(entry.description)}</p>` : '') + `<dl>${details}</dl></details>`+
            (usageLinks ? `<details class="ds-card"><summary>${t('연결된 스토리보드','Linked storyboards')} <span class="ds-pill">${usage.length}</span><span class="ds-chevron"></span></summary>${usageLinks}</details>` : '') +
            blendSection + '</div></article>'+
            // file:// pages cannot fetch a GLB; the page carries each set's bytes keyed by the path its entry names.
            `<script>window.LOCATION_REVIEW=${JSON.stringify(views).replace(/</g,'\\u003c')};</script><script>window.LOCATION_GLB=${JSON.stringify(Object.fromEntries(views.filter(v => v.glb).map(v => [v.glb, fs.readFileSync(path.resolve(path.dirname(detailFile), decodeURIComponent(v.glb))).toString('base64')])))};</script>`+
            `<script defer src="${rel(detailFile,path.join(dir,'assets/review/location-review-runtime.js'))}"></script>`);
          detailHref = rel(file, detailFile);
          detailLink = `<a class="review-primary-link" href="${rel(file,detailFile)}">${t('배경 상세 · 3D 공간','Background detail · 3D space')}</a>`;
        } else {
          const detailFile = path.join(dir, 'assets', 'props', 'details', locations.detailFilename(board.topic, entry.id));
          const win = boardWindows.get(board.topic);
          const people = new Map([...chars.map(c => [c.id, c.name]), ...((win?.SB_DOC?.characters) || []).filter(c => c?.id && !chars.some(x => x.id === c.id)).map(c => [c.id, c.name || c.id])]);
          const characterFile = id => chars.some(c => c.id === id) ? path.join(dir, 'assets', 'characters', id, 'index.html') : null;
          const storyLink = regular(dir, source) ? `<a href="${rel(detailFile, source)}#${anchor}">${t('스토리보드에서 보기', 'View in storyboard')}</a>` : '';
          render(detailFile, name, 'props', propSheet({ file: detailFile, listFile: file, root: dir, folder, entry, board, win, people, characterFile, storyLink }) + sheetModelLinks(dir,'props',entry.id,detailFile));
          detailHref = rel(file, detailFile);
          detailLink = `<a class="review-primary-link" href="${rel(file, detailFile)}">${t('소품 상세', 'Prop detail')}</a>`;
        }
        items += `<article class="review-card ds-card" data-card data-search="${esc((name + ' ' + (entry.id || '') + ' ' + board.title).toLocaleLowerCase())}">${detailHref ? `<a class="review-card-art" href="${detailHref}" aria-label="${esc(name)}">${preview}</a>` : preview}<div class="review-card-body"><h2>${detailHref ? `<a href="${detailHref}">${esc(name)}</a>` : esc(name)}</h2>${surveyOnly ? `<span class="review-reference">${t('3D 미리보기 · 실사 패널 없음', '3D preview · no real panels')}</span>` : ''}<p>${board.shared ? t('채널 공용', 'Shared by the channel') : esc(board.title)} · ${esc(entry.id)}</p><p>${esc(entry.description || '')}</p><dl>${details}</dl>${detailLink}${link}</div></article>`;
      }
    }
    sheetCounts[kind] = count;
    render(file, en, kind, heading(t(ko, en), t('에피소드별 시트를 모아 봅니다.', 'Browse sheets by episode.')) + searchBox() + `<div class="review-grid review-catalog">${items}</div><div data-no-results${count ? ' hidden' : ''}>${empty(count ? '검색 조건에 맞는 시트가 없습니다.' : '등록된 시트가 없습니다.', count ? 'No sheets match your search.' : 'No sheets yet.')}</div>`);
  }
  // Storyboard submenu: Novels catalog + per-novel offline reader views (no raw /files/<channel>/novels/ links).
  const novelIndex = path.join(dir, 'storyboards', 'novels', 'index.html');
  let novelCards = '';
  for (const novel of novels) {
    const bookDir = path.join(dir, 'novels', novel.slug);
    const bookFile = path.join(bookDir, 'book.json');
    const rawBook = read(dir, bookFile);
    if (!rawBook) continue;
    let doc;
    try { doc = JSON.parse(rawBook); } catch { continue; }
    const detailFile = path.join(dir, 'storyboards', 'novels', novel.slug, 'index.html');
    const coverRel = doc.cover?.serialPath || doc.cover?.ebookPath || doc.cover?.masterPath || doc.cover?.squarePath || null;
    let copiedCover = null;
    if (coverRel && !path.isAbsolute(coverRel) && !coverRel.includes('..')) {
      const srcCover = path.join(bookDir, coverRel);
      const ext = path.extname(srcCover).toLowerCase();
      if (regular(dir, srcCover) && ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
        copiedCover = path.join(dir, 'storyboards', 'novels', novel.slug, 'cover' + ext);
        put(copiedCover, fs.readFileSync(srcCover));
      }
    }
    const targetsHtml = (doc.targets || []).map(p => `<span class="novel-pill">${esc(p)}</span>`).join('');
    const chapters = [...(doc.chapters || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const chapterBlocks = chapters.map((ch, idx) => {
      const chPath = ch.file && !path.isAbsolute(ch.file) && !ch.file.includes('..') ? path.join(bookDir, ch.file) : null;
      const bodyText = chPath ? read(dir, chPath) : '';
      const charsNoSpaces = ch.metrics?.charsNoSpaces || 0;
      const words = ch.metrics?.words || 0;
      const noteHtml = ch.authorNote ? `<div class="novel-chapter-note"><strong>${t('작가의 말', "Author's note")}</strong><br>${esc(ch.authorNote)}</div>` : '';
      return `<details class="ds-card novel-chapter"${idx === 0 ? ' open' : ''}><summary><span>${esc(ch.order || idx + 1)}. ${esc(ch.title || 'Untitled')}</span><span class="novel-chapter-meta">${charsNoSpaces.toLocaleString()} ${t('자(공백제외)', 'chars')} · ${words.toLocaleString()} ${t('단어', 'words')}</span></summary><div class="novel-chapter-body">${bodyText ? renderNovelProseHtml(bodyText) : `<p>${t('본문 파일이 없습니다.', 'Chapter body missing.')}</p>`}${noteHtml}</div></details>`;
    }).join('');
    const releaseSummary = doc.latestReleaseId
      ? `<p>${t('최신 패키지 릴리스', 'Latest release bundle')}: <code>${esc(doc.latestReleaseId)}</code></p>`
      : `<p>${t('아직 빌드된 EPUB/배포 패키지가 없습니다. /novel로 패키징하세요.', 'No release package built yet. Run novel_package.')}</p>`;
    const detailBody = `<article class="novel-detail"><a class="review-crumb" href="${rel(detailFile, novelIndex)}">← ${t('소설 목록', 'Novels')}</a>`
      + `<section class="ds-card novel-hero">${copiedCover ? image(detailFile, copiedCover, novel.title, true) : empty('표지 없음', 'No cover')}<div><h1>${esc(novel.title)}</h1>`
      + `${doc.metadata?.subtitle ? `<p>${esc(doc.metadata.subtitle)}</p>` : ''}`
      + `<div class="novel-pills"><span class="novel-pill">${esc(novel.language)}</span><span class="novel-pill">${chapters.length} ${t('화', 'chapters')}</span><span class="novel-pill">${novel.totalCharsNoSpaces.toLocaleString()} ${t('자', 'chars')}</span>${targetsHtml}</div>`
      + `${doc.metadata?.synopsis ? `<p class="novel-synopsis">${esc(doc.metadata.synopsis)}</p>` : ''}`
      + `${releaseSummary}</div></section>`
      + `<section><h2>${t('회차 원고', 'Chapters')}</h2>${chapterBlocks || empty('등록된 회차가 없습니다.', 'No chapters yet.')}</section></article>`;
    render(detailFile, novel.title, 'novels', detailBody);
    novelCards += `<article class="review-card ds-card" data-card data-search="${esc((novel.title + ' ' + novel.slug + ' ' + (novel.targets || []).join(' ')).toLocaleLowerCase())}"><a href="${rel(novelIndex, detailFile)}">${copiedCover ? image(novelIndex, copiedCover, novel.title, true) : empty('표지 없음', 'No cover')}<div class="review-card-body"><h2>${esc(novel.title)}</h2><p>${esc(novel.slug)} · ${esc(novel.language)}</p><div class="novel-pills">${targetsHtml}</div><div class="review-status"><span>${chapters.length} ${t('화', 'ch')}</span><span>${novel.totalCharsNoSpaces.toLocaleString()} ${t('자', 'chars')}</span></div></div></a></article>`;
  }
  render(novelIndex, 'Novels', 'novels', heading(t('소설', 'Novels'), `${novels.length} ${t('권의 소설', 'novels')} · ${t('스토리보드 에피소드 합본 및 출시 관리', 'Compiled from storyboard episodes')}`) + searchBox() + `<div class="review-grid review-catalog">${novelCards}</div><div data-no-results${novels.length ? ' hidden' : ''}>${empty(novels.length ? '검색 조건에 맞는 소설이 없습니다.' : '등록된 소설이 없습니다. /social-flow:novel 로 에피소드를 묶어보세요.', novels.length ? 'No novels match your search.' : 'No novels yet. Compile episodes with /social-flow:novel.')}</div>`);
  queueBoardNavigation();
  return finishExport();

  function queueBoardNavigation() {
    const boardIndex = path.join(dir, 'storyboards', 'index.html');
    let cards = '';
    let latest, latestFile;
    for (const board of boards) {
      const alias = path.join(dir, 'storyboards', board.topic, 'index.html');
      const source = path.join(dir, 'episodes', board.topic, 'storyboard', 'storyboard.html');
      let file;
      if (onlyBoard === undefined) file = queueStoryboard(board.topic);
      else if (board.topic === onlyBoard) file = alias;
      else if (canLinkStoryboard(read(dir, source))) file = regular(dir, alias) ? alias : source;
      if (file && !latest) { latest = board; latestFile = file; }
      const available = Boolean(file);
      cards += `<article class="review-card ds-card" data-card data-format="${esc(board.format || '')}" data-series="${esc(board.series || '')}" data-search="${esc((board.title + ' ' + board.topic + ' ' + (board.series || '')).toLocaleLowerCase())}">${available ? `<a href="${rel(boardIndex, file)}">` : '<div>'}${boardCover(boardIndex, dir, board)}<div class="review-card-body"><h2>${esc(board.title)}</h2>${board.series ? `<p>${esc(board.series)}</p>` : ''}${boardMeta(board)}${available ? '' : `<p>${t('검토 HTML을 먼저 생성하세요.', 'Generate the review HTML first.')}</p>`}</div>${available ? '</a>' : '</div>'}</article>`;
    }
    const series = [...new Set(boards.map(b => b.series).filter(Boolean))];
    const filter = series.length ? `<label>${t('재생목록', 'Playlist')} <select data-series-filter><option value="" data-ko="전체" data-en="All">전체</option>${series.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>` : '';
    const formatLinks = [
      ['all', '전체', 'All', boards.length],
      ['youtube-long-16x9', '롱폼', 'Long form', boards.filter(b => b.format === 'youtube-long-16x9').length],
      ['shorts-9x16', '숏폼', 'Short form', boards.filter(b => b.format === 'shorts-9x16').length],
    ].map(([id, ko, en, count]) => `<a href="#${id}" data-format-choice="${id}"${id === 'all' ? ' aria-current="true"' : ''}>${t(ko, en)} (${count})</a>`).join('');
    const formatNav = `<nav class="review-format-nav" aria-label="영상 형식 / Video format">${formatLinks}</nav>`;
    render(boardIndex, 'Storyboards', 'storyboards', heading(t('스토리보드', 'Storyboards'), `${boards.length} ${t('편의 에피소드', 'episodes')}`) + formatNav + searchBox().replace('</div>', filter + '</div>') + `<div class="review-grid review-catalog">${cards}</div><div data-no-results${boards.length ? ' hidden' : ''}>${empty(boards.length ? '검색 조건에 맞는 에피소드가 없습니다.' : '등록된 에피소드가 없습니다.', boards.length ? 'No episodes match your search.' : 'No episodes yet.')}</div>`);

    const home = path.join(dir, 'index.html');
    let featured = '';
    if (latest) {
      featured = `<section class="review-feature"><h2>${t('최근 에피소드', 'Latest episode')}</h2><a class="review-card ds-card ds-card-hero" href="${rel(home, latestFile)}">${boardCover(home, dir, latest)}<div class="review-feature-copy"><h3>${esc(latest.title)}</h3>${latest.series ? `<p>${esc(latest.series)}</p>` : ''}${boardMeta(latest)}<span class="review-primary-link">${t('스토리보드 검토', 'Review storyboard')}</span></div></a></section>`;
    } else if (chars.length) {
      const character = chars[0];
      const folder = path.join(dir, 'assets', 'characters', character.id);
      const preview = characterPreview(dir, folder, character, characterSlots.get(character.id) || {});
      const front = preview?.file;
      featured = `<section class="review-feature"><h2>${t('캐릭터 준비', 'Character preparation')}</h2><a class="review-card ds-card ds-card-hero" href="${rel(home, path.join(folder, 'index.html'))}">${front && regular(dir, path.join(folder, front)) ? image(home, path.join(folder, front), character.name) : empty('캐릭터 이미지를 준비 중입니다.', 'Character images are not available yet.')}<div class="review-feature-copy"><h3>${esc(character.name)}</h3><p>${esc(character.summary || '')}</p><span class="review-primary-link">${t('캐릭터 시트 검토', 'Review character sheet')}</span></div></a></section>`;
    }
    const shortcuts = [['identity', '캐릭터 시트', 'Character sheets', charIndex, chars.length], ['story', '스토리보드', 'Storyboards', boardIndex, boards.length],
      ['appearance', '소품 시트', 'Prop sheets', path.join(dir, 'assets', 'props', 'index.html'), sheetCounts.props || 0],
      ['continuity', '배경 시트', 'Background sheets', path.join(dir, 'assets', 'locations', 'index.html'), sheetCounts.locations || 0]];
    render(home, channel.name, '', heading(esc(channel.name), t('캐릭터와 에피소드를 한곳에서 검토합니다.', 'Review characters and episodes in one place.')) + featured +
      `<div class="review-shortcuts">${shortcuts.map(([icon, ko, en, target, total]) => `<a class="review-card ds-card" href="${rel(home, target)}"><span class="ds-tile">${characterIcon(icon)}</span><h2>${t(ko, en)}</h2><span class="review-total">${total}</span></a>`).join('')}</div>`);
  }
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (!args[0] || args[0].startsWith('--') || args.length > 2 || (args[1] && args[1] !== '--check')) throw new Error('Usage: review-library.js <channel directory> [--check]');
    const result = exportChannel(args[0], { check: args[1] === '--check' });
    console.log(JSON.stringify(result, null, 2));
    if (args[1] === '--check' && (result.changed.length || result.structuralWarnings.length)) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
function libraryHub(channels) {
  const style = channels.length ? `<link rel="stylesheet" href="/files/${encodeURIComponent(channels[0].slug)}/assets/review/review.css">` : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>딸깍스토리 · 로컬 라이브러리</title>${style}</head><body class="review-page"><main class="review-main review-main-full"><header class="review-header"><h1>딸깍스토리</h1><p>로컬 라이브러리 / Local library</p></header><div class="review-grid">${channels.map(c => `<a class="review-card" href="/files/${encodeURIComponent(c.slug)}/index.html"><h2>${esc(c.name)}</h2><p>${c.characters} characters · ${c.storyboards} episodes</p></a>`).join('') || '<p>No channels / 채널 없음</p>'}</div></main></body></html>`;
}
module.exports = { exportChannel, panels, libraryHub };
