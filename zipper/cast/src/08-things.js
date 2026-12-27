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
