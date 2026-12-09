// ============================================================
//  EDIT YOUR PROJECTS HERE
//  status:    'idea' | 'progress' | 'done'
//  progress:  0-100
//  slug:      unique url id -> project.html?id=<slug>
//  updated:   'YYYY-MM-DD' (shown as "Last updated 3 days ago")
//  icon:      'arm' | 'rover' | 'quadruped' | 'drone' | 'hand' | 'cart'  (also picks the built-in demo animation)
//  video:     optional, e.g. 'media/arm.mp4'. If set and the file exists it plays muted on loop on the card and project page;
//             otherwise (or when null) the built-in silent canvas animation is shown. Drop files in media/.
//  featured:  true = shown in "Featured projects" on the home page
//  problem / built / how: the explanation on the project page
//  specs:     key facts list;  links: { github, writeup } ('' = placeholder)
// ============================================================
var PROJECTS = [
  { slug: '6dof-robot-arm', updated: '2026-12-07', title: '6-DOF Robot Arm', icon: 'arm', status: 'done', progress: 100, featured: true, video: null,
    desc: 'Desktop arm with six servo joints, inverse kinematics and a camera on the wrist.',
    problem: 'Cheap hobby arms wobble and are hard to aim: you set angles by hand instead of saying where the gripper should go.',
    built: 'A six-servo desktop arm with a camera on the wrist. You give it a point in space and it moves there.',
    how: 'Inverse kinematics turns the target point into joint angles. A PID loop keeps each servo smooth, and the wrist camera finds the object to reach.',
    tags: ['ROS', 'Python', 'CAD'],
    specs: [['Degrees of freedom', '6'], ['Actuators', '6 servos'], ['Sensors', 'Wrist camera, joint encoders'], ['Controller', 'Raspberry Pi + servo driver']],
    links: { github: '', writeup: '' } },
  { slug: 'line-following-rover', updated: '2026-11-19', title: 'Line-Following Rover', icon: 'rover', status: 'done', progress: 100, featured: true, video: null,
    desc: 'Small two-wheel rover that follows a taped track with IR sensors and a PID loop.',
    problem: 'A robot that only turns left or right when it loses the line jitters and falls off sharp curves.',
    built: 'A small two-wheel rover with a row of five infrared sensors that glides along a taped track.',
    how: 'The sensors give a position error from the line. A PID controller turns that error into a speed difference between the two wheels, so the rover steers smoothly.',
    tags: ['Arduino', 'PID', 'C++'],
    specs: [['Drive', '2 wheels + caster'], ['Sensors', '5x IR reflectance array'], ['Controller', 'Arduino Nano, PID @ 200 Hz'], ['Top speed', '0.6 m/s']],
    links: { github: '', writeup: '' } },
  { slug: 'quadruped-walker', updated: '2026-11-28', title: 'Quadruped Walker', icon: 'quadruped', status: 'done', progress: 100, video: null,
    desc: 'Four-legged walking robot with 12 servos and a simple trot gait.',
    problem: 'Wheels get stuck on rough ground, and legs are hard to coordinate without falling over.',
    built: 'A four-legged walker with three servos per leg and a body that stays level while it walks.',
    how: 'A trot gait moves diagonal leg pairs together. Each foot follows a small arc, and inverse kinematics converts that arc into servo angles.',
    tags: ['Arduino', 'CAD', 'Gait'],
    specs: [['Degrees of freedom', '12'], ['Actuators', '12 servos'], ['Sensors', 'IMU (balance)'], ['Gait', 'Trot, 1.5 steps/s']],
    links: { github: '', writeup: '' } },
  { slug: 'vision-drone', updated: '2026-12-02', title: 'Vision Drone', icon: 'drone', status: 'done', progress: 100, featured: true, video: null,
    desc: 'Small quadcopter that tracks and follows a colored target using onboard vision.',
    problem: 'Following a moving object by remote control takes two hands and full attention.',
    built: 'A small quadcopter with a camera that locks onto a colored ball and keeps it in the middle of the frame.',
    how: 'OpenCV finds the ball and draws a box around it. The offset from the image center becomes a small steering command for the flight controller.',
    tags: ['Computer Vision', 'Python', 'OpenCV'],
    specs: [['Frame', '130 mm quadcopter'], ['Sensors', 'Camera, IMU, barometer'], ['Vision', 'Color tracking @ 30 fps'], ['Controller', 'Flight controller + companion board']],
    links: { github: '', writeup: '' } },
  { slug: 'robotic-hand', updated: '2026-12-09', title: 'Robotic Hand', icon: 'hand', status: 'done', progress: 100, video: null,
    desc: 'Tendon-driven five-finger hand, 3D printed and controlled by hand tracking.',
    problem: 'Most robot grippers have two jaws and cannot do what a hand does.',
    built: 'A 3D printed five-finger hand where every finger curls on its own, mirroring my real hand through a webcam.',
    how: 'MediaPipe finds 21 landmarks on my hand. The bend of each finger becomes a servo angle that pulls a tendon and curls the matching robot finger.',
    tags: ['3D Print', 'MediaPipe', 'Servo'],
    specs: [['Degrees of freedom', '5 (one per finger)'], ['Actuators', '5 servos + tendons'], ['Sensors', 'Webcam hand tracking'], ['Control', 'Python + MediaPipe']],
    links: { github: '', writeup: '' } },
  { slug: 'pick-and-place-bot', updated: '2026-11-12', title: 'Warehouse Pick & Place Bot', icon: 'cart', status: 'done', progress: 100, video: null,
    desc: 'Mobile base with a small arm that finds colored boxes and sorts them into bins.',
    problem: 'Sorting boxes by hand is slow and repetitive.',
    built: 'A mobile base with a small arm that drives along shelves, finds colored boxes and carries them to the right bin.',
    how: 'A lidar keeps the cart centered between shelves. A camera spots the box color, and the arm picks it up and drops it on the cart.',
    tags: ['ROS', 'Computer Vision', 'Navigation'],
    specs: [['Base', 'Differential drive'], ['Arm', '3-DOF + gripper'], ['Sensors', 'Lidar, camera'], ['Controller', 'ROS on Raspberry Pi']],
    links: { github: '', writeup: '' } }
];

