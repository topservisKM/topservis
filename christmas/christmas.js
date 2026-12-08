/* ==========================================================================
   TOP SERVICE — Christmas Update  |  christmas.js
   Автономный модуль. Не использует библиотек, не меняет код сайта.
   Всё завёрнуто в IIFE: глобальные переменные сайта не затрагиваются.
   Единственное, что видно снаружи: window.ChristmasModule (удобно для отладки).
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================
     НАСТРОЙКИ — всё управление модулем находится здесь
     ====================================================================== */
  var CONFIG = {

    /* Главный выключатель всего модуля */
    enabled: true,

    /* Автоотключение: после этой даты модуль сам перестанет работать
       (формат 'ГГГГ-ММ-ДД'). null — без ограничения. */
    activeUntil: null,            // например: '2027-01-20'

    /* ❄️ Снег */
    snow: {
      enabled: true,              // true / false — снег вкл/выкл
      density: 1,                 // плотность: 0.3 — редкий, 1 — обычный, 2 — густой
      baseCount: 45,              // сколько снежинок при density = 1 на ПК
      maxCount: 120,              // жёсткий потолок количества снежинок
      minSize: 10,                // размер снежинок, px (от)
      maxSize: 26                 // размер снежинок, px (до)
    },

    /* 🎅 Дед Мороз */
    santa: {
      enabled: true,              // true / false — Дед Мороз вкл/выкл
      firstDelay: 6,              // через сколько секунд первый пролёт
      minInterval: 25,            // пауза между пролётами, сек (от)
      maxInterval: 70,            // пауза между пролётами, сек (до)
      duration: 16,               // длительность одного пролёта, сек
      widthVw: 22,                // ширина в % от ширины экрана
      minWidth: 150,              // ограничения ширины, px
      maxWidth: 340
    },

    /* ✨ Гирлянда */
    garland: {
      enabled: true,              // true / false — гирлянда вкл/выкл
      spacing: 120,               // ширина одной «дуги» провода, px
      sag: 8,                     // провисание провода, px
      lightsPerArc: 4             // лампочек на одну дугу
    },

    /* 🎁 Пасхалки (Konami-код, слова «санта» / «ялинка») и новогодняя надпись */
    easterEggs: {
      enabled: true
    },

    /* Уважать системную настройку «уменьшить анимацию» */
    respectReducedMotion: true
  };

  /* ====================================================================== */

  if (!CONFIG.enabled) return;
  if (CONFIG.activeUntil && new Date() > new Date(CONFIG.activeUntil + 'T23:59:59')) return;
  if (window.ChristmasModule) return;           // защита от двойного подключения

  var doc = document;
  var win = window;

  /* Папка модуля — определяем по адресу самого скрипта */
  var baseUrl = '/christmas/';
  try {
    var cs = doc.currentScript;
    if (cs && cs.src) baseUrl = cs.src.replace(/[^\/]*(\?.*)?(#.*)?$/, '');
  } catch (e) { /* оставляем значение по умолчанию */ }

  var reduceMotion = !!(CONFIG.respectReducedMotion && win.matchMedia &&
    win.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var root, snowBox, garlandBox;
  var santaTimer = null, resizeTimer = null, toastTimer = null, partyTimer = null, stormTimer = null;
  var lastFlakeCount = -1;
  var destroyed = false;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function el(tag, cls) { var n = doc.createElement(tag); if (cls) n.className = cls; return n; }

  /* ---------- Оценка устройства: мобильный / слабый ---------- */
  function deviceFactor() {
    var f = 1;
    if (win.innerWidth < 768) f *= 0.5;                                   // телефоны
    var cores = navigator.hardwareConcurrency || 4;
    var mem = navigator.deviceMemory || 4;
    if (cores <= 2 || mem <= 2) f *= 0.5;                                 // слабые устройства
    return f;
  }

  /* ---------- Корневой слой ---------- */
  function buildRoot() {
    root = el('div', 'christmas-root');
    root.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(root);
  }

  /* ---------- Снег ---------- */
  function flakeCount(extra) {
    var c = CONFIG.snow.baseCount * CONFIG.snow.density * deviceFactor() * (extra || 1);
    return clamp(Math.round(c), 0, CONFIG.snow.maxCount);
  }

  function addFlake(box, spawnNow) {
    var s = CONFIG.snow;
    var size = rand(s.minSize, s.maxSize);
    var k = (size - s.minSize) / Math.max(1, s.maxSize - s.minSize);      // 0..1, крупнее — ближе
    var fall = clamp(22 - size * 0.5 + rand(-3, 3), 7, 26);
    var f = el('span', 'christmas-flake');
    var st = f.style;
    st.setProperty('--christmas-x', rand(-2, 100).toFixed(1) + '%');
    st.setProperty('--christmas-size', size.toFixed(1) + 'px');
    st.setProperty('--christmas-opacity', clamp(0.3 + k * 0.5 + rand(0, 0.15), 0.25, 0.95).toFixed(2));
    st.setProperty('--christmas-fall', fall.toFixed(1) + 's');
    st.setProperty('--christmas-delay', (spawnNow ? rand(0, 2) : -rand(0, fall)).toFixed(1) + 's');
    st.setProperty('--christmas-sway', rand(10, 36).toFixed(0) + 'px');
    st.setProperty('--christmas-sway-dur', rand(2.5, 5.5).toFixed(1) + 's');
    st.setProperty('--christmas-sway-delay', (-rand(0, 4)).toFixed(1) + 's');
    var inner = el('span', 'christmas-flake-sway');
    f.appendChild(inner);
    box.appendChild(f);
  }

  function buildSnow() {
    if (!CONFIG.snow.enabled || reduceMotion) return;
    snowBox = el('div', 'christmas-snow');
    root.appendChild(snowBox);

    /* Проверяем, что картинка снежинки существует; иначе — символ ❄ */
    var img = new Image();
    img.onerror = function () { if (root) root.classList.add('christmas-root--noflake'); };
    img.src = baseUrl + 'images/photocrismas1.png';

    fillSnow();
  }

  function fillSnow() {
    if (!snowBox) return;
    var n = flakeCount();
    if (n === lastFlakeCount) return;
    lastFlakeCount = n;
    snowBox.textContent = '';
    for (var i = 0; i < n; i++) addFlake(snowBox, false);
  }

  /* ---------- Гирлянда ---------- */
  function buildGarland() {
    if (!CONFIG.garland.enabled) return;
    if (garlandBox && garlandBox.parentNode) garlandBox.parentNode.removeChild(garlandBox);

    var g = CONFIG.garland;
    var W = win.innerWidth;
    var seg = g.spacing;
    var arcs = Math.ceil(W / seg) + 1;
    var sag = g.sag;
    var ctrl = sag * 2;                         // макс. прогиб квадр. кривой = ctrl / 2
    var NS = 'http://www.w3.org/2000/svg';

    garlandBox = el('div', 'christmas-garland');
    garlandBox.style.setProperty('--christmas-garland-h', (sag + 22) + 'px');

    var svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'christmas-garland-wire');
    svg.setAttribute('width', W);
    svg.setAttribute('height', sag + 22);
    var d = 'M0,0';
    for (var a = 0; a < arcs; a++) d += ' Q' + (a * seg + seg / 2) + ',' + ctrl + ' ' + ((a + 1) * seg) + ',0';
    var path = doc.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    garlandBox.appendChild(svg);

    var n = 0;
    for (var i = 0; i < arcs; i++) {
      for (var j = 0; j < g.lightsPerArc; j++) {
        var t = (j + 0.5) / g.lightsPerArc;
        var x = i * seg + seg * t;
        if (x > W + 6) continue;
        var y = 2 * (1 - t) * t * ctrl;         // точка на проводе
        var L = el('span', 'christmas-light christmas-light--c' + (n % 4));
        L.style.left = x.toFixed(1) + 'px';
        L.style.top = (y + 1).toFixed(1) + 'px';
        L.style.setProperty('--christmas-tw-dur', rand(1.8, 3.2).toFixed(2) + 's');
        L.style.setProperty('--christmas-tw-delay', (-rand(0, 3)).toFixed(2) + 's');
        garlandBox.appendChild(L);
        n++;
      }
    }
    root.appendChild(garlandBox);
  }

  /* ---------- Дед Мороз ---------- */
  function flySanta() {
    if (destroyed || !CONFIG.santa.enabled || reduceMotion || doc.hidden) return;
    if (root.querySelector('.christmas-santa')) return;                    // уже летит

    var s = CONFIG.santa;
    var w = clamp(win.innerWidth * s.widthVw / 100, s.minWidth, s.maxWidth);
    var top = Math.max(72, rand(0.1, 0.32) * win.innerHeight);             // не заходим на шапку

    var box = el('div', 'christmas-santa');
    box.style.setProperty('--christmas-santa-w', w.toFixed(0) + 'px');
    box.style.setProperty('--christmas-santa-top', top.toFixed(0) + 'px');
    box.style.setProperty('--christmas-santa-from', (win.innerWidth + 20) + 'px');    // справа
    box.style.setProperty('--christmas-santa-to', (-w - 20) + 'px');                  // налево
    box.style.setProperty('--christmas-santa-dur', s.duration + 's');

    var img = el('img', 'christmas-santa-img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.src = baseUrl + 'images/photocrismas2.png';
    img.onerror = function () { if (box.parentNode) box.parentNode.removeChild(box); };
    box.appendChild(img);

    box.addEventListener('animationend', function (e) {
      if (e.target !== box) return;                                        // игнорируем покачивание
      if (box.parentNode) box.parentNode.removeChild(box);
    });
    root.appendChild(box);
  }

  function scheduleSanta(first) {
    if (destroyed || !CONFIG.santa.enabled || reduceMotion) return;
    var s = CONFIG.santa;
    var sec = first ? s.firstDelay : rand(s.minInterval, s.maxInterval);
    santaTimer = setTimeout(function () {
      flySanta();
      scheduleSanta(false);
    }, sec * 1000);
  }

  /* ---------- Надпись ---------- */
  function toast(text) {
    if (!root) return;
    var old = root.querySelector('.christmas-toast');
    if (old) old.parentNode.removeChild(old);
    var t = el('div', 'christmas-toast');
    t.textContent = text;
    root.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  }

  /* ---------- Пасхалки ---------- */
  function storm() {                                   // метель на 10 секунд
    if (!snowBox || reduceMotion) return;
    var extra = [];
    var n = Math.min(CONFIG.snow.maxCount, Math.round(70 * deviceFactor()));
    for (var i = 0; i < n; i++) {
      addFlake(snowBox, true);
      extra.push(snowBox.lastChild);
    }
    clearTimeout(stormTimer);
    stormTimer = setTimeout(function () {
      extra.forEach(function (f) { if (f.parentNode) f.parentNode.removeChild(f); });
    }, 10000);
  }

  function party() {                                   // гирлянда мигает быстро 8 секунд
    if (!root) return;
    root.classList.add('christmas-root--party');
    clearTimeout(partyTimer);
    partyTimer = setTimeout(function () { root.classList.remove('christmas-root--party'); }, 8000);
  }

  var KONAMI = ['arrowup','arrowup','arrowdown','arrowdown','arrowleft','arrowright','arrowleft','arrowright','b','a'];
  var konamiPos = 0;
  var typed = '';

  function isTyping(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
  }

  function onKey(e) {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = (e.key || '').toLowerCase();

    /* Konami-код → метель + Дед Мороз */
    if (k === KONAMI[konamiPos]) {
      konamiPos++;
      if (konamiPos === KONAMI.length) {
        konamiPos = 0;
        toast('🎄 З Новим роком! 🎄');
        storm();
        flySanta();
      }
    } else {
      konamiPos = (k === KONAMI[0]) ? 1 : 0;
    }

    /* Слова: «санта»/«santa» — вызвать Деда Мороза; «ялинка»/«yalinka» — гирлянда-вечеринка */
    if (k.length === 1) {
      typed = (typed + k).slice(-10);
      if (/(санта|santa)$/.test(typed)) { typed = ''; toast('🎅 Хо-хо-хо!'); flySanta(); }
      else if (/(ялинка|yalinka)$/.test(typed)) { typed = ''; toast('✨ Ялинка засяяла!'); party(); }
    }
  }

  function buildEasterEggs() {
    if (!CONFIG.easterEggs.enabled) return;
    doc.addEventListener('keydown', onKey, { passive: true });

    /* Новогодняя надпись — только 31 декабря и 1 января, один раз за сессию */
    var now = new Date(), m = now.getMonth(), d = now.getDate();
    if ((m === 11 && d === 31) || (m === 0 && d === 1)) {
      var shown = false;
      try { shown = sessionStorage.getItem('christmas-greeted') === '1'; } catch (e) {}
      if (!shown) {
        setTimeout(function () { toast('🎆 З Новим роком! 🎆'); }, 1200);
        try { sessionStorage.setItem('christmas-greeted', '1'); } catch (e) {}
      }
    }
  }

  /* ---------- Служебное ---------- */
  function onVisibility() {
    if (root) root.classList.toggle('christmas-root--paused', doc.hidden);
  }

  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      fillSnow();
      buildGarland();
    }, 400);
  }

  function destroy() {
    destroyed = true;
    clearTimeout(santaTimer); clearTimeout(resizeTimer); clearTimeout(toastTimer);
    clearTimeout(partyTimer); clearTimeout(stormTimer);
    doc.removeEventListener('keydown', onKey);
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('resize', onResize);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = snowBox = garlandBox = null;
    try { delete win.ChristmasModule; } catch (e) { win.ChristmasModule = undefined; }
  }

  function init() {
    if (destroyed || root) return;
    buildRoot();
    buildSnow();
    buildGarland();
    scheduleSanta(true);
    buildEasterEggs();
    doc.addEventListener('visibilitychange', onVisibility);
    win.addEventListener('resize', onResize, { passive: true });
  }

  win.ChristmasModule = {
    config: CONFIG,
    santa: flySanta,        // ChristmasModule.santa() — пролёт прямо сейчас
    storm: storm,           // ChristmasModule.storm() — метель
    destroy: destroy        // ChristmasModule.destroy() — полностью убрать модуль со страницы
  };

  if (doc.body) init();
  else doc.addEventListener('DOMContentLoaded', init);
})();
