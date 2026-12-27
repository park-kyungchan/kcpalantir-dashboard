/* cast.js: the small beings of the observatory. One global: CAST. Needs three.js r128, loads nothing.
   Built by build.sh from src/; edit there. Bodies are distance fields, meshed once and shared; faces are drawn by the shader. */
(function () { 'use strict';
var T, PI = Math.PI, cache = {};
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

/* 02 FIELDS. Shapes as distance fields, and how a field becomes a mesh. Nothing here knows a character. */
function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}
function mix(a, b, t) {
  return a + (b - a) * t;
}
function ss(a, b, x) {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
}
function D(f, b) {
  f.b = b;
  return f;
}
function ell(cx, cy, cz, rx, ry, rz) {
  if (ry === undefined) ry = rz = rx;
  return D(
    function (x, y, z) {
      x -= cx;
      y -= cy;
      z -= cz;
      var a = x / rx,
        b = y / ry,
        c = z / rz,
        k = Math.sqrt(a * a + b * b + c * c);
      a /= rx;
      b /= ry;
      c /= rz;
      var m = Math.sqrt(a * a + b * b + c * c);
      return m < 1e-7 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / m;
    },
    [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz]
  );
}
function cone(a, b, ra, rb) {
  if (rb === undefined) rb = ra;
  var dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    L = dx * dx + dy * dy + dz * dz || 1e-9,
    m = Math.max(ra, rb);
  return D(
    function (x, y, z) {
      x -= a[0];
      y -= a[1];
      z -= a[2];
      var h = clamp((x * dx + y * dy + z * dz) / L, 0, 1);
      x -= dx * h;
      y -= dy * h;
      z -= dz * h;
      return Math.sqrt(x * x + y * y + z * z) - mix(ra, rb, h);
    },
    [
      Math.min(a[0], b[0]) - m,
      Math.min(a[1], b[1]) - m,
      Math.min(a[2], b[2]) - m,
      Math.max(a[0], b[0]) + m,
      Math.max(a[1], b[1]) + m,
      Math.max(a[2], b[2]) + m
    ]
  );
}
function box(cx, cy, cz, hx, hy, hz, r) {
  return D(
    function (x, y, z) {
      x = Math.abs(x - cx) - hx + r;
      y = Math.abs(y - cy) - hy + r;
      z = Math.abs(z - cz) - hz + r;
      var a = Math.max(x, 0),
        b = Math.max(y, 0),
        c = Math.max(z, 0);
      return Math.sqrt(a * a + b * b + c * c) + Math.min(Math.max(x, y, z), 0) - r;
    },
    [cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz]
  );
}
/* a turned body: profile radius r(t) for t in 0..1 from y0 to y1, edges rounded by e, w(angle, t) added to the radius */
function lathe(y0, y1, r, e, w, R) {
  var c = (y0 + y1) / 2,
    h = (y1 - y0) / 2;
  R = R || 0.4;
  return D(
    function (x, y, z) {
      var l = Math.sqrt(x * x + z * z),
        t = clamp((y - y0) / (y1 - y0), 0, 1),
        q = l - r(t) - (w ? w(Math.atan2(x, z), t) : 0) + e,
        p = Math.abs(y - c) - h + e,
        a = Math.max(q, 0),
        b = Math.max(p, 0);
      return (Math.sqrt(a * a + b * b) + Math.min(Math.max(q, p), 0) - e) * 0.9;
    },
    [-R, y0, -R, R, y1, R]
  );
}
function ring(cx, cy, cz, R, r, hy) {
  hy = hy || r;
  return D(
    function (x, y, z) {
      x -= cx;
      y -= cy;
      z -= cz;
      var q = Math.sqrt(x * x + z * z) - R;
      return (Math.sqrt((q * q) / (r * r) + (y * y) / (hy * hy)) - 1) * Math.min(r, hy);
    },
    [cx - R - r, cy - hy, cz - R - r, cx + R + r, cy + hy, cz + R + r]
  );
}
function path(pts, r0, r1, k) {
  var l = [],
    n = pts.length - 1;
  for (var i = 0; i < n; i++)
    l.push(
      cone(
        pts[i],
        pts[i + 1],
        typeof r0 === 'function' ? r0(i / n) : mix(r0, r1, i / n),
        typeof r0 === 'function' ? r0((i + 1) / n) : mix(r0, r1, (i + 1) / n)
      )
    );
  return U.apply(null, [k || 0].concat(l));
}
function boxOf(l) {
  var b = [9, 9, 9, -9, -9, -9];
  l.forEach(function (f) {
    for (var i = 0; i < 3; i++) {
      b[i] = Math.min(b[i], f.b[i]);
      b[i + 3] = Math.max(b[i + 3], f.b[i + 3]);
    }
  });
  return b;
}
function U(k) {
  var l = [].slice.call(arguments, 1),
    n = l.length;
  return D(
    function (x, y, z) {
      var d = l[0](x, y, z);
      for (var i = 1; i < n; i++) {
        var e = l[i](x, y, z);
        if (k) {
          var h = Math.max(k - Math.abs(d - e), 0) / k;
          d = Math.min(d, e) - h * h * k * 0.25;
        } else if (e < d) d = e;
      }
      return d;
    },
    grow(boxOf(l), (k || 0) * 0.3)
  );
}
function grow(b, e) {
  return [b[0] - e, b[1] - e, b[2] - e, b[3] + e, b[4] + e, b[5] + e];
}
function cut(f, g, k) {
  k = k || 0.012;
  return D(function (x, y, z) {
    var a = f(x, y, z),
      b = -g(x, y, z),
      h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  }, f.b);
}
function at(f, p, r, s) {
  s = s || 1;
  var m = new T.Matrix4().compose(
      new T.Vector3(p[0], p[1], p[2]),
      new T.Quaternion().setFromEuler(new T.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)),
      new T.Vector3(s, s, s)
    ),
    i = m.clone().invert().elements,
    b = [9, 9, 9, -9, -9, -9],
    v = new T.Vector3();
  for (var j = 0; j < 8; j++) {
    v.set(f.b[j & 1 ? 3 : 0], f.b[j & 2 ? 4 : 1], f.b[j & 4 ? 5 : 2]).applyMatrix4(m);
    b[0] = Math.min(b[0], v.x);
    b[1] = Math.min(b[1], v.y);
    b[2] = Math.min(b[2], v.z);
    b[3] = Math.max(b[3], v.x);
    b[4] = Math.max(b[4], v.y);
    b[5] = Math.max(b[5], v.z);
  }
  var o = D(function (x, y, z) {
    return f(i[0] * x + i[4] * y + i[8] * z + i[12], i[1] * x + i[5] * y + i[9] * z + i[13], i[2] * x + i[6] * y + i[10] * z + i[14]) * s;
  }, b);
  o.raw = { f: f, m: m, s: s };
  return o;
}
function flip(f) {
  var o = D(
    function (x, y, z) {
      return f(-x, y, z);
    },
    [-f.b[3], f.b[1], f.b[2], -f.b[0], f.b[4], f.b[5]]
  );
  if (f.raw) o.raw = { f: f.raw.f, s: f.raw.s, m: new T.Matrix4().makeScale(-1, 1, 1).multiply(f.raw.m) };
  return o;
}
function shift(f, v) {
  var o = D(
    function (x, y, z) {
      return f(x - v[0], y - v[1], z - v[2]);
    },
    [f.b[0] + v[0], f.b[1] + v[1], f.b[2] + v[2], f.b[3] + v[0], f.b[4] + v[1], f.b[5] + v[2]]
  );
  if (f.raw) o.raw = { f: f.raw.f, s: f.raw.s, m: new T.Matrix4().makeTranslation(v[0], v[1], v[2]).multiply(f.raw.m) };
  return o;
}
function both(k, f) {
  return U(k, f, flip(f));
}

/* field to mesh (surface nets, then every point is pulled onto the true surface) ---------- */
function net(f, h, out) {
  var b = f.b,
    p = h * 1.6,
    x0 = b[0] - p,
    y0 = b[1] - p,
    z0 = b[2] - p,
    nx = Math.ceil((b[3] + p - x0) / h) + 1,
    ny = Math.ceil((b[4] + p - y0) / h) + 1,
    nz = Math.ceil((b[5] + p - z0) / h) + 1,
    V = new Float32Array(nx * ny * nz),
    S = 4,
    i,
    j,
    k,
    a,
    c,
    d,
    I = function (i, j, k) {
      return i + nx * (j + ny * k);
    };
  for (k = 0; k < nz; k += S)
    for (j = 0; j < ny; j += S)
      for (i = 0; i < nx; i += S) {
        var m = (S - 1) / 2,
          v = f(x0 + (i + m) * h, y0 + (j + m) * h, z0 + (k + m) * h),
          far = Math.abs(v) > h * S * 2.1;
        for (c = k; c < Math.min(k + S, nz); c++)
          for (d = j; d < Math.min(j + S, ny); d++)
            for (a = i; a < Math.min(i + S, nx); a++) V[I(a, d, c)] = far ? v : f(x0 + a * h, y0 + d * h, z0 + c * h);
      }
  var id = new Int32Array(nx * ny * nz).fill(-1),
    P = out.p,
    N = out.n,
    X = out.i,
    E = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7]
    ],
    g = [0, 0, 0],
    e = h * 0.2;
  function grad(x, y, z) {
    g[0] = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e);
    g[1] = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e);
    g[2] = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e);
    return g[0] * g[0] + g[1] * g[1] + g[2] * g[2] || 1e-9;
  }
  var q = new Float32Array(8);
  for (k = 0; k < nz - 1; k++)
    for (j = 0; j < ny - 1; j++)
      for (i = 0; i < nx - 1; i++) {
        var neg = 0;
        for (c = 0; c < 8; c++) {
          q[c] = V[I(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (q[c] < 0) neg++;
        }
        if (!neg || neg === 8) continue;
        var sx = 0,
          sy = 0,
          sz = 0,
          n = 0;
        for (c = 0; c < 12; c++) {
          var A = E[c][0],
            B = E[c][1];
          if (q[A] < 0 === q[B] < 0) continue;
          var t = q[A] / (q[A] - q[B]);
          sx += mix(A & 1, B & 1, t);
          sy += mix((A >> 1) & 1, (B >> 1) & 1, t);
          sz += mix(A >> 2, B >> 2, t);
          n++;
        }
        var x = x0 + (i + sx / n) * h,
          y = y0 + (j + sy / n) * h,
          z = z0 + (k + sz / n) * h,
          l;
        for (c = 0; c < 2; c++) {
          l = grad(x, y, z);
          var w = clamp(f(x, y, z) / l, -h * 0.6, h * 0.6);
          x -= g[0] * w;
          y -= g[1] * w;
          z -= g[2] * w;
        }
        l = Math.sqrt(grad(x, y, z));
        id[I(i, j, k)] = P.length / 3;
        P.push(x, y, z);
        N.push(g[0] / l, g[1] / l, g[2] / l);
      }
  function quad(a, b, c, d, s) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (s) X.push(a, b, c, a, c, d);
    else X.push(a, c, b, a, d, c);
  }
  for (k = 1; k < nz - 1; k++)
    for (j = 1; j < ny - 1; j++)
      for (i = 1; i < nx - 1; i++) {
        var s = V[I(i, j, k)] < 0;
        if (s !== V[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], s);
        if (s !== V[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], s);
        if (s !== V[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], s);
      }
}
var tmpC;
function lin(s) {
  if (Array.isArray(s)) return s;
  tmpC = new T.Color(s);
  tmpC.convertSRGBToLinear();
  return [tmpC.r, tmpC.g, tmpC.b];
}
function mixC(a, b, t) {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
var BONES = ['hip', 'body', 'head', 'f1', 'f2', 'fL', 'fR', 'aL', 'aR', 'lL', 'lR', 'tail'],
  BI = {};
BONES.forEach(function (b, i) {
  BI[b] = i;
});
/* part (face: 1 carries the face, 2 the belly): { f, h, bone | w(x,y,z) -> {bone: weight}, col | paint(x,y,z,n) -> colour, gloss 0..1, metal 0..1, glow 0..1, face, keep } */
function build(parts, h) {
  var P = [],
    N = [],
    X = [],
    col = [],
    sf = [],
    si = [],
    sw = [];
  parts.forEach(function (q, qi) {
    var o = meshed(q.f, q.h || h),
      n = o.p.length / 3,
      base = P.length / 3,
      c0 = q.col && lin(q.col),
      bury = new Uint8Array(n),
      c = [0, 0, 0];
    for (var i = 0; i < n; i++) {
      var x = o.p[3 * i],
        y = o.p[3 * i + 1],
        z = o.p[3 * i + 2],
        a = o.n[3 * i],
        b = o.n[3 * i + 1],
        d = o.n[3 * i + 2],
        d1 = 9,
        d2 = 9,
        d0 = 9;
      for (var j = 0; j < parts.length; j++) {
        var F = parts[j],
          B = F.f.b;
        if (x < B[0] - 0.2 || y < B[1] - 0.2 || z < B[2] - 0.2 || x > B[3] + 0.2 || y > B[4] + 0.2 || z > B[5] + 0.2) continue;
        d1 = Math.min(d1, F.f(x + a * 0.045, y + b * 0.045, z + d * 0.045));
        d2 = Math.min(d2, F.f(x + a * 0.13, y + b * 0.13, z + d * 0.13));
        if (j !== qi && !F.thin) d0 = Math.min(d0, F.f(x, y, z));
      }
      if (d0 < -0.05 && !q.keep) bury[i] = 1;
      var ao = clamp(0.3 + 0.42 * clamp(d1 / 0.045, 0, 1) + 0.36 * clamp(d2 / 0.13, 0, 1), 0, 1);
      c = q.paint ? q.paint(x, y, z, b, d) : c0;
      P.push(x, y, z);
      N.push(a, b, d);
      col.push(c[0], c[1], c[2]);
      sf.push(q.face || 0, (q.gloss || 0) + 2 * Math.round((q.metal || 0) * 8), ao, q.glow || 0);
      var w = q.w ? q.w(x, y, z) : null,
        l = w
          ? Object.keys(w)
              .map(function (k) {
                return [BI[k], w[k]];
              })
              .sort(function (p, q) {
                return q[1] - p[1];
              })
              .slice(0, 4)
          : [[BI[q.bone || 'hip'], 1]],
        s = 0;
      l.forEach(function (e) {
        s += e[1];
      });
      for (j = 0; j < 4; j++) {
        si.push(l[j] ? l[j][0] : 0);
        sw.push(l[j] ? l[j][1] / s : 0);
      }
    }
    for (i = 0; i < o.i.length; i += 3)
      if (!(bury[o.i[i]] && bury[o.i[i + 1]] && bury[o.i[i + 2]])) X.push(base + o.i[i], base + o.i[i + 1], base + o.i[i + 2]);
  });
  var g = new T.BufferGeometry();
  function F(n, a, s) {
    g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), s));
  }
  F('position', P, 3);
  F('normal', N, 3);
  F('tint', col, 3);
  F('surf', sf, 4);
  F('skinWeight', sw, 4);
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(si), 4));
  g.setIndex(new T.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(X) : new Uint16Array(X), 1));
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.5, 0), 1.1);
  g.boundingBox = new T.Box3(new T.Vector3(-0.6, 0, -0.6), new T.Vector3(0.6, 1.2, 0.6));
  g.kept = true;
  return g;
}
/* a turned piece is meshed lying straight and turned afterwards: its edges stay clean */
function meshed(f, h) {
  var o = { p: [], n: [], i: [] },
    r = f.raw,
    i,
    v;
  if (!r) {
    net(f, h, o);
    return o;
  }
  net(r.f, h / r.s, o);
  v = new T.Vector3();
  var nm = new T.Matrix3().setFromMatrix4(r.m);
  for (i = 0; i < o.p.length; i += 3) {
    v.fromArray(o.p, i).applyMatrix4(r.m).toArray(o.p, i);
    v.fromArray(o.n, i).applyMatrix3(nm).normalize().toArray(o.n, i);
  }
  if (r.m.determinant() < 0)
    for (i = 0; i < o.i.length; i += 3) {
      v = o.i[i + 1];
      o.i[i + 1] = o.i[i + 2];
      o.i[i + 2] = v;
    }
  return o;
}
/* weights from the nearest pieces: list of [bone, field] */
function near(l, s) {
  s = s || 0.022;
  return function (x, y, z) {
    var d = l.map(function (e) {
        return e[1](x, y, z);
      }),
      m = Math.min.apply(null, d),
      o = {};
    l.forEach(function (e, i) {
      var w = Math.exp(-(d[i] - m) / s);
      if (w > 0.02) o[e[0]] = (o[e[0]] || 0) + w;
    });
    return o;
  };
}

