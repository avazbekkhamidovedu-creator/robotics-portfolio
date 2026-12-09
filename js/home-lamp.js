// Home hero: an articulated robot desk lamp (original design) with its light on. It leans toward the cursor,
// aims the cone of light at it, and has a bit of personality (idle curiosity, perk-up, shy, click hop).
(function () {
  var reduce = window.REDUCE_MOTION;
  var cv = document.getElementById('heroLamp');
  if (!cv) return;
  var ctx = cv.getContext('2d');
  var W = 560, H = 460, CX = 280, DESK = 404, PIV = { x: 280, y: 366 }, L1 = 118, L2 = 112, HL = 52;
  var hero = document.getElementById('hero'), stat = document.getElementById('lampMode');
  var cssW = 560, scale = 1, dpr = 1, visible = true;

  function Sp(k, z, x) { return { x: x || 0, v: 0, t: x || 0, k: k, c: 2 * z * Math.sqrt(k) }; }
  function step(s, dt) { var h = dt / 2; for (var i = 0; i < 2; i++) { s.v += (s.k * (s.t - s.x) - s.c * s.v) * h; s.x += s.v * h; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var S = { q1: Sp(70, .55, -.45), q2: Sp(85, .5, 1.1), hd: Sp(150, .5, -.6), lean: Sp(45, .6, 0), sq: Sp(230, .38, 1), pulse: Sp(60, .5, 0) };
  var hopY = 0, hopV = 0, crouch = 0, side = 1, shy = 0, perk = 0, speed = 0;
  var ptr = null, lastMove = -1e9, tgt = { x: 380, y: 200 }, cur = { x: 380, y: 200 }, wander = { x: 380, y: 200, at: 0 };
  var t0 = performance.now(), last = t0, mode = '';

  function resize() {
    var r = cv.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); cssW = r.width;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * H / W * dpr);
    scale = cv.width / W;
  }
  function toLocal(cx, cy) { var r = cv.getBoundingClientRect(); return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H }; }

  window.addEventListener('pointermove', function (e) {
    var now = performance.now(), dtm = Math.max(1, now - (ptr ? ptr.at : now - 16));
    if (ptr) { var v = Math.hypot(e.clientX - ptr.cx, e.clientY - ptr.cy) / dtm; speed = Math.max(speed * .6, v); if (v > 2.2) perk = 1; }
    ptr = { cx: e.clientX, cy: e.clientY, at: now }; lastMove = now;
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) { ptr = { cx: e.clientX, cy: e.clientY, at: performance.now() }; lastMove = ptr.at; }, { passive: true });
  if (hero) hero.addEventListener('pointerdown', function () { if (!reduce) hop(); });
  function hop() { if (crouch > 0 || hopY > 0) return; crouch = .1; }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(cv);
  if ('ResizeObserver' in window) new ResizeObserver(function () { resize(); if (reduce) still(); }).observe(cv); else window.addEventListener('resize', function () { resize(); if (reduce) still(); });
  window.addEventListener('themechange', function () { if (reduce) still(); });

  // ---- kinematics ----
  function fk(a1, a2) {
    var e = { x: PIV.x + L1 * Math.sin(a1), y: PIV.y - L1 * Math.cos(a1) };
    return { e: e, h: { x: e.x + L2 * Math.sin(a1 + a2), y: e.y - L2 * Math.cos(a1 + a2) } };
  }
  function solve(tx, ty) {           // 2-link IK for the head attachment, relative to the pivot (y up is negative)
    var d = Math.hypot(tx, ty), dc = clamp(d, 70, L1 + L2 - 3), k = dc / (d || 1); tx *= k; ty *= k;
    var c = (dc * dc - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    var q2 = side * Math.acos(clamp(c, -1, 1));
    var q1 = Math.atan2(tx, -ty) - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2));
    S.q1.t = clamp(q1, -1.35, 1.35); S.q2.t = clamp(q2, -2.5, 2.5);
  }
  function worldHead(f) {            // head position after the squash / hop transform
    var sy = S.sq.x, sx = 1 + (1 - sy) * .6;
    return { x: CX + (f.h.x - CX) * sx, y: DESK - hopY + (f.h.y - DESK) * sy };
  }

  function tick(dt, now, t) {
    var f = fk(S.q1.x + S.lean.x, S.q2.x), hw = worldHead(f);
    var idle = !ptr || now - lastMove > 3000 || reduce;
    if (!idle) { var p = toLocal(ptr.cx, ptr.cy); tgt.x = p.x; tgt.y = p.y; }
    else {
      if (now - wander.at > 3500 + (wander.at % 3000)) { wander.at = now; wander.x = 70 + Math.random() * 420; wander.y = 90 + Math.random() * 270; }
      tgt.x = wander.x + Math.sin(t * .6) * 18; tgt.y = wander.y + Math.cos(t * .8) * 10;
    }
    var k = 1 - Math.exp(-dt * (idle ? 3 : 11)); cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k;

    var dx = cur.x - PIV.x, dHead = Math.hypot(cur.x - hw.x, cur.y - hw.y);
    if (dx > 70) side = 1; else if (dx < -70) side = -1;
    shy += ((!idle && dHead < 105 ? 1 : 0) - shy) * (1 - Math.exp(-dt * 6));
    perk = Math.max(0, perk - dt * .9); speed *= Math.exp(-dt * 4);

    var bob = idle ? Math.sin(t * 1.7) * 3.5 : Math.sin(t * 1.7) * 1.2;
    var dyDown = cur.y - (PIV.y - 196);
    var tx = clamp(dx * .5, -140, 140) - (cur.x - hw.x) / (dHead || 1) * 34 * shy;
    var ty = -(196 - clamp(dyDown * .28, -30, 70)) - perk * 16 + shy * 10 + bob;
    solve(tx, ty);
    S.lean.t = clamp(dx / 320, -1, 1) * .09;

    var aim = Math.atan2(cur.y - hw.y, cur.x - hw.x);
    aim += idle ? Math.sin(t * .9) * .16 + Math.sin(t * 2.3) * .04 : 0;
    aim -= shy * Math.cos(aim) * .25;
    aim += perk * .06;
    var da = aim - S.hd.t; da -= Math.round(da / 6.2832) * 6.2832; S.hd.t += da;
    // keep the current angle within one turn of the target so it never spins
    var dc2 = S.hd.t - S.hd.x; var wraps = Math.round(dc2 / 6.2832); if (wraps) { S.hd.x += wraps * 6.2832; }

    // hop: crouch, launch, fly, land
    if (crouch > 0) { crouch -= dt; S.sq.t = .8; if (crouch <= 0) { hopV = 340; S.pulse.v += 5; S.pulse.t = 0; } }
    else if (hopY > 0 || hopV > 0) { S.sq.t = 1.07; }
    else S.sq.t = 1;
    if (hopV !== 0 || hopY > 0) {
      hopV -= 1500 * dt; hopY += hopV * dt;
      if (hopY <= 0) { hopY = 0; if (hopV < -120) S.sq.v -= 5; hopV = 0; }
    }
    ['q1', 'q2', 'hd', 'lean', 'sq', 'pulse'].forEach(function (n) { step(S[n], dt); });
    S.pulse.t = 0;

    var m = S.pulse.x > .25 || crouch > 0 || hopY > 0 ? 'HAPPY' : idle ? 'IDLE' : shy > .5 ? 'SHY' : perk > .3 ? 'ALERT' : 'TRACKING';
    if (m !== mode && stat) { mode = m; stat.textContent = m; }
  }

  // ---- drawing ----
  var C;
  function metal(y0, y1, a, b, c) { var g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, C.shade(a)); g.addColorStop(.45, C.shade(b)); g.addColorStop(1, C.shade(c)); return g; }
  function rod(a, b, nx, ny) {
    ctx.lineCap = 'round';
    [-1, 1].forEach(function (o) {
      var ox = nx * 8 * o, oy = ny * 8 * o;
      ctx.strokeStyle = C.shade('#050b18'); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(b.x + ox, b.y + oy); ctx.stroke();
      ctx.strokeStyle = C.shade('#34588f'); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(b.x + ox, b.y + oy); ctx.stroke();
      ctx.strokeStyle = C.rgba('accent', .5); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(b.x + ox, b.y + oy); ctx.stroke();
    });
  }
  function spring(a, b, ux, uy) {
    var nx = -uy, ny = ux, len = Math.hypot(b.x - a.x, b.y - a.y), n = 11, s0 = .2, s1 = .8, i;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + ux * len * s0, a.y + uy * len * s0);
    for (i = 0; i <= n; i++) {
      var u = s0 + (s1 - s0) * i / n, o = (i % 2 ? 1 : -1) * 5.2;
      if (i === 0 || i === n) o = 0;
      ctx.lineTo(a.x + ux * len * u + nx * o, a.y + uy * len * u + ny * o);
    }
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = C.shade('#050b18'); ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = C.steel; ctx.lineWidth = 2; ctx.stroke();
  }
  function disc(p, r, ang) {
    ctx.fillStyle = C.shade('#08122a'); ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.rgba('accent2', .6); ctx.lineWidth = 1.5;
    for (var i = 0; i < 4; i++) { var a = ang + i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * r * .35, p.y + Math.sin(a) * r * .35); ctx.lineTo(p.x + Math.cos(a) * r * .8, p.y + Math.sin(a) * r * .8); ctx.stroke(); }
    ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
  }
  function warm(a) { return 'rgba(255,226,150,' + a.toFixed(3) + ')'; }
  function hexPath(cx, cy, r, sy) { ctx.beginPath(); for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy); } ctx.closePath(); }

  function draw(now, t) {
    C = Theme.colors();
    var f = fk(S.q1.x + S.lean.x, S.q2.x), hd = S.hd.x, sy = S.sq.x, sx = 1 + (1 - sy) * .6;
    var I = clamp((1 + Math.sin(t * 1.3) * .03 + S.pulse.x * .7 + perk * .12 - shy * .2), .5, 1.7);
    var hw = worldHead(f), dirx = Math.cos(hd), diry = Math.sin(hd), mx = hw.x + dirx * HL * Math.min(sx, 1.1), my = hw.y + diry * HL * sy;
    ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.clearRect(0, 0, W, H);

    // faint grid
    ctx.strokeStyle = C.rgba('accent', .07); ctx.lineWidth = 1; ctx.beginPath();
    for (var x = 20; x < W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, DESK); }
    for (var y = 24; y < DESK; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // desk
    var dg = ctx.createLinearGradient(0, DESK, 0, H); dg.addColorStop(0, C.shade('#10234a')); dg.addColorStop(1, C.shade('#060d1e'));
    ctx.fillStyle = dg; ctx.fillRect(0, DESK, W, H - DESK);
    ctx.strokeStyle = C.rgba('accent', .12); ctx.beginPath();
    for (var i = -6; i <= 6; i++) { ctx.moveTo(CX + i * 24, DESK); ctx.lineTo(CX + i * 62, H); }
    ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(0, DESK + 2, W, 6); ctx.clip(); ctx.fillStyle = C.hazard; ctx.fillRect(0, DESK + 2, W, 6);
    ctx.fillStyle = '#111'; for (var s = -10; s < W; s += 22) { ctx.beginPath(); ctx.moveTo(s, DESK + 8); ctx.lineTo(s + 11, DESK + 8); ctx.lineTo(s + 21, DESK + 2); ctx.lineTo(s + 10, DESK + 2); ctx.fill(); } ctx.restore();
    ctx.fillStyle = C.accent; ctx.fillRect(0, DESK - 1, W, 2);

    // where the light lands on the desk
    var hit = null, cl = 340;
    if (diry > .06) { var tt = (DESK - my) / diry; if (tt > 0 && tt < 440) { hit = { x: mx + dirx * tt, y: DESK }; cl = tt; } }
    var litAt = function (px) { return hit ? clamp(1 - Math.abs(hit.x - px) / 120, 0, 1) * I * clamp(1 - cl / 520, .25, 1) : 0; };
    if (hit) {
      var pr = 40 + cl * .32, pa = clamp(1 - cl / 560, .25, 1) * I;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(hit.x, DESK + 8); ctx.scale(1, .2);
      var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, pr); pg.addColorStop(0, warm(.5 * pa)); pg.addColorStop(.55, warm(.2 * pa)); pg.addColorStop(1, warm(0));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, pr, 0, 7); ctx.fill(); ctx.restore();
    }
    // shadow under the base
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(CX, DESK + 7, 92 - hopY * .6, 7, 0, 0, 7); ctx.fill();

    // props: a cube and a nut, lit when the light pool is close
    function prop(px, drawFn) { drawFn(); var l = litAt(px); if (l > .02) { ctx.save(); ctx.globalAlpha = Math.min(.6, l * .6); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = warm(.9); drawFn(true); ctx.restore(); } }
    prop(CX + 175, function (lit) {
      var x = CX + 162, y = DESK;
      var body = lit ? null : metal(y - 30, y, '#2a4c85', '#1b3563', '#0f2147');
      ctx.fillStyle = lit ? ctx.fillStyle : body; ctx.beginPath(); ctx.rect(x, y - 26, 26, 26); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x + 9, y - 34); ctx.lineTo(x + 35, y - 34); ctx.lineTo(x + 26, y - 26); ctx.closePath();
      if (!lit) ctx.fillStyle = C.shade('#34588f'); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 26, y - 26); ctx.lineTo(x + 35, y - 34); ctx.lineTo(x + 35, y - 8); ctx.lineTo(x + 26, y); ctx.closePath();
      if (!lit) ctx.fillStyle = C.shade('#0f2147'); ctx.fill();
      if (!lit) { ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5; ctx.strokeRect(x + 5, y - 21, 16, 16); ctx.fillStyle = C.accent2; ctx.beginPath(); ctx.arc(x + 13, y - 13, 2.5, 0, 7); ctx.fill(); }
    });
    prop(CX - 175, function (lit) {
      var x = CX - 175, y = DESK;
      ctx.fillStyle = lit ? ctx.fillStyle : metal(y - 12, y, '#8fa7c9', '#5f7aa3', '#2c4268'); ctx.beginPath(); ctx.rect(x - 15, y - 11, 30, 11); ctx.fill();
      if (!lit) { ctx.strokeStyle = C.shade('#0f2147'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 5, y - 11); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y - 11); ctx.lineTo(x + 5, y); ctx.stroke(); }
      hexPath(x, y - 11, 15, .32); if (!lit) ctx.fillStyle = C.shade('#9fb5d3'); ctx.fill();
      if (!lit) { ctx.fillStyle = C.shade('#050b18'); ctx.beginPath(); ctx.ellipse(x, y - 11, 6, 2.2, 0, 0, 7); ctx.fill(); }
    });

    // ---- the lamp (squash / stretch + hop applied around the desk contact point) ----
    ctx.save(); ctx.translate(CX, DESK - hopY); ctx.scale(sx, sy); ctx.translate(-CX, -DESK);
    var ls = Math.sin(S.q1.x + S.lean.x), lc = Math.cos(S.q1.x + S.lean.x), us = Math.sin(S.q1.x + S.lean.x + S.q2.x), uc = Math.cos(S.q1.x + S.lean.x + S.q2.x);
    // base
    ctx.fillStyle = metal(DESK - 24, DESK, '#2d528f', '#17315f', '#0a1630'); ctx.strokeStyle = C.shade('#050b18'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(CX - 84, DESK); ctx.lineTo(CX - 84, DESK - 9); ctx.quadraticCurveTo(CX - 82, DESK - 23, CX - 54, DESK - 24); ctx.lineTo(CX + 54, DESK - 24); ctx.quadraticCurveTo(CX + 82, DESK - 23, CX + 84, DESK - 9); ctx.lineTo(CX + 84, DESK); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.accent; ctx.fillRect(CX - 83, DESK - 10, 166, 2.5);
    [-64, -32, 32, 64].forEach(function (o) { ctx.fillStyle = C.shade('#050b18'); ctx.beginPath(); ctx.arc(CX + o, DESK - 4.5, 3.6, 0, 7); ctx.fill(); ctx.fillStyle = C.steel; ctx.beginPath(); ctx.arc(CX + o, DESK - 4.5, 2.2, 0, 7); ctx.fill(); });
    // turntable
    ctx.fillStyle = metal(DESK - 38, DESK - 24, '#34588f', '#1d3868', '#0f2147'); ctx.beginPath(); ctx.rect(CX - 34, DESK - 38, 68, 14); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.accent2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(CX + S.lean.x * 280, DESK - 36); ctx.lineTo(CX + S.lean.x * 280, DESK - 26); ctx.stroke();
    // lower arm: rods, spring, elbow
    var P = PIV, E = f.e, Hh = f.h;
    rod(P, E, lc, ls); spring(P, E, ls, -lc);
    rod(E, Hh, uc, us); spring(E, Hh, us, -uc);
    disc(P, 17, S.q1.x * 3); disc(E, 13, (S.q1.x + S.q2.x) * 3);
    // head
    ctx.save(); ctx.translate(Hh.x, Hh.y); ctx.rotate(hd);
    var gl = ctx.createLinearGradient(0, -30, 0, 30); gl.addColorStop(0, C.shade('#0f2147')); gl.addColorStop(.3, C.shade('#2e5290')); gl.addColorStop(.55, C.shade('#1b3563')); gl.addColorStop(1, C.shade('#08122a'));
    ctx.fillStyle = gl; ctx.strokeStyle = C.shade('#050b18'); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(HL, -30); ctx.lineTo(HL, 30); ctx.lineTo(-6, 14); ctx.quadraticCurveTo(-21, 0, -6, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.shade('#050b18'); ctx.lineWidth = 2; ctx.beginPath();
    [6, 12, 18].forEach(function (vx) { var hh = 14 + (vx + 6) * .276 - 5; ctx.moveTo(vx, -hh); ctx.lineTo(vx, hh); }); ctx.stroke();
    ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(34, -24); ctx.lineTo(34, 24); ctx.stroke();
    // lit mouth (LED ring + bulb)
    var mg = ctx.createRadialGradient(HL - 6, 0, 2, HL - 4, 0, 32); mg.addColorStop(0, 'rgba(255,255,235,1)'); mg.addColorStop(.35, warm(Math.min(1, .95 * I))); mg.addColorStop(1, 'rgba(255,170,70,' + (.85 * Math.min(1, I)).toFixed(2) + ')');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(HL, 0, 7, 30, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = C.accent2; for (var d = -1; d <= 1; d += 2) { ctx.beginPath(); ctx.arc(HL, d * 27, 1.8, 0, 7); ctx.fill(); }
    ctx.restore();
    disc(Hh, 11, hd * 2);
    ctx.restore();

    // light: glow around the bulb and the cone (always warm, regardless of theme)
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var gr = ctx.createRadialGradient(mx, my, 0, mx, my, 95); gr.addColorStop(0, warm(.3 * I)); gr.addColorStop(1, warm(0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(mx, my, 95, 0, 7); ctx.fill();
    var len = hit ? cl : clamp(Math.hypot(cur.x - mx, cur.y - my) + 110, 170, 360);
    ctx.translate(mx, my); ctx.rotate(hd);
    [[1, .13], [.7, .17], [.4, .2]].forEach(function (c) {
      var wdt = c[0], a = c[1] * I, spread = .42 * wdt, w0 = 28 * wdt + 2;
      var cg = ctx.createLinearGradient(0, 0, len, 0); cg.addColorStop(0, warm(a * 1.5)); cg.addColorStop(.6, warm(a * .6)); cg.addColorStop(1, warm(0));
      ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(0, -w0); ctx.lineTo(len, -w0 - len * spread); ctx.lineTo(len, w0 + len * spread); ctx.lineTo(0, w0); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  }

  function still() {                  // reduced motion: static pose aimed at the main call to action, light on
    var b = document.querySelector('.hero .btn.primary'), r = cv.getBoundingClientRect(), p = { x: 400, y: 330 };
    if (b && r.width) { var br = b.getBoundingClientRect(); p = toLocal(br.left + br.width / 2, br.top + br.height / 2); }
    cur.x = p.x; cur.y = p.y; side = 1;
    for (var i = 0; i < 300; i++) { var dx = cur.x - PIV.x; solve(clamp(dx * .5, -140, 140), -(196 - clamp((cur.y - (PIV.y - 196)) * .28, -30, 70)));
      var f = fk(S.q1.x, S.q2.x), hw = worldHead(f); S.hd.t = Math.atan2(cur.y - hw.y, cur.x - hw.x);
      ['q1', 'q2', 'hd'].forEach(function (n) { step(S[n], 1 / 60); }); }
    if (stat) stat.textContent = 'STATIC';
    draw(performance.now(), 0);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(.033, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    tick(dt, now, (now - t0) / 1000); draw(now, (now - t0) / 1000);
  }
  resize();
  if (reduce) still(); else requestAnimationFrame(frame);
})();
