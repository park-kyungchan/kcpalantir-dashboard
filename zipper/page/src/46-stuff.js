// STUFFING: white down that comes out where a piece of the hem is torn. It stands for a part of a machine that has failed, and for nothing else.
function makeStuff(S, tears) {
  const T = S.THREE,
    geo = new T.IcosahedronGeometry(1, 2),
    m = new T.MeshStandardMaterial({ color: 0x6f7585, roughness: 1 }),
    n = 44,
    mesh = new T.InstancedMesh(geo, m, Math.max(1, tears.length * n)),
    M = new T.Matrix4(),
    Q = new T.Quaternion(),
    P = new T.Vector3(),
    C = new T.Vector3();
  let seed = 11,
    k = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const q = geo.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      s = 1 + 0.13 * Math.sin(x * 7 + y * 3) * Math.sin(z * 6 + y * 5);
    q.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  tears.forEach((t) => {
    for (let i = 0; i < n; i++) {
      const e = rnd() * 2 - 1,
        fall = false,
        x = e * t[2] * 0.86,
        y = (rnd() - 0.45) * t[3] * 1.5 * (1 - e * e * 0.7) - (fall ? 12 + rnd() * 16 : 0),
        r = ((fall ? 2.2 + rnd() * 2.5 : 3 + rnd() * 4.6 * (1 - e * e * 0.7)) * t[2]) / 46;
      P.set(t[0] + 0.97 * x - 0.24 * y, t[1] + 0.24 * x + 0.97 * y, 3 + (fall ? 0 : rnd() * 9));
      M.compose(P, Q, C.set(r * 1.15, r, r));
      mesh.setMatrixAt(k++, M);
    }
  });
  mesh.count = k;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  S.scene.add(mesh);
  return {
    mesh,
    dispose() {
      S.scene.remove(mesh);
      geo.dispose();
      m.dispose();
    }
  };
}
