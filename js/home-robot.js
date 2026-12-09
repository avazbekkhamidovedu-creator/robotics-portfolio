// Home hero background: a subtle particle / blueprint network behind the hero.
(function () {
  var reduce = window.REDUCE_MOTION;
  var bg = document.getElementById('heroBg'), visible = true;
  if (!bg || reduce) return;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(bg);
  var bx = bg.getContext('2d'), P = [], bw = 0, bh = 0, bdpr = Math.min(window.devicePixelRatio || 1, 2);
  function size() {
    var r = bg.getBoundingClientRect(); bw = r.width; bh = r.height;
    bg.width = bw * bdpr; bg.height = bh * bdpr; bx.setTransform(bdpr, 0, 0, bdpr, 0, 0);
    var n = Math.round(Math.min(46, bw * bh / 16000)); P = [];
    for (var i = 0; i < n; i++) P.push({ x: Math.random() * bw, y: Math.random() * bh, vx: (Math.random() - .5) * 14, vy: (Math.random() - .5) * 14, r: 1 + Math.random() * 1.6 });
  }
  size(); window.addEventListener('resize', size);
  var bl = performance.now();
  (function bgFrame(now) {
    requestAnimationFrame(bgFrame);
    var dt = Math.min(0.05, (now - bl) / 1000); bl = now;
    if (!visible || document.hidden) return;
    bx.clearRect(0, 0, bw, bh);
    P.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0 || p.x > bw) p.vx *= -1; if (p.y < 0 || p.y > bh) p.vy *= -1; });
    bx.lineWidth = 1;
    for (var i = 0; i < P.length; i++) {
      for (var j = i + 1; j < P.length; j++) {
        var d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
        if (d < 120) { bx.strokeStyle = 'rgba(53,224,255,' + (0.16 * (1 - d / 120)).toFixed(3) + ')'; bx.beginPath(); bx.moveTo(P[i].x, P[i].y); bx.lineTo(P[j].x, P[j].y); bx.stroke(); }
      }
      bx.fillStyle = i % 7 === 0 ? Theme.colors().rgba('accent2',.6) : Theme.colors().rgba('accent',.5);
      bx.beginPath(); bx.arc(P[i].x, P[i].y, P[i].r, 0, 7); bx.fill();
    }
  })(bl);
})();