/* 03 SKIN. One shader for all: its own light, skin, gloss, metal, glow; and the face, drawn on the head by angle. */
var VERT = `
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint;
attribute vec4 surf;
varying vec3 vT, vP, vN, vV;
varying vec4 vS;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  vT = tint;
  vS = surf;
  vP = position;
  vN = normalMatrix * objectNormal;
  vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <fog_vertex>
}
`;
var FRAG = `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying vec3 vT, vP, vN, vV;
varying vec4 vS;
uniform vec3 uL, uKey, uShade, uSky, uGround;
uniform float uWorld, uRim, uLit, uFuzz;
#ifdef FACE
uniform vec3 cBelly, uHC, uHR, cDark, cGlow, cBlush, cMask, cBrow, cMouth, cTongue;
uniform vec4 uEye, uLid, uGaze, uMouth, uBrow, uOpt, uLook, uBelly;
float aa(float d, float w){
  return 1. - smoothstep(-w, w, d);
}
vec4 eye(vec2 p, float side, vec2 r, float lid, float happy, float w, vec3 skin){
  p = mat2(cos(uLook.y), sin(uLook.y) * side, -sin(uLook.y) * side, cos(uLook.y)) * p;
  vec2 q = p / r;
  float mr = min(r.x, r.y), e = (length(q) - 1.) * mr;
  vec4 o = vec4(0.);
  float top = mix(-.30, 1.12, lid) - .46 * q.x * q.x * (1. - lid * .5), low = mix(-.42, -1.2, smoothstep(0., .45, lid));
  float open = aa(e, w) * aa((q.y - top) * r.y, w) * aa((low - q.y) * r.y, w);
  float moon = smoothstep(.70, 1.04, length(q - vec2(-uGaze.x * .5, .34 - uGaze.y * .5))) * smoothstep(.5, -.5, q.y);
  if (uLook.x > .5) moon *= .30;
  if (uLook.x > 1.5) {
    float l = length(q - uGaze.xy * .4);
    moon = smoothstep(.52, .60, l) * smoothstep(.97, .88, length(q));
  }
  vec3 c = mix(cDark, cGlow, moon * mix(.95, .45, smoothstep(.022, .045, w)));
  vec2 g = q - vec2(-.30, min(.40, mix(-.30, 1.12, lid) - .50));
  g = mat2(.86, .5, -.5, .86) * g;
  float hi = aa((length(g / (vec2(.36, .27) * uLook.z)) - 1.) * .27 * mr, w);
  hi = max(hi, aa((length(q - vec2(.36, -.34)) - .13) * mr, w) * .85);
  c = mix(c, vec3(1.), hi);
  o = vec4(c, open);
  float shut = aa(e - .02 * mr, w) * (1. - aa((q.y - top) * r.y, w)) * step(lid, .97);
  o.rgb = mix(skin * .90, o.rgb, open);
  o.a = max(open, shut * .9);
  float line = aa(abs((q.y - top) * r.y) - .013 - w * .25, w) * aa(e - .012, w) * smoothstep(.97, .85, lid);
  o = mix(o, vec4(cDark, 1.), line);
  float hy = .30 - .85 * q.x * q.x;
  float sl = length(vec2(1., 1.7 * q.x * r.y / r.x));
  float smile = aa(abs((q.y - hy) * r.y) / sl - .024 - w * .2, w) * aa((abs(q.x) - .98) * r.x, w);
  return mix(o, vec4(cDark, smile), smoothstep(.45, .55, happy));
}
#endif
void main(){
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(vV), alb = vT;
  if (!gl_FrontFacing) N = -N;
  float metal = floor(vS.y / 2.) / 8., gloss = vS.y - floor(vS.y / 2.) * 2., ao = vS.z, flat_ = 0.;
  vec3 ink = vec3(0.);
#ifdef FACE
  if (vS.x > 1.5 && vP.z > .05) {
    float k = length(vec2(vP.x / uBelly.y, (vP.y - uBelly.x) / uBelly.z)) - 1.;
    float w = fwidth(k);
    alb = mix(alb, cBelly, smoothstep(.02 + w, -.10 - w, k));
  }
  if (vS.x > .5 && (vS.x < 1.5 || vS.x > 2.5)) {
    vec3 h = (vP - uHC) / uHR;
    if (h.z > -.1) {
      vec2 f = vec2(atan(h.x, h.z), atan(h.y, length(h.xz)));
      float w = max(length(vec2(dFdx(f.x), dFdy(f.x))), length(vec2(dFdx(f.y), dFdy(f.y)))) * .75 + 1e-5;
      float side = f.x < 0. ? -1. : 1.;
      vec2 m = vec2(abs(f.x), f.y);
      if (uOpt.x > 0.) {
        float k = min(length((m - uEye.xy - vec2(-.04, .05)) / vec2(.42, .44)) - 1., length((m - vec2(0., uMouth.w)) / vec2(.55, .30)) - 1.);
        alb = mix(alb, cMask, smoothstep(.05, -.05, k) * uOpt.x);
      }
      float bl = 1.25 * exp(-dot((m - vec2(uEye.x + uEye.z * 1.55, uEye.y - uEye.w * 1.08)) / vec2(.17, .115), (m - vec2(uEye.x + uEye.z * 1.55, uEye.y - uEye.w * 1.08)) / vec2(.17, .115)));
      alb = mix(alb, cBlush, min(1., bl) * uOpt.y);
      vec2 r = uEye.zw * (side < 0. ? uGaze.z : uGaze.w), c = vec2(uEye.x * side, uEye.y) + uGaze.xy * .20;
      vec2 bp = f - vec2((uEye.x - .03) * side, uEye.y + uEye.w + .13 + uBrow.x) - uGaze.xy * .1;
      float ba = uBrow.y * side;
      bp = mat2(cos(ba), sin(ba), -sin(ba), cos(ba)) * bp;
      alb = mix(alb, cBrow, aa((length(bp / vec2(.088, .050)) - 1.) * .050, w) * uBrow.z * smoothstep(.034, .020, w));
      vec4 e = eye(f - c, side, r, side < 0. ? uLid.x : uLid.y, uLid.z, w, alb);
      ink = e.rgb;
      flat_ = e.a;
      vec2 q = f - vec2(uGaze.x * .16, uMouth.w + uGaze.y * .12);
      float W = uMouth.y, mo = uMouth.x, x = uOpt.z > .5 ? abs(q.x) - W * .5 : q.x, ww = uOpt.z > .5 ? W * .5 : W;
      float cy = uMouth.z * (x * x / (ww * ww) - 1.);
      float st = aa(abs(q.y - cy) / length(vec2(1., 2. * uMouth.z * x / (ww * ww))) - .014 - w * .3, w) * aa(abs(q.x) - W, w);
      vec4 M = vec4(cDark, st * (1. - smoothstep(.12, .2, mo)));
      if (mo > .12) {
        float H = mix(.090, .28, mo), wd = W * mix(.34, 1.2, mo);
        vec2 u = (q - vec2(0., .02));
        float dn = length(vec2(u.x / wd, min(u.y, 0.) / H)) - 1., up = u.y - mix(.060, -.020, smoothstep(.2, .5, mo)) * (1. - u.x * u.x / (wd * wd));
        float s = max(dn * min(wd, H), up);
        vec3 cc = mix(cMouth, cTongue, aa((length((u - vec2(0., -H * .95)) / vec2(wd * .72, H * .55)) - 1.) * H * .5, w));
        M = vec4(cc, aa(s, w));
      }
      ink = mix(ink, M.rgb, M.a);
      flat_ = max(flat_, M.a);
    }
  }
#endif
  float fz = uFuzz * step(.5, vS.x), grain = sin(vP.x * 120. + 3. * sin(vP.y * 90.)) * sin(vP.y * 130. + 3. * sin(vP.z * 95.)) * sin(vP.z * 115. + 2.) * smoothstep(1.2, .3, length(vV) * .16);
  alb *= 1. + grain * .16 * fz;
  N = normalize(N + grain * .22 * fz);
  vec3 L = uWorld > .5 ? normalize((viewMatrix * vec4(uL, 0.)).xyz) : normalize(uL), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  float nl = dot(N, L), nv = clamp(dot(N, V), 0., 1.), uy = dot(N, up) * .5 + .5, F = pow(1. - nv, 3.);
  float d = smoothstep(-.42, .92, nl) * mix(.30, 1., ao);
  vec3 deep = alb * uShade * mix(vec3(1.), alb / (max(alb.r, max(alb.g, alb.b)) + .001), .45);
  vec3 c = mix(deep, alb * uKey, d);
  c += alb * vec3(1., .38, .22) * .13 * exp(-pow((nl + .02) / .3, 2.)) * ao;
  c += alb * mix(uGround, uSky, uy) * ao;
  c += (alb * .62 + .10 + .10 * max(alb.r, max(alb.g, alb.b))) * pow(1. - nv, 2.4) * uRim * (1. + fz * 1.1) * mix(.35, 1., uy) * mix(.5, 1., ao) * (1. - gloss * .75);
  vec3 Rf = reflect(-V, N);
  float rl = dot(Rf, L), ry = dot(Rf, up);
  float softbox = smoothstep(.86, .93, rl);
  vec3 env = mix(vec3(.10, .07, .09), vec3(.95, .97, 1.), smoothstep(-.25, .75, ry)) * mix(.4 + metal * .35, 1., ao);
  vec3 g = c + (env * (.018 + .42 * F) + softbox * .62) * gloss;
  c = mix(c, g, step(.01, gloss));
  vec3 me = mix(alb * alb * .50 + alb * .14, alb * 1.10, smoothstep(-.75, .70, ry)) * mix(.72, 1., ao) + softbox * (alb * .45 + .5) * .85 + alb * pow(max(rl, 0.), 5.) * .45 + F * (alb * .3 + .12);
  c = mix(c, me, metal);
  c = mix(c, alb * (1.02 + .35 * (1. - nv)) + vec3(.10) * nv, vS.w * uLit);
  c = mix(c, ink * mix(.82, 1.02, d) , flat_);
  gl_FragColor = vec4(c, 1.);
#include <encodings_fragment>
#include <fog_fragment>
}
`;
var LU;
function lightU() {
  if (LU) return LU;
  var l = C.light;
  LU = {
    uL: { value: new T.Vector3().fromArray(l.dir) },
    uWorld: { value: l.world ? 1 : 0 },
    uKey: { value: new T.Vector3().fromArray(l.key) },
    uShade: { value: new T.Vector3().fromArray(l.shade) },
    uSky: { value: new T.Vector3().fromArray(l.sky) },
    uGround: { value: new T.Vector3().fromArray(l.ground) },
    uRim: { value: l.rim }
  };
  return LU;
}
function v3(s) {
  return new T.Vector3().fromArray(lin(s));
}
function material(face) {
  var u = { fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogDensity: { value: 0 } },
    l = lightU();
  Object.keys(l).forEach(function (k) {
    u[k] = l[k];
  });
  u.uLit = { value: 1 };
  u.uFuzz = { value: (face && face.fuzz) || 0 };
  if (face) {
    var e = face.eye;
    Object.assign(u, {
      uHC: { value: new T.Vector3().fromArray(face.c) },
      uHR: { value: new T.Vector3().fromArray(face.r) },
      cDark: { value: v3(face.dark || C.eye.dark) },
      cGlow: { value: v3(face.glow) },
      cBelly: { value: v3(face.belly || '#ffffff') },
      cBlush: { value: v3(face.blush) },
      cMask: { value: v3(face.mask || '#ffffff') },
      cBrow: { value: v3(face.brow) },
      cMouth: { value: v3(C.eye.mouth) },
      cTongue: { value: v3(C.eye.tongue) },
      uEye: { value: new T.Vector4(e[0], e[1], e[2], e[3]) },
      uLid: { value: new T.Vector4(1, 1, 0, 0) },
      uGaze: { value: new T.Vector4(0, 0, face.sR || 1, face.sL || 1) },
      uMouth: { value: new T.Vector4(0, face.mouthW || 0.12, 0.05, face.mouthY || -0.3) },
      uBrow: { value: new T.Vector4(0, 0, face.browA === undefined ? 0.8 : face.browA, 0) },
      uLook: { value: new T.Vector4(face.eyeKind || 0, face.eyeTilt || 0, face.spark || 1, 0) },
      uBelly: { value: new T.Vector4().fromArray((face.bellyAt || [0.172, 0.12, 0.104]).concat(0)) },
      uOpt: { value: new T.Vector4(face.mask ? 1 : 0, face.blushA || 0.75, face.cat ? 1 : 0, 0) }
    });
  }
  var m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: true,
    skinning: true,
    defines: face ? { FACE: 1 } : {},
    extensions: { derivatives: true }
  });
  m.toneMapped = false;
  m.shadowSide = T.FrontSide;
  return m;
}

/* 04 BODIES. Six natures. Each differs in build, surface, stance and eyes; brows, blush, dark shining eyes and the skin keep them one family.
   A build returns: parts; j joints; top how far its crown is moved from the common one (y .725); face; poses its own numbers; and hover, card, w. */
var BODY = {};
var JOINTS = {
  body: [0, 0.2, 0],
  head: [0, 0.31, 0],
  aL: [0.138, 0.245, 0.045],
  aR: [-0.138, 0.245, 0.045],
  lL: [0.088, 0.075, 0],
  lR: [-0.088, 0.075, 0],
  tail: [0, 0.165, -0.13],
  f1: [0, 0.7, 0],
  f2: [0, 0.8, 0],
  fL: [0, 0.7, 0],
  fR: [0, 0.7, 0]
};
function pair(n, p) {
  var o = {};
  o[n + 'L'] = p;
  o[n + 'R'] = [-p[0], p[1], p[2]];
  return o;
}
function limbs(arm, leg) {
  var l = [];
  if (arm) l.push(['aL', arm], ['aR', flip(arm)]);
  if (leg) l.push(['lL', leg], ['lR', flip(leg)]);
  return l;
}
/* one closed body: below y0 it follows the body bone, above y1 the head bone, the limbs their own */
function trunkWeights(trunk, ls, y0, y1) {
  var g = near([['T', trunk]].concat(ls));
  return function (x, y, z) {
    var o = g(x, y, z),
      t = ss(y0, y1, y),
      w = o.T || 0;
    delete o.T;
    o.body = (o.body || 0) + w * (1 - t);
    o.head = w * t;
    return o;
  };
}
function joined(k, trunk, ls) {
  return U.apply(
    null,
    [k, trunk].concat(
      ls.map(function (e) {
        return e[1];
      })
    )
  );
}
function pads(d, x, z, rx, rz) {
  return {
    f: both(0, ell(x, 0.013, z, rx, 0.0125, rz)),
    col: mixC(lin(d.blush), lin(d.belly), 0.35),
    w: function (x) {
      return x > 0 ? { lL: 1 } : { lR: 1 };
    },
    h: 0.0125,
    keep: 1
  };
}

