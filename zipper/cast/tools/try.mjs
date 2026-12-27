// every character: triangles, build time, bounding box, numbers that are no numbers; runs all poses once
import fs from 'fs';
import vm from 'vm';
import { createRequire } from 'module';
const ctx = globalThis;
ctx.window = ctx;
ctx.self = ctx;
ctx.document = { createElementNS: () => ({ style: {} }), createElement: () => ({ getContext: () => null, style: {} }) };
(0, eval)(
  fs
    .readFileSync(new URL('../../vendor/three-r128.min.js', import.meta.url), 'utf8')
    .replace(/typeof exports/g, 'typeof xx')
    .replace(/typeof define/g, 'typeof xx')
);
(0, eval)(fs.readFileSync(new URL('../cast.js', import.meta.url), 'utf8'));
const { THREE, CAST } = ctx;
const list = [
  ...[
    ...CAST.leads,
    'lead-zeta',
    'lead-host-backup',
    'lead-new-thing',
    'lead-art-week',
    'lead-clinic',
    'lead-night-watch',
    'lead-paper',
    'lead-loop'
  ].map((name) => ({ role: 'lead', name })),
  ...['Helium', 'Neon', 'Sonnet', 'Opus', 'other'].flatMap((model) => [
    { role: 'worker', model },
    { role: 'reviewer', model }
  ]),
  ...['merge-train', 'deliver', 'watch'].map((name) => ({ role: 'program', name }))
];
for (const o of list) {
  const t = performance.now();
  const a = CAST.make(THREE, o);
  const ms = performance.now() - t;
  const P = a.mesh.geometry.attributes.position.array;
  let b = [9, 9, 9, -9, -9, -9];
  for (let i = 0; i < P.length; i++) {
    b[i % 3] = Math.min(b[i % 3], P[i]);
    b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], P[i]);
  }
  let bad = 0;
  for (const x of P) if (!isFinite(x)) bad++;
  {
    const ix = a.mesh.geometry.index.array,
      m = new Map();
    for (let i = 0; i < ix.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const x = ix[i + k],
          y = ix[i + ((k + 1) % 3)],
          q = x < y ? x * 1e6 + y : y * 1e6 + x;
        m.set(q, (m.get(q) || 0) + 1);
      }
    let o = 0;
    for (const v of m.values()) if (v === 1) o++;
  }
  for (const p of CAST.poses) {
    a.pose(p, { now: true });
    a.pose(p, { dir: 1 });
    for (let i = 0; i < 90; i++) a.step(1 / 60);
  }
  a.carry({ sockets: ['pass', 'open', 'fail', 'waived'] });
  a.look(new THREE.Vector3(1, 1, 3));
  a.step(0.016);
  const t2 = performance.now();
  for (let i = 0; i < 300; i++) a.step(1 / 60);
  console.log(
    (o.name || o.model) + ' ' + o.role,
    'tri',
    a.triangles(),
    'ms',
    ms | 0,
    'box',
    b.map((x) => +x.toFixed(2)).join(' '),
    'bad',
    bad,
    'step us',
    (((performance.now() - t2) / 300) * 1000) | 0,
    'hip',
    a.actor.b.hip.position.y.toFixed(3)
  );
}
