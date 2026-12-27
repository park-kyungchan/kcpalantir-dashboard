/* 01 SETTINGS. Every colour, size, pose and movement number of the cast stands here and nowhere else. */
var C = {
  light: {
    dir: [-0.42, 0.68, 0.6],
    world: false,
    key: [0.96, 0.925, 0.87],
    shade: [0.47, 0.37, 0.52],
    sky: [0.075, 0.09, 0.125],
    ground: [0.1, 0.06, 0.05],
    rim: 0.34
  },
  size: { lead: 1, worker: 0.46, reviewer: 0.64, program: 0.56, cell: 0.027, cellSmall: 0.0215 },
  eye: { dark: '#2a1626', mouth: '#8e2438', tongue: '#ff8a8f' },
  cloth: '#e6dfef',
  card: '#fffaf0',
  ink: '#f0503c',
  bead: { pass: '#ffc531', open: '#fff6e6', waived: '#9d94b8', fail: '#ef4538' },
  piece: '#ffb52e',
  pieceLow: '#ff8a3d',
  lens: '#ffc94a',
  handle: '#8a4b2c',
  leads: {}
};

/* Movement. Times in seconds, lengths in body heights. */
C.move = {
  spring: [190, 17] /* every pose number: stiffness, damping */,
  lag: [150, 7],
  tip: [95, 5],
  bounce: [260, 11] /* the head feature trails behind; its tip trails more; its up and down */,
  hop: { crouch: 0.13, air: 0.37, land: 0.22, high: 0.6, squash: 0.17, stretch: 1.12, every: [2.4, 1.6] },
  step: { high: 0.105, stretch: 0.09, squash: 0.13, roll: 0.085, perSecond: 1.15 },
  breath: { still: [2.7, 0.015], sit: [3.4, 0.015], done: [3.8, 0.022] } /* period, depth */,
  blink: [1.8, 4.2],
  glance: [1.3, 3.4],
  habit: { every: [6, 8], lasts: 1.7 }
};

/* Poses. by,bz body lift/shift; bx,br body pitch/roll; hx,hr head pitch/roll; hdy,hdz head shift; up,fw,am arms: raise, forward, turn inward; fz,fx,fs feet: forward, pitch, spread; sq whole squash; fold,perk the head feature; lid,happy,mo,brow,bt the face */
/* lay: lies down on its side (0 to 1). A build may replace single numbers: see poses in 04-bodies.js */
C.rest = {
  by: 0,
  bz: 0,
  bx: 0,
  br: 0,
  hx: -0.05,
  hr: 0,
  hdy: 0,
  hdz: 0,
  up: 0,
  fw: 0,
  am: 0,
  fz: 0,
  fy: 0,
  fx: 0,
  fs: 0,
  sq: 1,
  fold: 0,
  perk: 0,
  lid: 1,
  happy: 0,
  mo: 0,
  brow: 0,
  bt: 0,
  card: 0,
  lift: 0,
  lay: 0
};
C.poses = {
  still: {},
  act: { hx: -0.16, hdy: 0.018, up: 1.18, fw: -0.15, sq: 1.03, perk: 1, mo: 1, brow: 0.07, fx: 0.3, lift: 0.075 },
  sit: {
    by: -0.042,
    bz: -0.05,
    bx: -0.12,
    hx: 0.05,
    hr: 0.11,
    hdy: -0.022,
    up: -0.1,
    fw: -0.45,
    fz: 0.1,
    fy: 0.004,
    fx: -1.15,
    fs: 0.035,
    fold: 0.55,
    lid: 0.68,
    brow: 0.025,
    bt: 0.16
  },
  card: { hx: -0.17, hr: -0.09, fw: -0.95, up: 0.8, am: -0.1, card: 1, brow: 0.05, bt: 0.3, mo: 0.16, perk: 0.25 },
  done: {
    by: -0.04,
    bz: -0.13,
    bx: 1.25,
    hx: -1.2,
    hdy: -0.085,
    hdz: 0.115,
    up: 0.75,
    fw: -1.05,
    fz: -0.25,
    fy: 0.0,
    fx: 0.9,
    fs: 0.06,
    fold: 1,
    happy: 1,
    lid: 0,
    sq: 0.97,
    brow: -0.02
  },
  unknown: { lid: 0 },
  walk: { hx: 0.03, bx: 0.1, perk: 0.15, mo: 0.5 }
};

