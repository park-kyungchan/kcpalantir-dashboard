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
