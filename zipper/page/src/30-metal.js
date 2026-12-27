// METAL: teeth, sliders and the light in which they shine.
function studio(THREE, renderer) {
  // three soft boxes in a grey room: what the metal mirrors
  const s = new THREE.Scene(),
    box = (w, h, x, y, z, v, c) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c || '#fff').multiplyScalar(v), side: THREE.DoubleSide })
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
      return m;
    };
  s.background = new THREE.Color(0.035, 0.037, 0.045);
  const l = [
    box(8, 6, -6, 7, 6, 4.2),
    box(1.2, 11, 8, 1, 3.4, 3.2, '#fff3e4'),
    box(10, 1.6, 0, -8, 4, 0.5, '#dfe6ff'),
    box(10, 0.7, -0.4, 2.2, 10, 1.9),
    box(10, 2.2, 1, -2.2, 10, 0.3, '#cfd6ea'),
    box(1.1, 9, -9, 0, 4, 1.5)
  ];
  const g = new THREE.PMREMGenerator(renderer),
    t = g.fromScene(s, 0.035);
  g.dispose();
  l.forEach((m) => {
    m.geometry.dispose();
    m.material.dispose();
  });
  return t;
}
// the body of a slider: rows from its foot to its head, each row a flat arch, with a ridge along the middle and a waist
function sliderBody(THREE) {
  const NV = 26,
    NU = 22,
    pos = [],
    idx = [];
  for (let i = 0; i <= NV; i++) {
    const t = i / NV,
      end = Math.pow(Math.sin(Math.PI * clamp(0.035 + t * 0.93, 0, 1)), 0.34),
      y = -18 + 37 * t,
      half = (8.6 + 8 * Math.pow(t, 1.5) - 1.6 * Math.sin(Math.PI * t)) * end;
    for (let j = 0; j <= NU; j++) {
      const a = Math.PI * (1 - j / NU),
        x = half * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.8),
        dome = 8.5 * end * Math.pow(Math.sin(a), 0.62),
        ridge = 2.3 * Math.exp(-Math.pow(x / 2.6, 2)) * Math.sin(Math.PI * t),
        groove = -1.3 * Math.exp(-Math.pow((Math.abs(x) - half * 0.66) / 1.3, 2)) * Math.sin(Math.PI * t);
      pos.push(x, y, dome + ridge + groove);
    }
  }
  for (let i = 0; i < NV; i++)
    for (let j = 0; j < NU; j++) {
      const a = i * (NU + 1) + j,
        b = a + NU + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function makeMetal(THREE, scene, env, lin) {
  const mat = new THREE.MeshStandardMaterial({
    color: lin(D.metal.light),
    metalness: 1,
    roughness: 0.19,
    envMap: env,
    envMapIntensity: 1.35
  });
  const sh = new THREE.Shape();
  sh.moveTo(-4.6, -1.5);
  sh.lineTo(-1.2, -1.2);
  sh.quadraticCurveTo(1.4, -1.1, 2, -1.75);
  sh.quadraticCurveTo(4.9, -2, 4.9, 0);
  sh.quadraticCurveTo(4.9, 2, 2, 1.75);
  sh.quadraticCurveTo(1.4, 1.1, -1.2, 1.2);
  sh.lineTo(-4.6, 1.5);
  sh.closePath();
  const tooth = new THREE.ExtrudeGeometry(sh, {
      depth: 1.4,
      bevelEnabled: true,
      bevelThickness: 1.5,
      bevelSize: 0.75,
      bevelOffset: -0.4,
      bevelSegments: 2,
      curveSegments: 3
    }),
    N = D.zip.teeth * 2 * MAXZ,
    teeth = new THREE.InstancedMesh(tooth, mat, N);
  teeth.frustumCulled = false;
  teeth.castShadow = false;
  teeth.renderOrder = 1;
  scene.add(teeth);
  const M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    P = new THREE.Vector3(),
    Sc = new THREE.Vector3(),
    Zv = new THREE.Vector3(0, 0, 1);
  const gb = sliderBody(THREE),
    gl = new THREE.TorusGeometry(8.5, 2.1, 10, 24, Math.PI),
    gr = new THREE.TorusGeometry(8, 1.9, 10, 32);
  const geos = [tooth, gb, gl, gr];
  return {
    mat,
    teeth,
    place(k, x, y, z, rot, s) {
      M.compose(P.set(x, y, z), Q.setFromAxisAngle(Zv, rot), Sc.set(s, s, Math.max(s, 0.001)));
      teeth.setMatrixAt(k, M);
    },
    flush(n) {
      teeth.count = n;
      teeth.instanceMatrix.needsUpdate = true;
    },
    slider() {
      const g = new THREE.Group(),
        a = new THREE.Mesh(gb, mat),
        b = new THREE.Mesh(gl, mat),
        ring = new THREE.Group(),
        r = new THREE.Mesh(gr, mat);
      a.position.z = 3;
      b.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ');
      b.rotation.set(Math.PI / 2, Math.PI / 2, 0);
      b.position.set(0, -1, 11);
      r.position.set(0, -9, 0);
      r.scale.set(0.95, 1.25, 1);
      ring.position.set(0, -9, 17);
      ring.add(r);
      g.add(a, b, ring);
      g.ring = ring;
      g.traverse((o) => {
        if (o.isMesh) o.castShadow = true;
      });
      return g;
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mat.dispose();
      teeth.dispose && teeth.dispose();
    }
  };
}
