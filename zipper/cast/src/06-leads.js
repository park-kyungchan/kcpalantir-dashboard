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