/* bun: a rice cake with cheeks on a small round body. Matte, heavy, content. */
BODY.bun = function (d) {
  var H = [0.362, 0.24, 0.292],
    head = U(0.12, ell(0, 0.48, 0, H[0], H[1], H[2]), both(0, ell(0.19, 0.414, 0.048, 0.19, 0.15, 0.2))),
    body = ell(0, 0.19, -0.004, 0.196, 0.155, 0.172),
    arm = cone([0.14, 0.245, 0.045], [0.212, 0.182, 0.098], 0.046, 0.056),
    leg = ell(0.092, 0.047, 0.05, 0.07, 0.047, 0.088),
    tail = ell(0, 0.135, -0.175, 0.052, 0.05, 0.05),
    l = limbs(arm, leg);
  l.push(['body', body]);
  if (d.tail !== 0) l.push(['tail', tail]);
  return {
    parts: [
      { f: head, face: 1, bone: 'head', col: d.skin, h: C.size.cell * 1.08 },
      { f: joined(0.035, body, l), face: 2, w: near(l), col: d.skin, h: 0.0222 },
      pads(d, 0.092, 0.056, 0.043, 0.052)
    ],
    j: {},
    top: [0, 0, 0],
    face: { c: [0, 0.455, 0], r: H, eye: [0.52, -0.14, 0.17, 0.285], mouthW: 0.088, mouthY: -0.315 }
  };
};
/* hare: a slim child with a smaller head, a pear for a belly and long feet. Matte like paper, always on its toes. */
BODY.hare = function (d) {
  var H = [0.272, 0.212, 0.24],
    head = U(0.1, ell(0, 0.522, 0, H[0], H[1], H[2]), both(0, ell(0.135, 0.462, 0.04, 0.14, 0.118, 0.16))),
    body = U(0.1, ell(0, 0.185, 0, 0.176, 0.13, 0.16), ell(0, 0.285, 0, 0.125, 0.12, 0.115)),
    arm = path(
      [
        [0.105, 0.325, 0.035],
        [0.185, 0.265, 0.065],
        [0.225, 0.195, 0.105]
      ],
      0.036,
      0.046,
      0.02
    ),
    leg = U(0.03, ell(0.092, 0.036, 0.085, 0.058, 0.036, 0.128), ell(0.095, 0.085, 0.01, 0.07, 0.07, 0.08)),
    tail = ell(0, 0.15, -0.18, 0.062),
    l = limbs(arm, leg);
  l.push(['body', body], ['tail', tail]);
  return {
    parts: [
      { f: head, face: 1, bone: 'head', col: d.skin, h: C.size.cell },
      { f: joined(0.035, body, l), face: 2, w: near(l), col: d.skin, h: 0.0215 },
      pads(d, 0.092, 0.098, 0.034, 0.08)
    ],
    j: Object.assign({ head: [0, 0.36, 0], tail: [0, 0.15, -0.15] }, pair('a', [0.11, 0.32, 0.035]), pair('l', [0.092, 0.08, 0.01])),
    top: [0, 0.005, 0],
    face: { c: [0, 0.5, 0], r: H, eye: [0.47, -0.11, 0.215, 0.3], mouthW: 0.15, mouthY: -0.345, bellyAt: [0.185, 0.108, 0.112] },
    poses: { sit: { by: -0.045, fz: 0.07 }, done: { by: -0.075, fz: -0.28 }, act: { hdy: 0.025 } },
    cardP: [0, 0.215, 0.275],
    w: 0.6,
    stride: 0.55
  };
};
/* post: an upright little pillar, one piece from top to toe. Glossy enamel, small bead eyes, stands to attention. */
BODY.post = function (d) {
  var trunk = lathe(
      0.035,
      0.722,
      function (t) {
        return mix(0.236, 0.222, t);
      },
      0.105,
      null,
      0.25
    ),
    arm = cone([0.205, 0.345, 0.03], [0.29, 0.27, 0.075], 0.04, 0.05),
    leg = ell(0.098, 0.044, 0.115, 0.074, 0.044, 0.108),
    l = limbs(arm, leg),
    s = 0.6;
  return {
    parts: [{ f: joined(0.03, trunk, l), face: 3, gloss: s, w: trunkWeights(trunk, l, 0.26, 0.46), col: d.skin, h: 0.0235 }],
    j: Object.assign({ head: [0, 0.36, 0] }, pair('a', [0.205, 0.34, 0.03]), pair('l', [0.09, 0.07, 0])),
    top: [0, 0, 0],
    tailZ: -0.075,
    face: {
      c: [0, 0.505, 0],
      r: [0.232, 0.232, 0.232],
      eye: [0.4, 0.02, 0.15, 0.185],
      eyeKind: 1,
      spark: 1.25,
      mouthW: 0.165,
      mouthY: -0.165,
      bellyAt: [0.205, 0.13, 0.105]
    },
    poses: {
      still: { hx: 0 },
      sit: { by: -0.012, bx: -0.1, fz: 0.15, fx: -1.2, fs: 0.02, sq: 0.93, up: -0.1 },
      done: { by: 0, bz: 0, bx: 0, hx: 0.05, hdy: 0, hdz: 0, up: 0.25, fw: -0.2, fz: 0, fx: 0.2, fs: 0, lay: 1, sq: 1 },
      act: { hdy: 0 }
    },
    cardP: [0, 0.185, 0.335],
    w: 0.52
  };
};
/* drop: a drop of paint in a gown that reaches the floor, thin long arms. Satin, colour runs down into the hem, sleepy tall eyes, sways. */
BODY.drop = function (d) {
  var trunk = U(0.17, ell(0, 0.165, 0, 0.262, 0.15, 0.24), ell(0, 0.3, 0, 0.165, 0.18, 0.16), ell(0, 0.525, 0, 0.262, 0.206, 0.238)),
    arm = path(
      [
        [0.14, 0.335, 0.04],
        [0.225, 0.29, 0.07],
        [0.275, 0.215, 0.12],
        [0.29, 0.165, 0.165]
      ],
      function (t) {
        return t > 0.8 ? 0.046 : 0.031;
      },
      0,
      0.02
    ),
    toe = ell(0.085, 0.03, 0.175, 0.06, 0.03, 0.07),
    l = limbs(arm, toe),
    a = lin(d.skin),
    b = lin(d.dip || d.belly);
  return {
    parts: [
      {
        f: joined(0.028, trunk, l),
        face: 3,
        gloss: 0.28,
        w: trunkWeights(trunk, l, 0.28, 0.42),
        h: 0.0235,
        paint: function (x, y, z) {
          var an = Math.atan2(x, z);
          return mixC(
            a,
            b,
            Math.min(
              1,
              ss(0.215, 0.045, y + 0.018 * Math.sin(an * 5) + 0.01 * Math.sin(an * 9 + 1)) +
                (x > 0 ? ss(0.085, 0.055, Math.sqrt(Math.pow(x - 0.292, 2) + Math.pow(y - 0.16, 2) + Math.pow(z - 0.17, 2))) : 0)
            )
          );
        }
      }
    ],
    j: Object.assign({ body: [0, 0.14, 0], head: [0, 0.34, 0] }, pair('a', [0.145, 0.335, 0.04]), pair('l', [0.085, 0.04, 0.1])),
    top: [0, 0.004, 0],
    face: {
      c: [0, 0.505, 0],
      r: [0.262, 0.206, 0.238],
      eye: [0.43, -0.09, 0.16, 0.29],
      lid: 0.84,
      eyeTilt: 0.1,
      mouthW: 0.11,
      mouthY: -0.33,
      bellyAt: [0.2, 0.001, 0.001]
    },
    poses: {
      sit: { by: -0.03, fz: 0.03, fx: -0.5, fs: 0.02, sq: 0.88, bx: -0.06 },
      done: { by: -0.03, bz: 0, bx: 0, hx: 0.12, hdy: -0.03, hdz: 0.02, up: 0.35, fw: -0.35, fz: 0.02, fx: 0, fs: 0.03, sq: 0.66 },
      act: { hdy: 0.01, up: 1.35 }
    },
    cardP: [0, 0.2, 0.345],
    w: 0.62,
    sway: 0.05
  };
};
/* block: head and body are one broad box on two thick legs, big fists. Leather, small eyes under heavy lids, stands wide. */
BODY.block = function (d) {
  var trunk = U(0.06, box(0, 0.425, 0, 0.305, 0.272, 0.222, 0.135), box(0, 0.3, 0.01, 0.318, 0.15, 0.232, 0.125)),
    arm = U(0.05, cone([0.285, 0.375, 0.02], [0.372, 0.275, 0.055], 0.058, 0.066), ell(0.385, 0.245, 0.07, 0.086)),
    leg = U(0.04, cone([0.165, 0.19, 0], [0.17, 0.07, 0.012], 0.09, 0.07), ell(0.172, 0.048, 0.045, 0.098, 0.048, 0.118)),
    l = limbs(arm, leg);
  return {
    parts: [
      { f: joined(0.035, trunk, l), face: 3, w: trunkWeights(trunk, l, 0.22, 0.42), col: d.skin, h: 0.025 },
      pads(d, 0.172, 0.055, 0.055, 0.07)
    ],
    j: Object.assign({ body: [0, 0.22, 0], head: [0, 0.3, 0] }, pair('a', [0.29, 0.37, 0.02]), pair('l', [0.165, 0.15, 0])),
    top: [0, -0.024, 0],
    face: {
      c: [0, 0.47, 0],
      r: [0.3, 0.26, 0.222],
      eye: [0.555, 0.06, 0.17, 0.18],
      lid: 0.8,
      spark: 0.85,
      mouthW: 0.09,
      mouthY: -0.12,
      bellyAt: [0.255, 0.001, 0.001]
    },
    poses: {
      sit: { by: -0.105, bz: -0.03, bx: -0.08, fy: -0.075, fz: 0.1, fx: -1.25, fs: 0.01, hdy: 0 },
      done: { by: -0.135, bz: 0, bx: 0, hx: 0.06, hdy: 0, hdz: 0, up: -0.15, fw: -0.35, fz: -0.03, fy: -0.02, fx: 0.5, fs: -0.02, sq: 0.95 },
      act: { hdy: 0, up: 1.45 },
      walk: { bx: 0.04 }
    },
    cardP: [0, 0.24, 0.33],
    cardS: 1.1,
    w: 0.86
  };
};
/* mist: the big soft head of a cloud, and below it no legs at all, only a wisp. Downy, gentle drooping eyes, never touches the ground. */
BODY.mist = function (d) {
  var H = [0.335, 0.25, 0.285],
    head = U(0.12, ell(0, 0.48, 0, H[0], H[1], H[2]), both(0, ell(0.172, 0.414, 0.048, 0.182, 0.15, 0.196))),
    body = path(
      [
        [0, 0.27, 0],
        [0, 0.2, 0],
        [0.004, 0.135, -0.012],
        [0.03, 0.08, -0.03],
        [0.075, 0.042, -0.045],
        [0.128, 0.032, -0.05],
        [0.178, 0.052, -0.045],
        [0.2, 0.09, -0.035]
      ],
      function (t) {
        return mix(0.168, 0.026, Math.pow(t, 0.72));
      },
      0,
      0.03
    ),
    arm = cone([0.125, 0.262, 0.055], [0.205, 0.215, 0.112], 0.042, 0.054),
    l = limbs(arm);
  l.push(['body', body]);
  var a = lin(d.skin),
    b = lin(d.f1 && d.feat === 'cloud' ? '#fff4fb' : d.belly);
  return {
    parts: [
      { f: head, face: 1, bone: 'head', col: d.skin, h: C.size.cell * 1.05 },
      {
        f: joined(0.035, body, l),
        face: 2,
        w: function (x, y, z) {
          var o = near(l)(x, y, z);
          if (y < 0.15) {
            var m = Math.max(ss(0.14, 0.07, y), ss(0.05, 0.09, x)) * (o.body || 0);
            o.tail = m;
            o.body = (o.body || 0) - m;
          }
          return o;
        },
        paint: function (x, y) {
          return mixC(a, b, ss(0.215, 0.07, y));
        },
        h: 0.0205
      }
    ],
    j: Object.assign({ tail: [0.01, 0.15, -0.02] }, pair('a', [0.13, 0.26, 0.055])),
    top: [0, 0, 0],
    hover: 0.055,
    face: {
      c: [0, 0.455, 0],
      r: H,
      eye: [0.485, -0.145, 0.19, 0.3],
      eyeTilt: -0.16,
      fuzz: 1,
      blushA: 0.9,
      mouthW: 0.125,
      mouthY: -0.33,
      bellyAt: [0.225, 0.1, 0.07]
    },
    poses: { sit: { by: -0.05, fz: 0, fx: 0, sq: 0.94, hdy: -0.02 }, done: { fz: 0 } },
    w: 0.7
  };
};
/* stilt: an egg on two long thin legs with big feet, flippers at its sides. Short velvet, huge ringed eyes, cranes to see. */
BODY.stilt = function (d) {
  var trunk = U(0.12, ell(0, 0.52, 0, 0.272, 0.212, 0.245), ell(0, 0.415, 0, 0.262, 0.18, 0.238)),
    arm = at(ell(0, -0.095, 0, 0.034, 0.12, 0.062), [0.248, 0.475, 0.01], [-0.15, 0, 0.42]),
    leg = U(0.025, cone([0.092, 0.27, 0], [0.098, 0.055, 0], 0.025, 0.027), ell(0.1, 0.034, 0.055, 0.074, 0.034, 0.108)),
    l = limbs(arm),
    a = lin(d.skin);
  return {
    parts: [
      { f: joined(0.02, trunk, l), face: 3, w: trunkWeights(trunk, l, 0.3, 0.44), col: d.skin, h: 0.0235 },
      {
        f: both(0, leg),
        col: d.shoe || d.brow,
        gloss: 0.35,
        w: function (x) {
          return x > 0 ? { lL: 1 } : { lR: 1 };
        },
        h: 0.0165
      }
    ],
    j: Object.assign({ body: [0, 0.3, 0], head: [0, 0.36, 0], tail: [0, 0.3, -0.2] }, pair('a', [0.24, 0.48, 0.01]), pair('l', [0.092, 0.27, 0])),
    top: [0, 0.006, 0],
    face: {
      c: [0, 0.5, 0],
      r: [0.272, 0.212, 0.245],
      eye: [0.445, -0.06, 0.245, 0.32],
      eyeKind: 2,
      fuzz: 0.55,
      mouthW: 0.125,
      mouthY: -0.4,
      bellyAt: [0.33, 0.15, 0.07]
    },
    poses: {
      sit: { by: -0.205, bz: -0.03, fy: -0.215, fz: 0.06, fx: -1.42, fs: 0.02, hdy: 0 },
      done: { by: -0.232, bz: 0, bx: 0, hx: 0.07, hdy: 0, hdz: 0, up: -0.1, fw: 0.1, fy: -0.225, fz: -0.06, fx: 1.45, fs: 0, sq: 0.95 },
      act: { hdy: 0, up: 1.55, fx: 0.2 },
      card: { up: 0.55 },
      walk: { bx: 0.12 }
    },
    cardP: [0, 0.33, 0.345],
    w: 0.6,
    stride: 1.35
  };
};

