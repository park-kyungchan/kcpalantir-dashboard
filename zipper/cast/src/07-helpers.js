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