/* The seven leads. build: the nature of the body (04-bodies.js); feat: the head feature (05-features.js); f1 to f4: colours of the feature */
C.leads = {
  'lead-lesson-screen': {
    feat: 'book',
    build: 'hare',
    ko: '펼치',
    idea: '수업 화면을 펼쳐 보이는 아이라 두 귀가 펼친 책이다',
    habit: '책 귀를 팔랑팔랑 덮었다 편다',
    skin: '#ff9a76',
    belly: '#ffd9b8',
    blush: '#ff5a5a',
    brow: '#d9593c',
    glow: '#ff9d3c',
    f1: '#e4483d',
    f2: '#fff8e4',
    f3: '#ff7a45',
    face: { smile: 0.52 }
  },
  'lead-install': {
    feat: 'plug',
    build: 'post',
    ko: '꽂이',
    idea: '꽂아야 돌아간다, 머리에 플러그 두 핀이 귀처럼 섰다',
    habit: '핀을 쫑긋거리고 전선 꼬리를 흔든다',
    skin: '#5cc3f2',
    belly: '#d4f3ff',
    blush: '#ff8fa8',
    brow: '#1f7fb8',
    glow: '#39c8ff',
    f1: '#ff7a2f',
    f2: '#ccd3de',
    f3: '#fff4e2',
    face: { cat: 1 }
  },
  'lead-work-form': {
    feat: 'pudding',
    build: 'bun',
    ko: '탱글',
    idea: '무엇이든 같은 틀에서 똑같이 빠져나오게 한다, 머리에 틀에서 막 나온 푸딩을 이었다',
    habit: '푸딩이 혼자 탱글탱글 떨린다',
    skin: '#ffeed6',
    belly: '#fffaf0',
    blush: '#ff8f7a',
    brow: '#c98a4a',
    glow: '#ff9a2e',
    f1: '#ffbf3f',
    f2: '#8a3614'
  },
  'lead-studio': {
    feat: 'brush',
    build: 'drop',
    ko: '물들',
    idea: '그림과 음악의 작업실, 머리끝이 물감 찍은 붓이다',
    habit: '붓끝으로 허공에 동그라미를 그린다',
    skin: '#b99af5',
    belly: '#ecdfff',
    blush: '#ff7ec0',
    brow: '#7a54c9',
    glow: '#c26bff',
    f1: '#a3683f',
    f2: '#ff4f8b',
    f3: '#ff9ccb',
    f4: '#f3c14e',
    dip: '#ff4f8b',
    face: { lid: 0.84 }
  },
  'lead-security': {
    feat: 'lock',
    build: 'block',
    ko: '찰칵',
    idea: '문을 지키는 아이, 온몸이 자물쇠고 머리 위 고리가 잠긴다',
    habit: '고리를 들었다가 찰칵 잠근다',
    skin: '#86cf62',
    belly: '#d9f5b8',
    blush: '#ff9166',
    brow: '#3f8a35',
    glow: '#ffd23c',
    f1: '#ffc93c',
    f2: '#3f7f3a',
    f3: '#24321f',
    face: { tilt: -0.2, browY: -0.035 }
  },
  'lead-opus56-brain': {
    feat: 'cloud',
    build: 'mist',
    ko: '뭉게',
    idea: '모두의 일을 한꺼번에 생각한다, 생각이 뭉게구름으로 피었다',
    habit: '구름을 크게 부풀렸다가 후 내쉰다',
    skin: '#ffb0c4',
    belly: '#ffe4ea',
    blush: '#ff6f95',
    brow: '#d9668a',
    glow: '#ff7fae',
    f1: '#ffffff',
    f2: '#dcc4f0',
    face: { cat: 1 }
  },
  'lead-observatory': {
    feat: 'scope',
    build: 'stilt',
    ko: '빼꼼',
    idea: '멀리까지 보고 보여 준다, 머리에 망원경이 돋았다',
    habit: '망원경을 쭉 빼고 둘레를 훑는다',
    skin: '#4a56b8',
    belly: '#aebcff',
    blush: '#ff8fb0',
    brow: '#2b3384',
    glow: '#5fd0ff',
    mask: '#e6ebff',
    f1: '#5b68d6',
    f2: '#ffc84a',
    f3: '#e9ecff',
    f4: '#a8f2ff',
    face: { mask: '#e9edff', brow: '#7f8bdc', smile: 0.16 }
  }
};

