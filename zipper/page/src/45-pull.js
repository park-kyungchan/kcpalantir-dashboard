// PULL: a woven label that hangs from the slider and says at which step the work stands. It swings with the slider and changes its word while the zip is drawn.
function makePull(S, z) {
  const T = S.THREE,
    u = z.u,
    cv = document.createElement('canvas'),
    tex = new T.CanvasTexture(cv),
    geo = new T.PlaneGeometry(1, 1, 8, 8),
    q = geo.attributes.position;
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = 4;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i) - 0.5;
    q.setXYZ(i, x, y, 5 * Math.cos(x * 2.6) + 5 * y * y - 3);
  }
  geo.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ map: tex, roughness: 0.82, side: T.DoubleSide, alphaTest: 0.5 }),
    mesh = new T.Mesh(geo, m),
    g = new T.Group();
  mesh.castShadow = true;
  mesh.renderOrder = 3;
  g.add(mesh);
  S.scene.add(g);
  let said = '';
  const p = {
    g,
    half: 0,
    say(en, ko) {
      const k = en + '|' + ko;
      if (k !== said) {
        said = k;
        p.draw();
      }
    },
    rest() {
      const o = pullWords(z.w, z.how, S.M);
      p.say(o.en, o.ko);
    },
    draw() {
      p.least = 1;
      const t = S.zs.plan ? S.zs.plan.t : 1,
        [en, ko] = said.split('|'),
        k = 3,
        c = cv.getContext('2d'),
        Z = D.type.size,
        f1 =
          '800 ' +
          Z.pull * (/[가-힣]/.test(en) ? 0.72 : 1) * u * k * (t > 1 ? 1.04 : 1) +
          'px ' +
          D.type.latin +
          ',' +
          D.type.cloth +
          ',sans-serif',
        f2 = '800 ' + Z.pullko * t * u * k + 'px ' + D.type.cloth + ',"Noto Sans KR",sans-serif',
        pr = S.dress,
        hot = !!z.w.stop;
      c.font = f1;
      const w1 = c.measureText(en).width;
      c.font = f2;
      const w2 = c.measureText(ko).width,
        w = clamp(
          Math.max(w1, w2) / k + 16 * u,
          D.pull.min * u,
          Math.max(D.pull.min * u, Math.min(D.pull.max * u, z.room ? z.room - 5 : 1e4))
        ),
        h = D.pull.h * u;
      cv.width = Math.round(w * k);
      cv.height = Math.round(h * k);
      p.half = w / 2;
      const W = cv.width,
        H = cv.height,
        r = 5 * k * u;
      c.fillStyle = hot ? pr.signal : pr.lining;
      c.beginPath();
      c.moveTo(W * 0.28, 0);
      c.lineTo(W * 0.72, 0);
      c.lineTo(W, 9 * k * u);
      c.lineTo(W, H - r);
      c.quadraticCurveTo(W, H, W - r, H);
      c.lineTo(r, H);
      c.quadraticCurveTo(0, H, 0, H - r);
      c.lineTo(0, 9 * k * u);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.07)';
      c.lineWidth = k * 0.5;
      for (let y = 0; y < H; y += k * 2) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(W, y);
        c.stroke();
      }
      c.setLineDash([4 * k, 2.6 * k]);
      c.lineWidth = 1.1 * k;
      c.strokeStyle = hot ? pr.signalink : pr.cloth;
      c.beginPath();
      c.moveTo(4 * k, H - 4 * k);
      c.lineTo(W - 4 * k, H - 4 * k);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = hot ? pr.signalink : pr.ink;
      c.textAlign = 'center';
      const fit = (t, f, y, tw) => {
        c.save();
        c.font = f;
        c.translate(W / 2, y * k * u);
        const s = Math.min(1, (W - 10 * k) / tw);
        p.least = Math.min(p.least, s); // for the proofs: how much a word had to give way
        c.scale(s, 1);
        c.fillText(t, 0, 0);
        c.restore();
      };
      fit(en, f1, /[가-힣]/.test(en) ? 31.5 : 29.6, w1);
      fit(ko, f2, 47.2, w2);
      mesh.scale.set(w, h, 1);
      tex.needsUpdate = true;
      S.dirt(1);
    },
    dispose() {
      S.scene.remove(g);
      geo.dispose();
      m.dispose();
      tex.dispose();
    }
  };
  return p;
}

// WOVEN: a small sewn-on label with one or two lines, for the rolls and for the book of samples
function woven(S, w, h) {
  const T = S.THREE,
    cv = document.createElement('canvas'),
    tex = new T.CanvasTexture(cv),
    geo = new T.PlaneGeometry(1, 1, 6, 1),
    m = new T.MeshStandardMaterial({ map: tex, roughness: 0.82 }),
    mesh = new T.Mesh(geo, m),
    k = 3;
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = 4;
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  mesh.scale.set(w, h, 1);
  mesh.castShadow = true;
  mesh.renderOrder = 5;
  return {
    mesh,
    // lines: {t, px, wt, y}, y from the top of the label
    draw(lines) {
      const c = cv.getContext('2d'),
        p = S.dress;
      c.fillStyle = p.lining;
      c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = 'rgba(0,0,0,.05)';
      for (let y = 0; y < cv.height; y += k * 2) c.fillRect(0, y, cv.width, k * 0.6);
      c.strokeStyle = p.cloth;
      c.lineWidth = k;
      c.setLineDash([4 * k, 2.6 * k]);
      c.strokeRect(2.5 * k, 2.5 * k, cv.width - 5 * k, cv.height - 5 * k);
      c.setLineDash([]);
      c.fillStyle = p.ink;
      c.textAlign = 'center';
      lines.forEach((l) => {
        c.font = (l.wt || 800) + ' ' + l.px * k + 'px ' + D.type.cloth + ',"Noto Sans KR",sans-serif';
        const s = Math.min(1, (cv.width - 14 * k) / c.measureText(l.t).width);
        c.save();
        c.translate(cv.width / 2, l.y * k);
        c.scale(s, 1);
        c.fillText(l.t, 0, 0);
        c.restore();
      });
      tex.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      m.dispose();
      tex.dispose();
    }
  };
}
