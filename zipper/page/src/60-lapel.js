// LAPEL: where a work waits for his word, both edges of the opening are folded outward and show the signal colour.
function makeLapel(THREE, scene, z, colour) {
  const NV = 72,
    NU = 11,
    pos = new Float32Array(2 * NV * NU * 3),
    idx = [];
  for (let s = 0; s < 2; s++)
    for (let i = 0; i < NV - 1; i++)
      for (let j = 0; j < NU - 1; j++) {
        const a = s * NV * NU + i * NU + j,
          b = a + 1,
          c = a + NU,
          d = c + 1;
        s ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }),
    mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  z.lapAt = lapelWidth(z);
  return {
    mesh,
    update(zs) {
      mesh.visible = z.lap * (1 - z.open) > 0.02;
      if (!mesh.visible) return;
      let k = 0;
      for (let s = 0; s < 2; s++) {
        const sg = s ? 1 : -1;
        for (let i = 0; i < NV; i++) {
          const v = mix(z.S + 2, z.L - 2, i / (NV - 1)),
            g = gapAt(z, v),
            w = z.lapAt(v),
            wv = Math.sin(v * 0.06 + s * 2) * 0.5 + Math.sin(v * 0.023 + s) * 0.5;
          for (let j = 0; j < NU; j++) {
            const e = j / (NU - 1),
              p = spot(zs, z, v, sg * (g - 2.5 * Math.sin(Math.PI * Math.min(1, e * 3)) + w * e * (1 + 0.1 * wv * e)));
            pos[k++] = p[0];
            pos[k++] = p[1];
            pos[k++] =
              4 + (w / 40) * (15 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + e * 0.9)), 0.8) + 5 * wv * e);
          }
        }
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
    },
    colour(c) {
      m.color.copy(c);
    },
    dispose() {
      scene.remove(mesh);
      g.dispose();
      m.dispose();
    }
  };
}
const lapelWidth = (z) => (v) => {
  const t = (v - z.S) / (z.L - z.S);
  return t <= 0 || t >= 1
    ? 0
    : z.lap * (1 - z.open) * D.zip.lapel * z.u * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85);
};
