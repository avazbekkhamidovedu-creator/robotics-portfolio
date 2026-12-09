// ============================================================
//  Shared lab core (window.Lab): canvas size, scene drawing, the 2-link arm
//  with inverse kinematics, plus the "Arm Control" experiment.
// ============================================================
window.Lab = (function () {
  var W = 960, H = 540, TABLE = 470;
  var SH = { x: 480, y: 420 };           // shoulder pivot
  var L1 = 220, L2 = 200;                // link lengths
  var HAND_S = 80;                       // robot hand scale: px per palm unit (palm length = wrist -> middle MCP)
  var DEG = Math.PI / 180, WRIST_MAX = 80 * DEG;   // the hand can bend this far from the forearm line, either way
  var MIRROR_ANCHOR = { cam: { x: 0, y: -0.62 }, mouse: { x: 0, y: -1.55 } };   // hand-local point that sits on the crosshair
  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function lerpAngle(a, b, t) { return a + wrapPi(b - a) * t; }

  function Arm() {
    this.rot = Math.PI; this.hb = 0; this.thumbSide = 1; this.tsLatch = 1; this.open = 1; this.curls = [0, 0, 0, 0, 0];
    this.gw = 0; this.cl = 0; this.S = HAND_S; this.pts = RobotHand.synth(this.curls, 1);
    this.branch = 1; this.sgn = 1; this.flip = 1; this.q1 = -1; this.q2 = 1.5; this.t0 = 0;
    this.stepBranch(480, 200, 1);
    this.solve(480, 200);
    this.grab = { x: this.wrist.x, y: this.wrist.y + 100 };
  }
  // Elbow branch: always "elbow up" (the elbow sits above the shoulder->wrist line). The branch only changes when the
  // target crosses the shoulder column by a margin, and the switch is animated (no instant jump between IK solutions).
  Arm.prototype.stepBranch = function (tx, ty, dt) {
    var dx = tx - SH.x;
    if (dx > 40) this.branch = 1; else if (dx < -40) this.branch = -1;
    var d = this.branch - this.sgn;
    this.sgn = Math.abs(d) < 0.01 ? this.branch : this.sgn + d * (1 - Math.exp(-dt * 7));
    this.flip = this.branch;
  };
  // 2-link IK: put the wrist at (tx, ty). Geometry only; the elbow side comes from this.sgn.
  Arm.prototype.solve = function (tx, ty) {
    var dx = tx - SH.x, dy = ty - SH.y, d = Math.hypot(dx, dy) || 1;
    // soft clamp to the reachable ring: no hard stop at full extension, the target glides to the limit
    var rmax = L1 + L2 - 1, r0 = rmax * 0.9, dc = d;
    if (d > r0) dc = r0 + (rmax - r0) * Math.tanh((d - r0) / (rmax - r0));
    dc = Math.max(Math.abs(L1 - L2) + 4, dc);
    var ux = dx / d, uy = dy / d;
    var a = (dc * dc + L1 * L1 - L2 * L2) / (2 * dc), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    this.elbow = { x: SH.x + ux * a + uy * h * this.sgn, y: SH.y + uy * a - ux * h * this.sgn };
    this.wrist = { x: SH.x + ux * dc, y: SH.y + uy * dc };
    this.q1 = Math.atan2(this.elbow.y - SH.y, this.elbow.x - SH.x);
    this.q2 = wrapPi(Math.atan2(this.wrist.y - this.elbow.y, this.wrist.x - this.elbow.x) - this.q1);
  };
  // Direction the fingers point on screen for hand rotation `rot` (0 = up, PI = down).
  Arm.prototype.dir = function () { return { x: Math.sin(this.rot), y: -Math.cos(this.rot) }; };
  Arm.prototype.world = function (p) { return RobotHand.toWorld({ x: this.wrist.x, y: this.wrist.y, rot: this.rot, S: this.S }, p); };
  // Grab point: midpoint between the thumb tip and the index / middle tips of the hand AS RENDERED.
  Arm.prototype.holdPoint = function () { return this.world(RobotHand.grabLocal(this.pts)); };

  // Per-frame pose + IK. o: { grasp: 0..1 blend toward the claw, cl: 0..1 claw closing, hw: held object half width (palm units),
  // mirror: +-1 claw side, rot: claw rotation (default PI = fingers down), wristMax: rad, tx, ty: target override (px),
  // free: part of the rotation that is forearm roll (pour tilt), exempt from the wrist limit }
  // grasp 0 = pure mirror of the camera hand (or the mouse hand): fingers and angle from the landmarks.
  Arm.prototype.update = function (dt, o) {
    o = o || {};
    var t = (o.tx != null) ? { x: o.tx, y: o.ty } : Lab.target(), hand = Input.handActive, k;
    this.hb += ((hand ? 1 : 0) - this.hb) * (1 - Math.exp(-dt * 12));
    if (this.hb < 0.002) this.hb = 0;
    if (this.gw < 0.05) this.tsLatch = hand ? Input.thumbSide : this.branch;       // claw side follows the hand, frozen while gripping
    this.thumbSide = hand ? Input.thumbSide : this.branch;
    this.gw += ((o.grasp || 0) - this.gw) * (1 - Math.exp(-dt * 11)); if (this.gw < 0.003) this.gw = 0; if (this.gw > 0.997) this.gw = 1;
    this.cl += ((o.cl || 0) - this.cl) * (1 - Math.exp(-dt * 14));
    var w = this.gw * this.gw * (3 - 2 * this.gw);                                   // eased blend weight

    // shape: mirrored hand (camera landmarks or the mouse hand), blended toward the claw
    var src = RobotHand.synth(this.curls, this.thumbSide);
    if (this.hb > 0 && Input.hand.lm) src = RobotHand.lerpPts(src, Input.hand.lm, this.hb);
    if (w > 0) src = RobotHand.lerpPts(src, RobotHand.grasp(this.cl, o.hw || 0.275, o.mirror != null ? o.mirror : (this.tsLatch > 0 ? -1 : 1)), w);
    this.pts = src;

    // rotation: the real hand angle (mouse: fingers down), blended toward the claw rotation
    var rot = lerpAngle(lerpAngle(Math.PI, Input.handAngle, this.hb), o.rot != null ? o.rot : Math.PI, w);
    // anchor: the hand-local point that must land on the target (palm centre of the real hand / fingertips for the mouse; grab point in the claw)
    var ma = MIRROR_ANCHOR, am = { x: ma.mouse.x + (ma.cam.x - ma.mouse.x) * this.hb, y: ma.mouse.y + (ma.cam.y - ma.mouse.y) * this.hb };
    var gl = RobotHand.grabLocal(this.pts), an = { x: am.x + (gl.x - am.x) * w, y: am.y + (gl.y - am.y) * w };
    var ty = Math.min(t.y, TABLE - (30 - 6 * w));                                    // the grasp point stays above the table
    this.stepBranch(t.x, ty, dt);
    var lim = o.wristMax != null ? o.wristMax : WRIST_MAX;
    for (var it = 0; it < 4; it++) {
      var c = Math.cos(rot), s = Math.sin(rot);
      this.solve(t.x - (an.x * c - an.y * s) * this.S, ty - (an.x * s + an.y * c) * this.S);
      // wrist limit: the hand may not bend more than `lim` away from the forearm line (elbow -> wrist)
      var f = Math.atan2(this.wrist.y - this.elbow.y, this.wrist.x - this.elbow.x), fr = o.free || 0, rel = wrapPi(rot - fr - Math.PI / 2 - f);
      if (Math.abs(rel) <= lim + 1e-4) break;
      rot = f + Math.max(-lim, Math.min(lim, rel)) + Math.PI / 2 + fr;
      if (it === 3) this.solve(t.x - (an.x * Math.cos(rot) - an.y * Math.sin(rot)) * this.S, ty - (an.x * Math.sin(rot) + an.y * Math.cos(rot)) * this.S);
    }
    this.rot = rot;
    this.grab = this.holdPoint();
  };
  Arm.prototype.drive = function (dt, downW) { this.update(dt, {}); };
  Arm.prototype.shoulderDeg = function () { var a = -this.q1 * 180 / Math.PI; return Math.round(((a + 180) % 360 + 360) % 360 - 180); };
  Arm.prototype.elbowDeg = function () { return Math.round(Math.abs(this.q2) * 180 / Math.PI); };

  function link(ctx, a, b, w) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = Theme.colors().shade('#050b18'); ctx.lineWidth = w + 6; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = Theme.colors().shade('#17315f'); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = Theme.colors().rgba('accent',.55); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function joint(ctx, p, r) {
    ctx.fillStyle = Theme.colors().shade('#08122a'); ctx.strokeStyle = Theme.colors().accent2; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = Theme.colors().accent2; ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, 7); ctx.fill();
  }
  // opts: {noHand, held: function(ctx) drawn in world coords between the back and front parts of the hand}
  Arm.prototype.draw = function (ctx, opts) {
    opts = opts || {};
    // pedestal
    ctx.fillStyle = Theme.colors().shade('#12264a'); ctx.strokeStyle = Theme.colors().accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(SH.x - 60, TABLE); ctx.lineTo(SH.x - 36, SH.y + 14); ctx.lineTo(SH.x + 36, SH.y + 14); ctx.lineTo(SH.x + 60, TABLE); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = Theme.colors().steel;
    [-48, 48].forEach(function (o) { ctx.beginPath(); ctx.arc(SH.x + o, TABLE - 8, 3, 0, 7); ctx.fill(); });
    link(ctx, SH, this.elbow, 26);
    link(ctx, this.elbow, this.wrist, 20);
    joint(ctx, SH, 16); joint(ctx, this.elbow, 13);
    if (!opts.noHand) RobotHand.render(ctx, { x: this.wrist.x, y: this.wrist.y, rot: this.rot, S: this.S, pts: this.pts, held: opts.held, ball: true });
  };
  // Fingers always mirror the camera hand, each finger on its own (never overridden by a grab state).
  // Only when `holding` an object (Pick & Place) do they visibly close around it.
  Arm.prototype.updateGripper = function (grip, dt, forceCurl, holding) {
    var target;
    if (forceCurl != null) target = [forceCurl, forceCurl, forceCurl, forceCurl, forceCurl];
    else if (Input.handActive) target = Input.fingers.slice();
    else target = [grip ? 1 : 0, grip ? 1 : 0, grip ? 1 : 0, grip ? 1 : 0, grip ? 1 : 0];
    RobotHand.approach(this.curls, target, 1 - Math.exp(-dt * 14));
    var m = (this.curls[1] + this.curls[2] + this.curls[3] + this.curls[4]) / 4;
    this.open = 1 - m;
  };

  function drawScene(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, Theme.colors().shade('#0a1630')); g.addColorStop(1, Theme.colors().shade('#0c1d3d'));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = Theme.colors().rgba('accent',.07); ctx.lineWidth = 1; ctx.beginPath();
    for (var x = 0; x <= W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = 0; y <= H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // table
    ctx.fillStyle = Theme.colors().shade('#0d1b36'); ctx.fillRect(0, TABLE, W, H - TABLE);
    ctx.fillStyle = Theme.colors().accent; ctx.fillRect(0, TABLE, W, 2);
    ctx.save(); ctx.beginPath(); ctx.rect(0, TABLE + 2, W, 8); ctx.clip();
    ctx.fillStyle = Theme.colors().hazard; ctx.fillRect(0, TABLE + 2, W, 8);
    ctx.fillStyle = '#111';
    for (var s = -10; s < W; s += 24) { ctx.beginPath(); ctx.moveTo(s, TABLE + 10); ctx.lineTo(s + 12, TABLE + 10); ctx.lineTo(s + 22, TABLE + 2); ctx.lineTo(s + 10, TABLE + 2); ctx.fill(); }
    ctx.restore();
  }

  function text(ctx, str, x, y, color, align) {
    ctx.font = "13px 'JetBrains Mono', ui-monospace, monospace";
    ctx.fillStyle = color || Theme.colors().dim; ctx.textAlign = align || 'left'; ctx.fillText(str, x, y);
  }
  // crosshair where the hand / mouse points
  function drawTarget(ctx, x, y, grip) {
    var c = grip ? Theme.colors().accent2 : Theme.colors().accent;
    ctx.strokeStyle = c; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, grip ? 8 : 13, 0, 7); ctx.moveTo(x - 20, y); ctx.lineTo(x - 8, y); ctx.moveTo(x + 8, y); ctx.lineTo(x + 20, y); ctx.moveTo(x, y - 20); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 20); ctx.stroke();
  }
  function overlay(ctx, title, sub) {
    ctx.fillStyle = 'rgba(5,11,24,.78)'; ctx.fillRect(0, 150, W, 150);
    ctx.fillStyle = Theme.colors().accent2; ctx.fillRect(0, 150, W, 4); ctx.fillRect(0, 296, W, 4);
    ctx.font = "bold 34px 'JetBrains Mono', monospace"; ctx.fillStyle = Theme.colors().accent2; ctx.textAlign = 'center'; ctx.fillText(title, W / 2, 218);
    text(ctx, sub, W / 2, 252, Theme.colors().text, 'center');
  }

  return { W: W, H: H, TABLE: TABLE, SH: SH, HAND_S: HAND_S, Arm: Arm, drawScene: drawScene, text: text, drawTarget: drawTarget, overlay: overlay,
           modes: {}, target: function () { return { x: Input.sx * W, y: Input.sy * H }; } };
})();

// ---------- Experiment 1: Arm Control ----------
(function () {
  var arm = new Lab.Arm();
  Lab.modes.arm = {
    hint: 'Move your hand · fingers copy yours',
    help: 'Mouse: move to aim, hold click to curl the fingers.',
    reset: function () { arm = new Lab.Arm(); },
    update: function (dt) {
      var t = Lab.target();
      arm.update(dt, { grasp: 0 });
      arm.updateGripper(Input.grip, dt);
    },
    draw: function (ctx) {
      var t = Lab.target();
      Lab.drawScene(ctx);
      arm.draw(ctx);
      Lab.drawTarget(ctx, t.x, t.y, Input.grip);
      Lab.text(ctx, 'SHOULDER ' + arm.shoulderDeg() + '°  ELBOW ' + arm.elbowDeg() + '°', 16, 26, Theme.colors().accent);
      Lab.text(ctx, 'GRAB ' + (Input.grip ? 'ON' : 'off'), 16, 46, Input.grip ? Theme.colors().accent2 : Theme.colors().dim);
    },
    readout: function () { return ''; },
    _debug: function () { return { rot: arm.rot, wrist: arm.wrist, elbow: arm.elbow, branch: arm.branch }; }
  };
})();
