// HZIP: a small zip lying across the text. What stands behind it is seen only after he has drawn it.
function hzip(S, box) {
  const inn = box.querySelector('.in'),
    W = 640,
    H = 104,
    r = Math.min(devicePixelRatio || 1, 2),
    cv = document.createElement('canvas'),
    b = document.createElement('button');
  cv.width = W * r;
  cv.height = H * r;
  b.type = 'button';
  b.className = 'hzb';
  b.innerHTML = '<span>' + esc(box.dataset.label) + '<small>고리를 오른쪽으로 당기세요</small></span>';
  b.prepend(cv);
  box.prepend(b);
  inn.hidden = true;
  let p = 0,
    drag = null,
    opened = false;
  const c = cv.getContext('2d');
  const shade = (k, l) => {
    const m = k.match(/\w\w/g).map((x) => parseInt(x, 16));
    return 'rgb(' + m.map((x) => Math.round(clamp(x * l + (l > 1 ? (l - 1) * 60 : 0), 0, 255))).join(',') + ')';
  };
  function draw() {
    const col = S.dress.cloth,
      m = H / 2,
      sx = 30 + p * (W - 60),
      g = (x) => (x < sx ? 34 * Math.pow(1 - Math.exp(-(sx - x) / 70), 0.8) * Math.min(1, (x + 30) / 60) : 0);
    c.setTransform(r, 0, 0, r, 0, 0);
    c.clearRect(0, 0, W, H);
    for (const s of [-1, 1]) {
      c.save();
      c.beginPath();
      c.moveTo(0, s < 0 ? 0 : H);
      for (let x = 0; x <= W; x += 6) c.lineTo(x, m + s * g(x));
      c.lineTo(W, s < 0 ? 0 : H);
      c.closePath();
      c.shadowColor = 'rgba(8,8,40,.35)';
      c.shadowBlur = 9;
      c.shadowOffsetX = 3;
      c.shadowOffsetY = 5;
      c.fillStyle = shade(col, 0.9);
      c.fill();
      c.shadowColor = 'transparent';
      c.clip();
      for (let x = -40; x < W + 40; x += 23) {
        const q = x + 9 * Math.sin(x * 0.7),
          gr = c.createLinearGradient(q - 12, 0, q + 12, 8);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(0.45, 'rgba(0,0,20,.20)');
        gr.addColorStop(0.62, 'rgba(255,255,255,.20)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gr;
        c.beginPath();
        c.moveTo(q - 12, s < 0 ? 0 : H);
        c.lineTo(q - 5, m);
        c.lineTo(q + 7, m);
        c.lineTo(q + 12, s < 0 ? 0 : H);
        c.fill();
      }
      c.lineWidth = 11;
      c.strokeStyle = shade(col, 0.62);
      c.beginPath();
      for (let x = 0; x <= W; x += 6) c.lineTo(x, m + s * (g(x) + 6));
      c.stroke();
      c.setLineDash([5, 3]);
      c.lineWidth = 1.2;
      c.strokeStyle = 'rgba(255,255,255,.6)';
      c.beginPath();
      for (let x = 0; x <= W; x += 6) c.lineTo(x, m + s * (g(x) + 16));
      c.stroke();
      c.restore();
    }
    for (let k = 0, x = 6; x < W - 4; x += 5.5, k++) {
      const s = k % 2 ? 1 : -1,
        y = m + s * (g(x) + 0.5),
        gr = c.createLinearGradient(x - 2, y - 5, x + 3, y + 5);
      gr.addColorStop(0, '#fff');
      gr.addColorStop(0.5, '#aeb2bd');
      gr.addColorStop(1, '#5c606c');
      c.fillStyle = gr;
      c.fillRect(x - 2, y - 5, 4, 10);
    }
    c.save();
    c.translate(sx, m);
    c.shadowColor = 'rgba(0,0,30,.5)';
    c.shadowBlur = 8;
    c.shadowOffsetY = 5;
    c.shadowOffsetX = 3;
    const gr = c.createLinearGradient(-14, -14, 14, 16);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.35, '#d5d8df');
    gr.addColorStop(0.6, '#8d919d');
    gr.addColorStop(1, '#eceef2');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(-17, -15);
    c.lineTo(13, -9);
    c.quadraticCurveTo(18, 0, 13, 9);
    c.lineTo(-17, 15);
    c.quadraticCurveTo(-22, 0, -17, -15);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = gr;
    c.beginPath();
    c.ellipse(24, 0, 13, 8, 0, 0, 7);
    c.stroke();
    c.restore();
  }
  function open() {
    if (opened) return;
    opened = true;
    const t0 = performance.now(),
      p0 = p;
    (function run(t) {
      const q = S.still ? 1 : clamp((t - t0) / 420, 0, 1);
      p = mix(p0, 1.06, ease(q));
      draw();
      if (q < 1) return requestAnimationFrame(run);
      box.classList.add('open');
      inn.hidden = false;
      b.disabled = true;
      S.measure();
    })(t0);
  }
  const X = (e) => ((e.clientX - b.getBoundingClientRect().left) / b.offsetWidth) * W;
  b.addEventListener('pointerdown', (e) => {
    if (opened) return;
    drag = { x: X(e), p, far: 0 };
    b.setPointerCapture(e.pointerId);
    e.stopPropagation();
  });
  b.addEventListener('pointermove', (e) => {
    if (!drag || opened) return;
    const d = X(e) - drag.x;
    drag.far = Math.max(drag.far, Math.abs(d));
    p = clamp(drag.p + d / (W - 60), 0, 1);
    draw();
    if (p > 0.8) open();
  });
  b.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const f = drag.far;
    drag = null;
    if (f < 5) open();
    else if (!opened) {
      const p0 = p,
        t0 = performance.now();
      (function run(t) {
        if (opened || drag) return;
        const q = clamp((t - t0) / 260, 0, 1);
        p = p0 * (1 - ease(q));
        draw();
        if (q < 1) requestAnimationFrame(run);
      })(t0);
    }
  });
  b.addEventListener('click', (e) => {
    if (e.detail === 0) open();
  });
  draw();
}