/* 05 FEATURES. What grows on the head: the one idea of each lead. Drawn for a crown at y .725; the build moves it. */
var F = {}; // features: field parts, joints, how they move: move(bones, a): a.lx a.lz lag, a.fold 0..1, a.perk 0..1, a.hab -1 or 0..1, a.t
function bell(t) {
  return t < 0 ? 0 : Math.sin(PI * clamp(t, 0, 1));
}
function lean(b, a, k) {
  b.f1.rotation.x = a.lx * k;
  b.f1.rotation.z = a.lz * k;
  b.f2.rotation.x = a.mx * k * 1.3;
  b.f2.rotation.z = a.mz * k * 1.3;
}
function blendY(lo, hi, y0, y1) {
  return function (x, y) {
    var t = ss(y0, y1, y),
      o = {};
    o[lo] = 1 - t;
    o[hi] = t;
    return o;
  };
}

F.pudding = function (d) {
  var y0 = 0.655,
    y1 = 0.985,
    r = function (t) {
      return mix(0.238, 0.15, t * (1.15 - 0.15 * t));
    },
    fl = function (a, t) {
      return 0.013 * Math.cos(9 * a) * (1 - t * 0.5);
    },
    w = blendY('f1', 'f2', 0.72, 0.95),
    body = lathe(y0, y1, r, 0.055, fl, 0.32),
    shell = lathe(
      y0,
      y1 + 0.016,
      function (t) {
        return r(t) + 0.015;
      },
      0.062,
      fl,
      0.32
    );
  var cap = D(
    function (x, y, z) {
      var a = Math.atan2(x, z),
        e = y1 - 0.085 - 0.04 * Math.sin(5 * a + 0.6) - 0.022 * Math.sin(3 * a + 2),
        q = shell(x, y, z),
        p = (e - y) * 0.75,
        k = 0.03,
        h = Math.max(k - Math.abs(q - p), 0) / k;
      return Math.max(q, p) + h * h * k * 0.25;
    },
    [-0.3, 0.8, -0.3, 0.3, y1 + 0.016, 0.3]
  );
  var tp = [-0.03, 0.035, -0.01],
    tr = [-0.04, 0, -0.165];
  body = at(body, tp, tr);
  cap = at(cap, tp, tr);
  return {
    parts: [
      { f: body, col: d.f1, gloss: 0.45, w: w, h: 0.0225 },
      { f: cap, col: d.f2, gloss: 0.95, w: w, h: 0.018 }
    ],
    j: { f1: [0, 0.68, 0], f2: [0, 0.8, 0] },
    move: function (b, a) {
      lean(b, a, 0.75);
      var h = a.hab < 0 ? 0 : Math.sin(a.hab * PI * 7) * (1 - a.hab) * 0.16;
      b.f1.rotation.z += h * 0.5;
      b.f2.rotation.z += h;
      var s = 1 - a.fold * 0.2 + a.perk * 0.1 + a.sq * 0.8;
      b.f1.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    }
  };
};
F.book = function (d) {
  var W = 0.345,
    H = 0.335,
    sh = function (x) {
      var u = clamp(x / W, 0, 1);
      return 0.052 * Math.sin(PI * Math.pow(u, 0.75));
    };
  function slab(cx, cy, hx, hy, r, z0, th) {
    return D(
      function (x, y, z) {
        var qx = Math.abs(x - cx) - hx + r,
          qy = Math.abs(y - cy - 0.012 * Math.sin(PI * clamp(x / W, 0, 1))) - hy + r,
          d2 = Math.sqrt(Math.pow(Math.max(qx, 0), 2) + Math.pow(Math.max(qy, 0), 2)) + Math.min(Math.max(qx, qy), 0) - r,
          dz = Math.abs(z - z0 - sh(x)) - th,
          e = th * 0.98,
          a = Math.max(d2 + e, 0),
          b = Math.max(dz + e, 0);
        return (Math.sqrt(a * a + b * b) + Math.min(Math.max(d2, dz) + e, 0) - e) * 0.85;
      },
      [cx - hx, cy - hy - 0.02, z0 - 0.08, cx + hx, cy + hy + 0.03, z0 + 0.13]
    );
  }
  var pose = [-0.1, 0.42, -0.2],
    p = [0, 0.665, -0.05],
    cov = at(slab(W / 2 + 0.005, H / 2, W / 2 + 0.02, H / 2, 0.08, 0, 0.031), p, pose),
    pag = at(slab(W / 2 - 0.005, H / 2 + 0.004, W / 2 - 0.008, H / 2 - 0.026, 0.058, 0.042, 0.027), p, pose),
    ink = [];
  function on(x, y) {
    return [x, y, 0.07 + sh(x)];
  }
  [0, 1, 2].forEach(function (i) {
    ink.push(
      cone(on(0.085, 0.25 - i * 0.066), on(0.165, 0.252 - i * 0.066), 0.0125),
      cone(on(0.165, 0.252 - i * 0.066), on(i === 2 ? 0.19 : 0.265, 0.25 - i * 0.066), 0.0125)
    );
  });
  var lines = at(U.apply(null, [0].concat(ink)), p, pose),
    A3 = [on(0.085, 0.125), on(0.175, 0.125), on(0.262, 0.125), on(0.218, 0.192), on(0.173, 0.262), on(0.128, 0.192)],
    tri = [];
  A3.forEach(function (q, i) {
    tri.push(cone(q, A3[(i + 1) % 6], 0.0135));
  });
  var pic = at(U.apply(null, [0].concat(tri)), p, pose);
  var mark = U(0.01, box(0, 0.15, -0.2, 0.034, 0.075, 0.012, 0.011), box(0, 0.085, -0.225, 0.034, 0.035, 0.012, 0.011));
  return {
    parts: [
      { f: cov, col: d.f1, bone: 'fL', gloss: 0.35, h: 0.0235 },
      { f: flip(cov), col: d.f1, bone: 'fR', gloss: 0.35, h: 0.0235 },
      { f: pag, col: d.f2, bone: 'fL', h: 0.0225 },
      { f: flip(pag), col: d.f2, bone: 'fR', h: 0.0225 },
      { f: lines, col: d.f3, bone: 'fL', h: 0.011, thin: 1, keep: 1 },
      { f: flip(pic), col: d.f3, bone: 'fR', h: 0.011, thin: 1, keep: 1 }
    ],
    j: { fL: p, fR: p },
    move: function (b, a) {
      var o = a.fold * 0.75 + (a.hab < 0 ? 0 : (0.5 - 0.5 * Math.cos(a.hab * PI * 6)) * 0.55) - a.perk * 0.22;
      b.fL.rotation.set(a.lx * 0.8 + a.fold * 0.25, -o * 1.1, a.lz * 0.8 + a.mz * 0.4 - o * 0.1 - a.lx * 0.5);
      b.fR.rotation.set(a.lx * 0.8 + a.fold * 0.25, o * 1.1, a.lz * 0.8 + a.mz * 0.4 + o * 0.1 + a.lx * 0.5);
    }
  };
};
F.plug = function (d) {
  var col = lathe(
      0.672,
      0.752,
      function (t) {
        return mix(0.225, 0.205, t);
      },
      0.032,
      null,
      0.24
    ),
    s = cone([0.112, 0.73, 0], [0.112, 0.848, 0], 0.06),
    m = cone([0.112, 0.83, 0], [0.112, 0.99, 0], 0.048),
    rib = U(0, ring(0.112, 0.775, 0, 0.052, 0.015), ring(0.112, 0.812, 0, 0.052, 0.015)),
    c = [],
    i;
  for (i = 0; i <= 22; i++) {
    var t = i / 22,
      a = -PI / 2 + t * PI * 3.1,
      r = 0.13 * (1 - t * 0.55);
    c.push([
      0.05 + t * 0.13 + r * Math.cos(a) * 0.25,
      0.155 + r * (1 + Math.sin(a)) * 0.8 + t * 0.03,
      -0.13 - ss(0, 0.3, t) * 0.09 - r * Math.cos(a) * 0.7
    ]);
  }
  var cord = path(c, 0.027, 0.027);
  return {
    parts: [
      { f: col, col: d.f1, bone: 'f1', gloss: 0.55 },
      { f: U(0, s, rib), col: d.f3, bone: 'fL', gloss: 0.3, h: 0.0145 },
      { f: flip(U(0, s, rib)), col: d.f3, bone: 'fR', gloss: 0.3, h: 0.0145 },
      { f: m, col: d.f2, metal: 1, bone: 'fL', h: 0.0135 },
      { f: flip(m), col: d.f2, metal: 1, bone: 'fR', h: 0.0135 },
      { f: cord, col: d.f1, bone: 'tail', gloss: 0.5, h: 0.0135 }
    ],
    j: { f1: [0, 0.69, 0], fL: [0.112, 0.74, 0], fR: [-0.112, 0.74, 0], tail: [0, 0.17, -0.14] },
    tail: 0,
    move: function (b, a) {
      var h = a.hab < 0 ? 0 : Math.sin(a.hab * PI * 8) * (1 - a.hab);
      b.fL.rotation.set(a.mx * 1.1 + a.fold * 0.5, 0, a.mz * 1.1 - a.fold * 0.95 + a.perk * 0.08 + h * 0.22);
      b.fR.rotation.set(a.mx * 1.1 + a.fold * 0.5, 0, a.mz * 1.1 + a.fold * 0.95 - a.perk * 0.08 + h * 0.22);
      b.tail.rotation.set(Math.sin(a.t * 1.7) * 0.06, Math.sin(a.t * 1.3) * 0.14 + h * 0.5, a.mz);
    }
  };
};
F.brush = function (d) {
  var fer = U(
      0.012,
      lathe(
        0.65,
        0.79,
        function (t) {
          return mix(0.142, 0.118, t);
        },
        0.016,
        null,
        0.18
      ),
      ring(0, 0.706, 0, 0.133, 0.014, 0.018),
      ring(0, 0.75, 0, 0.126, 0.013, 0.017)
    ),
    P = [
      [0, 0.775, 0],
      [-0.006, 0.82, 0],
      [-0.01, 0.865, 0],
      [-0.008, 0.915, 0],
      [0.004, 0.965, 0],
      [0.028, 1.015, 0],
      [0.064, 1.06, 0],
      [0.11, 1.092, 0]
    ],
    W = [0.1, 0.115, 0.12, 0.113, 0.093, 0.064, 0.035, 0.009],
    tuft = path(
      P,
      function (t) {
        var i = Math.min(6, Math.floor(t * 7 + 1e-6));
        return mix(W[i], W[i + 1], t * 7 - i);
      },
      0,
      0.03
    ),
    a = lin(d.f1),
    b = lin(d.f2),
    c = lin(d.f3);
  var hair = D(function (x, y, z) {
    return tuft(x, y, z) + 0.004 * Math.sin(12 * Math.atan2(x, z)) * ss(1.0, 0.9, y) * ss(0.8, 0.83, y);
  }, tuft.b);
  return {
    parts: [
      { f: fer, col: d.f4, metal: 0.85, bone: 'f1', h: 0.0165 },
      {
        f: hair,
        h: 0.0155,
        gloss: 0.55,
        paint: function (x, y, z) {
          var an = Math.atan2(x, z),
            e = 0.945 + 0.016 * Math.sin(3 * an + 1),
            t = ss(e - 0.014, e + 0.01, y);
          return mixC(mixC(a, [a[0] * 0.55, a[1] * 0.45, a[2] * 0.4], ss(-0.2, -1, Math.sin(12 * an)) * 0.5), b, t);
        },
        w: blendY('f1', 'f2', 0.8, 0.97)
      }
    ],
    j: { f1: [0, 0.68, 0], f2: [0, 0.84, 0] },
    move: function (b, a) {
      lean(b, a, 0.9);
      var h = a.hab < 0 ? 0 : bell(a.hab);
      b.f1.rotation.x += h * 0.16 * Math.sin(a.hab * PI * 4);
      b.f1.rotation.z += h * 0.16 * Math.cos(a.hab * PI * 4);
      b.f2.rotation.x += h * 0.5 * Math.sin(a.hab * PI * 4 - 0.5);
      b.f2.rotation.z += h * 0.5 * Math.cos(a.hab * PI * 4 - 0.5) - a.fold * 0.55 + a.perk * 0.35;
      b.f1.rotation.z -= a.fold * 0.15;
    }
  };
};
F.lock = function (d) {
  var R = 0.172,
    r = 0.047,
    y = 0.775,
    p = [[-R, 0.6, 0]],
    i;
  for (i = 0; i <= 18; i++) {
    var a = PI - (PI * i) / 18;
    p.push([R * Math.cos(a), y + R * Math.sin(a), 0]);
  }
  p.push([R, 0.6, 0]);
  var sh = path(p, r, r),
    k = d.build === 'block' ? [0.305, 0.236, 1.35] : [0.205, 0.166, 1] /* keyhole: height, how far forward, size */,
    key = shift(
      U(0.012, ell(0, 0, 0, 0.034 * k[2], 0.034 * k[2], 0.022), cone([0, -0.02, 0], [0, -0.066 * k[2], -0.002], 0.015 * k[2], 0.025 * k[2])),
      [0, k[0], k[1]]
    );
  return {
    parts: [
      { f: sh, col: d.f1, metal: 1, bone: 'f1', h: 0.0155 },
      { f: both(0, ring(R, 0.7, 0, 0.052, 0.021, 0.024)), col: d.f2, bone: 'head', gloss: 0.5, h: 0.0135 },
      { f: key, col: d.f3, bone: 'body', gloss: 0.6, h: 0.0115, keep: 1 }
    ],
    j: { f1: [-R, 0.68, 0] },
    move: function (b, a) {
      var h = a.hab < 0 ? 0 : ss(0, 0.25, a.hab) * (1 - ss(0.8, 0.84, a.hab)),
        snap = a.hab < 0 ? 0 : bell((a.hab - 0.84) / 0.16);
      b.f1.position.y += h * 0.075 + a.perk * 0.05 - a.fold * 0.085 - snap * 0.02 + clamp(a.my, -0.03, 0.04);
      b.f1.rotation.y = h * 0.55 * ss(0.2, 0.45, a.hab) * (1 - ss(0.65, 0.8, a.hab));
      b.f1.rotation.z = a.lz * 0.15;
    }
  };
};
F.cloud = function (d) {
  var l = [
      [0, 0.845, -0.03, 0.145],
      [0.155, 0.835, -0.03, 0.13],
      [0.3, 0.755, -0.03, 0.13],
      [0.395, 0.68, -0.05, 0.088],
      [0.105, 0.77, 0.125, 0.098],
      [0.245, 0.735, 0.095, 0.09],
      [0.17, 0.765, -0.19, 0.14],
      [0.31, 0.69, -0.16, 0.11],
      [0, 0.79, -0.2, 0.15],
      [0.13, 0.67, -0.26, 0.12]
    ],
    fs = [],
    a = lin(d.f1),
    b = lin(d.f2);
  l.forEach(function (s) {
    fs.push(ell(s[0], s[1], s[2], s[3]));
    if (s[0]) fs.push(ell(-s[0], s[1] + (s[3] > 0.12 ? 0.012 : -0.006), s[2], s[3] * 1.03));
  });
  var f = U.apply(null, [0.028].concat(fs)),
    puff = U(
      0.016,
      ell(0.35, 0.955, 0.03, 0.056, 0.052, 0.05),
      ell(0.408, 0.938, 0.03, 0.04, 0.034, 0.036),
      ell(0.296, 0.936, 0.03, 0.036, 0.031, 0.034)
    );
  return {
    parts: [
      {
        f: f,
        h: 0.0245,
        paint: function (x, y, z, ny) {
          return mixC(b, a, clamp(ss(0.5, 0.8, y) * 0.75 + ny * 0.35 + 0.1, 0, 1));
        },
        w: function (x, y) {
          var t = ss(0.58, 0.82, y);
          return { head: (1 - t) * 0.8 + 0.001, f1: t * 0.55 + (1 - t) * 0.2, f2: t * 0.45 };
        }
      },
      { f: puff, col: d.f1, bone: 'fL', h: 0.017 }
    ],
    j: { f1: [0, 0.6, -0.03], f2: [0, 0.74, -0.03], fL: [0.335, 0.95, 0.03] },
    move: function (b, a) {
      lean(b, a, 0.55);
      var h = a.hab < 0 ? 0 : bell(a.hab) * 0.1,
        s = 1 + h + a.perk * 0.07 + Math.sin(a.t * 1.9) * 0.012;
      b.f1.scale.set(s + a.fold * 0.06, s - a.fold * 0.17, s + a.fold * 0.04);
      b.f1.position.y += a.my * 0.5;
      b.fL.position.y += Math.sin(a.t * 1.4) * 0.018 + a.my * 1.2 + a.perk * 0.05 - a.fold * 0.1;
      b.fL.position.x += Math.sin(a.t * 0.9) * 0.012 + a.mz * -0.2;
      b.fL.scale.setScalar(1 + h * 2.4 - a.fold * 0.2);
    }
  };
};
function aim(v) {
  var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(v[0], v[1], v[2]).normalize()),
    e = new T.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}
