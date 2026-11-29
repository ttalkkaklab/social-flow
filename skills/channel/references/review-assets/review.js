(function () {
  'use strict';
  var picker = document.querySelector('[data-language]');
  var lang = new URLSearchParams(location.search).get('lang');
  if (lang !== 'en' && lang !== 'ko') {
    try { lang = localStorage.getItem('social-flow.lang'); } catch (_) { /* file privacy */ }
  }
  if (lang !== 'en' && lang !== 'ko') lang = /^ko/.test(navigator.language) ? 'ko' : 'en';
  function translate(value) {
    document.documentElement.lang = value;
    document.querySelectorAll('[data-ko][data-en]').forEach(function (el) { el.textContent = el.dataset[value]; });
    if (picker) picker.value = value;
    document.querySelectorAll('.review-play').forEach(updateVoiceLabel);
    try { localStorage.setItem('social-flow.lang', value); } catch (_) { /* file privacy */ }
  }
  translate(lang);
  if (picker) picker.addEventListener('change', function () { translate(picker.value); });
  var search = document.querySelector('input[data-search]');
  var series = document.querySelector('[data-series-filter]');
  var formatLinks = Array.from(document.querySelectorAll('[data-format-choice]'));
  function filter() {
    var active = formatLinks.find(function (link) { return link.hash === location.hash; }) || formatLinks[0];
    formatLinks.forEach(function (link) {
      if (link === active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    var format = active && active.dataset.formatChoice;
    var q = (search ? search.value : '').trim().toLocaleLowerCase();
    var selected = series ? series.value : '';
    var shown = 0;
    document.querySelectorAll('[data-card]').forEach(function (card) {
      card.hidden = !!(format && format !== 'all' && card.dataset.format !== format) || !card.dataset.search.includes(q) || !!(selected && card.dataset.series !== selected);
      if (card.hidden) card.querySelectorAll('audio').forEach(function (audio) { audio.pause(); });
      if (!card.hidden) shown++;
    });
    var empty = document.querySelector('[data-no-results]');
    if (empty) empty.hidden = shown !== 0;
  }
  if (formatLinks.length) {
    window.addEventListener('hashchange', filter);
    filter();
  }
  if (search) search.addEventListener('input', filter);
  if (series) series.addEventListener('change', filter);
  // Print the specification even if a reader collapsed a group, then restore it.
  var printState;
  window.addEventListener('beforeprint', function () {
    if (printState) return;
    printState = Array.from(document.querySelectorAll('.character-group, .character-voice details')).map(function (el) {
      var state = { el: el, open: el.open };
      el.open = true;
      return state;
    });
  });
  window.addEventListener('afterprint', function () {
    (printState || []).forEach(function (state) { state.el.open = state.open; });
    printState = null;
  });
  function updateVoiceLabel(button) {
    var ko = document.documentElement.lang === 'ko';
    var label = button.disabled
      ? (ko ? '음성 샘플 없음' : 'Voice sample unavailable')
      : button.hasAttribute('data-playing')
        ? (ko ? '음성 일시정지' : 'Pause voice')
        : (ko ? '음성 재생' : 'Play voice');
    button.title = label;
    button.setAttribute('aria-label', button.dataset.voiceName + ' · ' + label);
  }
  document.querySelectorAll('[data-audio-toggle]').forEach(function (button) {
    var audio = document.getElementById(button.dataset.audioToggle);
    function sync() {
      button.toggleAttribute('data-playing', !audio.paused && !audio.ended);
      updateVoiceLabel(button);
    }
    button.addEventListener('click', function () {
      if (!audio.paused) { audio.pause(); return; }
      document.querySelectorAll('.review-voice audio').forEach(function (other) {
        if (other !== audio) other.pause();
      });
      audio.play().catch(function () { sync(); });
    });
    ['play', 'pause', 'ended'].forEach(function (event) { audio.addEventListener(event, sync); });
    // A sheet player also shows progress and elapsed time.
    var player = button.closest('.character-player');
    if (player) {
      var bar = player.querySelector('[data-audio-progress]');
      var time = player.querySelector('[data-audio-time]');
      var clock = function (seconds) {
        var s = Math.max(0, Math.floor(seconds || 0));
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      };
      var progress = function () {
        var length = isFinite(audio.duration) ? audio.duration : 0;
        bar.style.width = (length ? audio.currentTime / length * 100 : 0) + '%';
        time.textContent = audio.paused && !audio.currentTime ? clock(length) : clock(audio.currentTime);
      };
      ['loadedmetadata', 'timeupdate', 'ended'].forEach(function (event) { audio.addEventListener(event, progress); });
      audio.addEventListener('ended', function () { audio.currentTime = 0; progress(); });
    }
    audio.addEventListener('error', function () {
      button.disabled = true;
      button.removeAttribute('data-playing');
      updateVoiceLabel(button);
    });
  });
  // Native dialog supplies focus containment, Escape and focus restoration.
  var dialog = document.createElement('dialog');
  dialog.className = 'review-lightbox';
  var close = document.createElement('button');
  close.type = 'button';
  var picture = document.createElement('img');
  var caption = document.createElement('p');
  caption.id = 'review-image-caption';
  dialog.setAttribute('aria-labelledby', caption.id);
  dialog.append(close, picture, caption);
  document.body.appendChild(dialog);
  close.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
  // The character strip swaps the stage panel; without JS each thumbnail opens its file.
  document.querySelectorAll('.character-thumb').forEach(function (thumb) {
    thumb.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      var hero = thumb.closest('.character-hero');
      var stage = hero.querySelector('.character-stage');
      var link = stage.querySelector('[data-image-preview]');
      var img = link.querySelector('img');
      var pill = stage.querySelector('.character-pill > span');
      stage.dataset.kind = thumb.dataset.kind;
      link.href = thumb.href;
      img.src = thumb.href;
      img.alt = thumb.dataset.alt;
      link.setAttribute('aria-label', thumb.dataset.alt + ' · 원본 보기 / View original');
      pill.dataset.ko = thumb.dataset.labelKo;
      pill.dataset.en = thumb.dataset.labelEn;
      pill.textContent = pill.dataset[document.documentElement.lang === 'ko' ? 'ko' : 'en'];
      hero.querySelectorAll('.character-thumb').forEach(function (other) {
        if (other === thumb) other.setAttribute('aria-current', 'true');
        else other.removeAttribute('aria-current');
      });
    });
  });
  // Extra-image slider: buttons step one slide; the controls show only when the track overflows.
  document.querySelectorAll('[data-gallery]').forEach(function (gallery) {
    var track = gallery.querySelector('[data-gallery-track]');
    var slides = track.children;
    var controls = gallery.querySelector('.character-gallery-controls');
    var index = gallery.querySelector('[data-gallery-index]');
    var prev = gallery.querySelector('[data-gallery-prev]');
    var next = gallery.querySelector('[data-gallery-next]');
    function step() { return slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth; }
    function sync() {
      var max = track.scrollWidth - track.clientWidth;
      controls.hidden = max <= 1;
      var atEnd = track.scrollLeft >= max - 1;
      index.textContent = (atEnd ? slides.length : Math.round(track.scrollLeft / step()) + 1) + ' / ' + slides.length;
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = atEnd;
    }
    prev.addEventListener('click', function () { track.scrollBy({ left: -step() }); });
    next.addEventListener('click', function () { track.scrollBy({ left: step() }); });
    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  });
  document.querySelectorAll('[data-image-preview]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      picture.src = link.href;
      picture.alt = link.querySelector('img').alt;
      caption.textContent = picture.alt;
      close.textContent = document.documentElement.lang === 'ko' ? '닫기' : 'Close';
      dialog.showModal();
    });
  });
})();
