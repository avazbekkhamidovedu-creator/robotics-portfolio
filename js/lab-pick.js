// ============================================================
//  Experiment 2: Pick & Place. Grab blocks, drop them in the bin of the same color.
// ============================================================
(function () {
  var COLORS = { amber: '#ffc400', cyan: '#35e0ff', pink: '#ff5fa2' };   // game colors: named in the UI, so they stay fixed in every theme
  var BIN_X = [650, 760, 870], BIN_ORDER = ['amber', 'cyan', 'pink'];
  var BIN_W = 80, WALL = 8, BIN_H = 70, B = 44, TIME = 60, G = 1400;
  var BLOCK_COLORS = ['amber', 'cyan', 'pink', 'cyan', 'pink', 'amber'];

  var arm, blocks, held, prevGrip, GRAB_R = 62, GRAB_R_HAND = 95, GRACE = 0.5, score, timeLeft, started, over, msg, msgT;

  function reset() {
    arm = new Lab.Arm();
    blocks = BLOCK_COLORS.map(function (c, i) {
      var x = 110 + i * 56;
      return { c: c, x: x, y: Lab.TABLE - B / 2, hx: x, vy: 0, ang: 0, ox: 0, oy: 0, state: 'table' };
    });
    held = null; prevGrip = false; score = 0; timeLeft = TIME; started = false; over = false; msg = ''; msgT = 0;
  }
  reset();

  function say(s) { msg = s; msgT = 1.6; }

  function binAt(x) {
    for (var i = 0; i < 3; i++) if (Math.abs(x - BIN_X[i]) < BIN_W / 2 + WALL) return i;
    return -1;
  }

  function update(dt) {
    var t = Lab.target();
    // claw blend: when the hand is within ~120 px above a block on the table, or carrying one, it eases into the grasp pose
    // (fingers down, thumb one side / fingers the other, wrapping the block); otherwise it mirrors the real / mouse hand.
    var near = 0;
    if (!over) blocks.forEach(function (b) { if (b.state === 'table' && Math.abs(t.x - b.x) < 85 && b.y - t.y > -35 && b.y - t.y < 145) near = 1; });
    var grip = Input.grip && !over;
    arm.update(dt, { grasp: held ? 1 : near, cl: (grip || held) ? 1 : 0, hw: B / 2 / Lab.HAND_S });
    arm.updateGripper(Input.grip, dt, null, !!held);
    if (msgT > 0) msgT -= dt;

    var hp = arm.holdPoint(), cx = hp.x, cy = hp.y;                  // grab point: between the thumb tip and the finger tips of the rendered hand
    var radius = Input.handActive ? GRAB_R_HAND : GRAB_R;
    // mouse: grab on the click only. hand: for GRACE seconds after closing, so closing a hair early still picks it up
    var canGrab = grip && !held && (!prevGrip || (Input.handActive && (performance.now() - Input.gripSince) / 1000 < GRACE));
    if (canGrab) {
      var best = null, bd = radius;
      blocks.forEach(function (b) {
        if (b.state !== 'table') return;
        var d = Math.hypot(b.x - cx, b.y - cy);
        if (d < bd) { bd = d; best = b; }
      });
      if (best) { held = best; best.state = 'held'; best.ox = best.x - cx; best.oy = best.y - cy; if (!started) started = true; }
    }
    if (!grip && held) { held.state = 'falling'; held.vy = 0; held = null; }
    prevGrip = grip;
    if (held) {                                                       // the block glides into the grip, then rides between thumb and fingers
      var gk = Math.exp(-dt * 14); held.ox *= gk; held.oy *= gk;
      held.x = cx + held.ox; held.y = Math.min(cy + held.oy, Lab.TABLE - B / 2);
      held.ang = Math.atan2(Math.sin(arm.rot - Math.PI), Math.cos(arm.rot - Math.PI)) * arm.gw;                                    // rigid in the hand
    }

    if (started && !over) {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; over = true; if (held) { held.state = 'falling'; held = null; } }
    }

    blocks.forEach(function (b) {
      if (b.state !== 'falling') return;
      b.vy += G * dt; b.y += b.vy * dt; b.ang *= Math.exp(-dt * 9);
      var bi = binAt(b.x);
      var inner = bi >= 0 && Math.abs(b.x - BIN_X[bi]) <= BIN_W / 2 - B / 2 + 14;
      var floor = Lab.TABLE - B / 2 - (inner ? 6 : 0);
      if (b.y >= floor) {
        b.y = floor; b.vy = 0;
        if (inner) {
          b.x = BIN_X[bi] + Math.max(-14, Math.min(14, b.x - BIN_X[bi]));
          if (BIN_ORDER[bi] === b.c) { b.state = 'done'; score++; say('Nice!'); if (score === blocks.length) { over = true; msg = ''; } }
          else { say('Wrong bin!'); b.state = 'return'; b.timer = 0.6; }
        } else {
          if (bi >= 0) b.x = BIN_X[bi] + (b.x < BIN_X[bi] ? -1 : 1) * (BIN_W / 2 + WALL + B / 2 + 2);   // slide off the bin wall
          b.state = 'table'; b.hx = b.x;
        }
      }
    });
    blocks.forEach(function (b) {
      if (b.state === 'return') { b.timer -= dt; if (b.timer <= 0) { b.state = 'table'; b.x = b.hx; b.y = Lab.TABLE - B / 2; } }
    });
  }

  function drawBlock(ctx, b, glow) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.ang || 0);
    ctx.fillStyle = COLORS[b.c]; ctx.strokeStyle = Theme.colors().shade('#050b18'); ctx.lineWidth = 2;
    if (glow) { ctx.shadowColor = COLORS[b.c]; ctx.shadowBlur = 14; }
    ctx.fillRect(-B / 2, -B / 2, B, B); ctx.shadowBlur = 0;
    ctx.strokeRect(-B / 2, -B / 2, B, B);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-B / 2 + 6, -B / 2 + 6, B - 12, B - 12);
    ctx.restore();
  }

  function draw(ctx) {
    Lab.drawScene(ctx);
    // bins
    BIN_X.forEach(function (x, i) {
      var c = COLORS[BIN_ORDER[i]], top = Lab.TABLE - BIN_H - 6;
      ctx.fillStyle = 'rgba(5,11,24,.7)'; ctx.fillRect(x - BIN_W / 2, top, BIN_W, BIN_H);
      ctx.fillStyle = c; ctx.fillRect(x - BIN_W / 2 - WALL, top, WALL, BIN_H + 6); ctx.fillRect(x + BIN_W / 2, top, WALL, BIN_H + 6); ctx.fillRect(x - BIN_W / 2 - WALL, Lab.TABLE - 6, BIN_W + WALL * 2, 6);
      Lab.text(ctx, BIN_ORDER[i].toUpperCase(), x, top - 8, c, 'center');
    });
    blocks.forEach(function (b) { if (b.state !== 'held' && b.state !== 'done') drawBlock(ctx, b); });
    blocks.forEach(function (b) { if (b.state === 'done') drawBlock(ctx, b); });
    arm.draw(ctx, { held: held ? function (c) { drawBlock(c, held, true); } : null });
    var t = Lab.target();
    Lab.drawTarget(ctx, t.x, t.y, Input.grip);
    Lab.text(ctx, 'SCORE ' + score + '/' + blocks.length + '   TIME ' + timeLeft.toFixed(0) + 's', 16, 26, timeLeft < 10 && started ? '#ff5fa2' : '#4dff9a');
    if (msgT > 0) Lab.text(ctx, msg, arm.wrist.x, arm.wrist.y - 60, Theme.colors().accent2, 'center');
    if (over) {
      if (score === blocks.length) Lab.overlay(ctx, 'ALL SORTED!', 'Time: ' + (TIME - timeLeft).toFixed(1) + 's. Press Reset to go again.');
      else Lab.overlay(ctx, 'TIME UP', 'Score ' + score + ' / ' + blocks.length + '. Press Reset to try again.');
    }
  }

  Lab.modes.pick = {
    hint: 'Pinch to grab · drop in matching bin',
    help: 'Mouse: hold click to grab. 60 s, starts on first grab.',
    reset: reset, update: update, draw: draw,
    readout: function () { return ''; },
    _debug: function () { var f = Math.atan2(arm.wrist.y - arm.elbow.y, arm.wrist.x - arm.elbow.x); return { held: held && held.c, gw: arm.gw, cl: arm.cl, rot: arm.rot, wristRelDeg: Math.round(((arm.rot - Math.PI / 2 - f) * 180 / Math.PI + 540) % 360 - 180), score: score, grab: arm.grab, wrist: arm.wrist, elbow: arm.elbow, branch: arm.branch, sgn: arm.sgn, blocks: blocks.map(function (b) { return [b.c, b.state, Math.round(b.x), Math.round(b.y)]; }) }; }
  };
})();