F.scope = function (d) {
  var u = [0.72, 0.66, 0.22],
    r = aim(u),
    p = [0.015, 0.655, 0.0],
    t1 = at(
      lathe(
        0,
        0.23,
        function () {
          return 0.09;
        },
        0.02,
        null,
        0.12
      ),
      p,
      r
    ),
    t2 = at(
      lathe(
        0.18,
        0.415,
        function (t) {
          return mix(0.106, 0.128, t * t);
        },
        0.02,
        null,
        0.16
      ),
      p,
      r
    ),
    rim = at(ring(0, 0.412, 0, 0.118, 0.024, 0.026), p, r),
    band = at(ring(0, 0.19, 0, 0.1, 0.017, 0.018), p, r),
    lens = at(ell(0, 0.407, 0, 0.108, 0.034, 0.108), p, r),
    base = ell(0.01, 0.672, 0, 0.135, 0.062, 0.135),
    L = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]);
  return {
    parts: [
      { f: base, col: d.f2, bone: 'head', gloss: 0.4, h: 0.017 },
      { f: t1, col: d.f3, bone: 'f1', gloss: 0.5 },
      { f: t2, col: d.f1, bone: 'f2', gloss: 0.55, h: 0.0165 },
      { f: rim, col: d.f2, metal: 0.9, bone: 'f2', h: 0.0135 },
      { f: band, col: d.f2, metal: 0.9, bone: 'f2', h: 0.0135 },
      { f: lens, col: d.f4, bone: 'f2', gloss: 1, glow: 0.35, h: 0.014 }
    ],
    j: { f1: p, f2: [p[0], p[1], p[2]] },
    move: function (b, a) {
      var h = bell(a.hab),
        e = a.perk * 0.055 + h * 0.05 - a.fold * 0.125;
      b.f1.rotation.set(a.lx * 0.6 + a.fold * 0.25, h * 0.9 * Math.sin(a.hab * PI * 2) + a.gz * 0.5, a.lz * 0.6 - a.fold * 0.35);
      b.f2.position.x += (u[0] / L) * e;
      b.f2.position.y += (u[1] / L) * e;
      b.f2.position.z += (u[2] / L) * e;
    }
  };
};

/* features for a lead whose name nobody has drawn yet */
F.sprout = function (d) {
  var st = path(
      [
        [0, 0.68, 0],
        [0.012, 0.76, 0],
        [0, 0.84, 0]
      ],
      0.03,
      0.026
    ),
    lf = at(
      U(0.03, ell(0.13, 0, 0, 0.135, 0.075, 0.028), cone([0.02, 0, 0], [0.27, 0.012, 0], 0.024, 0.012)),
      [0.008, 0.845, 0],
      [0.22, -0.18, 0.48]
    );
  return {
    parts: [
      { f: st, col: d.f1, bone: 'f1', h: 0.016 },
      { f: lf, col: d.f1, bone: 'fL', gloss: 0.5, h: 0.017 },
      { f: flip(lf), col: d.f2, bone: 'fR', gloss: 0.5, h: 0.017 }
    ],
    j: { f1: [0, 0.69, 0], fL: [0, 0.845, 0], fR: [0, 0.845, 0] },
    move: function (b, a) {
      lean(b, a, 0.6);
      var h = bell(a.hab) * Math.sin(a.hab * 20) * 0.3,
        u = a.mz * 0.8;
      b.fL.rotation.set(a.mx, 0, u - a.fold * 0.95 + a.perk * 0.3 + h);
      b.fR.rotation.set(a.mx, 0, u + a.fold * 0.95 - a.perk * 0.3 - h);
    }
  };
};
F.mushroom = function (d) {
  var cap = lathe(
      0.635,
      0.985,
      function (t) {
        return 0.43 * Math.sqrt(Math.max(0, 1 - Math.pow(t * 0.98, 2.3))) + 0.01;
      },
      0.05,
      null,
      0.46
    ),
    sp = [
      [0, 0.9, 0.235, 0.085],
      [0.24, 0.8, 0.235, 0.07],
      [-0.25, 0.8, 0.22, 0.078],
      [0.13, 0.975, 0.02, 0.07],
      [-0.15, 0.96, -0.05, 0.06],
      [0.36, 0.76, -0.02, 0.06],
      [-0.36, 0.75, -0.06, 0.055],
      [0, 0.84, -0.31, 0.08],
      [0.25, 0.8, -0.24, 0.06]
    ],
    l = [];
  sp.forEach(function (s) {
    l.push(ell(s[0], s[1], s[2], s[3], s[3] * 0.8, s[3]));
  });
  var sh = D(function (x, y, z) {
      return cap(x, y, z) - 0.008;
    }, cap.b),
    all = U.apply(null, [0].concat(l)),
    dots = D(function (x, y, z) {
      return Math.max(sh(x, y, z), all(x, y, z));
    }, all.b);
  return {
    parts: [
      { f: cap, col: d.f1, bone: 'f1', gloss: 0.7, h: 0.029 },
      { f: dots, col: d.f2, bone: 'f1', gloss: 0.3, h: 0.0195, thin: 1 }
    ],
    j: { f1: [0, 0.68, 0] },
    move: function (b, a) {
      lean(b, a, 0.35);
      var s = 1 + a.perk * 0.06 - a.fold * 0.12 + bell(a.hab) * 0.06;
      b.f1.scale.set(1 + a.fold * 0.05, s, 1 + a.fold * 0.05);
    }
  };
};
F.acorn = function (d) {
  var cap = lathe(
      0.6,
      0.885,
      function (t) {
        return 0.375 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.6) * 0.93));
      },
      0.045,
      function (a, t) {
        return 0.01 * Math.cos(a * 14 + (Math.floor(t * 5) & 1) * PI) * Math.abs(Math.sin(t * 5 * PI));
      },
      0.42
    ),
    st = path(
      [
        [0, 0.87, 0],
        [0.012, 0.94, 0],
        [0.045, 0.99, 0]
      ],
      0.04,
      0.034
    );
  return {
    parts: [
      { f: cap, col: d.f1, bone: 'f1', h: 0.0205, gloss: 0.15 },
      { f: st, col: d.f2, bone: 'f1', h: 0.017 }
    ],
    j: { f1: [0, 0.68, 0] },
    move: function (b, a) {
      lean(b, a, 0.3);
      b.f1.position.y += Math.max(0, a.my) * 0.8 + bell((a.hab * 2) % 1) * (a.hab < 0 ? 0 : 0.04) - a.fold * 0.03;
    }
  };
};
F.letter = function (d) {
  var p = [0.01, 0.825, 0],
    r = [-0.08, 0, -0.13],
    env = at(box(0, 0, 0, 0.215, 0.145, 0.034, 0.03), p, r),
    flap = at(U(0, cone([-0.185, 0.118, 0.032], [0, -0.012, 0.04], 0.0125), cone([0.185, 0.118, 0.032], [0, -0.012, 0.04], 0.0125)), p, r),
    seal = at(ell(0, -0.016, 0.042, 0.046, 0.046, 0.02), p, r);
  return {
    parts: [
      { f: env, col: d.f1, bone: 'f1', h: 0.0205 },
      { f: flap, col: d.brow, bone: 'f1', h: 0.0125, thin: 1, keep: 1 },
      { f: seal, col: d.f2, bone: 'f1', gloss: 0.8, h: 0.0135, thin: 1, keep: 1 }
    ],
    j: { f1: [0, 0.69, 0] },
    move: function (b, a) {
      lean(b, a, 0.7);
      b.f1.rotation.z += bell(a.hab) * Math.sin(a.hab * 14) * 0.22 - a.fold * 0.25;
      b.f1.position.y += a.perk * 0.03;
    }
  };
};
F.candle = function (d) {
  var wax = U(
      0.02,
      lathe(
        0.67,
        0.835,
        function () {
          return 0.14;
        },
        0.035,
        null,
        0.16
      ),
      cone([0.09, 0.8, 0.09], [0.095, 0.735, 0.1], 0.034, 0.04),
      cone([-0.11, 0.8, 0.065], [-0.115, 0.765, 0.07], 0.03, 0.034)
    ),
    fl = U(0.03, ell(0, 0.905, 0, 0.08, 0.078, 0.08), cone([0, 0.92, 0], [0.016, 1.03, 0], 0.064, 0.01));
  return {
    parts: [
      { f: wax, col: d.f1, bone: 'f1', gloss: 0.4, h: 0.0165 },
      {
        f: fl,
        paint: function (x, y) {
          return mixC(lin('#fff3a0'), lin('#ff8a2b'), ss(0.87, 1.0, y));
        },
        bone: 'f2',
        glow: 1,
        h: 0.0125
      }
    ],
    j: { f1: [0, 0.68, 0], f2: [0, 0.84, 0] },
    move: function (b, a) {
      lean(b, a, 0.4);
      var s = 1 + Math.sin(a.t * 7) * 0.05 + Math.sin(a.t * 11.3) * 0.04 + a.perk * 0.2 - a.fold * 0.35 + bell(a.hab) * 0.25;
      b.f2.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    }
  };
};
F.snail = function (d) {
  var p = [],
    n = 34,
    i;
  for (i = 0; i <= n; i++) {
    var t = i / n,
      a = -PI * 0.5 - t * PI * 3.6,
      r = 0.172 * (1 - t * 0.86);
    p.push([r * Math.cos(a), 0.855 + r * Math.sin(a) * 0.98, -0.02]);
  }
  var sh = path(
      p,
      function (t) {
        return mix(0.066, 0.034, t);
      },
      0,
      0.012
    ),
    ds = at(
      lathe(
        -0.03,
        0.03,
        function () {
          return 0.165;
        },
        0.02,
        null,
        0.18
      ),
      [0, 0.855, -0.02],
      [PI / 2, 0, 0]
    );
  return {
    parts: [
      { f: sh, bone: 'f1', gloss: 0.65, h: 0.0175, col: d.f1 },
      { f: ds, col: d.f2, bone: 'f1', h: 0.0185 }
    ],
    j: { f1: [0, 0.69, 0] },
    move: function (b, a) {
      lean(b, a, 0.6);
      b.f1.rotation.z += bell(a.hab) * 0.5 * Math.sin(a.hab * 9) - a.fold * 0.25 + a.perk * 0.1;
    }
  };
};
F.feelers = function (d) {
  var st = path(
      [
        [0.09, 0.67, 0.02],
        [0.11, 0.77, 0.03],
        [0.17, 0.86, 0.05],
        [0.245, 0.905, 0.07]
      ],
      0.028,
      0.022
    ),
    ball = ell(0.262, 0.915, 0.075, 0.082);
  return {
    parts: [
      { f: st, col: d.f2, bone: 'fL', h: 0.0155 },
      { f: flip(st), col: d.f2, bone: 'fR', h: 0.0155 },
      { f: ball, col: d.f1, bone: 'fL', gloss: 0.9, h: 0.0175 },
      { f: flip(ball), col: d.f1, bone: 'fR', gloss: 0.9, h: 0.0175 }
    ],
    j: { fL: [0.09, 0.68, 0.02], fR: [-0.09, 0.68, 0.02] },
    move: function (b, a) {
      var h = bell(a.hab) * Math.sin(a.hab * 24) * 0.25;
      b.fL.rotation.set(a.mx * 1.2 + a.fold * 0.6, 0, a.mz * 1.2 - a.fold * 0.5 + a.perk * 0.25 + h);
      b.fR.rotation.set(a.mx * 1.2 + a.fold * 0.6, 0, a.mz * 1.2 + a.fold * 0.5 - a.perk * 0.25 + h);
    }
  };
};
F.fin = function (d) {
  var f = U(
      0.05,
      cone([0, 0.68, 0.2], [0, 0.9, -0.05], 0.05, 0.045),
      cone([0, 0.68, -0.16], [0, 0.9, -0.05], 0.055, 0.045),
      cone([0, 0.9, -0.05], [0, 0.995, -0.15], 0.045, 0.018),
      ell(0, 0.75, 0, 0.046, 0.14, 0.17)
    ),
    s = at(U(0.03, ell(0.1, 0.02, 0, 0.135, 0.085, 0.034), ell(0.12, -0.05, 0, 0.1, 0.06, 0.03)), [0.315, 0.5, -0.05], [0, 0.42, 0.42]);
  f = at(f, [0, 0, 0], [0, -0.75, 0]);
  return {
    parts: [
      { f: f, col: d.f1, bone: 'f1', gloss: 0.5, h: 0.0185 },
      { f: s, col: d.f1, bone: 'fL', gloss: 0.5, h: 0.0175 },
      { f: flip(s), col: d.f1, bone: 'fR', gloss: 0.5, h: 0.0175 }
    ],
    j: { f1: [0, 0.69, 0], fL: [0.315, 0.5, -0.05], fR: [-0.315, 0.5, -0.05] },
    move: function (b, a) {
      lean(b, a, 0.5);
      var h = bell(a.hab) * Math.sin(a.hab * 22) * 0.5;
      b.f1.rotation.z += a.fold * 0.5;
      b.fL.rotation.set(0, 0, a.mz + a.perk * 0.5 - a.fold * 0.5 + h + a.my * 4);
      b.fR.rotation.set(0, 0, a.mz - a.perk * 0.5 + a.fold * 0.5 - h - a.my * 4);
    }
  };
};