// ---------- illustrations (inline SVG, no external images) ----------
var S = 'fill="none" style="stroke:var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"';
var A = 'fill="none" style="stroke:var(--accent-2)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"';
var ICONS = {
  arm: '<path ' + S + ' d="M20 105 H110 M35 105 L45 90 H85 L95 105"/><path ' + S + ' d="M65 90 L70 50 L120 30"/><circle cx="70" cy="50" r="6" ' + A + '/><circle cx="65" cy="90" r="5" ' + A + '/><path ' + A + ' d="M120 30 l14 -6 M120 30 l8 14"/>',
  rover: '<rect x="45" y="55" width="110" height="30" rx="5" ' + S + '/><circle cx="62" cy="92" r="14" ' + A + '/><circle cx="138" cy="92" r="14" ' + A + '/><path ' + S + ' d="M85 55 V40 H115 V55"/><path style="stroke:var(--dim)" stroke-width="2" stroke-dasharray="8 6" fill="none" d="M0 112 H200"/>',
  quadruped: '<rect x="60" y="40" width="80" height="26" rx="6" ' + S + '/><path ' + A + ' d="M70 66 L55 85 L62 108 M90 66 L90 90 L88 108 M110 66 L112 90 L116 108 M130 66 L146 85 L140 108"/><circle cx="150" cy="48" r="5" ' + S + '/>',
  drone: '<rect x="82" y="55" width="36" height="16" rx="4" ' + S + '/><path ' + S + ' d="M82 60 L45 45 M118 60 L155 45"/><path ' + A + ' d="M30 42 H62 M138 42 H170"/><circle cx="100" cy="82" r="5" ' + A + '/><path style="stroke:var(--dim)" stroke-width="1.5" stroke-dasharray="4 4" fill="none" d="M100 88 V112"/>',
  hand: '<path ' + S + ' d="M70 110 V70 Q70 62 80 62 H125 Q135 62 135 72 V110 Z"/><path ' + A + ' d="M80 62 V35 M95 62 V25 M110 62 V28 M125 62 V38 M70 85 L48 72"/><circle cx="80" cy="35" r="3" ' + S + '/><circle cx="95" cy="25" r="3" ' + S + '/><circle cx="110" cy="28" r="3" ' + S + '/><circle cx="125" cy="38" r="3" ' + S + '/>',
  cart: '<rect x="30" y="80" width="90" height="20" rx="4" ' + S + '/><circle cx="48" cy="106" r="8" ' + A + '/><circle cx="102" cy="106" r="8" ' + A + '/><path ' + A + ' d="M75 80 L85 50 L120 38"/><rect x="140" y="82" width="26" height="22" ' + S + '/><rect x="155" y="62" width="22" height="20" ' + S + '/>'
};
var STATUS = { idea: 'Idea', progress: 'In Progress', done: 'Done' };

