// STAND-IN: used only when no cast was handed over; keeps the same contract.
const STANDIN = {
  sets: [{ id: 'plain', ko: '임시' }],
  who: (n) => ({ ko: n, idea: '', habit: '' }),
  make(THREE, o) {
    let h = 7;
    for (const c of o.name || o.model || 'x') h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const col = new THREE.Color().setHSL((h % 360) / 360, 0.75, 0.6).convertSRGBToLinear(),
      g = new THREE.Group(),
      m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }),
      k = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.2 }),
      geo = new THREE.SphereGeometry(1, 32, 20);
    const add = (mt, x, y, z, a, b, c) => {
      const e = new THREE.Mesh(geo, mt);
      e.position.set(x, y, z);
      e.scale.set(a, b, c || a);
      e.castShadow = true;
      g.add(e);
      return e;
    };
    const body = add(m, 0, 0.2, 0, 0.2, 0.2),
      head = add(m, 0, 0.6, 0, 0.36, 0.33);
    add(k, -0.13, 0.58, 0.32, 0.05, 0.075, 0.03);
    add(k, 0.13, 0.58, 0.32, 0.05, 0.075, 0.03);
    add(m, -0.24, 0.92, 0, 0.1, 0.14);
    add(m, 0.24, 0.92, 0, 0.1, 0.14);
    let t = 0;
    return {
      group: g,
      height: 1,
      pose() {},
      look() {},
      carry() {},
      step(dt) {
        t += dt;
        head.position.y = 0.6 + Math.sin(t * 2) * 0.01;
        return true;
      },
      pick: [body, head],
      dispose() {
        geo.dispose();
        m.dispose();
        k.dispose();
      }
    };
  }
};