/* 06 LEADS. A design (01 SETTINGS) becomes a model: body, feature, face. Unknown names get a stable design of their own. */
function moved(q, v) {
  var o = Object.assign({}, q, { f: shift(q.f, v) });
  if (q.w)
    o.w = function (x, y, z) {
      return q.w(x - v[0], y - v[1], z - v[2]);
    };
  if (q.paint)
    o.paint = function (x, y, z, a, b) {
      return q.paint(x - v[0], y - v[1], z - v[2], a, b);
    };
  return o;
}
/* bare: the same being without its head feature, for the test that the builds can be told apart */
function leadModel(d, bare) {
  var f = F[d.feat](d);
  if (bare) f.parts = [];
  d.tail = f.tail;
  var B = BODY[d.build || 'bun'](d),
    v = B.top,
    j = {};
  Object.keys(f.j).forEach(function (k) {
    j[k] = [f.j[k][0] + v[0], f.j[k][1] + v[1], f.j[k][2] + v[2]];
  });
  var parts = B.parts.concat(
    f.parts.map(function (q) {
      return moved(q, q.bone === 'tail' ? [0, 0, B.tailZ || 0] : q.bone === 'body' ? [0, 0, 0] : v);
    })
  );
  if (j.tail) j.tail = [f.j.tail[0], f.j.tail[1], f.j.tail[2] + (B.tailZ || 0)];
  return {
    geo: build(parts, C.size.cell),
    j: Object.assign({}, JOINTS, B.j, j),
    move: f.move,
    h: 1,
    d: d,
    hover: B.hover,
    poses: B.poses,
    cardP: B.cardP,
    cardS: B.cardS,
    w: B.w,
    sway: B.sway,
    stride: B.stride,
    cover: d.skin,
    shadow: B.shadow || 0.46,
    face: Object.assign({ glow: d.glow, blush: d.blush, brow: d.brow, belly: d.belly }, B.face, d.face)
  };
}
/* a name nobody has drawn: the same name always gives the same whole being */
function stranger(n) {
  var h = hash(n),
    k = Object.keys(C.extra),
    e = null,
    i;
  for (i = 0; i < k.length && !e; i++) if (C.extra[k[i]].re.test(String(n).toLowerCase())) e = k[i];
  e = e || k[h % k.length];
  var s = C.skins[hash('skin of ' + n) % C.skins.length],
    x = C.extra[e],
    v = h >>> 13;
  return {
    name: n,
    feat: e,
    ko: s[0] + ' ' + x.ko,
    idea: x.idea,
    habit: x.habit,
    skin: s[1],
    belly: s[2],
    blush: s[3],
    brow: s[4],
    glow: s[5],
    f1: x.f1,
    f2: x.f2,
    build: Object.keys(BODY)[hash('build of ' + n) % 6],
    face: { cat: (v >> 2) & 1 }
  };
}

/* 07 HELPERS. Workers and reviewers by model family, and the three programs, which have no face. */
function kin(m) {
  m = String(m || '').toLowerCase();
  return /helium|gemini|flash/.test(m) ? 'Helium' : /neon/.test(m) ? 'Neon' : /sonnet/.test(m) ? 'Sonnet' : /opus|claude/.test(m) ? 'Opus' : 'other';
}
function smallModel(k, rev) {
  var c = C.kin[k],
    fl = k === 'Helium',
    h = [0, c.build[0], 0, c.build[1], c.build[2], c.build[3]],
    s = c.build[1] / 0.372 /* how broad beside the common one */,
    rise = c.build[0] + c.build[2] - 0.75 /* how far the crown is from the common one */,
    cell = (C.size.cellSmall / C.size.worker) * (rev ? 0.8 : 1),
    fine = cell * 0.72,
    P = [],
    mv = null,
    J = {
      body: [0, 0.2, 0],
      head: [0, 0.25, 0],
      aL: [0.315, 0.34, 0.1],
      aR: [-0.315, 0.34, 0.1],
      lL: [0.13, 0.1, 0],
      lR: [-0.13, 0.1, 0],
      tail: [0, 0.16, 0],
      f1: [0, 0.74, 0],
      f2: [0, 0.86, 0]
    };
  var blob = fl
    ? U(0.14, ell(h[0], h[1], h[2], h[3], h[4], h[5]), cone([0, 0.34, 0], [0, 0.205, 0], 0.17, 0.05))
    : U(0.14, ell(h[0], h[1], h[2], h[3], h[4], h[5]), both(0, ell(0.185 * s, h[1] - 0.085, 0.06, 0.205 * s, h[4] * 0.6, h[5] * 0.68)));
  var dy = fl ? 0.13 : 0,
    arm = cone([0.325 * s, 0.335 + dy + rise * 0.6, 0.1], [0.325 * s + 0.085, 0.275 + dy + rise * 0.6, 0.175], 0.058, 0.072),
    foot = ell(0.135 * Math.sqrt(s), 0.062, 0.085, 0.098, 0.062, 0.122);
  J.aL[0] = 0.315 * s;
  J.aR[0] = -J.aL[0];
  J.aL[1] = J.aR[1] = fl ? 0.47 : 0.34 + rise * 0.6;
  if (k === 'Opus')
    P.push({
      f: lathe(
        0.655,
        0.995,
        function (t) {
          return 0.285 * Math.pow(1 - t, 0.82) + 0.035;
        },
        0.035,
        function (a, t) {
          return 0.024 * Math.cos(7 * (a + t * 1.7)) * (1 - t * 0.8);
        },
        0.36
      ),
      col: c.f1,
      gloss: 0.35,
      w: blendY('f1', 'f2', 0.74, 0.96),
      h: fine * 1.12
    });
  P.push({ f: blob, face: 1, col: c.skin, bone: 'head', gloss: fl ? 0.8 : k === 'Neon' ? 0.65 : 0, h: cell });
  P.push({
    f: fl ? both(0, arm) : U(0, both(0, arm), both(0, foot)),
    col: c.skin,
    gloss: fl ? 0.8 : k === 'Neon' ? 0.65 : 0,
    h: fine * 1.1,
    w: function (x, y, z) {
      var u = Math.abs(x);
      return !fl && foot(u, y, z) < arm(u, y, z) ? (x > 0 ? { lL: 1 } : { lR: 1 }) : x > 0 ? { aL: 1 } : { aR: 1 };
    }
  });
  if (fl) {
    P.push({
      f: lathe(
        0.135,
        0.215,
        function (t) {
          return mix(0.082, 0.03, t);
        },
        0.018,
        null,
        0.1
      ),
      col: c.skin,
      bone: 'head',
      gloss: 0.8,
      h: fine * 0.8
    });
    var q = [],
      i;
    for (i = 0; i <= 12; i++)
      q.push([((0.045 * Math.sin(i * 0.95) * i) / 12) * 1.6, 0.15 - i * 0.0165, ((0.045 * Math.cos(i * 0.95) * i) / 12) * 1.4]);
    P.push({ f: path(q, 0.016, 0.016), col: c.f1, bone: 'tail', h: fine * 0.72, thin: 1 });
    mv = function (b, a) {
      b.tail.rotation.set(a.mx * 2 + Math.sin(a.t * 2.1) * 0.2, 0, a.mz * 2 + Math.sin(a.t * 1.7) * 0.25);
    };
  }
  if (k === 'Neon') {
    P.push({
      f: path(
        [
          [0, 0.72, 0],
          [-0.045, 0.815, 0],
          [0.085, 0.845, 0],
          [-0.055, 0.935, 0],
          [0.075, 0.965, 0],
          [0.045, 1.03, 0]
        ],
        0.04,
        0.036
      ),
      col: c.f1,
      glow: 1,
      w: blendY('f1', 'f2', 0.78, 0.95),
      h: fine * 0.72
    });
  }
  if (k === 'Sonnet') {
    /* a quill: broad vane with one nick, a pale shaft lying on it */
    var qp = [-0.02, 0.72, -0.02],
      qr = [-0.1, -0.35, -0.38],
      vane = U(0.06, ell(0, 0.16, 0, 0.14, 0.145, 0.038), ell(0.035, 0.3, 0, 0.115, 0.14, 0.034));
    vane = cut(vane, at(box(0, 0, 0, 0.06, 0.013, 0.1, 0.005), [0.165, 0.155, 0], [0, 0, 0.6]), 0.03);
    P.push({ f: at(vane, qp, qr), col: c.f2, gloss: 0.15, w: blendY('f1', 'f2', 0.78, 0.98), h: fine });
    P.push({
      f: at(cone([0, -0.03, 0.018], [0.05, 0.36, 0.022], 0.026, 0.014), qp, qr),
      col: c.f1,
      w: blendY('f1', 'f2', 0.78, 0.98),
      h: fine * 0.75,
      thin: 1,
      keep: 1
    });
  }
  if (k === 'other')
    P.push({
      f: shift(U(0.02, cone([0, 0.72, 0], [0.015, 0.86, 0], 0.032, 0.03), ell(0.018, 0.915, 0, 0.085, 0.078, 0.085)), [0, rise, 0]),
      col: c.f1,
      gloss: 0.4,
      w: blendY('f1', 'f2', 0.76 + rise, 0.88 + rise),
      h: fine
    });
  if (rev) {
    var q = c.eye[0],
      X = h[3] * 0.41,
      Y = h[1] - 0.02 + (c.eye[1] - 0.05) * h[4] * 0.9,
      Z = h[5] * 0.95 + 0.032,
      R = 0.145;
    P.push({
      f: at(ring(0, 0, 0, R, 0.024, 0.03), [X + 0.035, Y + 0.012, Z], [PI / 2, 0, -q]),
      col: C.lens,
      metal: 1,
      bone: 'head',
      h: fine * 0.85
    });
    P.push({
      f: cone([X + 0.035 + R * 0.8, Y - R * 0.6, Z - 0.055], [0.325 * s + 0.1, Y - 0.185, 0.175], 0.024, 0.03),
      col: C.handle,
      gloss: 0.5,
      bone: 'head',
      h: fine * 0.85
    });
  }
  var H = (rev ? C.size.reviewer : C.size.worker) * c.h;
  return {
    geo: build(P, cell),
    j: J,
    h: H,
    tall: 1,
    w: 0.84 * Math.max(1, s),
    shadow: 0.44 * Math.sqrt(s),
    move: mv,
    hover: fl ? 0.1 : 0,
    cover: c.skin,
    coverS: 1,
    cardS: 1.25,
    cardP: [0, 0.23, 0.46],
    pieceP: [0, 0.135 + dy * 0.8, 0.47],
    pieceS: 1.42,
    pace: 1.5,
    face: {
      c: [0, h[1] - 0.02, 0],
      r: [h[3], h[4], h[5]],
      eye: c.eye,
      eyeKind: c.eyeKind,
      mouthY: c.eye[1] - 0.205,
      mouthW: 0.115,
      glow: c.glow,
      blush: c.blush,
      brow: c.brow,
      sL: rev ? 1.3 : 1,
      cat: k === 'Neon' || k === 'other' ? 1 : 0
    },
    poses: {
      done: { bx: 0, hx: 0.06, by: -0.075, bz: 0, hdy: 0, hdz: 0, sq: 0.86, up: -0.25, fw: -0.7, fz: -0.12, fs: 0.02 },
      sit: { by: -0.055, bz: -0.03, bx: -0.1, hdy: 0, fz: 0.1, fx: -1.0, fs: 0.05 },
      card: { hx: -0.12, fw: -0.5 },
      act: { hdy: 0, up: 1.35 }
    }
  };
}

function programModel(n) {
  var id = C.programs[n] ? n : /merge|train/.test(n) ? 'merge-train' : /deliver|install/.test(n) ? 'deliver' : 'watch',
    c = C.programs[id],
    P = [],
    m = null,
    J = { body: [0, 0.1, 0], head: [0, 0.1, 0], f1: [0, 0.6, 0] },
    X = [0, 0, PI / 2],
    Z = [PI / 2, 0, 0],
    poses = {},
    h = 0.036;
  function put(f, col, o) {
    P.push(Object.assign({ f: f, col: col, bone: 'body', h: h, gloss: 0.6 }, o));
  }
  if (id === 'merge-train') {
    J.f1 = [0, 0.56, 0.27];
    put(box(0, 0.185, 0.02, 0.185, 0.055, 0.43, 0.04), c[3]);
    put(
      at(
        lathe(
          0,
          0.52,
          function () {
            return 0.185;
          },
          0.05,
          null,
          0.2
        ),
        [0, 0.42, -0.1],
        Z
      ),
      c[0]
    );
    put(
      at(
        lathe(
          0.0,
          0.05,
          function () {
            return 0.205;
          },
          0.022,
          null,
          0.22
        ),
        [0, 0.42, 0.3],
        Z
      ),
      c[3],
      { metal: 0.7, h: 0.028 }
    );
    put(box(0, 0.5, -0.27, 0.215, 0.265, 0.165, 0.06), c[1]);
    put(box(0, 0.785, -0.27, 0.265, 0.045, 0.215, 0.042), c[2], { h: 0.032 });
    put(cut(box(0, 0.6, -0.1, 0.13, 0.085, 0.02, 0.018), box(0, 0.6, -0.1, 0.012, 0.1, 0.05, 0.004)), c[0], { h: 0.024 });
    put(
      U(
        0.04,
        cone([0.1, 0.55, 0.27], [0, 0.74, 0.27], 0.052, 0.058),
        cone([-0.1, 0.55, 0.27], [0, 0.74, 0.27], 0.052, 0.058),
        cone([0, 0.74, 0.27], [0, 0.88, 0.27], 0.06, 0.075),
        at(ring(0, 0, 0, 0.075, 0.028), [0, 0.9, 0.27])
      ),
      c[2],
      { bone: 'f1', h: 0.027 }
    );
    for (var s = -1; s < 2; s += 2)
      [-0.27, 0.02, 0.29].forEach(function (z) {
        put(
          at(
            lathe(
              -0.035,
              0.035,
              function () {
                return 0.125;
              },
              0.024,
              null,
              0.14
            ),
            [s * 0.215, 0.125, z],
            X
          ),
          c[2],
          { h: 0.032 }
        );
        put(ell(s * 0.255, 0.125, z, 0.022, 0.045, 0.045), c[3], { h: 0.026 });
      });
    put(U(0.02, ell(0, 0.19, 0.47, 0.05, 0.05, 0.045), ell(0, 0.19, -0.44, 0.05, 0.05, 0.045)), c[3], { metal: 0.8, h: 0.026 });
    m = function (b, a) {
      var k = a.act ? Math.sin(a.t * 12) * 0.08 : 0;
      b.f1.scale.set(1 - k, 1 + k, 1 - k);
      b.body.rotation.x = a.lx * 0.2;
    };
  }
  if (id === 'deliver') {
    J.f1 = [0, 0.8, 0];
    put(box(0, 0.37, 0, 0.285, 0.235, 0.285, 0.045), c[0], { gloss: 0.1, h: 0.042 });
    put(box(0, 0.37, 0, 0.055, 0.247, 0.297, 0.03), c[1], { h: 0.034 });
    put(box(0, 0.37, 0, 0.297, 0.247, 0.055, 0.03), c[1], { h: 0.034 });
    put(
      U(
        0.02,
        cone([0.19, 0.06, 0.27], [0.19, 0.06, -0.27], 0.032),
        cone([-0.19, 0.06, 0.27], [-0.19, 0.06, -0.27], 0.032),
        both(0, cone([0.19, 0.06, 0.14], [0.17, 0.17, 0.12], 0.026)),
        both(0, cone([0.19, 0.06, -0.14], [0.17, 0.17, -0.12], 0.026))
      ),
      c[3],
      { h: 0.026 }
    );
    put(cone([0, 0.6, 0], [0, 0.83, 0], 0.036), c[3], { h: 0.026 });
    put(U(0.03, both(0, ell(0.21, 0.86, 0, 0.215, 0.022, 0.068)), ell(0, 0.87, 0, 0.062, 0.05, 0.062)), c[2], { bone: 'f1', h: 0.027 });
    poses.act = { lift: 0.16 };
    m = function (b, a) {
      b.f1.rotation.y = a.act ? a.t * 24 : 0.5;
      b.body.rotation.z = a.lz * 0.3;
    };
  }
  if (id === 'watch') {
    J.f1 = [0, 0.7, 0];
    var r = function (y) {
      return mix(0.27, 0.17, y / 0.56);
    };
    [
      [0, 0.16, 0],
      [0.13, 0.3, 1],
      [0.27, 0.44, 0],
      [0.41, 0.57, 1]
    ].forEach(function (e) {
      put(
        lathe(
          e[0],
          e[1],
          function () {
            return r(e[0]);
          },
          0.036,
          null,
          0.3
        ),
        c[e[2]],
        { h: 0.031, gloss: 0.5 }
      );
    });
    put(
      lathe(
        0.555,
        0.615,
        function () {
          return 0.235;
        },
        0.026,
        null,
        0.26
      ),
      c[3],
      { h: 0.03 }
    );
    put(
      lathe(
        0.6,
        0.8,
        function () {
          return 0.135;
        },
        0.02,
        null,
        0.16
      ),
      c[2],
      { glow: 1, gloss: 0.9, h: 0.03 }
    );
    put(both(0, box(0.128, 0.7, 0, 0.02, 0.1, 0.075, 0.015)), c[3], { bone: 'f1', h: 0.024 });
    put(
      U(
        0.02,
        lathe(
          0.795,
          0.955,
          function (t) {
            return 0.2 * (1 - t) + 0.022;
          },
          0.02,
          null,
          0.22
        ),
        ell(0, 0.965, 0, 0.036)
      ),
      c[1],
      { h: 0.028 }
    );
    m = function (b, a) {
      b.f1.rotation.y = a.act ? a.t * 3.2 : 0.35;
    };
  }
  poses.sit = { by: 0, bz: 0, bx: 0, br: 0, hx: 0, hr: 0 };
  poses.done = { by: 0, bz: 0, bx: 0, hx: 0, hdy: 0, hdz: 0, sq: 1 };
  poses.still = { hx: 0 };
  poses.act = Object.assign({ hx: 0, hdy: 0 }, poses.act || { lift: 0 });
  poses.walk = { hx: 0, bx: 0 };
  return { geo: build(P, h), j: J, h: C.size.program, tall: 1, w: 0.7, shadow: 0.46, move: m, face: null, thing: true, cover: c[1], poses: poses };
}

