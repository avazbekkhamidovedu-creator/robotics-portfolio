// ============================================================
//  INPUT: one object (window.Input) that every experiment reads.
//   sx, sy   : smoothed target position, 0..1 across the canvas
//   grip     : true while pinching / making a fist (hand) or mouse button down
//   sroll    : filtered hand angle in radians (0 = fingers up, + = fingers tilted right, as seen in the mirrored preview)
//   handAngle: same value (alias, wrapped to -PI..PI); thumbSide: +1 / -1 thumb side of the robot hand in its own frame
//   fingers  : smoothed curl per finger [thumb, index, middle, ring, pinky], 0 open .. 1 curled
//  Mouse/touch always works; the hand overrides it while a hand is visible.
//  The camera loop lives here (not in a tab), so it feeds all three experiments.
// ============================================================
(function () {
  // Pinned @mediapipe/tasks-vision release. The module, wasm fileset and model URLs below were checked to resolve.
  var MP_VER = '0.10.14';
  var MP_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + MP_VER;
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  // Use the middle of the camera frame so you do not have to reach the image edges.
  var REGION = { x0: 0.15, x1: 0.85, y0: 0.15, y1: 0.85 };

  var CW = 960, CH = 540;            // canvas space the One Euro filters work in
  var HOLD_MS = 300;                 // keep the last hand pose this long after tracking is lost
  var GRIP_DEBOUNCE_MS = 80;         // grip state must be stable this long before it switches
  // One Euro filter parameters (tuned for canvas pixels / radians / 0..1 curls)
  var F_POS = { minCutoff: 1.2, beta: 0.03, dCutoff: 1.0 };
  var F_ANG = { minCutoff: 1.5, beta: 0.8, dCutoff: 1.0 };
  var F_CURL = { minCutoff: 3.0, beta: 0.1, dCutoff: 1.0 };
  var F_SHAPE = { minCutoff: 1.7, beta: 3.0, dCutoff: 1.0 };   // landmarks in palm units: smooth at rest, near-zero lag when fingers move

  var Input = window.Input = {
    sx: 0.5, sy: 0.3, sroll: 0, handAngle: 0, thumbSide: 1, grip: false, gripSince: 0, handActive: false, simulate: false,
    fingers: [0, 0, 0, 0, 0],
    mouse: { x: 0.5, y: 0.3, down: false },
    hand: { x: 0.5, y: 0.5, grip: false, gripWant: false, wantSince: 0, angle: 0, label: '', at: 0, curls: [0, 0, 0, 0, 0], lm: null },
    stats: { fps: 0, ms: 0 },
    params: { pos: F_POS, ang: F_ANG, curl: F_CURL }
  };

  // ---------- One Euro filter (Casiez et al.): smooth when slow, low latency when fast. Time-based. ----------
  function OneEuro(p) { this.p = p; this.t = null; this.x = 0; this.dx = 0; }
  OneEuro.prototype.reset = function () { this.t = null; };
  OneEuro.prototype.filter = function (v, t) {
    if (this.t === null) { this.t = t; this.x = v; this.dx = 0; return v; }
    var dt = Math.max(1e-3, t - this.t); this.t = t;
    var ad = 1 / (1 + (1 / (2 * Math.PI * this.p.dCutoff)) / dt);
    this.dx += ad * ((v - this.x) / dt - this.dx);
    var cut = this.p.minCutoff + this.p.beta * Math.abs(this.dx);
    this.x += (1 / (1 + (1 / (2 * Math.PI * cut)) / dt)) * (v - this.x);
    return this.x;
  };
  var fx = new OneEuro(F_POS), fy = new OneEuro(F_POS), fa = new OneEuro(F_ANG);
  var fc = [0, 1, 2, 3, 4].map(function () { return new OneEuro(F_CURL); });
  var shapeF = []; for (var si = 0; si < 63; si++) shapeF.push(new OneEuro(F_SHAPE));
  var rawAng = 0, rawAngSet = false;
  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  var camBtn = document.getElementById('camBtn');
  var statusEl = document.getElementById('camStatus');
  var led = document.getElementById('camLed');
    var preview = document.getElementById('preview');
  var pctx = preview.getContext('2d');
  var video = null, stream = null, landmarker = null;
  var running = false, starting = false, token = 0, lastVideoT = -1, lastTs = 0;

  // ---------- camera gate overlay over the lab canvas ----------
  var gate = document.getElementById('camGate'), gateMsg = document.getElementById('camGateMsg');
  var gateSpin = document.getElementById('camGateSpin'), gateState = document.getElementById('camGateState');
  var gateBtn = document.getElementById('camGateBtn'), gateMouse = document.getElementById('camGateMouse');
  var mouseOnly = false;
  try { mouseOnly = sessionStorage.getItem('labMouse') === '1'; } catch (e) {}
  var GATE_TEXT = {
    waiting: 'Waiting for permission…',
    loading: 'Loading hand model…',
    denied: 'Camera is blocked. Click the camera or lock icon in the address bar, set Camera to Allow, then press Enable camera.',
    nocam: 'No camera found. Connect one, then press Enable camera.',
    busy: 'Camera is busy. Close other apps using it, then press Enable camera.',
    insecure: 'Camera needs https or localhost.',
    model: 'Hand model failed to load. Check your connection and press Enable camera.',
    error: 'Camera error. Press Enable camera to try again.'
  };
  // phase: waiting | loading | denied | nocam | busy | insecure | model | error | on (hidden) | stopped (hidden, user choice)
  function setGate(phase) {
    var show = !mouseOnly && phase !== 'on' && phase !== 'stopped';
    gate.hidden = !show;
    if (!show) return;
    var busy = phase === 'waiting' || phase === 'loading';
    gateMsg.textContent = GATE_TEXT[phase] || '';
    gateSpin.hidden = !busy;
    gateState.classList.toggle('err', !busy);
    gateBtn.disabled = busy;
  }
  gateBtn.addEventListener('click', function () { startCamera(); });
  gateMouse.addEventListener('click', function () {
    mouseOnly = true; gate.hidden = true;
    try { sessionStorage.setItem('labMouse', '1'); } catch (e) {}
    var c = document.getElementById('stage'); if (c) c.focus({ preventScroll: true });
  });

  function setStatus(text, ledClass) {
    statusEl.textContent = text;
    led.className = 'led ' + (ledClass || 'off');
  }

  // ---------- mouse / touch ----------
  Input.bindPointer = function (canvas) {
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      Input.mouse.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      Input.mouse.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    }
    canvas.addEventListener('pointermove', pos);
    canvas.addEventListener('pointerdown', function (e) { pos(e); Input.mouse.down = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} canvas.focus({ preventScroll: true }); });
    canvas.addEventListener('pointerup', function () { Input.mouse.down = false; });
    canvas.addEventListener('pointercancel', function () { Input.mouse.down = false; });
  };

  // ---------- per-frame update ----------
  // Hand values are already One Euro filtered when a camera frame arrives, so they are used as-is (no extra lerp).
  // Only the mouse path keeps its simple smoothing.
  Input.update = function (dt) {
    var now = performance.now(), h = Input.hand;
    var handOn = (running || Input.simulate) && now - h.at < HOLD_MS;
    Input.handActive = handOn;
    if (handOn) {
      // debounce the grip: the wanted state must hold for GRIP_DEBOUNCE_MS before it switches
      if (h.gripWant !== h.grip) {
        if (!h.wantSince) h.wantSince = now;
        else if (now - h.wantSince >= GRIP_DEBOUNCE_MS) { h.grip = h.gripWant; h.wantSince = 0; }
      } else h.wantSince = 0;
      Input.sx = h.x; Input.sy = h.y;
      Input.sroll = Input.handAngle = h.angle;
      for (var i = 0; i < 5; i++) Input.fingers[i] = h.curls[i];
    } else {
      h.grip = false; h.gripWant = false; h.wantSince = 0;          // hand lost for > HOLD_MS: release
      var k = 1 - Math.exp(-dt * 14);
      Input.sx += (Input.mouse.x - Input.sx) * k;
      Input.sy += (Input.mouse.y - Input.sy) * k;
      Input.sroll += (0 - Input.sroll) * (1 - Math.exp(-dt * 10));
      Input.handAngle = Input.sroll;
      for (var j = 0; j < 5; j++) Input.fingers[j] += ((Input.mouse.down ? 1 : 0) - Input.fingers[j]) * (1 - Math.exp(-dt * 16));
    }
    var g = handOn ? h.grip : Input.mouse.down;
    if (g && !Input.grip) Input.gripSince = now;
    Input.grip = g;
  };

  // ---------- hand geometry ----------
  var CONNS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  var FINGER_IDX = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];   // MCP, PIP, DIP, TIP
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }
  var aspect = 4 / 3;
  function dist(a, b) { return Math.hypot((a.x - b.x) * aspect, a.y - b.y); }
  // ---- 3D helpers. Points are {x,y,z} in one consistent metric-ish unit (world landmarks, or image landmarks rescaled). ----
  function d3(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  // bend angle (radians, 0 = straight) between segment a->b and segment b->c
  function bend(a, b, c) {
    var ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - b.x, vy = c.y - b.y, vz = c.z - b.z;
    var d = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1e-6;
    return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / d)));
  }
  var DEG = Math.PI / 180;
  // Per-finger curl 0..1 from that finger's OWN joints only (no averaging, no neighbour input).
  //   index..pinky: sum of the bends at MCP, PIP and DIP; ~15 deg total = straight (0), ~200 deg = fully curled (1).
  //   thumb: bends at MCP and IP, blended with the thumb tip distance to the index MCP relative to palm size.
  function fingerCurls(P, size) {
    var out = [0, 0, 0, 0, 0];
    for (var f = 0; f < 4; f++) {
      var id = FINGER_IDX[f];
      var tot = bend(P[0], P[id[0]], P[id[1]]) + bend(P[id[0]], P[id[1]], P[id[2]]) + bend(P[id[1]], P[id[2]], P[id[3]]);
      out[f + 1] = clamp01((tot / DEG - 15) / (200 - 15));
    }
    var tb = (bend(P[1], P[2], P[3]) + bend(P[2], P[3], P[4])) / DEG;     // MCP + IP bend
    var tBend = clamp01((tb - 10) / (85 - 10));
    var tDist = clamp01((0.95 - d3(P[4], P[5]) / size) / (0.95 - 0.3));     // tip -> index MCP, in palm sizes
    out[0] = clamp01(tBend * 0.5 + tDist * 0.5);
    return out;
  }

  // Turn one set of 21 landmarks (raw camera image coordinates, 0..1) into filtered hand state.
  // tSec: timestamp in seconds. label: MediaPipe handedness ('Left' / 'Right', optional).
  function processLandmarks(lm, label, tSec, world) {
    var h = Input.hand, now = performance.now();
    if (now - h.at > HOLD_MS) {                       // (re)acquired after a gap: start the filters fresh
      fx.reset(); fy.reset(); fa.reset(); fc.forEach(function (f) { f.reset(); }); shapeF.forEach(function (f) { f.reset(); }); rawAngSet = false;
      h.grip = false; h.gripWant = false; h.wantSince = 0;
    }
    // metric points: world landmarks if present, else image landmarks rescaled to one unit (x and z are width-relative)
    var P = world && world.length >= 21 ? world : lm.map(function (q) { return { x: q.x * aspect, y: q.y, z: (q.z || 0) * aspect }; });
    var size = d3(P[0], P[9]) || 0.1;                 // hand size: wrist -> middle MCP
    // in-plane hand direction in the MIRRORED view (what the preview shows): wrist -> middle MCP.
    // angle 0 = fingers up, +PI/2 = fingers pointing right. Unwrap so the filter never sees a 2*PI jump.
    var vx = (lm[0].x - lm[9].x) * aspect, vy = lm[9].y - lm[0].y;
    var raw = Math.atan2(vx, -vy);
    if (!rawAngSet) { rawAng = raw; rawAngSet = true; } else rawAng += wrapPi(raw - rawAng);
    h.angle = wrapPi(fa.filter(rawAng, tSec));
    // hand-local shape: translate by the wrist, divide by palm size, mirror x, un-rotate by the hand angle, z + toward the camera
    var cs = Math.cos(rawAng), sn = Math.sin(rawAng), L = h.lm || (h.lm = []);
    for (var n = 0; n < 21; n++) {
      var qx = -(P[n].x - P[0].x) / size, qy = (P[n].y - P[0].y) / size, qz = -(P[n].z - P[0].z) / size;
      var o = L[n] || (L[n] = { x: 0, y: 0, z: 0 });
      o.x = shapeF[n * 3].filter(qx * cs + qy * sn, tSec); o.y = shapeF[n * 3 + 1].filter(-qx * sn + qy * cs, tSec); o.z = shapeF[n * 3 + 2].filter(qz, tSec);
    }
    // curls, pinch and fist all read the SAME filtered landmarks (size = 1 in palm units)
    var curls = fingerCurls(L, 1);
    for (var i = 0; i < 5; i++) h.curls[i] = clamp01(fc[i].filter(curls[i], tSec));
    var c = h.curls;
    var dTI = d3(L[4], L[8]), dTM = d3(L[4], L[12]);
    // pinch: thumb tip on the INDEX tip (the index must be what touches, not the middle finger)
    var idxTouch = dTM > dTI * 1.15;
    var pinchOn = dTI < 0.3 && idxTouch, pinchKeep = dTI < 0.45 && idxTouch;
    // fist: ALL four non-thumb fingers curled (min, not average): 3 up + 2 down is never a grab
    var minC = Math.min(c[1], c[2], c[3], c[4]);
    var fistOn = minC > 0.6, fistKeep = minC > 0.45;
    h.pinchRatio = dTI; h.fistMin = minC;
    h.gripWant = h.gripWant ? (pinchKeep || fistKeep) : (pinchOn || fistOn);   // hysteresis; debounce is in Input.update
    // aim with the palm centre (stable while the fingers curl), mirrored so moving right moves the robot right
    var px = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5, py = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;
    h.x = clamp01(fx.filter(clamp01(((1 - px) - REGION.x0) / (REGION.x1 - REGION.x0)) * CW, tSec) / CW);
    h.y = clamp01(fy.filter(clamp01((py - REGION.y0) / (REGION.y1 - REGION.y0)) * CH, tSec) / CH);
    // thumb side in the robot hand's own frame: which side of the pinky-MCP the index-MCP sits on, in the mirrored view
    var ix = (lm[17].x - lm[5].x) * aspect, iy = lm[5].y - lm[17].y;
    var s = ix * Math.cos(h.angle) + iy * Math.sin(h.angle);
    if (s > 0.25 * size) Input.thumbSide = 1;
    else if (s < -0.25 * size) Input.thumbSide = -1;
    else if (!h.at || now - h.at > HOLD_MS) Input.thumbSide = label === 'Left' ? -1 : 1;   // ambiguous (edge-on): MediaPipe labels a mirrored view, a real right hand reads 'Left'
    h.label = label || '';
    h.at = now;
    return h;
  }
  Input.feedLandmarks = function (lm, label, world) { return processLandmarks(lm, label, performance.now() / 1000, world); };   // test hook (set Input.simulate = true)

  // tiny debug overlay: 5 bars (thumb..pinky) of the per-finger curl, bottom-left of the preview
  function drawBars() {
    var h = Input.hand, W = preview.width, H = preview.height;
    for (var i = 0; i < 5; i++) {
      var x = 6 + i * 9;
      pctx.fillStyle = 'rgba(5,11,24,.7)'; pctx.fillRect(x, H - 30, 7, 26);
      pctx.fillStyle = h.gripWant ? '#ff5fa2' : '#ffc400'; var v = Math.round(26 * h.curls[i]); pctx.fillRect(x, H - 4 - v, 7, v);
    }
  }
  Input.drawBars = drawBars;

  var lastFrameAt = 0, lastStatusAt = 0;
  function handleResult(res, detMs) {
    var now = performance.now();
    if (lastFrameAt) { var inst = 1000 / Math.max(1, now - lastFrameAt); Input.stats.fps += (inst - Input.stats.fps) * 0.1; }
    lastFrameAt = now; Input.stats.ms += (detMs - Input.stats.ms) * 0.1;
    var perf = Math.round(Input.stats.fps) + ' fps';
    pctx.save();
    pctx.clearRect(0, 0, preview.width, preview.height);
    pctx.translate(preview.width, 0); pctx.scale(-1, 1);          // mirrored preview
    pctx.drawImage(video, 0, 0, preview.width, preview.height);
    if (res && res.landmarks && res.landmarks.length) {
      var lm = res.landmarks[0], W = preview.width, H = preview.height, h = Input.hand;
      var label = res.handedness && res.handedness[0] && res.handedness[0][0] ? res.handedness[0][0].categoryName : '';
      processLandmarks(lm, label, now / 1000, res.worldLandmarks && res.worldLandmarks[0]);
      if (now - lastStatusAt > 200) { lastStatusAt = now; setStatus('Tracking · ' + perf, 'green'); }
      // draw the skeleton (image is mirrored by the transform above)
      pctx.strokeStyle = '#35e0ff'; pctx.lineWidth = 2;
      CONNS.forEach(function (c) { pctx.beginPath(); pctx.moveTo(lm[c[0]].x * W, lm[c[0]].y * H); pctx.lineTo(lm[c[1]].x * W, lm[c[1]].y * H); pctx.stroke(); });
      lm.forEach(function (p, k) {
        pctx.fillStyle = (k === 4 || k === 8) ? (h.gripWant ? '#ff5fa2' : '#ffc400') : '#ffffff';
        pctx.beginPath(); pctx.arc(p.x * W, p.y * H, (k === 4 || k === 8) ? 5 : 3, 0, 7); pctx.fill();
      });
      // active region box
      pctx.strokeStyle = 'rgba(255,196,0,.45)'; pctx.setLineDash([4, 4]);
      pctx.strokeRect(REGION.x0 * W, REGION.y0 * H, (REGION.x1 - REGION.x0) * W, (REGION.y1 - REGION.y0) * H); pctx.setLineDash([]);
    } else if (now - lastStatusAt > 200) {
      // do NOT drop the grip here: Input.update releases only after HOLD_MS without a hand
      lastStatusAt = now;
      var held = now - Input.hand.at < HOLD_MS;
      setStatus(held ? 'Hand lost' : 'Show your hand', 'amber');
    }
    pctx.restore();
    drawBars();
  }

  function loop() {
    if (!running) return;
    // only run the detector when the camera delivered a NEW frame, with strictly increasing timestamps
    if (video.readyState >= 2 && video.videoWidth && video.currentTime !== lastVideoT) {
      lastVideoT = video.currentTime;
      aspect = video.videoWidth / video.videoHeight;
      lastTs = Math.max(performance.now(), lastTs + 1);
      try { var t0 = performance.now(); var res = landmarker.detectForVideo(video, lastTs); handleResult(res, performance.now() - t0); } catch (e) { console.warn('detectForVideo failed', e); }
    }
    requestAnimationFrame(loop);
  }

  async function loadModel() {
    var vision = await import(MP_URL + '/vision_bundle.mjs');
    var files = await vision.FilesetResolver.forVisionTasks(MP_URL + '/wasm');
    var opts = { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1,
                 minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 };
    try { return await vision.HandLandmarker.createFromOptions(files, opts); }
    catch (e) {
      console.warn('GPU delegate failed, falling back to CPU', e);
      opts.baseOptions.delegate = 'CPU';
      return await vision.HandLandmarker.createFromOptions(files, opts);
    }
  }

  function stopCamera(msg, kind, phase) {
    token++; running = false;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    if (video) { video.pause(); video.srcObject = null; }
    Input.hand.grip = false; Input.hand.gripWant = false; Input.hand.at = 0; lastFrameAt = 0;
    pctx.clearRect(0, 0, preview.width, preview.height);
    camBtn.textContent = 'Start camera';
    setStatus(msg || 'Camera off', kind || 'off');
    setGate(phase || 'stopped');
  }

  function explain(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera blocked: allow it in the address bar';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera found';
    if (n === 'NotReadableError' || n === 'AbortError') return 'Camera busy: close other apps using it';
    if (n === 'NoCamera') return 'Camera needs https or localhost';
    return 'Camera error (' + (n || 'unknown') + ')';
  }

  function phaseFor(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'denied';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'nocam';
    if (n === 'NotReadableError' || n === 'AbortError') return 'busy';
    if (n === 'NoCamera') return 'insecure';
    return 'error';
  }

  async function startCamera() {
    if (starting || running) return;
    starting = true; camBtn.textContent = 'Stop camera';
    var my = ++token;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw { name: 'NoCamera' };
      setStatus('Allow camera…', 'amber'); setGate('waiting');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
      } catch (e) {
        if (e && e.name === 'OverconstrainedError') stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        else throw e;
      }
      if (my !== token) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; return; }
      video = video || document.createElement('video');
      video.playsInline = true; video.muted = true; video.srcObject = stream;
      await video.play();
      if (!landmarker) {
        setStatus('Loading model…', 'amber'); setGate('loading');
        try { landmarker = await loadModel(); }
        catch (e) { console.warn('model load failed', e); stopCamera('Model failed to load (offline?)', 'red', 'model'); return; }
      }
      if (my !== token) return;                                      // user pressed Stop while loading
      running = true; lastVideoT = -1;
      camBtn.textContent = 'Stop camera';
      setStatus('Show your hand', 'amber'); setGate('on');
      loop();
    } catch (e) {
      if (my === token) stopCamera(explain(e), 'red', phaseFor(e));
    } finally { starting = false; }
  }

  camBtn.addEventListener('click', function () { if (running || starting) stopCamera(); else startCamera(); });
  if (!mouseOnly) startCamera();       // ask for the camera right away
  window.addEventListener('pagehide', function () { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); });
})();
