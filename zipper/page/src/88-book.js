// BOOK: the small book of cloth samples in the lower right corner. Closed it is a fan of swatches held by a rivet; pressed, the swatches are laid out over the hem.
// A sample is tried by pulling it up: the new cloth follows the hand over the old one. While the book is open, the names under the zips can be moved and rolled (86-arrange.js).
function sampleCanvas(S, s, w, h, k) {
  const cv = document.createElement('canvas'),
    c = cv.getContext('2d');
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  c.scale(k, k);
  pinked(c, w, h);
  c.clip();
  if (s.id === 'dye') paintDye(c, w, h);
  else paintCloth(c, w, h, dress(s));
  weave(c, w, h);
  if (s.id === 'dye') paintName(c, h, s.ko, '#17130b');
  else paintLabelOf(c, w, h, dress(s));
  return cv;
}
// the edge that a tailor's pinking shears leave
function pinked(c, w, h) {
  const t = 4.2,
    side = (x0, y0, x1, y1) => {
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (t * 1.7)),
        nx = (y1 - y0) / Math.hypot(x1 - x0, y1 - y0),
        ny = -(x1 - x0) / Math.hypot(x1 - x0, y1 - y0);
      for (let i = 0; i < n; i++) {
        const a = i / n,
          b = (i + 0.5) / n;
        c.lineTo(mix(x0, x1, a), mix(y0, y1, a));
        c.lineTo(mix(x0, x1, b) + nx * t * -0.75, mix(y0, y1, b) + ny * t * -0.75);
      }
    };
  c.beginPath();
  c.moveTo(0, 0);
  side(0, 0, w, 0);
  side(w, 0, w, h);
  side(w, h, 0, h);
  side(0, h, 0, 0);
  c.closePath();
}
function paintCloth(c, w, h, p) {
  c.fillStyle = p.cloth;
  c.fillRect(0, 0, w, h);
  // the lining looks out where a corner is turned up, and a patch of the signal shows how it stands on this cloth
  const a = w * 0.44;
  c.fillStyle = 'rgba(0,0,0,.28)';
  c.beginPath();
  c.moveTo(0, h - a - 5);
  c.lineTo(a + 5, h);
  c.lineTo(0, h);
  c.fill();
  c.fillStyle = p.lining;
  c.beginPath();
  c.moveTo(0, h - a);
  c.lineTo(a * 0.94, h - a * 0.94);
  c.lineTo(a, h);
  c.fill();
  c.fillStyle = p.signal;
  c.beginPath();
  c.moveTo(w - 22, 0);
  c.lineTo(w - 10, 0);
  c.lineTo(w - 10, 27);
  c.lineTo(w - 16, 21);
  c.lineTo(w - 22, 27);
  c.fill();
}
function paintDye(c, w, h) {
  const nx = 56,
    ny = 34;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      c.fillStyle = dyed(i / (nx - 1), j / (ny - 1));
      c.fillRect((i * w) / nx - 0.4, (j * h) / ny - 0.4, w / nx + 0.8, h / ny + 0.8);
    }
}
function weave(c, w, h) {
  c.lineWidth = 0.5;
  for (let y = 0; y < h; y += 2) {
    c.strokeStyle = (y / 2) % 2 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.07)';
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,.13)';
  for (let x = 8; x < w + h; x += 15) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, h);
    c.moveTo(0, x);
    c.lineTo(w, x);
    c.stroke();
  }
  const g = c.createLinearGradient(0, 0, w, h);
  [
    [0, 'rgba(255,255,255,.16)'],
    [0.35, 'rgba(255,255,255,0)'],
    [0.52, 'rgba(0,0,0,.10)'],
    [0.7, 'rgba(255,255,255,.08)'],
    [1, 'rgba(0,0,0,.16)']
  ].forEach((x) => g.addColorStop(...x));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}
