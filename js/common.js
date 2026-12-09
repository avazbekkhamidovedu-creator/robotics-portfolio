// Shared bits: theme (colors + picker), gear shapes, servo readout, reduced-motion handling, footer year.
(function () {
  // ---------- theme: CSS variables are the source of truth; canvases read them via Theme.colors() ----------
  var THEMES = [
    { id: 'ember', name: 'Ember', a: '#ff7a1a', b: '#aebccd' },
    { id: 'blueprint', name: 'Blueprint', a: '#35e0ff', b: '#ffc400' },
    { id: 'circuit', name: 'Circuit', a: '#3ddc84', b: '#e0905a' },
    { id: 'neon', name: 'Neon', a: '#ff4fd8', b: '#3de8ff' }
  ];
  var root = document.documentElement, cache = null, shadeCache = {};
  function currentId() { var t = root.getAttribute('data-theme'); return THEMES.some(function (x) { return x.id === t; }) ? t : 'ember'; }
  try { var saved = localStorage.getItem('theme'); if (saved && THEMES.some(function (x) { return x.id === saved; })) root.setAttribute('data-theme', saved); } catch (e) {}
  function hexToHsl(h) {
    var n = parseInt(h.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, hh = 0, ss = 0;
    if (d) {
      ss = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60;
    }
    return [hh, ss, l];
  }
  function readColors() {
    var cs = getComputedStyle(root);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    var c = { accent: v('--accent'), accent2: v('--accent-2'), accentRgb: v('--accent-rgb'), accent2Rgb: v('--accent2-rgb'), green: v('--green'), pink: v('--pink'),
      steel: v('--steel'), text: v('--text'), dim: v('--dim'), bg: v('--bg'), surface: v('--surface'), panel: v('--panel'), line: v('--line'), onAccent: v('--on-accent'), hazard: v('--hazard-a'),
      tintH: parseFloat(v('--tint-h')) || 218, tintS: parseFloat(v('--tint-s')) || 1 };
    shadeCache = {};
    // move one of the original blue-tinted dark colors into the theme's hue / saturation
    c.shade = function (hex) {
      if (shadeCache[hex]) return shadeCache[hex];
      var hsl = hexToHsl(hex);
      return (shadeCache[hex] = 'hsl(' + ((hsl[0] - 218 + c.tintH + 360) % 360).toFixed(1) + ',' + (Math.min(1, hsl[1] * c.tintS) * 100).toFixed(1) + '%,' + (hsl[2] * 100).toFixed(1) + '%)');
    };
    // rgba from a theme color: Theme.rgba('accent', .3)
    c.rgba = function (k, a) { return 'rgba(' + (k === 'accent2' ? c.accent2Rgb : c.accentRgb) + ',' + a + ')'; };
    return c;
  }
  window.Theme = {
    themes: THEMES,
    get: currentId,
    colors: function () { return cache || (cache = readColors()); },
    set: function (id) {
      if (!THEMES.some(function (x) { return x.id === id; })) return;
      root.setAttribute('data-theme', id);
      try { localStorage.setItem('theme', id); } catch (e) {}
      cache = null;
      window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: id } }));
    }
  };
  window.addEventListener('storage', function (e) { if (e.key === 'theme' && e.newValue) { root.setAttribute('data-theme', e.newValue); cache = null; window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: e.newValue } })); } });

  // ---------- theme picker in the nav ----------
  (function picker() {
    var navWrap = document.querySelector('.nav .wrap'); if (!navWrap) return;
    var box = document.createElement('div'); box.className = 'theme-pick';
    box.innerHTML = '<button type="button" class="theme-btn" aria-haspopup="true" aria-expanded="false" aria-controls="themePop" aria-label="Color theme"><i></i></button>' +
      '<div class="theme-pop" id="themePop" role="radiogroup" aria-label="Color theme" hidden>' +
      THEMES.map(function (t) { return '<button type="button" class="theme-opt" role="radio" data-id="' + t.id + '" aria-checked="false"><span class="sw" style="background:conic-gradient(' + t.a + ' 0 50%,' + t.b + ' 0)"></span>' + t.name + '<span class="ck" aria-hidden="true">&#10003;</span></button>'; }).join('') + '</div>';
    navWrap.appendChild(box);
    var btn = box.querySelector('.theme-btn'), pop = box.querySelector('.theme-pop'), opts = Array.prototype.slice.call(pop.querySelectorAll('.theme-opt'));
    function paint() { var c = currentId(); opts.forEach(function (o) { var on = o.getAttribute('data-id') === c; o.setAttribute('aria-checked', on); o.tabIndex = on ? 0 : -1; }); }
    function open() { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); paint(); var cur = opts.filter(function (o) { return o.tabIndex === 0; })[0] || opts[0]; cur.focus(); }
    function close(back) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); }
    btn.addEventListener('click', function () { if (pop.hidden) open(); else close(); });
    opts.forEach(function (o, i) {
      o.addEventListener('click', function () { Theme.set(o.getAttribute('data-id')); paint(); close(true); });
      o.addEventListener('keydown', function (e) {
        var k = e.key, n = -1;
        if (k === 'ArrowDown' || k === 'ArrowRight') n = (i + 1) % opts.length;
        else if (k === 'ArrowUp' || k === 'ArrowLeft') n = (i + opts.length - 1) % opts.length;
        else if (k === 'Home') n = 0; else if (k === 'End') n = opts.length - 1;
        else if (k === 'Tab') { close(false); return; }
        if (n >= 0) { e.preventDefault(); Theme.set(opts[n].getAttribute('data-id')); paint(); opts[n].focus(); }
      });
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); close(true); } });
    document.addEventListener('click', function (e) { if (!pop.hidden && !box.contains(e.target)) close(false); });
    paint();
  })();
})();

