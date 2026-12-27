// Controls specific to the offline location detail. The storyboard keeps its inline viewer.
const language = () => (document.documentElement.lang || navigator.language).startsWith('ko') ? 'ko' : 'en';
const messages = new Map();
export function word(ko, en) {
  if (!messages.has(ko)) {
    const pair = {ko, en};
    messages.set(ko, pair);
    messages.set(en, pair);
  }
  return language() === 'ko' ? ko : en;
}

// Update the generated controls in place so a language change preserves the camera and scroll.
export function localize(sheet) {
  const lang = language();
  const translate = text => messages.get(text)?.[lang] || text;
  const ui = 'button, .location-mode option, .location-toolbar h2 span, .location-shot option:first-child, .location-controls label, ' +
    '.location-controls p, .location-review summary, .location-error, #location-shot-frames figcaption, .location-controls [data-ui] option';
  for (const el of sheet.querySelectorAll(ui)) {
    for (const child of el.childNodes) if (child.nodeType === Node.TEXT_NODE) child.data = translate(child.data);
  }
  for (const el of sheet.querySelectorAll('button, select, canvas, .location-lightbox img, #location-shot-frames img')) {
    for (const key of ['title','aria-label','alt']) {
      if (el.hasAttribute(key)) el.setAttribute(key, translate(el.getAttribute(key)));
    }
  }
  for (const tab of sheet.querySelectorAll('.location-gallery-head [aria-controls]')) {
    const strip = document.getElementById(tab.getAttribute('aria-controls'));
    strip.querySelector('.location-track').setAttribute('aria-label', tab.textContent);
  }
}

function element(tag, parent, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}

const paths = {
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6 6 18',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  full: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
  box: 'M12 2 2.5 7v10l9.5 5 9.5-5V7zM3 7l9 5 9-5M12 12v10'
};
function icon(parent, key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[key]);
  svg.append(path);
  parent.append(svg);
  return path;
}
function action(parent, key, label, click) {
  const el = element('button', parent, 'location-action');
  el.type = 'button';
  icon(el, key);
  el.setAttribute('aria-label', label);
  el.title = label;
  el.onclick = click;
  return el;
}

