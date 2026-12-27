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
