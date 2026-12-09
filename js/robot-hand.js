// ============================================================
//  RobotHand: skeleton-driven mechanical hand on a 2D canvas (lab + home hero).
//
//  Everything is drawn from 21 landmarks (MediaPipe numbering) in HAND-LOCAL PALM UNITS:
//    wrist = (0,0), |wrist -> middle MCP| = 1, x + = right, y - = toward the fingers, z + = toward the camera.
//  Sources of landmarks: the filtered camera hand (Input.hand.lm), synth() (neutral hand + 5 curls, used for
//  the mouse) and grasp() (a claw that wraps an object between thumb and fingers). They can be blended with lerp().
//
//  RobotHand.render(ctx, {x, y, rot, S, pts, held, ball})   x,y = wrist (canvas px), rot 0 = fingers up,
//                                                           S = px per palm unit, held(ctx) = drawn in WORLD
//                                                           coordinates between the back and the front parts.
//  RobotHand.draw(ctx, {x, y, rot, scale, curls, thumbSide, held})   legacy curls API (home page), same renderer.
// ============================================================
window.RobotHand = (function () {
  // ---------- synthetic anatomy (palm units) ----------
  var MCP = [[0.30, -0.96], [0.0, -1.0], [-0.27, -0.94], [-0.52, -0.86]];             // index, middle, ring, pinky bases
  var LEN = [[0.43, 0.25, 0.22], [0.48, 0.29, 0.23], [0.45, 0.28, 0.22], [0.34, 0.19, 0.19]];
  var SPLAY = [0.17, 0.0, -0.13, -0.30];                                              // open-hand fan (rad)
  var MAXB = [1.3, 1.5, 0.85];                                                         // bend of MCP / PIP / DIP at curl 1
  var TH = { cmc: [0.22, -0.14], len: [0.37, 0.30, 0.22], psi: [0.94, 0.74, 0.60], max: [1.0, 0.85, 0.95] };

  function P3(x, y, z) { return { x: x, y: y, z: z || 0 }; }

  // neutral hand + curls [thumb, index, middle, ring, pinky] (0 open .. 1 fist). side +1: thumb on the +x side.
  function synth(c, side, spread) {
    var s = side || 1, sp = spread == null ? 1 : spread, P = new Array(21), i, k;
    P[0] = P3(0, 0, 0);
    var x = TH.cmc[0], y = TH.cmc[1], z = 0, tc = c[0] || 0, cum = 0;
    P[1] = P3(x * s, y, 0);
    for (k = 0; k < 3; k++) {
      cum += tc * TH.max[k];
      var psi = TH.psi[k] - cum;
      x += Math.sin(psi) * TH.len[k]; y -= Math.cos(psi) * TH.len[k]; z += TH.len[k] * 0.4 * tc;
      P[2 + k] = P3(x * s, y, z);
    }
    for (i = 0; i < 4; i++) {
      var cf = c[i + 1] || 0, spl = SPLAY[i] * sp * (1 - 0.65 * cf), a = 0;
      x = MCP[i][0]; y = MCP[i][1]; z = 0;
      P[5 + 4 * i] = P3(x * s, y, 0);
      for (k = 0; k < 3; k++) {
        a += cf * MAXB[k];
        var L = LEN[i][k], ca = Math.cos(a);
        x += Math.sin(spl) * L * ca; y -= Math.cos(spl) * L * ca; z += L * Math.sin(a);
        P[6 + 4 * i + k] = P3(x * s, y, z);
      }
    }
    return P;
  }

  // Claw: thumb on one side (-x), the four fingers stacked on the other (+x), hand pointing along -y.
  // cl 0 = open (approach), 1 = closed on an object of half width hw (palm units). mirror -1 swaps the sides.
  var G_MCP = [[0.20, -0.93], [0.31, -0.97], [0.42, -0.94], [0.52, -0.87]];
  var G_OFF = [0, 0.04, 0.08, 0.12], G_TIPY = [-1.40, -1.45, -1.40, -1.28], G_Z = [0.10, -0.10, -0.22, -0.34];
  function lerp(a, b, t) { return a + (b - a) * t; }
  function grasp(cl, hw, mirror) {
    var m = mirror || 1, gap = hw + 0.03 + (1 - cl) * 0.30, P = new Array(21);
    P[0] = P3(0.31 * m, 0, 0);                                   // wrist sits under the palm centre so the palm axis points straight along the hand
    P[1] = P3(-0.40 * m, -0.40, 0);
    P[2] = P3(Math.min(-0.42, -gap - 0.10) * m, -0.68, 0.06);
    P[3] = P3((-gap - 0.05) * m, -0.95, 0.12);
    P[4] = P3((-gap + 0.02) * m, -1.22, 0.15);
    for (var i = 0; i < 4; i++) {
      var M = G_MCP[i], xT = gap + G_OFF[i], yT = G_TIPY[i], z = G_Z[i], b = 5 + 4 * i;
      P[b] = P3(M[0] * m, M[1], 0);
      P[b + 1] = P3(lerp(M[0], xT, 0.85) * m, lerp(M[1], yT, 0.46), z);
      P[b + 2] = P3((xT + 0.035) * m, lerp(M[1], yT, 0.80), z);
      P[b + 3] = P3(xT * m, yT, z);
    }
    return P;
  }
  function lerpPts(A, B, t) {
    if (t <= 0) return A; if (t >= 1) return B;
    var out = new Array(21);
    for (var i = 0; i < 21; i++) out[i] = P3(A[i].x + (B[i].x - A[i].x) * t, A[i].y + (B[i].y - A[i].y) * t, A[i].z + (B[i].z - A[i].z) * t);
    return out;
  }
  // thumb tip <-> (index tip + middle tip) midpoint of a landmark set, hand-local
  function grabLocal(P) {
    var fx = (P[8].x + P[12].x) / 2, fy = (P[8].y + P[12].y) / 2;
    return { x: (P[4].x + fx) / 2, y: (P[4].y + fy) / 2 };
  }
  // local palm units -> canvas
  function toWorld(o, p) {
    var c = Math.cos(o.rot), s = Math.sin(o.rot);
    return { x: o.x + (p.x * c - p.y * s) * o.S, y: o.y + (p.x * s + p.y * c) * o.S };
  }

  // ---------- drawing helpers (all in canvas px, ctx already translated/rotated to the wrist) ----------
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }
  function metal(ctx, ax, ay, bx, by) {
    var C = Theme.colors(), g = ctx.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, C.shade('#26395f')); g.addColorStop(0.35, C.steel); g.addColorStop(0.55, '#c3d3ea'); g.addColorStop(1, C.shade('#2a3d63'));
    return g;
  }
  function capsulePath(ctx, a, b, ra, rb) {
    var th = Math.atan2(b.y - a.y, b.x - a.x), q = Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(th + q) * ra, a.y + Math.sin(th + q) * ra);
    ctx.lineTo(b.x + Math.cos(th + q) * rb, b.y + Math.sin(th + q) * rb);
    ctx.arc(b.x, b.y, rb, th + q, th - q, true);
    ctx.lineTo(a.x + Math.cos(th - q) * ra, a.y + Math.sin(th - q) * ra);
    ctx.arc(a.x, a.y, ra, th - q, th + q, true);
    ctx.closePath();
  }
  // closer to the camera = lighter, further = darker
  function shadeOver(ctx, z) {
    var b = clamp01(0.5 + z * 0.9);
    if (b < 0.5) { ctx.fillStyle = 'rgba(5,11,24,' + ((0.5 - b) * 0.95).toFixed(3) + ')'; ctx.fill(); }
    else if (b > 0.52) { ctx.fillStyle = 'rgba(255,255,255,' + ((b - 0.5) * 0.35).toFixed(3) + ')'; ctx.fill(); }
  }
  function drawSegment(ctx, a, b, ra, rb, z, pad, k) {
    var C = Theme.colors(), dark = C.shade('#050b18');
    capsulePath(ctx, a, b, ra + 1.4 * k, rb + 1.4 * k); ctx.fillStyle = dark; ctx.fill();
    var L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, r = Math.max(ra, rb);
    capsulePath(ctx, a, b, ra, rb);
    ctx.fillStyle = metal(ctx, (a.x + b.x) / 2 + nx * r, (a.y + b.y) / 2 + ny * r, (a.x + b.x) / 2 - nx * r, (a.y + b.y) / 2 - ny * r); ctx.fill();
    shadeOver(ctx, z);
    if (L > 9 * k) {
      ctx.strokeStyle = C.rgba('accent', 0.5); ctx.lineWidth = 1.1 * k; ctx.beginPath();
      ctx.moveTo(a.x + (b.x - a.x) * 0.22, a.y + (b.y - a.y) * 0.22); ctx.lineTo(a.x + (b.x - a.x) * 0.78, a.y + (b.y - a.y) * 0.78); ctx.stroke();
    }
    if (pad) {                                                  // rubber fingertip pad on the end cap
      var ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, pr = rb * 0.78;
      ctx.beginPath(); ctx.arc(b.x - ux * rb * 0.12, b.y - uy * rb * 0.12, pr, 0, 7);
      ctx.fillStyle = C.accent2; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.1 * k; ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x - ux * rb * 0.3 - nx * pr * 0.25, b.y - uy * rb * 0.3 - ny * pr * 0.25, pr * 0.32, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
      shadeOver(ctx, z);
    }
  }
  function drawJoint(ctx, p, r, z) {
    var C = Theme.colors();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fillStyle = C.shade('#0a1428'); ctx.fill();
    ctx.strokeStyle = C.accent2; ctx.lineWidth = Math.max(1, r * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.1, r * 0.32), 0, 7); ctx.fillStyle = C.accent2; ctx.fill();
    shadeOver(ctx, z * 0.6);
  }
  function bolt(ctx, x, y, r) {
    var C = Theme.colors();
    ctx.fillStyle = C.shade('#0a1428'); ctx.beginPath(); ctx.arc(x, y, r + 1, 0, 7); ctx.fill();
    ctx.fillStyle = C.steel; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = C.shade('#26395f'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r * 0.3); ctx.lineTo(x + r * 0.7, y + r * 0.3); ctx.stroke();
  }
  var PALM_IDX = [0, 1, 5, 9, 13, 17];
  function drawPalm(ctx, Q, k, z) {
    var C = Theme.colors(), dark = C.shade('#050b18'), pad = 9 * k, i, p, cx = 0, cy = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    function poly() { ctx.beginPath(); PALM_IDX.forEach(function (n, j) { var q = Q[n]; if (j) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath(); }
    PALM_IDX.forEach(function (n) { p = Q[n]; cx += p.x; cy += p.y; minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); });
    cx /= 6; cy /= 6;
    ctx.lineJoin = 'round';
    poly(); ctx.strokeStyle = dark; ctx.lineWidth = pad * 2 + 3.4 * k; ctx.stroke();                 // outline
    poly(); ctx.strokeStyle = metal(ctx, minx - pad, 0, maxx + pad, 0); ctx.lineWidth = pad * 2; ctx.stroke();
    ctx.fillStyle = metal(ctx, minx - pad, 0, maxx + pad, 0); ctx.fill();
    var b = clamp01(0.5 + z * 0.9);                                                                    // depth shading of the plate
    if (b < 0.5) { var dk = 'rgba(5,11,24,' + ((0.5 - b) * 0.95).toFixed(3) + ')'; poly(); ctx.strokeStyle = dk; ctx.lineWidth = pad * 2; ctx.stroke(); ctx.fillStyle = dk; ctx.fill(); }
    // inner panel (shrunk plate)
    ctx.beginPath();
    PALM_IDX.forEach(function (n, j) { var q = Q[n], x = cx + (q.x - cx) * 0.62, y = cy + (q.y - cy) * 0.62; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath(); ctx.fillStyle = 'rgba(10,20,40,.5)'; ctx.fill(); ctx.strokeStyle = C.rgba('accent', 0.5); ctx.lineWidth = 1 * k; ctx.stroke();
    // bolts near the corners
    [0, 1, 2, 5].forEach(function (j) { var q = Q[PALM_IDX[j]]; bolt(ctx, cx + (q.x - cx) * 0.8, cy + (q.y - cy) * 0.8, 2.1 * k); });
    // centre sensor eye
    var er = 7.2 * k;
    ctx.beginPath(); ctx.arc(cx, cy, er, 0, 7); ctx.fillStyle = C.shade('#0a1428'); ctx.fill(); ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5 * k; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, er * 0.36, 0, 7); ctx.fillStyle = C.accent; ctx.fill();
  }
  function drawCuff(ctx, Q, k, S, ball) {
    var C = Theme.colors(), dark = C.shade('#050b18'), ax = 0, ay = 0;
    [5, 9, 13, 17].forEach(function (n) { ax += Q[n].x / 4; ay += Q[n].y / 4; });
    var ang = Math.atan2(ay - Q[0].y, ax - Q[0].x) + Math.PI / 2;           // cuff length axis follows the palm axis
    ctx.save(); ctx.translate(Q[0].x, Q[0].y); ctx.rotate(ang);
    var w = 0.56 * S, h = 0.22 * S, x = -w / 2, y = -h * 0.35, r = 3 * k;
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
    ctx.fillStyle = C.shade('#1a2d55'); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 2 * k; ctx.stroke();
    ctx.save(); ctx.clip();
    var sy = y + h * 0.3, sh = h * 0.4;
    ctx.fillStyle = C.accent2; ctx.fillRect(x, sy, w, sh);
    ctx.fillStyle = '#111';
    for (var i = x - 8 * k; i < x + w; i += 8 * k) { ctx.beginPath(); ctx.moveTo(i, sy + sh); ctx.lineTo(i + 4 * k, sy + sh); ctx.lineTo(i + 8 * k, sy); ctx.lineTo(i + 4 * k, sy); ctx.fill(); }
    ctx.restore(); ctx.restore();
    if (ball) {                                                              // wrist ball joint hides the forearm / cuff seam
      ctx.beginPath(); ctx.arc(Q[0].x, Q[0].y, 0.15 * S, 0, 7); ctx.fillStyle = C.shade('#08122a'); ctx.fill();
      ctx.strokeStyle = C.accent2; ctx.lineWidth = 2.6 * k; ctx.stroke();
      ctx.beginPath(); ctx.arc(Q[0].x, Q[0].y, 3.2 * k, 0, 7); ctx.fillStyle = C.accent2; ctx.fill();
    }
  }

  var WID = [14, 12, 12.5, 11.5, 10];             // base widths (px at S = 80): thumb, index, middle, ring, pinky

  function render(ctx, o) {
    var S = o.S, k = S / 80, pts = o.pts, Q = new Array(21), i, f, j;
    for (i = 0; i < 21; i++) Q[i] = { x: pts[i].x * S, y: pts[i].y * S, z: pts[i].z };
    function setup() { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot || 0); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
    setup();
    drawCuff(ctx, Q, k, S, o.ball);

    // collect drawables, painter-sort by depth (further first)
    var items = [], pz = 0;
    PALM_IDX.forEach(function (n) { pz += Q[n].z / 6; });
    items.push({ z: Math.min(pz, (Q[5].z + Q[9].z + Q[13].z + Q[17].z) / 4) - 0.04, t: 'palm' });
    for (f = 0; f < 5; f++) {
      var base = 1 + 4 * f, w0 = WID[f] * k;
      for (j = 0; j < 3; j++) {
        var A = Q[base + j], B = Q[base + j + 1], wa = w0 * (1 - 0.1 * j) / 2, wb = w0 * (1 - 0.1 * (j + 1)) / 2;
        var zs = (A.z + B.z) / 2;
        items.push({ z: zs, t: 'seg', a: A, b: B, ra: wa, rb: wb, pad: j === 2 });
        if (j < 2) items.push({ z: Math.max(zs, (B.z + Q[base + j + 2].z) / 2) + 0.02, t: 'joint', p: B, r: wb * 0.95, zz: B.z });
      }
      if (f > 0) items.push({ z: Q[base].z + 0.02, t: 'joint', p: Q[base], r: w0 * 0.5, zz: Q[base].z });       // MCP servo
    }
    items.sort(function (p, q) { return p.z - q.z; });
    var heldZ = o.heldZ == null ? -0.08 : o.heldZ, heldDone = !o.held;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!heldDone && it.z >= heldZ) { heldDone = true; ctx.restore(); o.held(ctx); setup(); }
      if (it.t === 'palm') drawPalm(ctx, Q, k, it.z + 0.04);
      else if (it.t === 'seg') drawSegment(ctx, it.a, it.b, it.ra, it.rb, it.z, it.pad, k);
      else drawJoint(ctx, it.p, it.r, it.zz);
    }
    ctx.restore();
    if (!heldDone) o.held(ctx);
  }

  // legacy API: curls only (home hero page)
  function draw(ctx, o) {
    var c = o.curls || [0, 0, 0, 0, 0], side = o.thumbSide || 1;
    render(ctx, { x: o.x, y: o.y, rot: o.rot || 0, S: 46 * (o.scale || 1), pts: synth(c, side), held: o.held, heldZ: -0.5 });
  }

  // exponential smoothing of a curls array toward a target array
  function approach(curls, target, k) {
    for (var i = 0; i < curls.length; i++) curls[i] += (target[i] - curls[i]) * k;
  }

  return { render: render, draw: draw, approach: approach, synth: synth, grasp: grasp, lerpPts: lerpPts, grabLocal: grabLocal, toWorld: toWorld,
           PALM_H: 46, NAMES: ['THUMB', 'INDEX', 'MIDDLE', 'RING', 'PINKY'] };
})();