export function gallery(sheet, showCamera) {
  const root = sheet.querySelector('.location-gallery');
  const header = element('div', root, 'location-gallery-head');
  root.prepend(header);
  const sources = element('div', header, 'ds-tabs');
  const nav = element('div', header, 'location-arrows');
  const range = element('span', nav, 'location-range');
  const prev = action(nav, 'prev', word('이전 묶음', 'Previous group'), () => scroll(-1));
  const next = action(nav, 'next', word('다음 묶음', 'Next group'), () => scroll(1));
  const modal = element('dialog', root, 'location-lightbox');
  const toolbar = element('div', modal, 'location-arrows');
  const counter = element('span', toolbar);
  const back = action(toolbar, 'prev', word('이전 이미지', 'Previous image'), () => show(index - 1));
  const forward = action(toolbar, 'next', word('다음 이미지', 'Next image'), () => show(index + 1));
  const close = action(toolbar, 'close', word('닫기', 'Close'), () => modal.close());
  close.autofocus = true;
  const photo = element('img', modal);
  const caption = element('p', modal);
  const jump = element('button', modal, 'location-jump', word('3D에서 보기', 'View in 3D'));
  jump.type = 'button';
  jump.onclick = () => {
    const {camera, state} = track.children[index].dataset;
    modal.close();
    showCamera(camera, state);
  };
  caption.id = 'location-caption';
  caption.setAttribute('aria-live', 'polite');
  modal.setAttribute('aria-labelledby', caption.id);
  const shot = element('section', root, 'location-strip');
  shot.id = 'location-shot-frames';
  element('h2', shot, '', word('샷 구도', 'Shot views'));
  const frames = element('div', shot, 'location-track');
  const groups = [...root.querySelectorAll('.location-strip')];
  let track, index, start;
  function sync() {
    if (!track) return;
    const max = track.scrollWidth - track.clientWidth;
    const first = [...track.children].findIndex(el => el.offsetLeft + el.offsetWidth / 2 > track.scrollLeft);
    const end = [...track.children].findLastIndex(el => el.offsetLeft + el.offsetWidth / 2 < track.scrollLeft + track.clientWidth);
    range.textContent = (first + 1) + '–' + (end + 1) + ' / ' + track.children.length;
    nav.hidden = max <= 1;
    prev.disabled = track.scrollLeft < 1;
    next.disabled = track.scrollLeft >= max - 1;
  }
  function scroll(by) {
    track.scrollBy({left: by * (track.clientWidth - 8)});
  }
  function activate(group) {
    groups.forEach((g, i) => {
      g.hidden = g !== group;
      sources.children[i].setAttribute('aria-pressed', String(g === group));
    });
    const single = sources.querySelectorAll('button:not([hidden])').length === 1;
    sources.classList.toggle('single', single);
    for (const el of sources.children) {
      el.disabled = single;
      if (single) el.removeAttribute('aria-pressed');
    }
    header.hidden = !group;
    root.querySelector('.location-pending').hidden = !!group;
    track = group?.querySelector('.location-track');
    sync();
  }
  function show(i) {
    if (!track?.children[i]) return;
    index = i;
    const slide = track.children[i];
    jump.hidden = !slide.dataset.camera || !sheet.querySelector('.location-stage[data-ready]');
    photo.src = slide.querySelector('a').href;
    photo.alt = slide.querySelector('img').alt;
    caption.textContent = slide.querySelector('figcaption').textContent;
    counter.textContent = (i + 1) + ' / ' + track.children.length;
    back.disabled = i === 0;
    forward.disabled = i === track.children.length - 1;
    if (!modal.open) modal.showModal();
    if (document.activeElement.disabled) close.focus();
  }
  modal.onclick = ev => { if (ev.target === modal) modal.close(); };
  modal.onkeydown = ev => {
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      ev.preventDefault();
      show(index + (ev.key === 'ArrowRight' ? 1 : -1));
    }
  };
  photo.ontouchstart = ev => { start = ev.touches.length === 1 ? ev.touches[0] : null; };
  photo.ontouchend = ev => {
    if (!start || ev.touches.length) return;
    const dx = ev.changedTouches[0].clientX - start.clientX;
    const dy = ev.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy))) show(index + (dx < 0 ? 1 : -1));
  };
  groups.forEach(group => {
    const strip = group.querySelector('.location-track');
    const title = group.querySelector('h2');
    const tab = element('button', sources);
    tab.type = 'button';
    tab.setAttribute('aria-controls', group.id);
    tab.append(...title.childNodes, ' ');
    title.remove();
    element('span', tab, 'location-count', String(strip.children.length));
    tab.onclick = () => activate(group);
    strip.tabIndex = 0;
    strip.setAttribute('aria-label', tab.textContent);
    strip.addEventListener('scroll', sync, {passive: true});
    strip.addEventListener('load', ev => {
      const img = ev.target;
      if (img.naturalWidth >= img.naturalHeight) {
        img.closest('figure').classList.add('wide');
        sync();
      }
    }, true);
    strip.onclick = ev => {
      const link = ev.target.closest('a');
      if (!link || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      show([...strip.children].indexOf(link.closest('figure')));
    };
    strip.onkeydown = ev => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
      ev.preventDefault();
      const at = [...strip.children].indexOf(ev.target.closest('figure'));
      const last = strip.children.length - 1;
      const by = ev.key === 'ArrowRight' ? 1 : -1;
      if (at < 0 && ev.key.startsWith('Arrow')) return scroll(by);
      const to = ev.key === 'Home' ? 0 : ev.key === 'End' ? last : Math.min(last, Math.max(0, at + by));
      strip.children[to].querySelector('a').focus();
    };
  });
  new ResizeObserver(sync).observe(root);
  return (items = []) => {
    frames.replaceChildren();
    for (const {src, label} of items) {
      const fig = element('figure', frames);
      const link = element('a', fig);
      link.href = src;
      const img = element('img', link);
      img.loading = 'lazy';
      img.alt = label;
      img.src = src;
      element('figcaption', fig, '', label);
    }
    const tab = sources.lastElementChild;
    tab.hidden = !items.length;
    tab.querySelector('.location-count').textContent = String(items.length);
    frames.setAttribute('aria-label', tab.textContent);
    if (items.length) frames.scrollLeft = 0;
    activate(items.length ? shot : groups.find(g => g !== shot));
  };
}