// ---------- helpers shared by projects.html, index.html and project.html ----------
function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
function projectHref(p) { return 'project.html?id=' + encodeURIComponent(p.slug); }
function findProject(slug) { for (var i = 0; i < PROJECTS.length; i++) if (PROJECTS[i].slug === slug) return i; return -1; }
// "today" / "yesterday" / "3 days ago" / "2 weeks ago" / "1 month ago"
function timeAgo(iso) {
  var d = new Date(iso + 'T00:00:00'), n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  var days = Math.round((t0 - d) / 864e5);
  if (isNaN(days)) return '';
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return days + ' days ago';
  if (days < 60) return Math.floor(days / 7) + ' weeks ago';
  if (days < 365) return Math.floor(days / 30) + ' months ago';
  return Math.floor(days / 365) + (days < 730 ? ' year ago' : ' years ago');
}
function updatedText(p) { return p.updated ? 'Last updated ' + timeAgo(p.updated) : ''; }

// horizontal project card (media left, text right). Media is upgraded to the live demo by mountCardMedia().
function projectCardHTML(p) {
  return '<a class="panel hcard" href="' + projectHref(p) + '" aria-label="' + esc(p.title) + ': open project page">' +
    '<div class="hc-media" data-kind="' + esc(p.icon) + '" data-video="' + esc(p.video || '') + '" data-title="' + esc(p.title) + '"><svg viewBox="0 0 200 120" aria-hidden="true">' + (ICONS[p.icon] || ICONS.arm) + '</svg></div>' +
    '<div class="hc-body"><div class="row"><span class="badge ' + p.status + '">' + STATUS[p.status] + '</span><span class="pct">' + p.progress + '%</span><span class="hc-open" aria-hidden="true">View &rarr;</span></div>' +
    '<h3>' + esc(p.title) + '</h3><p>' + esc(p.desc) + '</p>' +
    '<div class="chips">' + p.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>' +
    '<div class="updated">' + esc(updatedText(p)) + '</div></div></a>';
}

// run each card's demo (canvas or video) only while it is on screen
function mountCardMedia(root) {
  var boxes = root.querySelectorAll('.hc-media');
  if (window.REDUCE_MOTION || !('IntersectionObserver' in window)) return function () {};   // reduced motion: keep the SVG icon
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var box = e.target, h = box._h;
      if (e.isIntersecting) { if (!h) h = box._h = startMedia(box); if (h) h.play(); }
      else if (h) h.pause();
    });
  }, { threshold: 0.15 });
  boxes.forEach(function (b) { io.observe(b); });
  var stop = function () { io.disconnect(); boxes.forEach(function (b) { if (b._h && b._h.destroy) b._h.destroy(); b._h = null; }); };

  function startMedia(box) {
    var kind = box.getAttribute('data-kind'), vid = box.getAttribute('data-video'), title = box.getAttribute('data-title');
    function canvas() {
      if (!window.ProjectDemos) return null;
      var c = document.createElement('canvas'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Silent animated demo of ' + title);
      box.innerHTML = ''; box.appendChild(c);
      var d = ProjectDemos.create(kind, c, { dpr: 1 });
      return { play: d.play, pause: d.pause, destroy: d.destroy };
    }
    if (!vid) return canvas();
    var v = document.createElement('video'), handle = { play: function () { var r = v.play(); if (r && r.catch) r.catch(function () {}); }, pause: function () { v.pause(); }, destroy: function () { v.pause(); v.removeAttribute('src'); v.load(); } };
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'metadata'; v.setAttribute('aria-label', 'Silent demo video of ' + title);
    v.addEventListener('loadeddata', function () { box.innerHTML = ''; box.appendChild(v); handle.play(); });
    v.addEventListener('error', function () { box._h = canvas(); if (box._h) box._h.play(); });
    v.src = vid;
    return handle;
  }
  return stop;
}

(function () {
  var grid = document.getElementById('grid');
  var filters = document.getElementById('filters');
  if (!grid) return;                       // other pages only need the data + helpers
  var current = 'all', stopMedia = null;
  function render() {
    if (stopMedia) stopMedia();
    var list = PROJECTS.filter(function (p) { return current === 'all' || p.status === current; });
    if (!list.length) { grid.innerHTML = '<div class="empty">// no projects with this status yet</div>'; return; }
    grid.innerHTML = list.map(projectCardHTML).join('');
    stopMedia = mountCardMedia(grid);
  }
  [['all', 'All'], ['idea', 'Idea'], ['progress', 'In Progress'], ['done', 'Done']].forEach(function (f) {
    var b = document.createElement('button');
    b.className = 'btn small' + (f[0] === current ? ' active' : '');
    b.textContent = f[1];
    b.setAttribute('aria-pressed', f[0] === current ? 'true' : 'false');
    b.addEventListener('click', function () {
      current = f[0];
      filters.querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      render();
    });
    filters.appendChild(b);
  });
  render();
})();
