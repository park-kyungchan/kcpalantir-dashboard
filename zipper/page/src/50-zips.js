// ZIPS: geometry of every zip, shared by shader, teeth, labels and hand.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const unit = (W, H) => clamp(Math.min(W / D.stage[0], H / 844), 1, D.plan.grow);
// the heights that everything shares: hem and band of the machines, foot of the zips, rows of the steps, floor of the sentence on top.
// o.size: size of the writing (D.sizes), o.head: height of the sentence and what stands under it (headHeight), o.rolls: how many works lie rolled
function planOf(W, H, o) {
  const p = D.plan,
    u = unit(W, H),
    t = D.sizes[(o && o.size) || 0].cloth,
    k = u * (1 + (t - 1) * 0.65),
    head = Math.max(p.head, (o && o.head) || 0),
    hem = -H / 2 + p.hem * k,
    band = hem + p.band * k,
    by = band + p.foot * k,
    floor = H / 2 - head * k,
    // the slider of the step Install, with its doll on it, ends below the sentence
    // and in a tall window the upper end of the zips does, too
    st = Math.min(
      (floor - by - (D.zip.sit + 15 + D.doll.least[(o && o.size) || 0]) * u) / 10,
      (floor - by - D.zip.top * u) / 12
    );
  return {
    u,
    t,
    k,
    hem,
    band,
    by,
    floor,
    L: 12 * st + D.zip.top * u,
    st,
    x: -W / 2 + p.edge,
    right: o && o.rolls ? D.roll.col * u : p.right
  };
}
// at which row the word on the label of a slider stands
const rowAt = (z) => clamp(Math.floor((z.S - D.zip.word * z.u) / z.st), 0, 11);
function zipOf(w, i, n, P) {
  const c = D.zip,
    S0 = (w.cur + 1) * P.st + c.sit * P.u;
  return {
    i,
    w,
    S0,
    S: S0,
    top: (w.top + 1) * P.st + c.sit * P.u,
    st: P.st,
    L: P.L,
    by: P.by,
    bx: 0,
    a: 0,
    bend: (i - (n - 1) / 2) * c.bow * P.u,
    open: 0,
    strain: 0,
    vel: 0,
    swing: 0,
    sv: 0,
    phase: 0,
    lap: w.stop ? (w.first ? 1 : c.second) : 0,
    how: null,
    holes: holesOf(w),
    G: c.gape * P.u,
    u: P.u
  };
}
// the room that a seam needs to its left and right: its opening, its label and its second doll
function roomOf(z) {
  let m = 0;
  if (z.lap) z.lapAt = lapelWidth(z);
  for (let v = z.S; v < z.L; v += 8) m = Math.max(m, gapAt(z, v) + (z.lapAt ? z.lapAt(v) : 0));
  // the label is as wide as its step, but never narrower than the line with the time below it
  const label = clamp(STEP[z.w.cur].length * 8.1 + 18, 98, D.pull.max);
  m = Math.max(m + 8, (label / 2 + 4) * z.u);
  return [m + (z.w.leads.length > 1 && z.S < 8 * z.st ? 40 * z.u : 0), m];
}
function layZips(works, W, H, o) {
  const P = planOf(W, H, o),
    n = works.length,
    zs = works.map((w, i) => zipOf(w, i, n, P)),
    bow = n ? Math.abs(zs[0].bend) * 0.8 : 0,
    lo = P.x + D.plan.axis * P.u * P.t + bow,
    hi = W / 2 - P.right - bow;
  let R,
    spare = 0;
  for (let t = 0; t < 8; t++) {
    R = zs.map(roomOf);
    spare = hi - lo - R.reduce((s, r) => s + r[0] + r[1], 0);
    if (spare >= 0) break;
    zs.forEach((z) => (z.G *= 0.9));
  }
  let x = lo;
  zs.forEach((z, i) => {
    const e = spare / n;
    z.bx = x + e / 2 + R[i][0];
    z.room = 2 * Math.min(R[i][0], R[i][1]) + e;
    x += R[i][0] + R[i][1] + e;
    z.home = { bx: z.bx, by: z.by, a: 0, L: z.L, bend: z.bend, S: z.S0 };
  });
  zs.crowd = n ? Math.max(0, -spare / n) : 0;
  zs.plan = P;
  return zs;
}
function gapAt(z, v, k) {
  const c = D.zip;
  let g = 0;
  const len = z.L - z.S;
  if (v > z.S && v < z.L) {
    const G = mix(z.G * (1 - Math.exp(-len / 150)) * (1 + 0.16 * z.lap), z.eye || 0, z.open),
      r1 = mix(c.blunt, D.eye.blunt, z.open),
      r2 = mix(c.taper, 260, z.open);
    g =
      G *
      Math.pow(1 - Math.exp(-(v - z.S) / r1), 0.72) *
      (z.leg ? 1 : (1 - Math.exp(-(z.L - v) / r2)) / (1 - Math.exp(-Math.min(len, 400) / r2) * 0.5));
  } else if (v > 0 && v < z.S && z.holes && z.open < 0.5)
    for (const h of z.holes) {
      const a = h[0] * z.st,
        b = Math.min(h[1] * z.st, z.S - 14);
      if (b - a > 12 && v > a && v < b) {
        g = h[2] * Math.pow(Math.sin((Math.PI * (v - a)) / (b - a)), 0.75) * (1 - 2 * z.open);
      }
    }
  return g;
}
function holesOf(w) {
  const r = [];
  w.st.forEach((s, i) => {
    const v = s.grade === 'none' ? D.zip.hole : s.grade === 'file' ? D.zip.slit : 0,
      p = r[r.length - 1];
    if (v) {
      if (p && p[1] === i && p[2] === v) p[1] = i + 1;
      else r.push([i, i + 1, v]);
    }
  });
  return r;
}
// how far an open zip pushes away what lies `ad` beside it: near its edge exactly as wide as it is, further off smoothly (the same sum stands in 20-cloth.js)
function pushOf(z, v, ad) {
  const g = gapAt(z, v),
    off = Math.max(ad - g, 0);
  if (off <= 1) return g;
  let s = 0;
  for (let k = -3; k < 4; k++) s += gapAt(z, v + (off * 0.42 * k) / 3) / 7;
  return Math.min(s, g + 0.55 * off);
}
// where a point (along v, across u) of a zip lies in the window, y upward from the middle
function spot(zs, z, v, u) {
  const t = clamp(v / z.L, 0, 1),
    s = Math.sin(z.a),
    c = Math.cos(z.a),
    uu = u + z.bend * 4 * t * (1 - t);
  let x = z.bx + s * v + c * uu,
    y = z.by + c * v - s * uu;
  const o = zs.openZ;
  if (o && o !== z && !z.ans) {
    // an answer hangs straight (uB.w in 20-cloth.js)
    const f = zs.warp,
      so = Math.sin(o.a),
      co = Math.cos(o.a),
      dx = x - o.bx,
      dy = y - o.by,
      vo = dx * so + dy * co,
      to = clamp(vo / o.L, 0, 1),
      d = dx * co - dy * so - o.bend * 4 * to * (1 - to),
      ad = Math.abs(d);
    if (ad < f) {
      let nd = ad;
      for (let i = 0; i < 4; i++) {
        const g = pushOf(o, vo, nd) * o.open;
        nd = mix(nd, g + ad * (1 - g / f), 0.7);
      }
      const k = (nd - ad) * (d < 0 ? -1 : 1);
      x += co * k;
      y -= so * k;
    }
  }
  return [x, y];
}
function pushProfiles(cl, zs) {
  const P = cl.prof;
  zs.forEach((z, i) => {
    cl.A[i].set(z.bx, z.by, Math.sin(z.a), Math.cos(z.a));
    // uB.w: 1 = an answer, which hangs straight; more = the zip behind the answers, whose seam ends there
    cl.B[i].set(z.L, z.bend, z.S, z.ans ? 1 : z.hide && z.open > 0.5 ? Math.max(2, z.S) : 0);
    for (let j = 0; j < PROF; j++) {
      const v = (((j + 0.5) / PROF) * (1 + 2 * PAD) - PAD) * z.L,
        o = (i * PROF + j) * 4;
      P[o] = gapAt(z, v);
      P[o + 1] = 1 + z.strain * 2.4;
      P[o + 2] = 0;
      P[o + 3] = (1 + z.lap * 0.7 + z.strain * 1.6) * (z.away ? 0 : 1);
    }
  });
  cl.zu.uN.value = zs.length;
  cl.zu.uOpen.value = zs.openZ ? zs.openZ.i : -1;
  cl.zu.uWF.value = zs.warp;
  cl.zu.uOpenK.value = zs.openZ ? zs.openZ.open : 0;
}
function setTeeth(metal, zs) {
  const N = D.zip.teeth,
    legs = zs.filter((z) => z.leg && z.ans);
  // where an answer has opened, the teeth of the zips behind it are not seen
  const covered = (p) =>
    legs.some((l) => {
      const dx = p[0] - l.bx,
        dy = p[1] - l.by,
        v = dx * Math.sin(l.a) + dy * Math.cos(l.a),
        t = clamp(v / l.L, 0, 1);
      return Math.abs(dx * Math.cos(l.a) - dy * Math.sin(l.a) - l.bend * 4 * t * (1 - t)) < gapAt(l, v) + 14 && v > -8;
    });
  let k = 0;
  zs.forEach((z) => {
    const pitch = z.L / N,
      sat = z.w.cur * z.st + z.st, // the slider stands a little above its row; the teeth there belong to it
      s = Math.min(2.6, pitch / 5.5),
      ph = (((z.phase / pitch) % 1) + 1) % 1;
    for (let j = 0; j < N; j++)
      for (let sg = -1; sg < 2; sg += 2) {
        const v = (j + ph + (sg > 0 ? 0.5 : 0)) * pitch;
        if (v < 3 || v > z.L - 2) continue;
        if (z.open > 0.4 && z.rail) {
          if (!z.rail(v, sg)) continue;
        } else {
          const k = v > sat && v < z.S0 + 1 ? z.w.cur : Math.min(11, Math.floor(v / z.st)),
            g = z.w.st[k].grade;
          if (g === 'none' || g === 'blind' || (g === 'file' && sg > 0)) continue;
        }
        if (z.hide && z.hide(v, sg)) continue;
        const g = gapAt(z, v),
          dg = (gapAt(z, v + 3) - gapAt(z, v - 3)) / 6,
          lift = z.lapAt ? z.lapAt(v) : 0,
          p = spot(zs, z, v, sg * (g + 0.6 * s + lift)),
          behind = legs.length && !z.ans && covered(p),
          rot = -z.a + Math.atan(clamp(-dg * sg, -3, 3)) * 0.9 + (sg > 0 ? Math.PI : 0);
        if (!behind) metal.place(k++, p[0], p[1], 5 + (g > 0 ? 3 : 0) + (lift ? 6 : 0), rot, s);
      }
  });
  metal.flush(k);
}