export function sheetToolbar(section, select) {
  const bar = element('div', section, 'location-toolbar');
  const title = element('h2', bar);
  icon(element('span', title, 'ds-tile'), 'box');
  const fallback = element('span', title, '', word('3D 세트', '3D set'));
  const mode = element('select', title, 'location-mode');
  mode.setAttribute('aria-label', word('3D 보기 방식', '3D view mode'));
  element('option',mode,'',word('3D 둘러보기','Explore 3D')).value = 'free';
  element('option',mode,'',word('저장 구도','Saved view')).value = 'saved';
  if (select.length > 1) bar.append(select);
  else select.hidden = true;
  const revision = element('span', title, 'ds-pill');
  const tools = element('div', bar, 'location-tools');
  const toggle = action(tools, 'settings', word('세트 설정', 'Set controls'), () => {
    const controls = section.querySelector('.location-controls');
    controls.hidden = !controls.hidden;
    toggle.setAttribute('aria-expanded', String(!controls.hidden));
    if (!controls.hidden && matchMedia('(max-width: 767px)').matches)
      controls.scrollIntoView({block: 'nearest'});
  });
  toggle.setAttribute('aria-controls', 'location-settings');
  // Some embedded browsers advertise fullscreen support but deny the request on file URLs.
  const host = section.parentElement;
  const expanded = element('dialog', host, 'location-expanded');
  expanded.setAttribute('aria-label', word('3D 세트', '3D set'));
  const full = action(tools, 'full', word('전체 화면', 'Full screen'), async () => {
    if (expanded.open) return expanded.close();
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.fullscreenEnabled) {
      try {
        await section.requestFullscreen();
        return;
      } catch { /* Keep the same canvas and camera in a window-sized dialog. */ }
    }
    expanded.append(section);
    expanded.showModal();
    updateSizeButton();
    full.focus();
  });
  expanded.onclose = () => {
    host.prepend(section);
    updateSizeButton();
    full.focus({preventScroll:true});
  };
  section.onfullscreenchange = updateSizeButton;
  function updateSizeButton() {
    const active = !!document.fullscreenElement || expanded.open;
    full.title = active ? word('전체 화면 종료', 'Exit full screen') : word('전체 화면', 'Full screen');
    full.setAttribute('aria-label', full.title);
    full.querySelector('path').setAttribute('d', paths[active ? 'shrink' : 'full']);
  }
  return {
    mode(saved) {
      mode.value = saved ? 'saved' : 'free';
    },
    clear(version) {
      mode.hidden = true;
      mode.onchange = null;
      fallback.hidden = false;
      revision.hidden = !version;
      revision.textContent = version ? 'v' + version : '';
      bar.querySelector('.location-camera')?.remove();
      tools.querySelector('.location-reset')?.remove();
      toggle.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    },
    bind(stage, controls, camera, reset, explore) {
      mode.hidden = false;
      fallback.hidden = true;
      mode.onchange = () => mode.value === 'saved' ? reset() : explore();
      controls.id = 'location-settings';
      controls.hidden = true;
      toggle.hidden = false;
      if (camera) {
        camera.className = 'location-camera';
        camera.setAttribute('aria-label', word('등록 카메라', 'Registered camera'));
        tools.before(camera);
      }
      const button = action(tools, 'reset', word('저장 구도로 복귀', 'Reset to saved view'), reset);
      button.classList.add('location-reset');
      tools.prepend(button);
      const touch = element('button', stage, 'location-touch');
      touch.type = 'button';
      touch.onclick = () => {
        stage.classList.toggle('interactive');
        update();
      };
      function update() {
        const active = stage.classList.contains('interactive');
        touch.textContent = active ? word('조작 종료', 'Stop exploring') : word('3D 조작', 'Explore in 3D');
        touch.setAttribute('aria-pressed', String(active));
      }
      update();
    }
  };
}
