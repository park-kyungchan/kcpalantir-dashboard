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
