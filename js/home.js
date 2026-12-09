// Home page: short boot sequence (once per session) + every section rendered from PROFILE (js/profile.js).
(function () {
  var P = window.PROFILE, reduce = window.REDUCE_MOTION;
  function $(id) { return document.getElementById(id); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

  // ---------- boot sequence: under 1.5 s, once per session, click / key to skip ----------
  (function boot() {
    try { if (sessionStorage.getItem('booted') || reduce) { sessionStorage.setItem('booted', '1'); return; } } catch (e) { return; }
    var lines = [
      (P.name || 'ROBOTICS').split(' ')[0].toUpperCase() + '//ROBOTICS BIOS v1.0',
      'servos ........... OK',
      'kinematics ....... OK',
      'vision ........... OK',
      '> welcome, engineer.'
    ];
    var el = document.createElement('div');
    el.className = 'boot'; el.setAttribute('role', 'status');
    el.innerHTML = '<span class="txt"></span><span class="cur"></span><span class="skip">[ click or press any key to skip ]</span>';
    document.body.appendChild(el);
    var txt = el.querySelector('.txt'), done = false, li = 0, ci = 0;
    function finish() {
      if (done) return; done = true;
      try { sessionStorage.setItem('booted', '1'); } catch (e) {}
      document.removeEventListener('keydown', finish);
      el.classList.add('out'); setTimeout(function () { el.remove(); }, 160);
    }
    el.addEventListener('click', finish);
    document.addEventListener('keydown', finish);
    setTimeout(finish, 1400);                                     // hard cap
    (function type() {
      if (done) return;
      if (li >= lines.length) { setTimeout(finish, 150); return; }
      var line = lines[li];
      if (ci < line.length) { txt.textContent += line[ci++]; setTimeout(type, 7); }
      else { txt.textContent += '\n'; li++; ci = 0; setTimeout(type, 60); }
    })();
  })();

  // ---------- hero ----------
  $('heroName').textContent = P.name;
  $('heroRole').textContent = P.role;
  $('heroBio').textContent = P.bio;
  if (P.location) $('heroLoc').textContent = P.location + ' // workshop terminal';

  // typed rotating words
  (function typed() {
    var el = $('typed'), words = P.typed || [], wi = 0, ci = 0, del = false;
    if (!words.length) return;
    if (reduce) { el.textContent = words[0]; return; }
    (function tick() {
      var w = words[wi];
      if (!del) { ci++; el.textContent = w.slice(0, ci); if (ci >= w.length) { del = true; return setTimeout(tick, 1500); } return setTimeout(tick, 70); }
      ci--; el.textContent = w.slice(0, ci);
      if (ci <= 0) { del = false; wi = (wi + 1) % words.length; return setTimeout(tick, 300); }
      setTimeout(tick, 32);
    })();
  })();

  // ---------- reveal on scroll helper ----------
  function show(el) {
    if (el.classList.contains('in')) return;
    el.classList.add('in');
    if (io) io.unobserve(el);
    if (el._onin) el._onin();
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) show(e.target); });
  }, { threshold: 0, rootMargin: '0px 0px -8% 0px' }) : null;
  function reveal(el, cb) { el.classList.add('reveal'); el._onin = typeof cb === 'function' ? cb : null; if (io) io.observe(el); else show(el); }
  // safety net: anything already scrolled to or past is shown even if the observer missed it (fast scrolling)
  var tick = false;
  function sweep() {
    tick = false;
    document.querySelectorAll('.reveal:not(.in)').forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight * 0.92) show(el); });
  }
  window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(sweep); } }, { passive: true });

  // ---------- stats with counters ----------
  var stats = $('stats');
  stats.innerHTML = (P.stats || []).map(function (s) {
    return '<div class="stat panel"><div class="num"><span data-to="' + s.value + '">0</span>' + esc(s.suffix || '') + '</div><div class="label">' + esc(s.label) + '</div></div>';
  }).join('');
  stats.querySelectorAll('.stat').forEach(function (st) {
    var n = st.querySelector('[data-to]'), to = +n.getAttribute('data-to');
    reveal(st, function () {
      if (reduce) { n.textContent = to; return; }
      var t0 = performance.now(), dur = 1300;
      (function step(now) {
        var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        n.textContent = Math.round(to * e);
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    });
  });
  if (reduce) stats.querySelectorAll('[data-to]').forEach(function (n) { n.textContent = n.getAttribute('data-to'); });

  // ---------- about ----------
  var AVATAR = '<svg viewBox="0 0 240 280" class="avatar" role="img" aria-label="Robot avatar placeholder">' +
    '<rect x="60" y="214" width="120" height="70" rx="14" fill="#12264a" stroke="#35e0ff" stroke-width="3"/>' +
    '<rect x="105" y="190" width="30" height="30" fill="#1a2d55" stroke="#35e0ff" stroke-width="3"/>' +
    '<rect x="50" y="70" width="140" height="128" rx="22" fill="#17315f" stroke="#35e0ff" stroke-width="3"/>' +
    '<rect x="68" y="102" width="104" height="44" rx="12" fill="#050b18" stroke="#ffc400" stroke-width="3"/>' +
    '<circle cx="96" cy="124" r="9" fill="#35e0ff"><animate attributeName="opacity" values="1;1;.15;1" keyTimes="0;.9;.95;1" dur="4s" repeatCount="indefinite"/></circle>' +
    '<circle cx="144" cy="124" r="9" fill="#35e0ff"><animate attributeName="opacity" values="1;1;.15;1" keyTimes="0;.9;.95;1" dur="4s" repeatCount="indefinite"/></circle>' +
    '<rect x="94" y="164" width="52" height="8" rx="4" fill="#ffc400" opacity=".85"/>' +
    '<path d="M120 70 V38" stroke="#35e0ff" stroke-width="4"/><circle cx="120" cy="32" r="8" fill="#ffc400"/>' +
    '<circle cx="62" cy="134" r="8" fill="#0a1428" stroke="#8fa7c9" stroke-width="3"/><circle cx="178" cy="134" r="8" fill="#0a1428" stroke="#8fa7c9" stroke-width="3"/>' +
    '<circle cx="72" cy="236" r="3" fill="#8fa7c9"/><circle cx="168" cy="236" r="3" fill="#8fa7c9"/></svg>';
  var frame = $('photoFrame');
  frame.innerHTML = '<div class="hud-inner">' + AVATAR + '<i class="scan" aria-hidden="true"></i></div><figcaption class="label">id // ' + esc((P.name || '').toLowerCase()) + '</figcaption>';
  if (P.photo) {                                                   // real photo, only requested when set in profile.js
    var img = new Image(); img.alt = 'Photo of ' + P.name; img.className = 'photo';
    img.onload = function () { frame.querySelector('.hud-inner').insertBefore(img, frame.querySelector('.avatar')); frame.querySelector('.avatar').remove(); };
    img.src = P.photo;
  }
  $('aboutText').innerHTML = (P.about || []).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
    '<div class="chips">' + (P.location ? '<span class="chip">' + esc(P.location) + '</span>' : '') + '<span class="chip">' + esc(P.role) + '</span></div>';
  reveal(frame); reveal($('aboutText'));

  // ---------- featured projects (same horizontal cards as projects.html, link to project.html) ----------
  var feat = $('featGrid');
  feat.innerHTML = PROJECTS.filter(function (p) { return p.featured; }).map(projectCardHTML).join('');
  mountCardMedia(feat);
  feat.querySelectorAll('.hcard').forEach(function (e) { reveal(e); });

  // ---------- skills ----------
  $('skillsGrid').innerHTML = (P.skills || []).map(function (g) {
    return '<div class="panel skill-group"><h3>' + esc(g.group) + '</h3>' + g.items.map(function (it) {
      return '<div class="meter"><div class="m-row"><span>' + esc(it[0]) + '</span><span class="pct">' + it[1] + '%</span></div>' +
        '<div class="bar" role="img" aria-label="' + esc(it[0]) + ' ' + it[1] + ' percent"><i data-w="' + it[1] + '"></i></div></div>';
    }).join('') + '</div>';
  }).join('');
  document.querySelectorAll('.skill-group').forEach(function (g) {
    reveal(g, function () { g.querySelectorAll('i[data-w]').forEach(function (b) { b.style.width = b.getAttribute('data-w') + '%'; }); });
  });
  if (reduce || !io) document.querySelectorAll('i[data-w]').forEach(function (b) { b.style.width = b.getAttribute('data-w') + '%'; });

  // ---------- timeline ----------
  $('timeline').innerHTML = (P.timeline || []).map(function (t) {
    return '<li class="tl ' + (t.type === 'edu' ? 'edu' : '') + '"><i class="dot" aria-hidden="true"></i><div class="panel"><div class="label">' + esc(t.when) + '</div><h3>' + esc(t.title) + '</h3>' +
      '<div class="dim mono small">' + esc(t.place) + '</div><p>' + esc(t.text) + '</p></div></li>';
  }).join('');
  document.querySelectorAll('.tl').forEach(function (e) { reveal(e); });

  // ---------- contact ----------
  var btns = $('contactBtns');
  btns.innerHTML = '<a class="btn primary" href="mailto:' + esc(P.email) + '">Email me</a>' +
    '<button class="btn" type="button" id="copyBtn">Copy email</button>' +
    (P.github ? '<a class="btn" href="' + esc(P.github) + '" target="_blank" rel="noopener">GitHub</a>' : '') +
    (P.linkedin ? '<a class="btn" href="' + esc(P.linkedin) + '" target="_blank" rel="noopener">LinkedIn</a>' : '') +
    '<a class="btn" id="cvBtn" href="' + esc(P.cvUrl || '#') + '" download hidden>Download CV</a>' +
    '<span class="copied" id="copied" role="status" aria-live="polite"></span>';
  $('contactEmail').textContent = P.email;
  var cv = $('cvBtn');
  if (P.cvUrl) {                                                   // show the CV button only if the file really exists
    fetch(P.cvUrl, { method: 'HEAD' }).then(function (r) { if (r.ok) cv.hidden = false; }).catch(function () {});
  }
  $('copyBtn').addEventListener('click', function () {
    var out = $('copied');
    function ok() { out.textContent = 'Copied'; out.classList.add('on'); setTimeout(function () { out.classList.remove('on'); out.textContent = ''; }, 1800); }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = P.email; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { out.textContent = 'Press Ctrl+C: ' + P.email; }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(P.email).then(ok, fallback); else fallback();
  });
  reveal(document.querySelector('.contact'));
})();
