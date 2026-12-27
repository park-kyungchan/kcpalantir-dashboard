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
