// ============================================================
//  Built-in silent demo animations for the project modal (no text, no audio).
//  API: ProjectDemos.create(kind, canvas) -> { play, pause, toggle, isPlaying, destroy }
//  kinds: arm | rover | quadruped | drone | hand | cart
//  Every scene is a pure function of time, so loops are seamless.
// ============================================================
(function () {
  var W = 640, H = 360, TAU = Math.PI * 2;
  var C = {};
  function refreshColors() { var T = window.Theme.colors(); C.cyan = T.accent; C.amber = T.accent2; C.green = T.green; C.pink = T.pink; C.hazard = T.hazard; C.steel = T.steel; C.dark = T.shade('#050b18'); C.panel = T.shade('#12264a'); C.panel2 = T.shade('#17315f'); }
  function A1(a) { return 'rgba(' + window.Theme.colors().accentRgb + ',' + a + ')'; }
  function A2(a) { return 'rgba(' + window.Theme.colors().accent2Rgb + ',' + a + ')'; }
  function B(h) { return window.Theme.colors().shade(h); }
  refreshColors();

  // ---------- helpers ----------
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function ease(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function line(ctx, ax, ay, bx, by, w, col, cap) {
    ctx.lineCap = cap || 'round'; ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // metallic link: outline, body, highlight
  function link(ctx, ax, ay, bx, by, w) {
    line(ctx, ax, ay, bx, by, w + 4, C.dark);
    line(ctx, ax, ay, bx, by, w, C.panel2);
    line(ctx, ax, ay, bx, by, Math.max(2, w * 0.22), A1(.55));
  }
  function joint(ctx, x, y, r) {
    ctx.fillStyle = B('#08122a'); ctx.strokeStyle = C.amber; ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, r * 0.28), 0, TAU); ctx.fill();
  }
  function bolt(ctx, x, y, r) {
    ctx.fillStyle = B('#2a3b5c'); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = C.steel; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
  }
  function backdrop(ctx, scroll) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, B('#0a1630')); g.addColorStop(1, B('#0c1d3d'));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = A1(.07); ctx.lineWidth = 1; ctx.beginPath();
    var off = scroll ? ((scroll % 40) + 40) % 40 : 0;
    for (var x = -off; x <= W; x += 40) { ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); }
    for (var y = 0; y <= H; y += 40) { ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); }
    ctx.stroke();
  }
  function hazard(ctx, y, h, scroll) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, h); ctx.clip();
    ctx.fillStyle = C.hazard; ctx.fillRect(0, y, W, h); ctx.fillStyle = '#111';
    var off = ((scroll || 0) % 24 + 24) % 24;
    for (var s = -30 - off; s < W + 30; s += 24) { ctx.beginPath(); ctx.moveTo(s, y + h); ctx.lineTo(s + 12, y + h); ctx.lineTo(s + 12 + h, y); ctx.lineTo(s + h, y); ctx.fill(); }
    ctx.restore();
  }
  function floor(ctx, y, scroll) {
    ctx.fillStyle = B('#0d1b36'); ctx.fillRect(0, y, W, H - y);
    ctx.fillStyle = C.cyan; ctx.fillRect(0, y, W, 2);
    hazard(ctx, y + 2, 7, scroll);
  }
  function frame(ctx) {
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; var m = 8, L = 22;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(function (c) {
      ctx.beginPath(); ctx.moveTo(c[0] + c[2] * L, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * L); ctx.stroke();
      bolt(ctx, c[0] + c[2] * 9, c[1] + c[3] * 9, 3);
    });
  }
  // two-link IK; elbow chosen on the upper side. returns {ex, ey, wx, wy, q1, q2}
  function ik(sx, sy, tx, ty, l1, l2, pref) {
    var dx = tx - sx, dy = ty - sy, d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 2, l1 + l2 - 1);
    var c = clamp((d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1), best = null;
    [1, -1].forEach(function (sg) {
      var q2 = sg * Math.acos(c), q1 = Math.atan2(dy, dx) - Math.atan2(l2 * Math.sin(q2), l1 + l2 * Math.cos(q2));
      var ex = sx + l1 * Math.cos(q1), ey = sy + l1 * Math.sin(q1);
      var score = pref === 'down' ? -ey : ey;
      if (!best || score < best.score) best = { ex: ex, ey: ey, wx: sx + dx * d / (Math.hypot(dx, dy) || 1), wy: sy + dy * d / (Math.hypot(dx, dy) || 1), q1: q1, q2: q2, score: score };
    });
    return best;
  }
  // keyframes [[t, a, b, c...]] eased between, returns array of values
  function keys(kf, t) {
    for (var i = 0; i < kf.length - 1; i++) {
      if (t <= kf[i + 1][0]) {
        var u = ease((t - kf[i][0]) / (kf[i + 1][0] - kf[i][0])), out = [];
        for (var k = 1; k < kf[i].length; k++) out.push(lerp(kf[i][k], kf[i + 1][k], u));
        return out;
      }
    }
    return kf[kf.length - 1].slice(1);
  }
  // parallel gripper at (x,y) pointing along ang; grip 0 open .. 1 closed
  function claw(ctx, x, y, ang, grip, scale) {
    var s = scale || 1, ca = Math.cos(ang), sa = Math.sin(ang);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    rr(ctx, -4 * s, -19 * s, 9 * s, 38 * s, 3 * s); ctx.fillStyle = C.panel2; ctx.fill(); ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.stroke();
    [-1, 1].forEach(function (sg) {
      var off = (16 + 8 * (1 - grip)) * s;
      var x1 = 4 * s, y1 = sg * off, x2 = 18 * s, y2 = sg * (off - 1 * s), x3 = 31 * s, y3 = sg * (off - (3 + grip * 2) * s);
      link(ctx, x1, y1, x2, y2, 6 * s); link(ctx, x2, y2, x3, y3, 5 * s);
      joint(ctx, x2, y2, 3 * s);
    });
    ctx.restore();
    return { ca: ca, sa: sa };
  }

  // ---------- mechanical hand (used by the "hand" demo) ----------
  // curls: [thumb, index, middle, ring, pinky] 0..1. Palm top-center at (cx, cy).
  function drawHand(ctx, cx, cy, s, curls) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    // wrist + forearm stub
    rr(ctx, -34, 70, 68, 60, 6); ctx.fillStyle = C.panel; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.stroke();
    line(ctx, -22, 84, -22, 124, 3, A1(.35)); line(ctx, 22, 84, 22, 124, 3, A1(.35));
    // palm plate
    var g = ctx.createLinearGradient(-52, 0, 52, 0);
    g.addColorStop(0, B('#1b3a6e')); g.addColorStop(.5, B('#27508f')); g.addColorStop(1, B('#16305e'));
    rr(ctx, -52, -4, 104, 84, 12); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2.5; ctx.stroke();
    rr(ctx, -40, 8, 80, 58, 8); ctx.strokeStyle = A1(.3); ctx.lineWidth = 1.5; ctx.stroke();
    [[-44, 4], [44, 4], [-44, 72], [44, 72]].forEach(function (b) { bolt(ctx, b[0], b[1], 3.6); });
    ctx.fillStyle = B('#08122a'); ctx.strokeStyle = C.amber; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 40, 12, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.green; ctx.shadowColor = C.green; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 40, 4, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;

    // four fingers: curling folds the segments down over the palm (foreshortened, front view)
    var L = [78, 90, 82, 66], X = [-36, -12, 12, 36], FR = [.42, .34, .24], W3 = [11, 10, 9];
    for (var f = 0; f < 4; f++) {
      var c = curls[f + 1], px = X[f], py = 0, a = 0, pts = [[px, py]];
      var rel = [c * 1.5, c * 1.7, c * 1.3];
      for (var k = 0; k < 3; k++) { a += rel[k]; py += -Math.cos(a) * L[f] * FR[k]; px += Math.sin(a) * 2; pts.push([px, py]); }
      for (k = 0; k < 3; k++) link(ctx, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], W3[k] + 3 - k * 1.2);
      for (k = 0; k < 3; k++) joint(ctx, pts[k][0], pts[k][1], 6.5 - k);
      var tp = pts[3]; ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(tp[0], tp[1], 4.2, 0, TAU); ctx.fill();
    }
    // thumb (true rotation, bends toward the palm)
    var tc = curls[0], x = -48, y = 56, th = -0.75, tl = [28, 24, 19], tr = [tc * .5, tc * .95, tc * .85], tp2 = [[x, y]];
    for (k = 0; k < 3; k++) { th += tr[k]; x += Math.sin(th) * tl[k]; y += -Math.cos(th) * tl[k]; tp2.push([x, y]); }
    for (k = 0; k < 3; k++) link(ctx, tp2[k][0], tp2[k][1], tp2[k + 1][0], tp2[k + 1][1], 13 - k * 1.5);
    for (k = 0; k < 3; k++) joint(ctx, tp2[k][0], tp2[k][1], 7 - k);
    ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ======================= 1. ARM =======================
  var ARM = { sx: 320, sy: 262, l1: 108, l2: 96, T: 8 };
  // wrist x, wrist y, claw angle, grip. tip (claw + 36) lands on the block centre
  var ARM_KF = [
    [0, 316, 190, 1.2, 0], [1.0, 140, 214, 1.5708, 0], [1.7, 140, 250, 1.5708, 0], [2.15, 140, 250, 1.5708, 1],
    [3.0, 140, 175, 1.5708, 1], [4.4, 500, 195, 1.5708, 1], [5.0, 500, 205, 1.5708, 1], [5.35, 500, 205, 1.5708, 0],
    [6.1, 500, 160, 1.5708, 0], [7.3, 316, 190, 1.2, 0], [8, 316, 190, 1.2, 0]
  ];
  function drawArm(ctx, t) {
    backdrop(ctx); floor(ctx, 300, 0);
    // bin
    ctx.fillStyle = 'rgba(5,11,24,.75)'; ctx.fillRect(458, 262, 84, 34);
    ctx.fillStyle = C.green; ctx.fillRect(450, 258, 8, 40); ctx.fillRect(542, 258, 8, 40); ctx.fillRect(450, 292, 100, 6);
    // pedestal
    ctx.fillStyle = C.panel; ctx.strokeStyle = C.cyan; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ARM.sx - 54, 300); ctx.lineTo(ARM.sx - 30, ARM.sy + 12); ctx.lineTo(ARM.sx + 30, ARM.sy + 12); ctx.lineTo(ARM.sx + 54, 300); ctx.closePath(); ctx.fill(); ctx.stroke();
    bolt(ctx, ARM.sx - 40, 290, 3); bolt(ctx, ARM.sx + 40, 290, 3);

    var k = keys(ARM_KF, t % ARM.T), wx = k[0], wy = k[1], ang = k[2], grip = k[3];
    var sol = ik(ARM.sx, ARM.sy, wx, wy, ARM.l1, ARM.l2, 'up');
    var tx = sol.wx + Math.cos(ang) * 36, ty = sol.wy + Math.sin(ang) * 36;
    var tt = t % ARM.T, bx = 140, by = 286, alpha = 1, ba = clamp(tt / .6, 0, 1) * (1 - clamp((tt - 7.2) / .6, 0, 1));
    if (tt >= 2.15 && tt < 5.35) { bx = tx; by = ty; }
    else if (tt >= 5.35) { bx = 500; var fall = tt - 5.35, y0 = 232; by = Math.min(278, y0 + 0.5 * 1300 * fall * fall); }
    // block (behind the bin front wall when inside)
    ctx.globalAlpha = ba; ctx.fillStyle = C.amber; ctx.strokeStyle = C.dark; ctx.lineWidth = 2;
    ctx.fillRect(bx - 14, by - 14, 28, 28); ctx.strokeRect(bx - 14, by - 14, 28, 28);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(bx - 8, by - 8, 16, 16); ctx.globalAlpha = 1;
    // arm
    link(ctx, ARM.sx, ARM.sy, sol.ex, sol.ey, 24); link(ctx, sol.ex, sol.ey, sol.wx, sol.wy, 18);
    joint(ctx, ARM.sx, ARM.sy, 15); joint(ctx, sol.ex, sol.ey, 12); joint(ctx, sol.wx, sol.wy, 8);
    claw(ctx, sol.wx, sol.wy, ang, grip, 1);
    frame(ctx);
  }

  // ======================= 2. ROVER =======================
  var track = null;
  function buildTrack() {
    var pts = [], cum = [0], N = 720, i;
    for (i = 0; i < N; i++) {
      var th = i / N * TAU;
      pts.push({ x: 320 + 232 * Math.cos(th) + 26 * Math.cos(3 * th), y: 182 + 104 * Math.sin(th) + 24 * Math.sin(2 * th) });
    }
    for (i = 1; i <= N; i++) { var a = pts[i - 1], b = pts[i % N]; cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y)); }
    track = { pts: pts, cum: cum, len: cum[N], N: N };
  }
  function trackAt(s) {
    s = ((s % track.len) + track.len) % track.len;
    var lo = 0, hi = track.N;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (track.cum[m] <= s) lo = m; else hi = m; }
    var a = track.pts[lo], b = track.pts[(lo + 1) % track.N], u = (s - track.cum[lo]) / (track.cum[lo + 1] - track.cum[lo]);
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
  }
  function drawRover(ctx, t) {
    if (!track) buildTrack();
    backdrop(ctx);
    var P = track.pts, i;
    function path() { ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); for (var j = 1; j < P.length; j++) ctx.lineTo(P[j].x, P[j].y); ctx.closePath(); }
    path(); ctx.lineJoin = 'round'; ctx.strokeStyle = A1(.25); ctx.lineWidth = 24; ctx.stroke();
    path(); ctx.strokeStyle = B('#04080f'); ctx.lineWidth = 20; ctx.stroke();
    path(); ctx.setLineDash([10, 10]); ctx.strokeStyle = A2(.35); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);

    var speed = 170, s = t * speed;
    // glowing trail
    ctx.lineCap = 'round';
    for (i = 40; i >= 1; i--) {
      var a = trackAt(s - i * 5), b = trackAt(s - (i - 1) * 5);
      ctx.strokeStyle = 'rgba(77,255,154,' + (0.5 * (1 - i / 40)).toFixed(3) + ')'; ctx.lineWidth = 5 * (1 - i / 60);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    var p = trackAt(s), pa = trackAt(s + 16), pb = trackAt(s - 16), pf = trackAt(s + 34), pr = trackAt(s - 34);
    var head = Math.atan2(pa.y - pb.y, pa.x - pb.x);
    // smooth heading: blend with the wider look-around
    var head2 = Math.atan2(pf.y - pr.y, pf.x - pr.x), dh = Math.atan2(Math.sin(head2 - head), Math.cos(head2 - head));
    head += dh * 0.4;
    var ch = Math.cos(head), sh = Math.sin(head);
    function world(lx, ly) { return { x: p.x + lx * ch - ly * sh, y: p.y + lx * sh + ly * ch }; }
    // IR sensors: 5 across the front, lit when over the track line
    var sens = [];
    for (var k = -2; k <= 2; k++) {
      var w = world(20, k * 6), md = 1e9;
      for (i = 0; i < P.length; i += 2) md = Math.min(md, Math.hypot(P[i].x - w.x, P[i].y - w.y));
      sens.push({ x: w.x, y: w.y, on: md < 5.5 });
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(head);
    // sensor beams
    sens.forEach(function (sn, idx) {
      var ly = (idx - 2) * 6;
      var g = ctx.createLinearGradient(20, 0, 36, 0);
      g.addColorStop(0, sn.on ? 'rgba(77,255,154,.6)' : A1(.35)); g.addColorStop(1, A1(0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(20, ly); ctx.lineTo(36, ly - 4); ctx.lineTo(36, ly + 4); ctx.closePath(); ctx.fill();
    });
    // wheels
    ctx.fillStyle = B('#0a0f1c'); ctx.strokeStyle = C.steel; ctx.lineWidth = 1.5;
    [-15, 15].forEach(function (yy) { rr(ctx, -12, yy - 4, 22, 8, 3); ctx.fill(); ctx.stroke(); });
    // body
    rr(ctx, -20, -13, 42, 26, 6); var bg = ctx.createLinearGradient(0, -13, 0, 13); bg.addColorStop(0, B('#24467f')); bg.addColorStop(1, B('#14284f'));
    ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.amber; ctx.fillRect(-14, -3, 14, 6);
    ctx.fillStyle = B('#08122a'); ctx.beginPath(); ctx.arc(8, 0, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = C.amber; ctx.stroke();
    bolt(ctx, -15, -8, 2.2); bolt(ctx, -15, 8, 2.2);
    ctx.fillStyle = B('#0a1428'); ctx.fillRect(18, -14, 5, 28);
    sens.forEach(function (sn, idx) {
      ctx.fillStyle = sn.on ? C.green : B('#2d4468'); ctx.shadowColor = C.green; ctx.shadowBlur = sn.on ? 8 : 0;
      ctx.beginPath(); ctx.arc(20.5, (idx - 2) * 6, 2.2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    });
    ctx.restore();
    frame(ctx);
  }

  // ======================= 3. QUADRUPED =======================
  function legIK(hx, hy, fx, fy, l1, l2, kneeDir) {
    var dx = fx - hx, dy = fy - hy, d = clamp(Math.hypot(dx, dy), 20, l1 + l2 - 0.5);
    var base = Math.atan2(dy, dx), a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    var ka = base + kneeDir * a;
    return { kx: hx + l1 * Math.cos(ka), ky: hy + l1 * Math.sin(ka), fx: hx + dx * d / (Math.hypot(dx, dy) || 1), fy: hy + dy * d / (Math.hypot(dx, dy) || 1) };
  }
  function drawQuad(ctx, t) {
    var P = 1, GY = 298, stride = 42, speed = stride * 4 / P;
    backdrop(ctx, speed * t * 0 + 0);
    // distant parallax ticks
    ctx.strokeStyle = A1(.12); ctx.lineWidth = 2; ctx.beginPath();
    var po = (speed * t * 0.4) % 80;
    for (var x = -po; x < W; x += 80) { ctx.moveTo(x, 220); ctx.lineTo(x, 296); }
    ctx.stroke();
    floor(ctx, 300, speed * t);
    // floor ticks (move with the ground)
    ctx.fillStyle = A1(.35);
    var go = (speed * t) % 40;
    for (x = -go; x < W; x += 40) ctx.fillRect(x, 322, 18, 2);
    for (x = -go + 20; x < W; x += 40) ctx.fillRect(x, 340, 10, 2);

    var bob = Math.sin(t / P * TAU * 2) * 2.5, bx = 320, by = 196 + bob;
    var legs = [
      { hx: bx + 62, ph: 0, far: false, dir: -1 },   // front-left  (near)
      { hx: bx - 62, ph: 0.5, far: false, dir: 1 },  // back-left   (near)
      { hx: bx + 62, ph: 0.5, far: true, dir: -1 },  // front-right (far)
      { hx: bx - 62, ph: 0, far: true, dir: 1 }      // back-right  (far)
    ];
    function drawLeg(lg) {
      var ph = ((t / P + lg.ph) % 1 + 1) % 1, fx, fy;
      if (ph < 0.5) { var u = ph / 0.5; fx = lg.hx + stride * (1 - 2 * u); fy = GY; }
      else { var v = (ph - 0.5) / 0.5, e = ease(v); fx = lg.hx + stride * (-1 + 2 * e); fy = GY - 30 * Math.sin(v * Math.PI); }
      var hy = by + 14, r = legIK(lg.hx, hy, fx, fy, 56, 58, lg.dir);
      var far = lg.far; ctx.globalAlpha = far ? 0.55 : 1;
      link(ctx, lg.hx, hy, r.kx, r.ky, far ? 12 : 14); link(ctx, r.kx, r.ky, r.fx, r.fy, far ? 9 : 10);
      joint(ctx, lg.hx, hy, 7); joint(ctx, r.kx, r.ky, 6);
      ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(r.fx, r.fy, far ? 4 : 5, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      // dust puff at touchdown
      if (!far && ph > 0.0 && ph < 0.18) {
        var pu = ph / 0.18; ctx.fillStyle = 'rgba(143,167,201,' + (0.35 * (1 - pu)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(lg.hx + stride - speed * ph * P * 0 - 6, GY - 2 - pu * 8, 3 + pu * 6, 0, TAU); ctx.fill();
      }
    }
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(bx, 304, 120, 7, 0, 0, TAU); ctx.fill();
    drawLeg(legs[2]); drawLeg(legs[3]);
    // tail
    line(ctx, bx - 88, by - 6, bx - 112, by - 22 - bob, 4, C.steel);
    ctx.fillStyle = C.pink; ctx.beginPath(); ctx.arc(bx - 112, by - 22 - bob, 4, 0, TAU); ctx.fill();
    // body
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(t / P * TAU * 2 + 1) * 0.015);
    rr(ctx, -92, -26, 184, 52, 12); var g = ctx.createLinearGradient(0, -26, 0, 26); g.addColorStop(0, B('#27508f')); g.addColorStop(1, B('#14284f'));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = C.amber; ctx.fillRect(-60, -26, 14, 52); ctx.fillRect(-36, -26, 6, 52);
    rr(ctx, -20, -16, 74, 32, 6); ctx.strokeStyle = A1(.4); ctx.lineWidth = 1.5; ctx.stroke();
    for (var i = 0; i < 4; i++) { ctx.fillStyle = i < 3 ? C.green : B('#2d4468'); ctx.fillRect(-12 + i * 14, -6, 8, 12); }
    bolt(ctx, -82, -16, 3); bolt(ctx, -82, 16, 3); bolt(ctx, 82, 16, 3);
    // head
    rr(ctx, 80, -30, 40, 36, 8); ctx.fillStyle = C.panel2; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.stroke();
    ctx.fillStyle = C.cyan; ctx.shadowColor = C.cyan; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(106, -16, 6, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = B('#08122a'); ctx.beginPath(); ctx.arc(106, -16, 2.5, 0, TAU); ctx.fill();
    ctx.restore();
    drawLeg(legs[0]); drawLeg(legs[1]);
    frame(ctx);
  }

  // ======================= 4. DRONE =======================
  function drawDrone(ctx, t) {
    var T = 12, w = TAU / T;
    function ballX(tt) { return 320 + 190 * Math.sin(w * tt); }
    backdrop(ctx); floor(ctx, 312, 0);
    var bx = ballX(t), bounce = Math.abs(Math.sin(Math.PI * t / 1.2)) * 34, by = 292 - bounce;
    var dx = ballX(t - 0.7) * 0.9 + 32, dy = 96 + 10 * Math.sin(TAU * t / 3) - 4 * (bounce / 34);
    var vx = (ballX(t) - ballX(t - 0.05)) / 0.05, tilt = clamp(vx * 0.0012, -0.2, 0.2);
    // FOV cone to the floor
    var cg = ctx.createLinearGradient(0, dy + 14, 0, 312);
    cg.addColorStop(0, 'rgba(77,255,154,.22)'); cg.addColorStop(1, 'rgba(77,255,154,.03)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(dx, dy + 14); ctx.lineTo(dx - 130, 312); ctx.lineTo(dx + 130, 312); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(77,255,154,.3)'; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(dx, dy + 14); ctx.lineTo(dx - 130, 312); ctx.moveTo(dx, dy + 14); ctx.lineTo(dx + 130, 312); ctx.stroke(); ctx.setLineDash([]);
    // shadows
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(dx, 322, 42 - dy * 0.1, 5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx, 314, 16 - bounce * 0.2, 4, 0, 0, TAU); ctx.fill();
    // ball (rolling stripes)
    ctx.save(); ctx.translate(bx, by); ctx.rotate(bx / 14);
    ctx.fillStyle = C.pink; ctx.shadowColor = C.pink; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 9, 0.3, 2.2); ctx.stroke();
    ctx.restore();
    // vision box with corner brackets, slightly lagging the ball
    var lx = ballX(t - 0.06), ly = 292 - Math.abs(Math.sin(Math.PI * (t - 0.06) / 1.2)) * 34, bs = 30 + 3 * Math.sin(TAU * t / 1.2 * 2);
    ctx.strokeStyle = C.green; ctx.lineWidth = 2.5; ctx.shadowColor = C.green; ctx.shadowBlur = 8; var q = 9;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      var cx = lx + c[0] * bs, cy = ly + c[1] * bs;
      ctx.beginPath(); ctx.moveTo(cx - c[0] * q, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - c[1] * q); ctx.stroke();
    });
    ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(lx - 6, ly); ctx.lineTo(lx + 6, ly); ctx.moveTo(lx, ly - 6); ctx.lineTo(lx, ly + 6); ctx.stroke();
    // drone
    ctx.save(); ctx.translate(dx, dy); ctx.rotate(tilt);
    [-1, 1].forEach(function (sg) {
      var ax = sg * 62;
      line(ctx, sg * 14, -4, ax, -10, 6, C.dark); line(ctx, sg * 14, -4, ax, -10, 3, C.steel);
      rr(ctx, ax - 6, -20, 12, 14, 3); ctx.fillStyle = C.panel2; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.5; ctx.stroke();
      // prop disc + blade
      var ph = t * 38 + (sg > 0 ? 1.3 : 0), bl = 30 * Math.abs(Math.cos(ph));
      ctx.fillStyle = A1(.12); ctx.beginPath(); ctx.ellipse(ax, -24, 32, 5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(215,230,255,.8)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ax - bl, -24); ctx.lineTo(ax + bl, -24); ctx.stroke();
      ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(ax, -24, 2.5, 0, TAU); ctx.fill();
    });
    rr(ctx, -30, -10, 60, 20, 8); var g = ctx.createLinearGradient(0, -10, 0, 10); g.addColorStop(0, B('#2a5398')); g.addColorStop(1, B('#14284f'));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.amber; ctx.fillRect(-18, -2, 14, 4);
    ctx.fillStyle = (Math.sin(t * 8) > 0) ? C.green : '#1d5a3d'; ctx.beginPath(); ctx.arc(20, -3, 2.5, 0, TAU); ctx.fill();
    ctx.fillStyle = B('#08122a'); ctx.strokeStyle = C.cyan; ctx.beginPath(); ctx.arc(0, 11, 8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.green; ctx.shadowColor = C.green; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 12, 3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.restore();
    frame(ctx);
  }

  // ======================= 5. HAND =======================
  function drawHandDemo(ctx, t) {
    backdrop(ctx);
    // concentric blueprint rings
    ctx.strokeStyle = A1(.12); ctx.lineWidth = 1.5;
    [110, 150, 190].forEach(function (r) { ctx.beginPath(); ctx.arc(320, 200, r, 0, TAU); ctx.stroke(); });
    var T = 9, tt = t % T, curls = [0, 0, 0, 0, 0];
    // order: pinky, ring, middle, index, thumb curl one by one, hold, then open
    var order = [4, 3, 2, 1, 0];
    order.forEach(function (fi, n) {
      var c0 = .4 + n * .75, o0 = 6.0 + n * .4;
      curls[fi] = ease((tt - c0) / .7) * (1 - ease((tt - o0) / .8));
    });
    // gentle idle motion
    var sway = Math.sin(t / T * TAU * 2) * 0.03;
    ctx.save(); ctx.translate(320, 190); ctx.rotate(sway); ctx.translate(-320, -190);
    drawHand(ctx, 320, 108, 1.5, curls);
    ctx.restore();
    // curl indicator dots
    for (var i = 0; i < 5; i++) {
      var x = 28 + 0; ctx.fillStyle = A1(.18); rr(ctx, 28, 40 + i * 20, 70, 8, 4); ctx.fill();
      ctx.fillStyle = C.amber; rr(ctx, 28, 40 + i * 20, 70 * Math.max(0.04, curls[4 - i]), 8, 4); ctx.fill();
    }
    frame(ctx);
  }

  // ======================= 6. CART =======================
  var CART = { T: 12, UNIT: 320, mx: 250, my: 262, l1: 74, l2: 64, bay: 330 };
  var CART_KF = [
    [0, 282, 205, 0.5, 0], [1.0, 262, 222, 0, 0], [1.7, 294, 217, 0, 0], [2.2, 294, 217, 0, 1],
    [3.0, 294, 190, 0.2, 1], [4.3, 226, 190, 1.4, 1], [5.1, 202, 214, 1.5, 1], [5.5, 202, 214, 1.5, 0],
    [6.2, 206, 176, 1.2, 0], [7.0, 282, 205, 0.5, 0], [12, 282, 205, 0.5, 0]
  ];
  function cartOff(t) { return t < 7 ? 60 : 60 + 320 * ease((t - 7) / 5); }
  function drawShelf(ctx, ux, hasBox, tt) {
    // uprights
    ctx.fillStyle = B('#1a2d55'); ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.5;
    [-146, 146].forEach(function (o) { ctx.fillRect(ux + o - 5, 120, 10, 180); ctx.strokeRect(ux + o - 5, 120, 10, 180); });
    [[236, C.panel2], [158, C.panel2]].forEach(function (b) {
      ctx.fillStyle = b[1]; ctx.fillRect(ux - 151, b[0], 302, 8); ctx.strokeRect(ux - 151, b[0], 302, 8);
    });
    // static boxes on the upper beam
    var cols = [C.cyan, C.pink, C.steel, C.cyan], xs = [-110, -50, 70, 112], sz = [[34, 30], [28, 36], [36, 28], [26, 34]];
    for (var i = 0; i < 4; i++) { ctx.fillStyle = cols[i]; ctx.globalAlpha = .55; ctx.fillRect(ux + xs[i] - sz[i][0] / 2, 158 - sz[i][1], sz[i][0], sz[i][1]); ctx.globalAlpha = 1; ctx.strokeStyle = C.dark; ctx.strokeRect(ux + xs[i] - sz[i][0] / 2, 158 - sz[i][1], sz[i][0], sz[i][1]); }
    // lower beam extras
    ctx.fillStyle = C.steel; ctx.globalAlpha = .45; ctx.fillRect(ux - 120, 206, 36, 30); ctx.fillRect(ux + 70, 210, 40, 26); ctx.globalAlpha = 1;
    if (hasBox) {
      ctx.fillStyle = C.amber; ctx.fillRect(ux - 14 + 0, 236 - 28, 28, 28); ctx.strokeStyle = C.dark; ctx.lineWidth = 2; ctx.strokeRect(ux - 14, 236 - 28, 28, 28);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(ux - 8, 236 - 22, 16, 16);
    }
  }
  function drawCart(ctx, t) {
    var tt = t % CART.T, off = cartOff(tt);
    backdrop(ctx, -off); // grid scrolls with the world
    // far wall band
    ctx.fillStyle = 'rgba(5,11,24,.45)'; ctx.fillRect(0, 110, W, 190);
    floor(ctx, 300, -off);
    // lane markers
    ctx.fillStyle = A2(.4);
    var lo = ((off) % 60 + 60) % 60; for (var x = -lo; x < W; x += 60) ctx.fillRect(x, 330, 30, 3);
    // shelves: unit k at bay position
    for (var k = -2; k <= 3; k++) {
      var ux = CART.bay + (60 - off) + k * CART.UNIT;
      if (ux < -200 || ux > W + 200) continue;
      var has = k >= 1 || (k === 0 && tt < 2.2);
      drawShelf(ctx, ux, has, tt);
    }
    // cart
    var cx = 250, wr = 14, spin = off / wr;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(215, 304, 90, 6, 0, 0, TAU); ctx.fill();
    // lidar mast (rear)
    line(ctx, 168, 270, 168, 238, 4, C.steel);
    ctx.fillStyle = B('#08122a'); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(168, 232, 8, 0, TAU); ctx.fill(); ctx.stroke();
    var la = t * 6; line(ctx, 168, 232, 168 + Math.cos(la) * 7, 232 + Math.sin(la) * 3, 2, C.green);
    // box on the bed
    var boxAlpha = clamp((tt - 5.5) / .01, 0, 1) * (1 - clamp((tt - 10) / 1.2, 0, 1));
    if (tt >= 5.35 && boxAlpha > 0) {
      ctx.globalAlpha = boxAlpha; ctx.fillStyle = C.amber; ctx.fillRect(191, 238, 28, 28); ctx.strokeStyle = C.dark; ctx.lineWidth = 2; ctx.strokeRect(191, 238, 28, 28);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(197, 244, 16, 16); ctx.globalAlpha = 1;
    }
    rr(ctx, 150, 262, 138, 26, 5); var g = ctx.createLinearGradient(0, 262, 0, 288); g.addColorStop(0, B('#2a5398')); g.addColorStop(1, B('#14284f'));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.amber; ctx.fillRect(150, 276, 138, 4); bolt(ctx, 160, 270, 2.6); bolt(ctx, 278, 270, 2.6);
    ctx.fillStyle = C.green; ctx.beginPath(); ctx.arc(282, 282, 2.2, 0, TAU); ctx.fill();
    // arm
    var kf = keys(CART_KF, tt), wxp = kf[0], wyp = kf[1], ang = kf[2], grip = kf[3];
    var sol = ik(CART.mx, CART.my, wxp, wyp, CART.l1, CART.l2, 'up');
    ctx.save();
    if (tt >= 2.2 && tt < 5.5) {
      var hx = sol.wx + Math.cos(ang) * 36, hy = sol.wy + Math.sin(ang) * 36;
      ctx.fillStyle = C.amber; ctx.fillRect(hx - 14, hy - 14, 28, 28); ctx.strokeStyle = C.dark; ctx.lineWidth = 2; ctx.strokeRect(hx - 14, hy - 14, 28, 28);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(hx - 8, hy - 8, 16, 16);
    }
    ctx.restore();
    link(ctx, CART.mx, CART.my, sol.ex, sol.ey, 14); link(ctx, sol.ex, sol.ey, sol.wx, sol.wy, 11);
    joint(ctx, CART.mx, CART.my, 9); joint(ctx, sol.ex, sol.ey, 8); joint(ctx, sol.wx, sol.wy, 6);
    claw(ctx, sol.wx, sol.wy, ang, grip, 0.9);
    // wheels
    [180, 262].forEach(function (wx) {
      ctx.save(); ctx.translate(wx, 288); ctx.rotate(spin);
      ctx.fillStyle = B('#0a0f1c'); ctx.strokeStyle = C.steel; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, wr, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-wr + 4, 0); ctx.lineTo(wr - 4, 0); ctx.moveTo(0, -wr + 4); ctx.lineTo(0, wr - 4); ctx.stroke();
      ctx.restore();
    });
    frame(ctx);
  }

  // ---------- registry + controller ----------
  window.addEventListener('themechange', refreshColors);
  var SCENES = { arm: drawArm, rover: drawRover, quadruped: drawQuad, drone: drawDrone, hand: drawHandDemo, cart: drawCart };
  var STATIC_T = { arm: 4.4, rover: 3.2, quadruped: 0.3, drone: 2.4, hand: 3.4, cart: 3.4 };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function create(kind, canvas, opts) {
    var draw = SCENES[kind] || SCENES.arm, ctx = canvas.getContext('2d');
    var dpr = (opts && opts.dpr) || Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    var t = STATIC_T[kind] || 0, playing = false, raf = 0, last = 0, dead = false, wantPlay = false;

    function render() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.setLineDash([]); draw(ctx, t); }
    function tick(now) {
      raf = 0;
      if (!playing || dead) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      render();
      raf = requestAnimationFrame(tick);
    }
    function start() {
      if (playing || dead || document.hidden) return;
      playing = true; last = performance.now(); raf = requestAnimationFrame(tick);
    }
    function stop() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function onVis() { if (document.hidden) stop(); else if (wantPlay) start(); }
    document.addEventListener('visibilitychange', onVis);
    function onTheme() { if (!playing) render(); }
    window.addEventListener('themechange', onTheme);

    render();
    if (!reduce) { wantPlay = true; start(); }
    return {
      play: function () { wantPlay = true; start(); },
      pause: function () { wantPlay = false; stop(); },
      toggle: function () { if (playing) { wantPlay = false; stop(); } else { wantPlay = true; start(); } },
      isPlaying: function () { return playing; },
      destroy: function () { dead = true; wantPlay = false; stop(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('themechange', onTheme); }
    };
  }

  window.ProjectDemos = { kinds: ['arm', 'rover', 'quadruped', 'drone', 'hand', 'cart'], create: create };
})();
