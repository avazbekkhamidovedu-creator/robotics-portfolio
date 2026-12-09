// Lab page: tabs, shared canvas, main loop. Experiments live in lab-arm / lab-pick / lab-pour.
(function () {
  var canvas = document.getElementById('stage');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Lab.W * dpr; canvas.height = Lab.H * dpr;
  ctx.scale(dpr, dpr);
  Input.bindPointer(canvas);

  var hint = document.getElementById('hint');
  var helpBtn = document.getElementById('helpBtn'), helpTip = document.getElementById('helpTip');
  var sliderRow = document.getElementById('sliderRow');
  var tiltVal = document.getElementById('tiltVal');
  var slider = document.getElementById('tiltSlider');
  var refillBtn = document.getElementById('refillBtn');
  var tabs = document.querySelectorAll('.tab');
  var current = 'arm';

  function select(name) {
    current = name; Lab.active = name;
    tabs.forEach(function (t) { t.setAttribute('aria-selected', t.dataset.mode === name ? 'true' : 'false'); });
    hint.textContent = Lab.modes[name].hint; helpTip.textContent = Lab.modes[name].help || ''; helpTip.hidden = true;
    sliderRow.classList.toggle('on', name === 'pour');
    refillBtn.hidden = name !== 'pour';
    Lab.modes[name].reset();
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { select(t.dataset.mode); }); });
  document.getElementById('resetBtn').addEventListener('click', function () { Lab.modes[current].reset(); });
  refillBtn.addEventListener('click', function () { if (Lab.modes[current].refill) Lab.modes[current].refill(); });
  helpBtn.addEventListener('click', function () { helpTip.hidden = !helpTip.hidden; });
  slider.addEventListener('input', function () { tiltVal.textContent = Math.round(slider.value * 180 / Math.PI) + '°'; });

  var last = performance.now(), ro = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    Input.update(dt);
    var m = Lab.modes[current];
    m.update(dt); m.draw(ctx);
    ro -= dt;
    if (ro <= 0) { tiltVal.textContent = Math.round(slider.value * 180 / Math.PI) + '°'; ro = 0.1; }
    requestAnimationFrame(frame);
  }
  select('arm');
  requestAnimationFrame(frame);
})();