/* 08 THINGS. The card, the criteria, the piece of work, the cover of one never seen, the contact shadow. */
var propMat;
function prop() {
  return propMat || (propMat = material(null));
}
function once(k, fn) {
  return cache[k] || (cache[k] = fn());
}
function cardGeo() {
  return once('card', function () {
    var q = [],
      n = 12,
      i,
      z = 0.024;
    for (i = 0; i <= n; i++) {
      var a = PI * 1.02 - (i / n) * PI * 1.42;
      q.push([0.062 * Math.cos(a), 0.052 + 0.062 * Math.sin(a), z]);
    }
    q.push([0, -0.022, z], [0, -0.045, z]);
    return build(
      [
        { f: box(0, 0, 0, 0.172, 0.16, 0.02, 0.019), col: C.card, gloss: 0.15, h: 0.021 },
        { f: box(0, 0, -0.006, 0.187, 0.175, 0.018, 0.018), col: C.ink, gloss: 0.4, h: 0.021, thin: 1 },
        { f: U(0, path(q, 0.019, 0.019), ell(0, -0.1, z, 0.024, 0.024, 0.019)), col: C.ink, gloss: 0.5, h: 0.0125, thin: 1, keep: 1 }
      ],
      0.016
    );
  });
}
function beadGeo(s) {
  return once('bead' + s, function () {
    var c = C.bead[s],
      r = 0.036;
    return build(
      [
        s === 'pass'
          ? { f: ell(0, 0.036, 0, r), col: c, gloss: 0.9 }
          : s === 'open'
            ? { f: ring(0, 0.013, 0, 0.027, 0.0125), col: c, gloss: 0.3 }
            : s === 'waived'
              ? { f: box(0, 0.014, 0, 0.04, 0.014, 0.016, 0.013), col: c, gloss: 0.2 }
              : {
                  f: U(
                    0.004,
                    cone([-0.027, 0.015, -0.027], [0.027, 0.015, 0.027], 0.0135),
                    cone([-0.027, 0.015, 0.027], [0.027, 0.015, -0.027], 0.0135)
                  ),
                  col: c,
                  gloss: 0.6
                }
      ],
      0.0125
    );
  });
}
function pieceGeo() {
  return once('piece', function () {
    return build(
      [
        {
          f: cut(box(0, 0, 0, 0.082, 0.078, 0.078, 0.024), box(0.075, 0.072, 0.075, 0.05, 0.05, 0.05, 0.012), 0.02),
          paint: function (x, y) {
            return mixC(lin(C.piece), lin(C.pieceLow), ss(0.06, -0.08, y));
          },
          gloss: 0.9,
          glow: 0.18
        }
      ],
      0.0165
    );
  });
}
/* the cover of one who was never seen: a cloth bundle tied on top, two feet below. */
function coverGeo(col, k) {
  return once('cover' + col + k, function () {
    var a = lin(C.cloth),
      b = lin(col),
      kn = [0, 0.765, 0],
      sack = lathe(
        0.055,
        0.765,
        function (t) {
          return 0.305 * Math.pow(Math.sin(PI * clamp(0.2 + t * 0.8, 0, 1)), 0.62) + 0.045;
        },
        0.05,
        function (an, t) {
          return 0.016 * Math.cos(an * 7 + Math.sin(an * 2)) * ss(0.45, 1, t) + 0.01 * Math.cos(an * 5 + 1) * ss(0.45, 0, t);
        },
        0.38
      ),
      ear = U(0.03, cone([0.03, 0.775, 0], [0.125, 0.885, 0.01], 0.034, 0.06), cone([0.125, 0.885, 0.01], [0.195, 0.905, 0.02], 0.06, 0.022));
    return build(
      [
        {
          f: sack,
          bone: 'hip',
          paint: function (x, y, z) {
            return mixC(a, b, ss(0.63, 0.74, y) * 0.9 + ss(0.13, 0.06, y) * 0.5);
          },
          h: 0.03
        },
        {
          f: U(0.02, both(0, ear), ell(kn[0], kn[1], 0.01, 0.062, 0.052, 0.06)),
          col: col,
          w: function (x, y) {
            return { hip: ss(0.9, 0.77, y) + 0.01, f1: ss(0.77, 0.9, y) };
          },
          h: 0.021
        },
        { f: ring(0, 0.742, 0, 0.088, 0.03), col: C.ink, bone: 'hip', gloss: 0.5, h: 0.0155 },
        {
          f: both(0, ell(0.115, 0.046, 0.195, 0.072, 0.046, 0.098)),
          col: col,
          w: function (x) {
            return x > 0 ? { lL: 1 } : { lR: 1 };
          }
        }
      ],
      0.024
    );
  });
}
var shadowMat;
function shadowMesh(r) {
  shadowMat =
    shadowMat ||
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; void main(){ float d = length(u); gl_FragColor = vec4(.05, .02, .09, .46 * pow(max(0., 1. - d), 1.5)); }'
    });
  var m = new T.Mesh(
    once('disc', function () {
      var g = new T.PlaneGeometry(2, 2);
      g.rotateX(-PI / 2);
      return g;
    }),
    shadowMat
  );
  m.scale.set(r, 1, r);
  m.position.y = 0.004;
  m.renderOrder = -1;
  return m;
}

