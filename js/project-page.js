// ============================================================
//  project.html?id=<slug>  - one project: big silent demo, story, specs, prev / next.
//  Demo: p.video (if the file loads) else the built-in canvas animation (js/project-demos.js).
// ============================================================
(function () {
  var main = document.getElementById('pp'), back = document.getElementById('back');
  if (!main || !window.PROJECTS) return;
  var P = window.PROFILE || {}, demo = null, video = null;

  function setMeta(name, val, attr) {
    var m = document.querySelector('meta[' + (attr || 'name') + '="' + name + '"]');
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr || 'name', name); document.head.appendChild(m); }
    m.setAttribute('content', val);
  }
  function seo(title, desc) {
    document.title = title;
    setMeta('description', desc); setMeta('og:title', title, 'property'); setMeta('og:description', desc, 'property');
  }

  // back: same-site referrer -> real history back (home or projects), otherwise the projects list
  back.addEventListener('click', function (e) {
    var ref = document.referrer, same = false;
    try { same = ref && new URL(ref).origin === location.origin && !/project\.html/.test(new URL(ref).pathname); } catch (x) {}
    if (same && history.length > 1) { e.preventDefault(); history.back(); }
  });

  function teardown() {
    if (demo) { demo.destroy(); demo = null; }
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); video = null; }
  }
  function playBtn(box, onToggle, playing) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'demo-play';
    function paint(on) { b.innerHTML = on ? '&#10074;&#10074;' : '&#9654;'; b.setAttribute('aria-label', on ? 'Pause demo' : 'Play demo'); }
    paint(playing);
    b.addEventListener('click', function () { paint(onToggle()); });
    box.appendChild(b);
  }
  function mountCanvas(box, p) {
    box.innerHTML = '';
    var c = document.createElement('canvas');
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Silent animated demo of ' + p.title);
    box.appendChild(c);
    if (!window.ProjectDemos) return;
    demo = ProjectDemos.create(p.icon, c);
    playBtn(box, function () { demo.toggle(); return demo.isPlaying(); }, demo.isPlaying());
  }
  function mountVideo(box, p) {
    video = document.createElement('video');
    video.muted = true; video.defaultMuted = true; video.loop = true; video.autoplay = true; video.playsInline = true; video.controls = false;
    video.setAttribute('aria-label', 'Silent demo video of ' + p.title); video.disablePictureInPicture = true;
    var done = false;
    video.addEventListener('error', function () { if (done) return; done = true; video = null; mountCanvas(box, p); });
    video.addEventListener('loadeddata', function () {
      if (done) return; done = true;
      box.innerHTML = ''; box.appendChild(video);
      var pr = video.play(); if (pr && pr.catch) pr.catch(function () {});
      playBtn(box, function () { if (video.paused) video.play(); else video.pause(); return !video.paused; }, !video.paused);
    });
    video.src = p.video;
  }

  function render(i) {
    teardown();
    var p = PROJECTS[i], n = PROJECTS.length;
    var prev = PROJECTS[(i + n - 1) % n], next = PROJECTS[(i + 1) % n];
    seo(p.title + ' | ' + (P.name || 'Projects'), p.desc);
    var gh = (p.links && p.links.github) || P.github, L = p.links || {};
    main.innerHTML =
      '<div class="pp-hero"><div class="demo" id="ppDemo"></div></div>' +
      '<div class="pp-head"><span class="badge ' + p.status + '">' + STATUS[p.status] + ' &middot; ' + p.progress + '%</span><span class="updated">' + esc(updatedText(p)) + '</span><h1>' + esc(p.title) + '</h1></div>' +
      '<div class="pp-cols"><div class="panel story">' +
        '<p><b>Problem</b>' + esc(p.problem || p.desc) + '</p><p><b>What I built</b>' + esc(p.built || '') + '</p><p><b>How it works</b>' + esc(p.how || '') + '</p></div>' +
      '<aside class="panel pp-aside"><div class="block"><h2>Key specs</h2><dl class="specs">' +
        (p.specs || []).map(function (s) { return '<div><dt>' + esc(s[0]) + '</dt><dd>' + esc(s[1]) + '</dd></div>'; }).join('') + '</dl></div>' +
      '<div class="block"><h2>Tech</h2><div class="chips">' + p.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div></div>' +
      '<div class="block"><h2>Links</h2><div class="pp-links">' +
        (gh ? '<a class="btn small" href="' + esc(gh) + '" target="_blank" rel="noopener">GitHub</a>' : '') +
        (L.writeup ? '<a class="btn small" href="' + esc(L.writeup) + '" target="_blank" rel="noopener">Write-up</a>' : '<span class="btn small disabled" aria-disabled="true">Write-up: coming soon</span>') +
      '</div></div></aside></div>' +
      '<nav class="pp-nav" aria-label="Other projects"><a class="prev" href="' + projectHref(prev) + '" data-i="' + ((i + n - 1) % n) + '"><small>&larr; Previous</small><span>' + esc(prev.title) + '</span></a>' +
      '<a class="next" href="' + projectHref(next) + '" data-i="' + ((i + 1) % n) + '"><small>Next project &rarr;</small><span>' + esc(next.title) + '</span></a></nav>';
    var box = document.getElementById('ppDemo');
    if (window.REDUCE_MOTION && !p.video) { mountCanvas(box, p); }       // static frame + play button
    else if (p.video) mountVideo(box, p); else mountCanvas(box, p);
  }

  function notFound() {
    teardown();
    seo('Project not found | ' + (P.name || ''), 'This project does not exist.');
    main.innerHTML = '<div class="panel notfound"><div class="label">error 404 // no such project</div><h1>Project not found</h1><p class="dim">There is no project with that address. It may have been renamed or removed.</p><p><a class="btn primary" href="projects.html">&larr; Back to all projects</a></p></div>';
  }

  // prev / next: swap in place (replaceState) so "Back" still returns to where the visitor came from
  main.addEventListener('click', function (e) {
    var a = e.target.closest('.pp-nav a');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    history.replaceState(null, '', a.getAttribute('href'));
    render(+a.getAttribute('data-i'));
    window.scrollTo(0, 0);
    a.blur();
  });

  var id = new URLSearchParams(location.search).get('id'), idx = id ? findProject(id) : -1;
  if (idx < 0) notFound(); else render(idx);
})();