function paintName(c, h, t, ink) {
  c.fillStyle = ink;
  c.font = '800 13px ' + D.type.cloth + ',"Noto Sans KR",sans-serif';
  c.fillText(t, 10, 20);
}
function paintLabelOf(c, w, h, p) {
  c.fillStyle = p.print;
  c.font = '800 15px ' + D.type.cloth + ',"Noto Sans KR",sans-serif';
  c.textAlign = 'right';
  c.fillText(p.ko, w - 8, h - 11); // low on the sample: in the closed fan it lies under the label
  c.textAlign = 'left';
}

function makeBook(S) {
  const { el } = S,
    T = S.THREE,
    B = D.book;
  let open = 0,
    aim = 0,
    parts = null,
    pull = null;
  const box = document.createElement('div');
  box.className = 'book';
  box.hidden = true;
  const corner = document.createElement('button');
  corner.type = 'button';
  corner.className = 'corner';
  corner.setAttribute('aria-label', '천 견본. 바탕색, 글의 크기, 소리, 일의 순서를 바꿉니다');
  corner.onclick = () => S.openBook(true);
  el.append(box, corner);

  const samples = () => D.samples.concat([{ id: 'dye', ko: '직접 물들이기', cloth: S.wish.dye }]);
  function swatch(s, i) {
    const u = S.zs.plan.u,
      w = s.id === 'dye' ? B.mix : B.w,
      tex = new T.CanvasTexture(sampleCanvas(S, s, w, B.h, 2.5)),
      geo = new T.PlaneGeometry(1, 1, 8, 8),
      q = geo.attributes.position;
    for (let k = 0; k < q.count; k++)
      q.setZ(
        k,
        9 * Math.pow(q.getX(k) + 0.1 * Math.sin(i), 2) +
          7 * Math.pow(q.getY(k) - 0.12, 2) +
          1.2 * Math.sin(q.getX(k) * 9 + i)
      );
    geo.computeVertexNormals();
    tex.encoding = T.sRGBEncoding;
    tex.anisotropy = 4;
    const m = new T.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        transparent: true,
        alphaTest: 0.5,
        side: T.DoubleSide
      }),
      mesh = new T.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 6 + i * 0.01;
    S.scene.add(mesh);
    return { s, i, w, h: B.h, u, mesh, geo, m, tex };
  }
  // the ground on which the samples are laid out: a length of plain lining
  function groundMesh() {
    const P = S.zs.plan,
      h = P.band + S.H / 2 + 8,
      geo = new T.PlaneGeometry(S.W * 1.08, h),
      m = new T.MeshStandardMaterial({ roughness: 0.95 }),
      mesh = new T.Mesh(geo, m);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.renderOrder = 5.5;
    mesh.position.set(0, -S.H / 2 + h / 2 - 8, 14);
    S.scene.add(mesh);
    return { mesh, geo, m, h };
  }
  function pinMesh() {
    const g = new T.Group(),
      head = new T.Mesh(new T.SphereGeometry(5.5, 20, 14), S.metal.mat),
      rod = new T.Mesh(new T.CylinderGeometry(0.9, 0.5, 30, 8), S.metal.mat);
    rod.rotation.z = -0.9;
    rod.position.set(-12, -9, -3);
    g.add(rod, head);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    S.scene.add(g);
    return g;
  }
  function make() {
    drop();
    const rivet = new T.Mesh(new T.TorusGeometry(5, 2.4, 10, 24), S.metal.mat),
      label = woven(S, 98, 44);
    rivet.castShadow = true;
    S.scene.add(rivet, label.mesh);
    parts = { list: samples().map(swatch), ground: groundMesh(), pin: pinMesh(), rivet, label };
    controls();
    lay();
  }
  function drop() {
    if (!parts) return;
    parts.list.forEach((x) => {
      S.scene.remove(x.mesh);
      x.geo.dispose();
      x.m.dispose();
      x.tex.dispose();
    });
    S.scene.remove(parts.ground.mesh, parts.pin, parts.rivet, parts.label.mesh);
    parts.ground.geo.dispose();
    parts.ground.m.dispose();
    parts.pin.children.forEach((x) => x.geometry.dispose());
    parts.rivet.geometry.dispose();
    parts.label.dispose();
    parts = null;
  }
  // where a sample lies when the book is open: its middle, in px of the scene
  function placeOf(x) {
    const u = x.u,
      left = -S.W / 2 + D.plan.edge + (S.W - D.plan.edge - B.shut * u - rowWidth() * u);
    const before = parts.list.slice(0, x.i).reduce((s, y) => s + y.w + B.gap, 0);
    return [left + (before + x.w / 2) * u, -S.H / 2 + 72 * u];
  }
  const rowWidth = () => parts.list.reduce((s, y) => s + y.w + B.gap, 0);
  const chosen = () => parts.list.find((x) => x.s.id === S.wish.sample) || parts.list[0];
  function lay() {
    if (!parts) return;
    const u = S.zs.plan.u,
      n = parts.list.length,
      px = S.W / 2 - 40 * u,
      py = -S.H / 2 + 16 * u,
      now = chosen();
    // closed: the present cloth lies on top of the fan, the others look out below it
    const order = parts.list.filter((x) => x !== now && x.s.id !== 'dye').concat([now]);
    parts.list.forEach((x) => {
      const j = order.indexOf(x),
        e = ease(clamp(open * 1.5 - (0.5 * (n - 1 - x.i)) / n, 0, 1)),
        a = (j < 0 ? 0 : 1.36 - (1.36 * j) / (order.length - 1)) - 0.12,
        sc = 0.72,
        len = B.h * sc * u * 0.5 - 6 * u,
        [ox, oy] = placeOf(x),
        up = x === now ? 9 * u : 0;
      x.mesh.visible = j >= 0 || e > 0.02;
      x.mesh.position.set(
        mix(px - Math.sin(a) * len, ox, e),
        mix(py + Math.cos(a) * len, oy + up, e) + Math.sin(e * Math.PI) * 40 * u,
        mix(6 + Math.max(0, j) * 1.4, 22 + (x === now ? 8 : 0), e)
      );
      x.mesh.rotation.z = mix(a, 0.02 * Math.sin(x.i * 2.3), e);
      x.mesh.scale.set(mix(B.w * 0.5, x.w, e) * u, mix(x.h * sc, x.h, e) * u, mix(0.1, 1, e) * u);
    });
    parts.ground.mesh.visible = open > 0.01;
    parts.ground.mesh.position.x = (1 - ease(clamp(open * 1.3, 0, 1))) * S.W * 1.1;
    parts.rivet.position.set(px, py, 26);
    parts.rivet.visible = open < 0.5;
    parts.label.mesh.position.set(S.W / 2 - 63 * u, -S.H / 2 + 31 * u, 32);
    parts.label.mesh.scale.set(98 * u, 44 * u, 1);
    parts.label.mesh.visible = open < 0.5;
    parts.pin.visible = open > 0.98;
    parts.pin.scale.setScalar(u);
    pinAt();
  }
  function pinAt() {
    const x = chosen(),
      [ox, oy] = placeOf(x),
      u = x.u;
    if (x.s.id === 'dye') {
      const [a, b] = dyeAt(S.wish.dye);
      parts.pin.position.set(ox + (a - 0.5) * x.w * u * 0.94, oy + 9 * u + (0.5 - b) * x.h * u * 0.94, 46);
    } else parts.pin.position.set(ox - 4 * u, oy + 9 * u - 2 * u, 46);
  }
  S.dressBook = () => {
    if (!parts) return;
    parts.ground.m.color.copy(S.cl.lin(S.dress.lining));
    parts.label.draw([
      { t: '천 견본', px: 15.5, y: 19 },
      { t: '바탕색 바꾸기', px: 13.5, wt: 700, y: 36 }
    ]);
    box
      .querySelectorAll('.swatch')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === S.wish.sample)));
    lay();
  };

  // ---- what stands beside the samples: size of the writing as three buttons, the sound as a snap, the care label with the code
  function controls() {
    const u = S.zs.plan.u;
    box.innerHTML =
      '<div class="tools"><div class="sewn" role="radiogroup" aria-label="글의 크기">' +
      D.sizes
        .map(
          (s, i) =>
            '<button type="button" role="radio" data-size="' +
            i +
            '" aria-label="글의 크기: ' +
            s.ko +
            '" title="글의 크기: ' +
            s.ko +
            '"><b>가</b></button>'
        )
        .join('') +
      '</div><button type="button" class="snd"><i></i><span></span></button><p class="how">이름을 옆으로 끌면 순서가 바뀌고, 누르면 말립니다. 견본을 덮은 뒤에는 이름표를 당기고 이름을 눌러 보세요.</p></div>' +
      '<div class="care"><p><b>이 차림의 표</b><button type="button" class="code" title="누르면 복사됩니다"></button></p><p><input type="text" spellcheck="false" autocomplete="off" aria-label="다른 브라우저에서 가져온 표" placeholder="받은 표 붙이기"></p><p class="said" role="status">다른 브라우저도 같은 차림이 됩니다.</p></div>' +
      '<button type="button" class="fold">견본 덮기<small>Esc</small></button>';
    parts.list.forEach((x) => {
      const b = document.createElement('button'),
        [cx, cy] = placeOf(x);
      b.type = 'button';
      b.className = 'swatch' + (x.s.id === 'dye' ? ' dye' : '');
      b.dataset.id = x.s.id;
      b.style.cssText =
        'left:' +
        (S.W / 2 + cx - (x.w * u) / 2) +
        'px;top:' +
        (S.H / 2 - cy - (x.h * u) / 2 - 9 * u) +
        'px;width:' +
        x.w * u +
        'px;height:' +
        x.h * u +
        'px';
      b.setAttribute('aria-label', x.s.id === 'dye' ? '직접 물들이기. 화살표로 색을 고릅니다' : '천: ' + x.s.ko);
      b.title = x.s.ko;
      x.s.id === 'dye' ? dyeHand(b, x) : pullHand(b, x);
      box.appendChild(b);
    });
    box.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => S.setWish({ size: +b.dataset.size }, true)));
    box.querySelector('.snd').onclick = () => S.flipSound();
    box.querySelector('.fold').onclick = () => S.openBook(false);
    box.querySelector('.code').onclick = async () => {
      told(
        (await copy(codeOf(S.wish)))
          ? '복사했습니다. 다른 브라우저의 이 자리에 붙이세요.'
          : '복사하지 못했습니다. 글자를 끌어서 복사하세요.'
      );
    };
    const inp = box.querySelector('input');
    inp.oninput = () => {
      const w = inp.value.trim() ? wishOf(inp.value) : null;
      if (!inp.value.trim()) return told('');
      if (!w) return told('아직 온전한 표가 아닙니다.');
      inp.value = '';
      S.setWish(w, true);
      told('그 차림으로 바꾸었습니다.');
    };
    S.showWish();
  }
  const told = (t) => (box.querySelector('.said').textContent = t);
  S.showWish = () => {
    if (!box.firstChild) return;
    box
      .querySelectorAll('[data-size]')
      .forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.size === S.wish.size)));
    const s = box.querySelector('.snd');
    s.setAttribute('aria-pressed', String(!!S.wish.sound));
    s.querySelector('span').textContent = S.wish.sound ? '소리 남' : '소리 없음';
    box.querySelector('.code').textContent = codeOf(S.wish);
  };

  // ---- a sample pulled up: the new cloth follows the hand
  const u4 = () => S.cl.main.uTurn.value;
  function begin(x) {
    const to = dress(x.s);
    S.cl.colours(to, true);
    S.cl.main.uTurnDir.value.set(-0.1, 0.995);
    pull = { x, to, d: 0, aim: null, max: S.H + 60 };
    u4().set(placeOf(x)[0], -S.H / 2, 0, 1);
  }
  function finish(all) {
    if (!pull) return;
    pull.aim = all ? pull.max : 0;
    pull.from = pull.d;
    pull.t = 0;
    if (S.still) settle();
    S.dirt(1);
  }
  function settle() {
    const p = pull;
    pull = null;
    u4().w = 0;
    if (p.aim) S.setWish({ sample: p.x.s.id });
    S.dirt(1);
  }
  function pullHand(b, x) {
    let d = null;
    b.addEventListener('pointerdown', (e) => {
      if (pull || e.button) return;
      d = { y: e.clientY, far: 0 };
      b.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });
    b.addEventListener('pointermove', (e) => {
      if (!d) return;
      const m = (d.y - e.clientY) / S.k;
      d.far = Math.max(d.far, Math.abs(m));
      if (d.far < 6 || S.wish.sample === x.s.id) return;
      if (!pull) begin(x);
      const r = el.getBoundingClientRect();
      pull.d = clamp(S.H - (e.clientY - r.top) / S.k + 14, 0, pull.max);
      u4().z = pull.d;
      S.click(500, m > (d.was || 0));
      d.was = m;
      S.dirt(1);
    });
    const end = (e) => {
      if (!d) return;
      const far = d.far;
      d = null;
      if (pull) finish(e.type !== 'pointercancel' && pull.d > S.H * 0.42);
      else if (far < 6) wearNow(x);
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('click', (e) => e.detail === 0 && wearNow(x));
  }
  function wearNow(x) {
    if (pull || S.wish.sample === x.s.id) return;
    begin(x);
    finish(true);
  }
  // ---- the dyed sample: he moves the pin over it, and the whole cloth takes the colour under the pin
  function dyeHand(b, x) {
    let held = false;
    const at = (e) => {
      const r = b.getBoundingClientRect();
      return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    };
    const take = (uv, end) => S.setWish({ sample: 'dye', dye: dyed(uv[0], uv[1]) }, false, !end);
    b.addEventListener('pointerdown', (e) => {
      if (pull || e.button) return;
      held = true;
      b.setPointerCapture(e.pointerId);
      e.stopPropagation();
      take(at(e));
    });
    b.addEventListener('pointermove', (e) => held && take(at(e)));
    const end = (e) => {
      if (!held) return;
      held = false;
      take(at(e), true);
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('keydown', (e) => {
      const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Enter: [0, 0] }[e.key];
      if (!s) return;
      e.preventDefault();
      const p = dyeAt(S.wish.dye);
      take([clamp(p[0] + s[0] / 40, 0, 1), clamp(p[1] + s[1] / 24, 0, 1)], true);
    });
  }
  S.tick.push(() => {
    let go = false;
    if (pull && pull.aim != null) {
      pull.t += Math.min(0.2, S.gone) / D.time.turn;
      pull.d = mix(pull.from, pull.aim, ease(clamp(pull.t, 0, 1)));
      u4().z = pull.d;
      go = true;
      if (pull.t >= 1) settle();
    }
    if (open !== aim) {
      open = S.still ? aim : clamp(open + Math.sign(aim - open) * Math.min(0.2, S.gone) * 1.7, 0, 1);
      if (open === aim) ready();
      lay();
      go = true;
    }
    if (go) S.dirt(1);
    return go;
  });
  function ready() {
    box.classList.toggle('on', aim === 1);
    if (aim) return;
    box.hidden = true;
    S.settle();
  }
  S.openBook = (v) => {
    if (S.reading || S.M.refused || (aim === 1) === v) return;
    aim = v ? 1 : 0;
    box.hidden = false;
    box.classList.remove('on');
    el.classList.toggle('arrange', v);
    if (S.stuff) S.stuff.mesh.visible = !v;
    if (v) box.querySelector('.swatch[aria-pressed=true]').focus({ preventScroll: true });
    else corner.focus({ preventScroll: true });
    S.dirt(7);
  };
  // before a text opens the book is put away at once
  S.closeBook = () => {
    if (!aim && !open) return;
    aim = open = 0;
    ready();
    el.classList.remove('arrange');
    lay();
  };
  S.showBook = (v) => {
    if (!parts) return;
    [parts.rivet, parts.label.mesh, ...parts.list.map((x) => x.mesh)].forEach((m) => (m.visible = v));
    if (v) lay();
  };
  S.makeBook = make;
  Object.defineProperty(S, 'bookOpen', { get: () => aim === 1 });
  S.off.push(drop);
}
