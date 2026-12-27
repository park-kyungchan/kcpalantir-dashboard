// ROLLS: works that are closed, quiet or put aside lie rolled at the right edge. Pressed, one unrolls and comes onto the cloth.
function rollPlaces(n, W, P) {
  const R = D.roll,
    area = P.floor + 40 * P.u - P.by,
    pitch = Math.min(R.pitch * P.u, area / Math.max(1, n));
  return Array.from({ length: n }, (_, i) => ({
    x: W / 2 - (R.col / 2) * P.u,
    y: P.by + pitch * (i + 0.5),
    s: P.u,
    pitch,
    low: pitch < R.low * P.u, // no room for the roll: only its label is left
    line: pitch < (R.label[1] + 2) * P.u // no room for the label either: one line of it
  }));
}
// the end of a roll: cloth and lining wound round each other
function windingOf(S) {
  const T = S.THREE,
    cv = document.createElement('canvas'),
    n = 128,
    c = cv.getContext('2d');
  cv.width = cv.height = n;
  const draw = () => {
    const p = S.dress;
    c.fillStyle = p.cloth;
    c.fillRect(0, 0, n, n);
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.fillRect(0, 0, n, n);
    c.lineWidth = 4.6;
    // on a light cloth the lining would not be seen
    c.strokeStyle = contrast(p.lining, p.cloth) > 2 ? p.lining : hexOf(blend(linOf(p.cloth), linOf(p.ink), 0.6));
    c.beginPath();
    for (let a = 0; a < 5.4 * 2 * Math.PI; a += 0.12) {
      const r = 3 + a * 1.72;
      c.lineTo(n / 2 + r * Math.cos(a), n / 2 + r * Math.sin(a) * (1 + 0.03 * Math.sin(a * 1.7)));
    }
    c.stroke();
    tex.needsUpdate = true;
  };
  const tex = new T.CanvasTexture(cv);
  tex.encoding = T.sRGBEncoding;
  return { tex, draw };
}
// a cylinder of cloth with soft folds along it
function rollGeometry(T, w, r) {
  const g = new T.CylinderGeometry(r, r, w, 40, 14, true),
    q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      z = q.getZ(i),
      a = Math.atan2(z, x),
      f =
        1 +
        0.035 * Math.sin(y * 0.16 + a * 2) +
        0.02 * Math.sin(y * 0.45 + a * 5) +
        0.05 * Math.pow(Math.abs(y / (w / 2)), 6);
    q.setXYZ(i, x * f, y, z * f);
  }
  g.rotateZ(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}
function makeRolls(S) {
  const T = S.THREE,
    P = S.zs.plan,
    R = D.roll,
    list = S.M.rolls,
    places = rollPlaces(list.length, S.W, P),
    body = rollGeometry(T, R.w, R.r),
    cap = new T.CircleGeometry(R.r * 1.04, 32),
    band = new T.CylinderGeometry(R.r * 1.07, R.r * 1.07, 4.5, 32, 1, true),
    cloth = new T.MeshStandardMaterial({ roughness: 0.86 }),
    strap = new T.MeshStandardMaterial({ roughness: 0.8 }),
    wind = windingOf(S),
    end = new T.MeshStandardMaterial({ map: wind.tex, roughness: 0.9 });
  cap.rotateY(-Math.PI / 2);
  cap.translate(-R.w / 2 - 0.4, 0, 0);
  band.rotateZ(Math.PI / 2);
  const one = (w, i) => {
    const g = new T.Group(),
      at = places[i],
      turn = new T.Group(),
      b = new T.Mesh(body, cloth),
      straps = [-0.38, 0.38].map((k) => new T.Mesh(band, strap)),
      low = at.low,
      label = woven(S, R.label[0], at.line ? Math.min(R.line, at.pitch / at.s - 2) : R.label[1]);
    straps.forEach((s, k) => (s.position.x = (k ? 0.38 : -0.38) * R.w));
    turn.add(b, new T.Mesh(cap, end), ...straps);
    turn.rotation.y = 0.42;
    turn.traverse((o) => o.isMesh && (o.castShadow = true));
    turn.position.set(20, Math.min(25, at.pitch / at.s - 76), 0); // it runs out over the edge of the window
    turn.visible = !low;
    label.mesh.position.set(0, low ? 0 : -22, R.r + 5);
    g.add(turn, label.mesh);
    // it lies above the cloth: drawn in towards the middle, so that it is seen where its button is
    const near = 1 - (2 * R.r + 8) / (S.H / 2 / Math.tan((D.cam.fov * Math.PI) / 360));
    g.position.set(at.x * near, at.y * near, R.r + 3);
    g.scale.setScalar(at.s);
    S.scene.add(g);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'roll';
    btn.style.cssText =
      'left:' +
      (S.W / 2 + at.x - 66 * at.s) +
      'px;top:' +
      (S.H / 2 - at.y - at.pitch / 2) +
      'px;width:' +
      132 * at.s +
      'px;height:' +
      at.pitch +
      'px';
    btn.setAttribute('aria-label', '말아 둔 일: ' + w.title + '. ' + rollLine(w, S.M) + '. 누르면 펴집니다');
    btn.title = w.title + ' · ' + rollLine(w, S.M);
    btn.onclick = () => S.unroll(w);
    S.layer.appendChild(btn);
    return { w, g, label, btn, line: at.line };
  };
  const all = list.map(one);
  const titled = (s) => (s.length > 9 ? halves(s) : [s]);
  // what does not fit on one line loses its middle: the end of a key tells one work from another
  const short = (s, n) => (s.length > n ? s.slice(0, n - 6) + '…' + s.slice(-5) : s);
  // a long name takes two lines, broken where it may be broken
  function halves(s) {
    const cut = [...s].map((c, i) => (c === ' ' || c === '-' ? i : -1)).filter((i) => i > 0);
    if (!cut.length) return [s];
    const m = cut.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
    return [s.slice(0, m + (s[m] === '-' ? 1 : 0)), s.slice(m + 1)];
  }
  return {
    all,
    dress() {
      cloth.color.copy(S.cl.lin(S.dress.cloth));
      strap.color.copy(S.cl.lin(S.dress.lining));
      wind.draw();
      all.forEach((o) => {
        if (o.line) return o.label.draw([{ t: short(o.w.title, 13), px: 13.5, y: 18 }]);
        const t = titled(o.w.title).map((s) => short(s, 15));
        o.label.draw(
          t
            .map((s, i) => ({ t: s, px: 14, y: t.length > 1 ? 19 + i * 16 : 26 }))
            .concat({ t: rollLabel(o.w, S.M), px: 13.5, wt: 700, y: t.length > 1 ? 52 : 46 })
        );
      });
    },
    show(v) {
      all.forEach((o) => (o.g.visible = v));
    },
    dispose() {
      all.forEach((o) => {
        S.scene.remove(o.g);
        o.label.dispose();
        o.btn.remove();
      });
      [body, cap, band, cloth, strap, end, wind.tex].forEach((x) => x.dispose());
    }
  };
}