(function () {
  var reduce = window.REDUCE_MOTION = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---- profile-driven bits: nav name, footer, title, meta + Open Graph ----
  var P = window.PROFILE || {};
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  var first = (P.name || 'Robotics').split(' ')[0].toUpperCase();
  document.querySelectorAll('.logo').forEach(function (l) { l.innerHTML = esc(first) + '<b>//</b>ROBOTICS'; l.setAttribute('aria-label', (P.name || '') + ' - home'); });
  var pageName = document.body.getAttribute('data-page');
  document.title = pageName ? pageName + ' | ' + P.name : P.name + ' | ' + P.role;
  function meta(attr, key, val) {
    var m = document.querySelector('meta[' + attr + '="' + key + '"]');
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr, key); document.head.appendChild(m); }
    m.setAttribute('content', val);
  }
  meta('name', 'description', P.bio || '');
  meta('property', 'og:title', document.title);
  meta('property', 'og:description', P.bio || '');
  meta('property', 'og:type', 'website');
  meta('property', 'og:image', P.photo || '');
  meta('name', 'twitter:card', 'summary');
  var foot = document.querySelector('.footer .wrap');
  if (foot) {
    foot.innerHTML = '<span><i class="led"></i> &copy; <span id="year"></span> ' + esc(P.name) + '</span>' +
      '<a href="mailto:' + esc(P.email) + '">' + esc(P.email) + '</a>' +
      (P.github ? '<a href="' + esc(P.github) + '" target="_blank" rel="noopener">GitHub</a>' : '') +
      (P.linkedin ? '<a href="' + esc(P.linkedin) + '" target="_blank" rel="noopener">LinkedIn</a>' : '');
  }

  // Build gear outlines: <path data-gear="teeth,outerRadius,innerRadius">
  document.querySelectorAll('path[data-gear]').forEach(function (p) {
    var a = p.getAttribute('data-gear').split(',').map(Number);
    var n = a[0], ro = a[1], ri = a[2], step = Math.PI * 2 / n, d = '';
    for (var i = 0; i < n; i++) {
      var s = i * step;
      var pts = [[ri, s], [ro, s + step * 0.15], [ro, s + step * 0.45], [ri, s + step * 0.6]];
      pts.forEach(function (q, k) {
        d += (i === 0 && k === 0 ? 'M' : 'L') + (Math.cos(q[1]) * q[0]).toFixed(2) + ' ' + (Math.sin(q[1]) * q[0]).toFixed(2) + ' ';
      });
    }
    var h = ri * 0.35;
    d += 'Z M' + h + ' 0 A' + h + ' ' + h + ' 0 1 0 ' + (-h) + ' 0 A' + h + ' ' + h + ' 0 1 0 ' + h + ' 0 Z';
    p.setAttribute('d', d);
  });

  // Reduced motion: stop SMIL animations too (CSS ones are handled in the stylesheet)
  if (reduce) document.querySelectorAll('svg').forEach(function (s) { if (s.pauseAnimations) s.pauseAnimations(); });

  // Servo readout sweeps between ~10 and ~170 degrees
  var out = document.getElementById('servo1');
  var horn = document.getElementById('servoHorn');
  function setServo(deg) {
    if (out) out.textContent = deg;
    if (horn) horn.setAttribute('transform', 'rotate(' + (deg - 90) + ' 75 30)');
  }
  if (out || horn) {
    if (reduce) setServo(42);
    else {
      var t0 = performance.now(), last = 0;
      (function tick(now) {
        if (now - last > 80) { last = now; setServo(Math.round(90 + 80 * Math.sin((now - t0) / 1400))); }
        requestAnimationFrame(tick);
      })(t0);
    }
  }

  var y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
})();