/* 09 ACTOR. The rig: poses, springs, hop, step, lag, gaze, blink; what it carries. All numbers come from 01 SETTINGS. */
function hash(s) {
  var h = 2166136261;
  s = String(s || '');
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}
function rng(a) {
  return function () {
    a = (a + 1831565813) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function quiet() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

function Actor(M, o) {
  var self = this,
    s = M.h,
    i;
  this.M = M;
  this.o = o;
  this.rand = rng(hash((o.name || o.model || '') + (o.scope || '') + (o.seed || '')));
  this.group = new T.Group();
  this.inner = new T.Group();
  this.group.add(this.inner);
  this.b = {};
  this.rest = {};
  BONES.forEach(function (n) {
    self.b[n] = new T.Bone();
  });
  var PA = { body: 'hip', head: 'body', f1: 'head', f2: 'f1', fL: 'head', fR: 'head', aL: 'body', aR: 'body', lL: 'hip', lR: 'hip', tail: 'body' },
    J = M.j;
  J.hip = [0, 0, 0];
  BONES.forEach(function (n) {
    var p = PA[n],
      j = J[n] || J.body || [0, 0, 0],
      q = p ? J[p] || [0, 0, 0] : [0, 0, 0];
    self.rest[n] = [j[0] - q[0], j[1] - q[1], j[2] - q[2]];
    self.b[n].position.fromArray(self.rest[n]);
    if (p) self.b[p].add(self.b[n]);
  });
  this.inner.add(this.b.hip);
  this.inner.updateMatrixWorld(true);
  this.skel = new T.Skeleton(
    BONES.map(function (n) {
      return self.b[n];
    })
  );
  this.inner.scale.setScalar(s);
  this.mat = material(M.face || null);
  if (!M.face) {
    this.mat.uniforms.uLit = { value: 1 };
  }
  this.mesh = new T.SkinnedMesh(M.geo, this.mat);
  this.mesh.castShadow = true;
  this.mesh.frustumCulled = false;
  this.inner.add(this.mesh);
  this.mesh.bind(this.skel, new T.Matrix4());
  this.shade = shadowMesh(M.shadow || 0.4);
  if (o.ground !== false) this.inner.add(this.shade);
  this.hit = new T.Mesh(
    once('hit', function () {
      return new T.SphereGeometry(0.5, 10, 8);
    }),
    once('hitm', function () {
      return new T.MeshBasicMaterial({ visible: false });
    })
  );
  this.hit.scale.set((M.w || 0.72) * 1.05, M.tall || 1.02, (M.w || 0.72) * 0.95);
  this.hit.position.y = (M.tall || 1) / 2;
  this.inner.add(this.hit);
  this.p = Object.assign({}, C.rest, M.rest || {});
  this.v = {};
  for (i in C.rest) this.v[i] = 0;
  this.id = 'still';
  this.t = this.rand() * 9;
  this.lag = { x: 0, z: 0, mx: 0, mz: 0, vx: 0, vz: 0, wx: 0, wz: 0, y: 0, vy: 0 };
  this.yaw = 0;
  this.yawTo = 0;
  this.hop = -1;
  this.next = 1 + this.rand() * 4;
  this.blink = this.rand() * 4;
  this.hab = -1;
  this.habNext = 3 + this.rand() * 7;
  this.g = { x: 0, y: 0, tx: 0, ty: 0, next: 2 };
  this.phase = this.rand();
  this.py = 0;
  this.target = null;
  this.still = o.motion === false || (o.motion === undefined && quiet());
  this.first = true;
  this.sqx = 0;
}
var A = Actor.prototype;
A.goal = function () {
  return Object.assign({}, C.rest, this.M.rest || {}, C.poses[this.id], (this.M.poses || {})[this.id] || {});
};
A.pose = function (id, o) {
  o = o || {};
  if (!C.poses[id]) id = 'unknown';
  if (id === 'card' && this.M.thing) id = 'still';
  var was = this.id;
  this.id = id;
  if (id === 'unknown' && !this.cover && this.M.cover) {
    this.cover = new T.SkinnedMesh(coverGeo(this.M.cover, ''), prop());
    this.cover.castShadow = true;
    this.cover.frustumCulled = false;
    this.cover.scale.setScalar(this.M.coverS || 1);
    this.inner.add(this.cover);
    this.cover.bind(this.skel, new T.Matrix4());
  }
  if (this.cover) this.cover.visible = id === 'unknown';
  this.mesh.visible = !(this.cover && id === 'unknown');
  if (id === 'card' && !this.card) {
    this.card = new T.Mesh(cardGeo(), prop());
    this.card.castShadow = true;
    this.card.scale.setScalar(0.001);
    this.inner.add(this.card);
  }
  var d = o.dir;
  if (d && typeof d === 'object') d = Math.atan2(d.x, d.z);
  if (typeof d === 'number') this.yawTo = d;
  else if (id !== 'walk') this.yawTo = 0;
  if (this.pieceMesh) this.pieceMesh.visible = id !== 'unknown';
  if (id === 'act' && !(o.now || this.still)) this.hop = 0;
  else this.hop = -1;
  this.next = C.move.hop.every[0] + this.rand() * C.move.hop.every[1];
  if (o.now || this.still || this.first) {
    this.p = this.goal();
    for (var k in this.v) this.v[k] = 0;
    this.yaw = this.yawTo;
    if (o.phase !== undefined) this.phase = o.phase;
    this.frozen = true;
    this.first = false;
    this.apply(0);
  } else this.p.lift = was === 'act' ? this.p.lift : 0;
  return this.h;
};
A.look = function (v) {
  this.target = v ? new T.Vector3().copy(v) : null;
  if (this.still) this.apply(0);
};
A.step = function (dt) {
  if (this.still) return false;
  dt = Math.min(dt || 0, 0.1);
  this.frozen = false;
  var n = Math.max(1, Math.ceil(dt * 90)),
    h = dt / n;
  for (var i = 0; i < n; i++) this.tick(h);
  this.apply(dt);
  return true;
};
A.tick = function (h) {
  var W = C.move,
    H = W.hop,
    e1 = H.crouch,
    e2 = e1 + H.air,
    e3 = e2 + H.land,
    g = this.goal(),
    p = this.p,
    v = this.v,
    k,
    L = this.lag,
    r = this.rand;
  this.t += h;
  if (this.id !== 'done' && this.id !== 'unknown') g.lift = 0;
  if (this.id === 'act') {
    if (this.hop < 0) {
      g.lift = 0;
      g.fx = 0;
      if ((this.next -= h) < 0) {
        this.hop = 0;
        this.next = H.every[0] + r() * H.every[1];
      }
    }
  }
  this.hy = 0;
  this.hs = 1;
  if (this.hop >= 0) {
    var t = (this.hop += h);
    if (t < e1) this.hs = 1 - H.squash * Math.sin((t / e1) * PI * 0.5);
    else if (t < e2) {
      var u = (t - e1) / H.air;
      this.hy = H.high * u * (1 - u);
      this.hs = mix(1 - H.squash, H.stretch, ss(0, 0.25, u)) - 0.1 * ss(0.35, 0.65, u) + 0.08 * ss(0.8, 1, u);
    } else if (t < e3) {
      u = (t - e2) / H.land;
      this.hs = 1.02 - 0.2 * bell(Math.min(1, u * 1.15));
    } else this.hop = -1;
  }
  if (this.id === 'walk') {
    this.phase = (this.phase + h * (this.M.pace || W.step.perSecond)) % 1;
    this.gait();
  }
  for (k in g) {
    var quick = k === 'lid' || k === 'happy' || k === 'mo' || k === 'brow' || k === 'bt';
    if (quick) p[k] += (g[k] - p[k]) * (1 - Math.exp(-h * 16));
    else {
      v[k] += ((g[k] - p[k]) * W.spring[0] - v[k] * W.spring[1]) * h;
      p[k] += v[k] * h;
    }
  }
  var dy = Math.atan2(Math.sin(this.yawTo - this.yaw), Math.cos(this.yawTo - this.yaw)),
    yv = dy * 9;
  this.yaw += yv * h;
  var hy = this.hy + p.by + p.hdy,
    vy = (hy - this.py) / h;
  this.py = hy;
  var ax = clamp(-vy * 0.12 - p.hx * 0.15, -0.5, 0.5),
    az = clamp(-yv * 0.06 - p.hr * 0.5 + (this.id === 'walk' ? Math.cos(this.phase * 2 * PI) * 0.16 : 0), -0.5, 0.5);
  L.vx += ((ax - L.x) * W.lag[0] - L.vx * W.lag[1]) * h;
  L.x += L.vx * h;
  L.vz += ((az - L.z) * W.lag[0] - L.vz * W.lag[1]) * h;
  L.z += L.vz * h;
  L.wx += ((L.x * 1.2 - L.mx) * W.tip[0] - L.wx * W.tip[1]) * h;
  L.mx += L.wx * h;
  L.wz += ((L.z * 1.2 - L.mz) * W.tip[0] - L.wz * W.tip[1]) * h;
  L.mz += L.wz * h;
  L.vy += ((clamp(-vy * 0.05, -0.09, 0.09) - L.y) * W.bounce[0] - L.vy * W.bounce[1]) * h;
  L.y += L.vy * h;
  this.blink -= h;
  if (this.blink < -0.15) this.blink = W.blink[0] + r() * W.blink[1] - (r() < 0.18 ? 1.7 : 0);
  if (this.hab >= 0) {
    this.hab += h / W.habit.lasts;
    if (this.hab > 1) {
      this.hab = -1;
      this.habNext = W.habit.every[0] + r() * W.habit.every[1];
    }
  } else if ((this.habNext -= h) < 0 && (this.id === 'still' || this.id === 'act')) this.hab = 0;
  var G = this.g;
  if ((G.next -= h) < 0) {
    G.next = W.glance[0] + r() * W.glance[1];
    var a = r() < 0.45;
    G.tx = a ? 0 : (r() - 0.5) * 1.5;
    G.ty = a ? 0 : (r() - 0.4) * 0.7;
  }
};
A.gait = function () {
  var W = C.move.step,
    u = (this.phase * 2) % 1,
    s = Math.sin(PI * u);
  this.hy = W.high * s;
  this.hs = 1 + W.stretch * s - W.squash * Math.pow(1 - s, 4);
};
A.apply = function () {
  var M = this.M,
    p = this.p,
    b = this.b,
    R = this.rest,
    L = this.lag,
    self = this,
    t = this.t,
    id = this.id,
    k,
    fz = this.frozen;
  BONES.forEach(function (n) {
    b[n].position.fromArray(R[n]);
    b[n].rotation.set(0, 0, 0);
    b[n].scale.set(1, 1, 1);
  });
  if (fz) {
    this.hy = 0;
    this.hs = 1;
    if (id === 'walk') {
      this.gait();
      L.z = Math.cos(this.phase * 2 * PI) * 0.16;
      L.mz = L.z * 1.3;
    }
  }
  var bw = C.move.breath[id] || C.move.breath.still,
    br = fz ? 0 : Math.sin((t * 2 * PI) / bw[0]) * bw[1],
    s = p.sq * (this.hs || 1) * (1 + br),
    q = 1 / Math.sqrt(s),
    hover = M.hover ? M.hover + (fz ? 0 : Math.sin(t * 1.6) * 0.018) : 0;
  if (hover && (id === 'sit' || id === 'done')) hover *= id === 'sit' ? 0.45 : 0;
  var walk = id === 'walk',
    w = walk ? Math.cos(this.phase * 2 * PI) : 0,
    lift = (this.hy || 0) + p.lift;
  b.hip.position.y = lift + hover;
  b.hip.scale.set(q, s, q);
  var lay = p.lay || 0;
  b.hip.rotation.z = w * C.move.step.roll - lay * 1.5 + (M.sway && !fz ? Math.sin(t * 1.15) * M.sway : 0);
  if (lay) {
    b.hip.position.x = -0.36 * lay;
    b.hip.position.y += 0.225 * lay;
  }
  this.inner.rotation.y = this.yaw;
  var gx = 0,
    gy = 0,
    T0 = this.target;
  if (T0) {
    var l = this.inner.worldToLocal(T0.clone());
    l.y -= 0.45;
    gx = clamp(Math.atan2(l.x, l.z), -1.25, 1.25);
    if (l.z < 0 && Math.abs(l.x) < 0.3) gx = 0;
    gy = clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.5, 0.7);
  } else if (!fz) {
    gx = this.g.tx * 0.6;
    gy = this.g.ty * 0.6;
  }
  if (id === 'done' || id === 'unknown') gx = gy = 0;
  if (id === 'card' && !T0) {
    gx = 0;
    gy = 0.25;
  }
  var G = this.g;
  if (fz) {
    G.x = gx;
    G.y = gy;
  } else {
    G.x += (gx - G.x) * 0.16;
    G.y += (gy - G.y) * 0.16;
  }
  b.body.position.y += p.by;
  b.body.position.z += p.bz;
  b.body.rotation.set(p.bx, 0, p.br);
  b.head.position.y += p.hdy;
  b.head.position.z += p.hdz;
  b.head.rotation.set(p.hx - G.y * 0.45, G.x * 0.55, p.hr + (walk ? -w * 0.05 : 0), 'YXZ');
  var fl = walk ? w * 0.5 * (M.stride || 1) : 0,
    wave = id === 'act' && !fz ? Math.sin(t * 11) * 0.16 : 0;
  ['L', 'R'].forEach(function (S) {
    var e = S === 'L' ? 1 : -1;
    b['a' + S].rotation.set(p.fw + (walk ? e * fl * 0.8 : 0), -e * p.am, e * (p.up + (hover ? 0.25 : 0) + (walk ? 0.35 : 0)) + wave);
    var f = b['l' + S];
    f.position.z += p.fz;
    f.position.y += p.fy;
    f.position.x += e * p.fs;
    f.rotation.set(p.fx - e * fl * 1.1, e * (id === 'sit' ? 0.18 : 0), 0);
  });
  b.tail.rotation.set(0, fz ? 0 : Math.sin(t * 2.3) * 0.12, L.z);
  var a = this.a || (this.a = {});
  a.lx = L.x;
  a.lz = L.z;
  a.mx = L.mx;
  a.mz = L.mz;
  a.my = L.y;
  a.fold = clamp(p.fold, -0.2, 1.2);
  a.perk = p.perk;
  a.sq = clamp(L.y * 1.6, -0.15, 0.15);
  a.hab = this.hab;
  a.t = fz ? 0 : t;
  a.gz = G.x;
  a.act = id === 'act';
  if (M.move) M.move(b, a);
  else lean(b, a, 0.7);
  if (this.cover && id === 'unknown') {
    b.f1.position.set(0, 0.77, 0);
    b.head.rotation.set(0, 0, 0);
    b.hip.rotation.z = fz ? 0 : Math.sin(t * 0.9) * 0.025;
  }
  var U_ = this.mat.uniforms;
  if (M.face) {
    var bl = !fz && this.blink < 0 ? 1 - bell(-this.blink / 0.15) : 1,
      F_ = M.face,
      lid = Math.min(p.lid, F_.lid || 1) * bl;
    U_.uLid.value.set(lid, lid, p.happy, 0);
    U_.uGaze.value.x = clamp(G.x * 0.5, -0.34, 0.34);
    U_.uGaze.value.y = clamp(G.y * 0.5, -0.22, 0.26);
    U_.uMouth.value.x = clamp(Math.max(p.mo, id === 'still' || id === 'walk' ? F_.smile || 0 : 0), 0, 1);
    U_.uMouth.value.z = id === 'card' ? 0.02 : 0.05;
    U_.uBrow.value.x = p.brow + (F_.browY || 0);
    U_.uBrow.value.y = p.bt + (F_.tilt || 0);
  } else if (U_.uLit) U_.uLit.value = a.act ? 1 : 0.12;
  if (this.card) {
    k = Math.max(0.001, p.card);
    this.card.visible = k > 0.02;
    this.card.scale.setScalar(k * (M.cardS || 1));
    var cp = M.cardP || [0, 0.205, 0.285];
    this.card.position.set(cp[0], cp[1] + lift, cp[2]);
    this.card.rotation.set(-0.3, 0, 0.07 + L.z * 0.3);
  }
  if (this.pieceMesh) {
    cp = M.pieceP || [0, 0.1, 0.235];
    this.pieceMesh.position.set(cp[0], cp[1] + lift + hover + p.by * 0.3 + (id === 'act' ? 0.03 : 0), cp[2]);
    this.pieceMesh.rotation.set(0, 0.5, 0);
    this.pieceMesh.scale.setScalar(M.pieceS || 1);
  }
  var up = Math.max(0, lift + hover * 0.8);
  k = (M.shadow || 0.4) * (1 - Math.min(0.45, up * 1.6)) * (id === 'done' ? 1.12 : 1);
  this.shade.scale.set(k, 1, k);
  this.shade.position.z = id === 'done' ? 0.04 : 0;
};
A.carry = function (o) {
  o = o || {};
  if (o.sockets) {
    if (this.beads) {
      this.inner.remove(this.beads);
      this.beads.geometry.dispose();
      this.beads = null;
    }
    var l = o.sockets.slice(0, 40),
      n = l.length;
    if (n) {
      var gs = l.map(beadGeo),
        tot = 0,
        ix = 0,
        i;
      gs.forEach(function (g) {
        tot += g.attributes.position.count;
        ix += g.index.count;
      });
      var P = new Float32Array(tot * 3),
        N = new Float32Array(tot * 3),
        Q = new Float32Array(tot * 3),
        S = new Float32Array(tot * 4),
        X = new Uint32Array(ix),
        v = 0,
        x = 0,
        r = Math.max(0.42, (n * 0.098) / (2 * PI)),
        half = PI * 1.25,
        full = (n * 0.115) / r > half * 1.35;
      gs.forEach(function (g, j) {
        var a = full ? (j / n) * 2 * PI : ((j - (n - 1) / 2) * 0.115) / r,
          c = Math.cos(a),
          s = Math.sin(a),
          gp = g.attributes.position.array,
          gn = g.attributes.normal.array,
          m = g.attributes.position.count;
        for (var k = 0; k < m; k++) {
          var px = gp[3 * k],
            pz = gp[3 * k + 2];
          P[3 * (v + k)] = s * r + c * px + s * pz;
          P[3 * (v + k) + 1] = gp[3 * k + 1];
          P[3 * (v + k) + 2] = c * r - s * px + c * pz;
          px = gn[3 * k];
          pz = gn[3 * k + 2];
          N[3 * (v + k)] = c * px + s * pz;
          N[3 * (v + k) + 1] = gn[3 * k + 1];
          N[3 * (v + k) + 2] = -s * px + c * pz;
        }
        Q.set(g.attributes.tint.array, 3 * v);
        S.set(g.attributes.surf.array, 4 * v);
        for (k = 0; k < g.index.count; k++) X[x + k] = g.index.array[k] + v;
        v += m;
        x += g.index.count;
      });
      var G = new T.BufferGeometry();
      G.setAttribute('position', new T.BufferAttribute(P, 3));
      G.setAttribute('normal', new T.BufferAttribute(N, 3));
      G.setAttribute('tint', new T.BufferAttribute(Q, 3));
      G.setAttribute('surf', new T.BufferAttribute(S, 4));
      G.setIndex(new T.BufferAttribute(X, 1));
      this.beads = new T.Mesh(G, prop());
      this.beads.castShadow = true;
      this.inner.add(this.beads);
    }
  }
  if (o.piece !== undefined) {
    if (o.piece && !this.pieceMesh) {
      this.pieceMesh = new T.Mesh(pieceGeo(), prop());
      this.pieceMesh.castShadow = true;
      this.inner.add(this.pieceMesh);
    } else if (!o.piece && this.pieceMesh) {
      this.inner.remove(this.pieceMesh);
      this.pieceMesh = null;
    }
  }
  this.apply(0);
};
A.dispose = function () {
  if (this.group.parent) this.group.parent.remove(this.group);
  this.mat.dispose();
  if (this.beads) this.beads.geometry.dispose();
  if (this.skel.dispose) this.skel.dispose();
};

/* 10 API. The only door: window.CAST. */
/* a session that takes over adds a number (lead-studio-2): same role, same being. The name shown stays the full one. */
function role(name) {
  return String(name).replace(/-\d+$/, '');
}
function design(name) {
  var r = role(name);
  return Object.assign(C.leads[r] ? Object.assign({}, C.leads[r]) : stranger(r), { name: name });
}
function model(o) {
  var r = o.role || 'lead';
  if (r === 'lead')
    return once((o.bare ? 'bare:' : 'lead:') + (o.name || ''), function () {
      return leadModel(design(o.name || ''), o.bare);
    });
  if (r === 'program')
    return once('program:' + o.name, function () {
      return programModel(o.name);
    });
  var k = kin(o.model);
  return once(r + ':' + k, function () {
    return smallModel(k, r === 'reviewer');
  });
}
function make(three, o) {
  T = three;
  o = o || {};
  var a = new Actor(model(o), o);
  a.pose('still', { now: true });
  a.frozen = false;
  if (o.sockets || o.piece) a.carry(o);
  return {
    group: a.group,
    height: (a.M.tall || 1) * a.M.h,
    pose: function (id, q) {
      a.pose(id, q);
    },
    look: function (v) {
      a.look(v);
    },
    carry: function (q) {
      a.carry(q);
    },
    step: function (dt) {
      return a.step(dt);
    },
    pick: [a.hit],
    dispose: function () {
      a.dispose();
    },
    triangles: function () {
      return a.M.geo.index.count / 3;
    },
    actor: a,
    mesh: a.mesh
  };
}
function portrait(three, R, o, w, h) {
  T = three;
  var a = make(three, Object.assign({}, o, { ground: false })),
    s = new T.Scene(),
    H = a.height,
    face = (o.role || 'lead') === 'lead',
    c = new T.PerspectiveCamera(16, w / h, 0.1, 20),
    k = 2,
    i;
  if (o.pose) a.pose(o.pose, { now: true });
  s.add(a.group);
  var y = face ? 0.6 : H * 0.52,
    d = (face ? 0.92 : H * 1.25) / 2 / Math.tan((8 * PI) / 180) / Math.min(1, (w / h) * 0.98);
  c.position.set(d * 0.1, y + d * 0.1, d);
  c.lookAt(0, y, 0);
  var rt = new T.WebGLRenderTarget(w * k, h * k);
  rt.texture.encoding = T.sRGBEncoding;
  var was = R.getRenderTarget(),
    col = R.getClearColor(new T.Color()),
    al = R.getClearAlpha(),
    ac = R.autoClear;
  R.setRenderTarget(rt);
  R.setClearColor(0, 0);
  R.autoClear = true;
  R.clear();
  R.render(s, c);
  var px = new Uint8Array(w * h * k * k * 4);
  R.readRenderTargetPixels(rt, 0, 0, w * k, h * k, px);
  R.setRenderTarget(was);
  R.setClearColor(col, al);
  R.autoClear = ac;
  rt.dispose();
  a.dispose();
  var big = document.createElement('canvas');
  big.width = w * k;
  big.height = h * k;
  var x = big.getContext('2d'),
    im = x.createImageData(w * k, h * k),
    W = w * k * 4;
  for (i = 0; i < h * k; i++) im.data.set(px.subarray(i * W, i * W + W), (h * k - 1 - i) * W);
  x.putImageData(im, 0, 0);
  var out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  x = out.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(big, 0, 0, w, h);
  return out;
}
function who(name) {
  var d = design(name || '');
  return { ko: d.ko, idea: d.idea, habit: d.habit };
}
function light(o) {
  var u = lightU();
  if (o.dir) {
    u.uL.value.fromArray(o.dir);
    u.uWorld.value = o.world === false ? 0 : 1;
  }
  ['key', 'shade', 'sky', 'ground'].forEach(function (k) {
    if (o[k]) u['u' + k[0].toUpperCase() + k.slice(1)].value.fromArray(o[k]);
  });
  if (o.rim !== undefined) u.uRim.value = o.rim;
}
window.CAST = {
  sets: [{ id: 'mochi', ko: '말랑이들', say: '몸집도 선 모습도 저마다 다른 한 식구다. 머리에 돋은 것 하나가 맡은 일을 말해 준다.' }],
  make: make,
  portrait: portrait,
  who: who,
  light: function (t, o) {
    T = t;
    light(o);
  },
  colours: C,
  poses: Object.keys(C.poses),
  leads: Object.keys(C.leads)
};

})();
