// CORD: hangs from the pull of the work that waits; its loose end catches on his pointer.
function makeCord(S, z) {
  const THREE = S.THREE,
    N = D.cord.points,
    X = new Float32Array(N * 2),
    O = new Float32Array(N * 2),
    pos = new Float32Array(N * 9),
    nor = new Float32Array(N * 9),
    idx = [];
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({
      color: S.cl.lin(S.dress.signal),
      roughness: 0.6,
      side: THREE.DoubleSide
    }),
    mesh = new THREE.Mesh(g, m),
    bead = new THREE.Mesh(new THREE.SphereGeometry(8, 20, 14), m);
  mesh.frustumCulled = false;
  mesh.castShadow = bead.castShadow = true;
  mesh.renderOrder = bead.renderOrder = 3;
  S.scene.add(mesh, bead);
  const root = () => {
      const p = spot(S.zs, z, z.S, 0);
      return [p[0], p[1] - 40 * z.u];
    },
    full = ((S.H * 0.66) / (N - 1)) * D.cord.slack;
  let len = full;
  const r0 = root(),
    // at rest its end lies in the open cloth beside its own seam, never over another work
    rest = [z.home.bx + 24 * z.u, Math.max(z.by - 4 * z.u, r0[1] - 165)];
  let end = rest.slice(),
    held = false,
    sleep = 0;
  const c = { held: () => held };
  (function init() {
    const r = root();
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      X[i * 2] = O[i * 2] = mix(r[0], rest[0], t) + Math.sin(t * 9) * 10;
      X[i * 2 + 1] = O[i * 2 + 1] = mix(r[1], rest[1], t);
    }
  })();
  c.grab = (p) => {
    held = true;
    end = p.slice();
    sleep = 0;
  };
  c.drop = () => {
    held = false;
    end = rest.slice();
    sleep = 0;
  };
  c.show = (v) => {
    mesh.visible = bead.visible = v;
  };
  c.colour = (k) => m.color.copy(k);
  c.step = (dt) => {
    if (!mesh.visible) return false;
    const r = root();
    const P = S.zs.plan,
      ground = z.by - 30 * z.u;
    // it lies on the line under the zips and never on words
    if (held && S.pointer)
      end = [Math.max(P.x + D.plan.axis * P.u, S.pointer[0]), clamp(S.pointer[1], z.by - 16 * z.u, P.floor - 10)];
    len = Math.min(full, (Math.hypot(end[0] - r[0], end[1] - r[1]) * (held ? 1.05 : 1.12)) / (N - 1));
    let mv = 0;
    const h = 1 / 90,
      n = S.still ? 40 : Math.max(1, Math.min(4, Math.round(dt / h)));
    for (let q = 0; q < n; q++) {
      for (let i = 1; i < N; i++) {
        const a = i * 2,
          vx = (X[a] - O[a]) * 0.955,
          vy = (X[a + 1] - O[a + 1]) * 0.955;
        O[a] = X[a];
        O[a + 1] = X[a + 1];
        X[a] += vx;
        X[a + 1] += vy - D.cord.grav * h * h;
        if (X[a + 1] < ground) {
          X[a + 1] = ground;
          O[a] = X[a] - vx * 0.3;
        }
      }
      for (let it = 0; it < 14; it++) {
        X[0] = r[0];
        X[1] = r[1];
        const e = N * 2 - 2;
        X[e] += (end[0] - X[e]) * (it ? 1 : 0.6);
        X[e + 1] += (end[1] - X[e + 1]) * (it ? 1 : 0.6);
        for (let i = 0; i < N - 1; i++) {
          const a = i * 2,
            dx = X[a + 2] - X[a],
            dy = X[a + 3] - X[a + 1],
            d = Math.hypot(dx, dy) || 1;
          if (d <= len) continue;
          const k = ((d - len) / d) * 0.5;
          X[a] += dx * k;
          X[a + 1] += dy * k;
          X[a + 2] -= dx * k;
          X[a + 3] -= dy * k;
        }
      }
    }
    for (let i = 0; i < N * 2; i++) mv = Math.max(mv, Math.abs(X[i] - O[i]));
    const w = D.cord.width;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1) * 2,
        b = Math.min(N - 1, i + 1) * 2;
      let tx = X[b] - X[a],
        ty = X[b + 1] - X[a + 1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      for (let j = 0; j < 3; j++) {
        const s = j - 1,
          o = (i * 3 + j) * 3;
        pos[o] = X[i * 2] - ty * s * w;
        pos[o + 1] = X[i * 2 + 1] + tx * s * w;
        pos[o + 2] = 14 + (j === 1 ? w : 0);
        nor[o] = -ty * s * 0.9;
        nor[o + 1] = tx * s * 0.9;
        nor[o + 2] = j === 1 ? 1 : 0.35;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    bead.position.set(X[N * 2 - 2], X[N * 2 - 1], 18);
    const dx = end[0] - r[0],
      dy = end[1] - r[1],
      far = Math.hypot(dx, dy) / (full * (N - 1)),
      pull = held ? clamp((far - 0.62) / 0.45, 0, 1.3) : 0,
      u = S.cl.field;
    if (Math.abs(pull - u.uCordPull.value) > 0.004 || (pull > 0 && mv > 0.2)) {
      u.uCordPull.value = pull;
      u.uCord.value.set(r[0], r[1] + 20, end[0], end[1]);
      S.dirt(2);
    }
    if (S.still) {
      sleep = 0;
      return false;
    }
    sleep = mv < 0.06 ? sleep + 1 : 0;
    return sleep < 12;
  };
  c.dispose = () => {
    S.scene.remove(mesh, bead);
    g.dispose();
    bead.geometry.dispose();
    m.dispose();
    S.cl.field.uCordPull.value = 0;
  };
  return c;
}
