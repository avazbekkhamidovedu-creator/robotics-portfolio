// ============================================================
//  ALL PERSONAL INFO LIVES HERE. Edit this one file; every page reads it.
//  (name, role, bio, contact links, skills, timeline, stats)
// ============================================================
var PROFILE = {
  name: 'Avazbek Khamidov',
  role: 'Math student · Robotics builder',
  location: 'Kunshan, China',
  // rotating words in the hero: "I ___"
  typed: ['build robot arms', 'teach robots to see', 'write control code', 'turn equations into motion'],
  // short bio (hero / meta description)
  bio: 'I study math at Duke Kunshan University. I build robots that see, grab and move. Equations on paper, motion in the real world.',
  // longer text for the About section (one paragraph per item)
  about: [
    'I am a mathematics student at Duke Kunshan University. I like the moment when an equation stops being abstract and starts moving a motor.',
    'Most of my free time goes into small robots: arms that solve inverse kinematics, rovers that follow lines, hands that copy my fingers. I design, wire and program them, from the first sketch to the last line of code.',
    'This site is my workshop. Try the Robot Lab, open a project, or say hello.'
  ],
  photo: '',                           // set to 'img/profile.jpg' after adding your photo; empty = robot avatar (no failed request)
  email: 'ax19@duke.edu',
  github: 'https://github.com',
  linkedin: 'https://www.linkedin.com',
  cvUrl: '',                           // no CV file yet: the Download CV button stays hidden until this is set (e.g. 'files/cv.pdf')

  // counters under the hero
  stats: [
    { value: 6,   label: 'projects built' },
    { value: 400, label: 'hours in the lab', suffix: '+' },
    { value: 12,  label: 'servos tamed' },
    { value: 3,   label: 'hackathons' }
  ],

  skills: [
    { group: 'Hardware', items: [['Servos & motors', 90], ['Sensors', 80], ['CAD / 3D printing', 75], ['Soldering & wiring', 70]] },
    { group: 'Software', items: [['Python', 92], ['C++ / Arduino', 80], ['Computer vision', 75], ['Control & kinematics', 85]] },
    { group: 'Tools', items: [['ROS', 65], ['OpenCV / MediaPipe', 80], ['Git', 78], ['Fusion 360', 70], ['LaTeX', 85]] }
  ],

  // newest first
  timeline: [
    { when: '2025 - now', title: 'B.S. Mathematics', place: 'Duke Kunshan University, Kunshan, China', text: 'Studying mathematics with a focus on linear algebra, optimization and numerical methods.', type: 'edu' },
    { when: '2025', title: 'Hackathon: vision-guided arm', place: 'Campus robotics hackathon', text: 'Built a camera-guided pick-and-place arm in 24 hours with a small team.', type: 'work' },
    { when: '2024', title: 'Lab project: line-following rover', place: 'Independent lab project', text: 'Designed a two-wheel rover with IR sensors and a PID loop, from schematic to track test.', type: 'work' },
    { when: '2023', title: 'Founded the school robotics club', place: 'High school', text: 'Started a weekly build night, taught soldering and basic Arduino to new members.', type: 'work' }
  ]
};
