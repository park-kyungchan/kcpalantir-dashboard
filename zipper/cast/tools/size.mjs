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
if (process.env.CELL) 0;
(0, eval)(fs.readFileSync(new URL('../cast.js', import.meta.url), 'utf8'));
const { THREE, CAST } = ctx;
const tri = (a) => {
  let t = {};
  a.group.updateMatrixWorld(true);
  a.group.traverse((m) => {
    if (m.isMesh && m !== a.actor.hit)
      t[
        m === a.mesh
          ? 'body'
          : m === a.actor.beads
            ? 'beads'
            : m === a.actor.pieceMesh
              ? 'piece'
              : m === a.actor.card
                ? 'card'
                : m === a.actor.cover
                  ? 'cover'
                  : 'x'
      ] = m.geometry.index.count / 3;
  });
  return JSON.stringify(t);
};
for (const o of [
  { role: 'lead', name: 'lead-security' },
  { role: 'worker', model: 'Opus' },
  { role: 'program', name: 'watch' }
]) {
  const a = CAST.make(THREE, o);
  a.group.position.set(2, 0, 0);
  a.pose('unknown', { now: true });
  a.pose('card', { now: true });
  a.carry({ piece: true, sockets: ['pass', 'pass', 'pass', 'open', 'waived', 'open', 'fail', 'open'] });
  a.group.updateMatrixWorld(true);
  let hi = 0;
  const v = new THREE.Vector3();
  for (let i = 0; i < a.mesh.geometry.attributes.position.count; i += 7) {
    a.mesh.boneTransform(i, v);
    v.applyMatrix4(a.mesh.matrixWorld);
    hi = Math.max(hi, v.y);
  }
  console.log(o.role, tri(a), 'top', hi.toFixed(2), 'height', a.height, 'x', v.x.toFixed(2));
  const rc = new THREE.Raycaster(new THREE.Vector3(2, 0.2, 5), new THREE.Vector3(0, 0, -1));
  console.log('pick', rc.intersectObjects(a.pick).length);
}
