// ============================================================
//  Experiment 3: Pour Water. Tilt the cup (hand roll / wheel / arrows / slider)
//  and fill the glass into the green band.
//
//  Physics (simple but sensible):
//   - The water surface is always level in the world.
//   - The cup can only hold the water that fits BELOW its lower rim (the lip). That
//     "capacity" shrinks smoothly as you tilt, and reaches zero at about 84 degrees,
//     so any water above capacity flows out of the lip and a nearly empty cup still
//     drains completely when tilted far enough. No stuck last drops.
//   - Flow rate grows with tilt. Each drop leaves the lip and falls with gravity.
// ============================================================
(function () {
  var TOP = 34, BOT = 26, HH = 38;                         // cup half sizes (top width, bottom width, height)
  var POLY = [[-TOP, -HH], [TOP, -HH], [BOT, HH], [-BOT, HH]];
  var CUP_AREA = (2 * TOP + 2 * BOT) / 2 * (2 * HH);
  var CUP_MAX = 1.6;                                       // cup volume, in "glass" units (glass = 1.0)
  var START = 1.15;                                        // enough for the band top + margin for misses
  var GLASS = { x: 720, w: 112, h: 135 };                  // outer size; capacity = 1.0
  var BAND = [0.45, 0.82], LINE = 0.63;                    // generous target
  var UNIT = 0.0125, GRAV = 900;                           // volume per drop, gravity
  var CUP_HW = 0.40;                                       // half the span the thumb and fingers hold, palm units

  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function lerpAngle(a, b, t) { return a + wrapPi(b - a) * t; }
  var side = 1;
  var arm, cup, baseRot, tilt, tiltTarget, manual, drops, fill, spilled, acc, okTimer, state, msg, water;

  function reset() {
    arm = new Lab.Arm(); arm.gw = 1; arm.cl = 1; cup = { x: 300, y: 250 }; baseRot = Math.PI / 2;
    tilt = 0; tiltTarget = 0; manual = 0; drops = []; fill = 0; spilled = 0; acc = 0; okTimer = 0; state = 'play'; msg = '';
    water = START;
    var s = document.getElementById('tiltSlider'); if (s) s.value = 0;
  }
  reset();

  function setManual(v) {
    manual = Math.max(0, Math.min(2.2, v));
    var s = document.getElementById('tiltSlider'); if (s) s.value = manual;
  }
  var keys = {};
  window.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys[e.key] = true; if (document.activeElement && document.activeElement.id === 'stage') e.preventDefault(); } });
  window.addEventListener('keyup', function (e) { keys[e.key] = false; });
  document.addEventListener('DOMContentLoaded', function () {
    var c = document.getElementById('stage'), s = document.getElementById('tiltSlider');
    c.addEventListener('wheel', function (e) { if (Lab.active !== 'pour') return; e.preventDefault(); setManual(manual + e.deltaY * 0.003); }, { passive: false });
    s.addEventListener('input', function () { manual = parseFloat(s.value); });
  });

  // ---------- geometry ----------
  function rotPoly(t) {
    var c = Math.cos(t), s = Math.sin(t);
    return POLY.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; });
  }
  function polyArea(p) {
    var a = 0;
    for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    return Math.abs(a) / 2;
  }
  // part of the polygon BELOW the world level y (y grows downward)
  function clipBelow(p, y) {
    var out = [];
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length], ain = a[1] >= y, bin = b[1] >= y;
      if (ain) out.push(a);
      if (ain !== bin) { var k = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * k, y]); }
    }
    return out;
  }
  function lipLocal(t) { var p = rotPoly(t); return p[1][1] >= p[0][1] ? p[1] : p[0]; }   // lower rim point after rotation
  function capacity(t) {                                    // water (glass units) the tilted cup can hold
    var p = rotPoly(t), lipY = Math.max(p[0][1], p[1][1]);
    var c = clipBelow(p, lipY);
    return c.length < 3 ? 0 : polyArea(c) / CUP_AREA * CUP_MAX;
  }
  function surfaceLevel(t, v) {                             // world-aligned y of the water surface in the cup frame
    var p = rotPoly(t), target = v / CUP_MAX * CUP_AREA, lo = -HH * 1.6, hi = HH * 1.6;
    for (var i = 0; i < 22; i++) {
      var mid = (lo + hi) / 2, c = clipBelow(p, mid), a = c.length < 3 ? 0 : polyArea(c);
      if (a > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function lipPos() {
    var l = lipLocal(tilt);
    return { x: cup.x + l[0], y: cup.y + l[1] };
  }
  // typical launch velocity of a drop leaving the lip (used by the spawner and by the aim guide)
  function launchV(t) { return { vx: 25 + 45 * Math.max(0, Math.cos(t)), vy: 15 + 70 * Math.max(0, Math.sin(t) - 0.2) }; }
  // where a drop leaving the lip now would cross the glass rim height (x), or null if the lip is below it
  function landing() {
    var lip = lipPos(), lv = launchV(tilt), top = glassTop();
    if (lip.y >= top) return null;
    var a = 0.5 * GRAV, b = lv.vy, c = lip.y - top, tt = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    return { x: lip.x + lv.vx * tt, tt: tt, lip: lip, lv: lv };
  }
  function glassTop() { return Lab.TABLE - GLASS.h; }
  function surfaceY() { return Lab.TABLE - 6 - fill * (GLASS.h - 12); }

  // ---------- update ----------
  function update(dt) {
    var t = Lab.target();
    if (keys.ArrowLeft) setManual(manual - 1.4 * dt);
    if (keys.ArrowRight) setManual(manual + 1.4 * dt);
    // hand roll: small deadzone, then a generous gain so a small wrist roll is a real tilt
    var rollTilt = Math.max(0, Math.min(2.2, (Input.sroll - 0.1) * 2.4));
    tiltTarget = Input.handActive ? rollTilt : manual;
    tilt += (tiltTarget - tilt) * (1 - Math.exp(-dt * 10));

    // the hand holds the cup between thumb (rim side) and fingers (base side), coming from the shoulder side so the
    // wrist never has to fold back; the cup follows the pointer, the wrist rolls with the tilt
    var cx = Math.max(70, Math.min(890, t.x)), cy = Math.min(t.y, Lab.TABLE - 62);
    var dxs = cx - Lab.SH.x; if (dxs > 50) side = 1; else if (dxs < -50) side = -1;
    baseRot = lerpAngle(baseRot, side * Math.PI / 2, 1 - Math.exp(-dt * 12));
    arm.updateGripper(true, dt, 0.7);
    arm.update(dt, { grasp: 1, cl: 1, hw: CUP_HW, mirror: side, rot: baseRot + tilt, free: tilt, tx: cx, ty: cy });
    var gp = arm.holdPoint(); cup.x = gp.x; cup.y = Math.min(gp.y, Lab.TABLE - 40);

    // pouring: anything above the tilted cup's capacity leaves through the lip
    var cap = capacity(tilt), excess = water - cap;
    if (state === 'play' && excess > 1e-5) {
      var flow = Math.min(0.03 + excess * 6, 0.05 + 0.55 * tilt);       // glass units per second, grows with tilt
      acc += dt * flow / UNIT;
      while (acc >= 1 && water - cap > 1e-5) {
        acc -= 1;
        var v = Math.min(UNIT, water - cap);
        water -= v;
        var lip = lipPos();
        var lv = launchV(tilt);
        drops.push({ x: lip.x, y: lip.y, v: v, vx: lv.vx + (Math.random() - 0.5) * 12, vy: lv.vy + Math.random() * 8 });
      }
      if (water < 1e-4) water = 0;
    } else acc = 0;

    // particles
    var gl = GLASS.x - GLASS.w / 2, gr = GLASS.x + GLASS.w / 2;
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      d.vy += GRAV * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      var inside = d.x > gl + 6 && d.x < gr - 6, onWall = d.x > gl - 5 && d.x < gr + 5 && !inside;
      if (d.y >= glassTop() && onWall) { spilled += d.v; drops.splice(i, 1); }
      else if (inside && d.y >= surfaceY()) { fill += d.v; drops.splice(i, 1); }
      else if (d.y >= Lab.TABLE) { spilled += d.v; drops.splice(i, 1); }
    }

    // result
    if (state === 'play') {
      var idle = !drops.length && excess <= 1e-5;
      if (fill > BAND[1] + 0.001) { state = 'over'; msg = 'Overpoured!'; }
      else if (idle && fill >= BAND[0]) { okTimer += dt; if (okTimer > 0.7) { state = 'win'; msg = 'Perfect pour!'; } }
      else okTimer = 0;
    }
  }

  // ---------- drawing ----------
  function cupPath(ctx) {
    ctx.beginPath(); ctx.moveTo(-TOP, -HH); ctx.lineTo(TOP, -HH); ctx.lineTo(BOT, HH); ctx.lineTo(-BOT, HH); ctx.closePath();
  }
  function drawCup(ctx) {
    ctx.save();
    ctx.translate(cup.x, cup.y); ctx.rotate(tilt);
    cupPath(ctx); ctx.fillStyle = 'rgba(215,230,255,.10)'; ctx.fill();
    if (water > 0.0005) {
      ctx.save(); cupPath(ctx); ctx.clip(); ctx.rotate(-tilt);
      var yS = surfaceLevel(tilt, Math.min(water, capacity(tilt)));
      ctx.fillStyle = 'rgba(64,170,255,.75)'; ctx.fillRect(-120, yS, 240, 240);
      ctx.fillStyle = 'rgba(200,250,255,.8)'; ctx.fillRect(-120, yS, 240, 2);
      ctx.restore();
    }
    cupPath(ctx); ctx.strokeStyle = Theme.colors().text; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = Theme.colors().accent2; ctx.fillRect(TOP - 6, -HH - 2, 12, 4);      // lip marker
    ctx.restore();
  }

  function draw(ctx) {
    Lab.drawScene(ctx);
    var gx = GLASS.x - GLASS.w / 2, top = glassTop();

    // aim guide: the path a drop from the lip would take; green when it lands inside the glass
    var L = landing(), over = false;
    if (L) {
      over = L.x > GLASS.x - GLASS.w / 2 + 10 && L.x < GLASS.x + GLASS.w / 2 - 10;
      ctx.strokeStyle = over ? 'rgba(77,255,154,.85)' : 'rgba(127,149,184,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.moveTo(L.lip.x, L.lip.y);
      for (var k = 1; k <= 12; k++) { var tk = L.tt * k / 12; ctx.lineTo(L.lip.x + L.lv.vx * tk, L.lip.y + L.lv.vy * tk + 0.5 * GRAV * tk * tk); }
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = over ? '#4dff9a' : Theme.colors().dim; ctx.beginPath(); ctx.arc(L.x, glassTop(), 4, 0, 7); ctx.fill();
    }

    // glass
    var fh = fill * (GLASS.h - 12);
    ctx.fillStyle = 'rgba(64,170,255,.6)'; ctx.fillRect(gx + 3, Lab.TABLE - 6 - fh, GLASS.w - 6, fh);
    var bandTop = Lab.TABLE - 6 - BAND[1] * (GLASS.h - 12), bandBot = Lab.TABLE - 6 - BAND[0] * (GLASS.h - 12);
    ctx.fillStyle = 'rgba(77,255,154,.18)'; ctx.fillRect(gx + 3, bandTop, GLASS.w - 6, bandBot - bandTop);
    var ly = Lab.TABLE - 6 - LINE * (GLASS.h - 12);
    ctx.strokeStyle = '#4dff9a'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]); ctx.beginPath(); ctx.moveTo(gx - 20, ly); ctx.lineTo(gx + GLASS.w + 20, ly); ctx.stroke(); ctx.setLineDash([]);
    Lab.text(ctx, 'TARGET', gx - 28, ly + 4, '#4dff9a', 'right');
    ctx.strokeStyle = Theme.colors().text; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx + 6, Lab.TABLE); ctx.lineTo(gx + GLASS.w - 6, Lab.TABLE); ctx.lineTo(gx + GLASS.w, top); ctx.stroke();

    // arm + hand holding the cup (cup sits inside the curled fingers)
    arm.draw(ctx, { held: drawCup });

    // water drops
    ctx.fillStyle = '#5ab8ff';
    drops.forEach(function (d) { ctx.beginPath(); ctx.arc(d.x, d.y, 2 + d.v / UNIT * 1.2, 0, 7); ctx.fill(); });

    Lab.text(ctx, 'FILL ' + Math.round(fill * 100) + '%   TILT ' + Math.round(tilt * 180 / Math.PI) + '°', 16, 26, Theme.colors().accent);
    if (state === 'play' && water < 0.001 && !drops.length && fill < BAND[0]) Lab.text(ctx, 'Cup is empty. Press "Refill cup".', Lab.W / 2, 110, Theme.colors().accent2, 'center');
    if (state === 'win') Lab.overlay(ctx, msg.toUpperCase(), 'Glass filled into the band. Press Reset to pour again.');
    if (state === 'over') Lab.overlay(ctx, msg.toUpperCase(), 'Press Reset and try again.');
  }

  function refill() { water = START; acc = 0; }

  Lab.modes.pour = {
    hint: 'Rotate hand to pour · fill to the line',
    help: 'Mouse: wheel, arrow keys or slider to tilt.',
    reset: reset, refill: refill, update: update, draw: draw,
    readout: function () { return ''; },
    // test hooks
    _setWater: function (v) { water = v; },
    _debug: function () { var f = Math.atan2(arm.wrist.y - arm.elbow.y, arm.wrist.x - arm.elbow.x); return { water: water, fill: fill, tilt: tilt, state: state, cap: capacity(tilt), side: side, wristRelDeg: Math.round(((arm.rot - tilt - Math.PI / 2 - f) * 180 / Math.PI + 540) % 360 - 180), wrist: arm.wrist, elbow: arm.elbow }; }
  };
})();
