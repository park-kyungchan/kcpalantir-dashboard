// every surface must be closed: prints the open edges of each character, 0 is right (the culling of buried parts is switched off for this)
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
(0, eval)(fs.readFileSync(new URL('../cast.js', import.meta.url), 'utf8').replace('d0 < -0.05', 'd0 < -99'));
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
const o_name = (o) => (o.name || o.model) + o.role;
for (const o of list) {
  const o0 = o;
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
    if (o) {
      const pos = a.mesh.geometry.attributes.position;
      let l = [];
      for (const [q, v] of m)
        if (v === 1) {
          const i = Math.floor(q / 1e6);
          l.push([pos.getX(i), pos.getY(i), pos.getZ(i)].map((x) => x.toFixed(2)).join(','));
        }
      console.log(o_name(o0), l.slice(0, 5).join(' | '));
    }
    console.log('  open edges', o);
  }
}