/* Leads whose names nobody has drawn: skin, belly, blush, brow, glow */
C.skins = [
  ['밤빛', '#c68f6c', '#f6dfc6', '#ff8468', '#875536', '#ffb04a'],
  ['살구빛', '#ffc283', '#fff0d6', '#ff7d5c', '#cf8440', '#ff8a3a'],
  ['박하빛', '#7fe2c2', '#def9ee', '#ff8f8f', '#2f9d7d', '#28d6a4'],
  ['레몬빛', '#ffe173', '#fff8d2', '#ff9166', '#c59a1f', '#ffb000'],
  ['자두빛', '#c98ae0', '#f3dcfb', '#ff6fa4', '#8b46a8', '#e36bff'],
  ['모래빛', '#ecd8b8', '#fdf4e2', '#f58a76', '#ad8a5c', '#d99a4a'],
  ['바다빛', '#62bccd', '#d3f1f4', '#ff92a0', '#247c8f', '#36e0e8'],
  ['안개빛', '#a8b8ec', '#e6ecff', '#ff8fb4', '#6474bd', '#7fa0ff']
];
/* their head features; re: words in the name that call for one */
C.extra = {
  sprout: {
    ko: '새록',
    f1: '#4fbf4a',
    f2: '#8ddb4f',
    idea: '머리에 새싹이 돋았다. 막 시작한 일에 어울린다',
    habit: '잎을 파닥인다',
    re: /new|start|seed|init|begin/
  },
  acorn: {
    ko: '또록',
    f1: '#9a6236',
    f2: '#6d4122',
    idea: '도토리 모자를 썼다. 모아 두고 지키는 일에 어울린다',
    habit: '모자를 들썩인다',
    re: /backup|store|archive|corpus|memory/
  },
  letter: {
    ko: '사각',
    f1: '#fdfbf4',
    f2: '#ff6a55',
    idea: '편지봉투를 꽂았다. 글과 종이 일에 어울린다',
    habit: '봉투를 까딱인다',
    re: /paper|doc|text|write|print|letter/
  },
  candle: {
    ko: '깜빡',
    f1: '#fff1d8',
    f2: '#ff8a2b',
    idea: '머리에 촛불을 켰다. 밤에 지켜보는 일에 어울린다',
    habit: '불꽃이 커졌다 작아진다',
    re: /night|watch|alarm|time|clock/
  },
  snail: {
    ko: '돌돌',
    f1: '#ff8f5a',
    f2: '#ffe3c2',
    idea: '달팽이 집을 이었다. 되풀이해 도는 일에 어울린다',
    habit: '돌돌 말린 집을 기우뚱거린다',
    re: /loop|sync|migrat|data|host/
  },
  feelers: {
    ko: '쫑긋',
    f1: '#ffd23f',
    f2: '#5b4a68',
    idea: '더듬이 두 개가 쫑긋하다. 소식을 듣고 전하는 일에 어울린다',
    habit: '더듬이를 바르르 떤다',
    re: /music|sound|voice|line|mess|mail|talk/
  },
  mushroom: {
    ko: '동글',
    f1: '#f2574b',
    f2: '#fff4e4',
    idea: '커다란 버섯갓을 썼다. 덮어 주고 돌보는 일에 어울린다',
    habit: '갓을 부풀린다',
    re: /clinic|care|heal|repair|help/
  },
  fin: {
    ko: '첨벙',
    f1: '#3f7ee8',
    f2: '#3f7ee8',
    idea: '지느러미가 돋았다. 물길을 따라 실어 나르는 일에 어울린다',
    habit: '옆 지느러미를 파닥인다',
    re: /net|sea|ship|deploy|cloud|route|art/
  }
};

/* Helpers by model family */
/* build: middle height, then half width, half height, half depth of the one-piece body; eye: side, up, half width, half height (angles) */
C.kin = {
  Helium: {
    skin: '#8ee2ff',
    belly: '#e6faff',
    blush: '#ff8fc0',
    brow: '#3aa3d0',
    glow: '#4fdcff',
    f1: '#ffffff',
    h: 1.06,
    build: [0.545, 0.365, 0.345, 0.335],
    eye: [0.455, -0.13, 0.205, 0.255]
  },
  Neon: {
    skin: '#ff5f6d',
    belly: '#ffc2b0',
    blush: '#ffd23f',
    brow: '#c01f4a',
    glow: '#ffd84d',
    f1: '#ffd92e',
    h: 1,
    build: [0.42, 0.292, 0.342, 0.29],
    eye: [0.44, 0.02, 0.17, 0.21],
    eyeKind: 1
  },
  Sonnet: {
    skin: '#ffc27a',
    belly: '#fff0d2',
    blush: '#ff7f66',
    brow: '#cc7f34',
    glow: '#ff9a3c',
    f1: '#fffaf0',
    f2: '#f0653e',
    h: 1,
    build: [0.42, 0.345, 0.335, 0.32],
    eye: [0.44, -0.12, 0.185, 0.29]
  },
  Opus: {
    skin: '#b9785a',
    belly: '#f2d3b8',
    blush: '#ff8a70',
    brow: '#7a4430',
    glow: '#ffb466',
    f1: '#fff3df',
    h: 1.16,
    build: [0.405, 0.405, 0.325, 0.355],
    eye: [0.5, -0.15, 0.19, 0.225]
  },
  other: {
    skin: '#b7c4b4',
    belly: '#eaf0e4',
    blush: '#f29a8c',
    brow: '#7a8a78',
    glow: '#a6d88f',
    f1: '#7f9480',
    h: 0.94,
    build: [0.335, 0.425, 0.262, 0.37],
    eye: [0.5, -0.1, 0.165, 0.21],
    eyeKind: 1
  }
};
C.programs = {
  'merge-train': ['#1f8a86', '#fff1d6', '#ef4f45', '#ffc53d'],
  deliver: ['#d79a5b', '#ef4f7d', '#f4f1ff', '#6a5bd6'],
  watch: ['#f4f1ff', '#ef4f45', '#ffd84a', '#39406b']
};
