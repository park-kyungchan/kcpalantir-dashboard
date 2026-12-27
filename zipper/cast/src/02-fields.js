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
