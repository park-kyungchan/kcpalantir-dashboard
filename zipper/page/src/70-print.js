// PRINT: what is printed on the cloth (red channel), on lining and band (green channel), and the patches of signal colour (blue channel). All of it bends and folds with the cloth.
// drawPrint returns where the things on top stand that can be pressed, so that 95-form.js can lay buttons over them.
const ON_CLOTH = 0,
  ON_LINING = 1;
// look: of the dress. quiet = least strength of a line; dark = dark type on a light cloth, which is set a little heavier
function penFor(cv, W, H, P, look) {
  const k = Math.min(2, 4096 / (W * 1.12)),
    w = Math.round(W * 1.12 * k),
    h = Math.round(H * 1.12 * k),
    fu = P.u * P.t,
    T = D.type;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const c = cv.getContext('2d');
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  const ink = (ch, al) =>
    'rgba(' + ['255,0,0', '0,255,0', '0,0,255'][ch] + ',' + (ch === ON_CLOTH ? Math.max(al, look.quiet) : al) + ')';
  const at = (x, y) => [(x + W * 0.56) * k, (H * 0.56 - y) * k];
  const p = {
    c,
    k,
    at,
    ink,
    font: (wt, px, fam) =>
      (look.dark && !fam ? Math.min(900, wt + 100) : wt) +
      ' ' +
      px * fu * k +
      'px ' +
      (fam || T.cloth) +
      ',"Noto Sans KR",sans-serif',
    wide(s, font) {
      c.font = font;
      return c.measureText(s).width / k;
    },
    boxes: [], // every line that was printed: for the proofs, which measure the contrast on the picture
    text(s, x, y, font, ch, al, align) {
      c.save();
      c.font = font;
      c.textAlign = align || 'left';
      c.fillStyle = ink(ch, al);
      c.translate(...at(x, y));
      c.fillText(s, 0, 0);
      c.restore();
      const w = p.wide(s, font);
      if (s)
        p.boxes.push({
          s,
          x: align === 'center' ? x - w / 2 : align === 'right' ? x - w : x,
          y,
          w,
          ch,
          sig: !!p.sig,
          px: parseFloat(font.split(' ')[1]) / k
        });
      return w;
    },
    // a line that must fit is set smaller, never cut
    fit(s, x, y, wt, px, room, ch, al, align) {
      const q = p.wide(s, p.font(wt, px));
      return p.text(s, x, y, p.font(wt, q > room ? (px * room) / q : px), ch, al, align);
    },
    patch(x, y, w, h) {
      const q = at(x, y);
      c.fillStyle = ink(2, 1);
      c.fillRect(q[0], q[1], w * k, h * k);
    },
    shape(pts, fill, ch, al) {
      c.beginPath();
      pts.forEach((q, i) => (i ? c.lineTo(...at(...q)) : c.moveTo(...at(...q))));
      c.closePath();
      if (fill) {
        c.fillStyle = ink(ch, al);
        c.fill();
      } else {
        c.lineWidth = 1.5 * P.u * k;
        c.strokeStyle = ink(ch, al);
        c.stroke();
      }
    },
    // a line of chalk from a to b, broken and uneven as from a hand
    chalk(a, b, rnd, step) {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step || 13 * P.u)));
      for (let j = 0; j < n; j++) {
        const t0 = (j + 0.12) / n,
          t1 = (j + 0.66 + rnd() * 0.14) / n;
        c.beginPath();
        c.moveTo(...at(mix(a[0], b[0], t0), mix(a[1], b[1], t0) + rnd() * 1.6));
        c.lineTo(...at(mix(a[0], b[0], t1), mix(a[1], b[1], t1) + rnd() * 1.6));
        c.lineWidth = (1.6 + rnd() * 1.4) * P.u * k;
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(255,0,0,' + (0.55 + rnd() * 0.3) + ')';
        c.stroke();
      }
    }
  };
  return p;
}
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// what stands still for him: one line each, the most urgent on a patch of signal colour
function printStops(p, P, X, top, asks) {
  const Z = D.type.size,
    k = P.k,
    rects = [];
  let y = top;
  asks.slice(0, 3).forEach((a, i) => {
    const px = i ? Z.next : Z.first,
      f1 = p.font(900, px),
      f2 = p.font(600, px - 2),
      pad = i ? 0 : 10 * k,
      g = 12 * k,
      x = X + 1 + pad,
      w0 = a.word ? p.wide(a.word, f1) : -g,
      w1 = p.wide(a.title, f1),
      all = w0 + w1 + p.wide(a.till, f2) + g * 2;
    p.sig = !i; // letters on the signal colour
    if (!i) p.patch(X - 1, y + 21 * k, all + pad * 2 + 2, 29 * k);
    p.text(a.word, x, y, f1, 0, 1);
    p.text(a.title, x + w0 + g, y, f1, 0, 1);
    p.text(a.till, x + w0 + w1 + g * 2, y, f2, 0, 0.97);
    p.sig = false;
    rects.push({ q: a.q, x: X - 1, y: y + 21 * k, w: all + pad * 2 + 2, h: 28 * k });
    y -= 29 * k;
  });
  return { rects, y };
}
// a small ribbon before each tab: full of signal colour = he has been asked, outlined = a reminder, chalk = the page cannot see what is asked
function printRibbon(p, P, x, y, mark) {
  const a = 8 * P.k,
    h = 19 * P.k,
    t = y + 14.5 * P.k,
    pts = [
      [x, t],
      [x + a, t],
      [x + a, t - h],
      [x + a / 2, t - h + 5 * P.k],
      [x, t - h]
    ];
  if (mark === 'ask') p.shape(pts, true, 2, 1);
  else if (mark === 'note') p.shape(pts, false, 0, 0.9);
  else p.text('?', x + a / 2, y, p.font(900, 17), 0, 1, 'center');
}
// end: how far to the right a row may go; step, rows: height and number of the rows. The last tab may be a hint: it is shown only where it fits and is never counted
function printTabs(p, P, X, y, end, tabs, step, rows) {
  const f = p.font(700, D.type.size.tab),
    k = P.k,
    all = tabs.filter((t) => !t.hint).length,
    rects = [];
  let x = X,
    row = 0;
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i],
      w = p.wide(t.t, f) + (t.hint ? 0 : 14 * k),
      left = all - i,
      s = '그 밖에 ' + left + '가지는 글로 보기',
      turn = x > X && x + w > end && row < rows - 1;
    if (turn) {
      row++;
      x = X;
      y -= step * k;
    }
    if (row === rows - 1 && (left > 1 || (left && x > X)) && x + w + (left > 1 ? 23 * k + p.wide(s, f) : 0) > end) {
      // the way to the others keeps its room
      rects.push({ more: true, t: s, x, y: y + (step / 2 + 4) * k, w: p.text(s, x, y, f, 0, 1), h: (step - 2) * k });
      break;
    }
    if (t.hint) {
      if (x + w <= end) p.text(t.t, x, y, f, 0, 0.9);
      break;
    }
    printRibbon(p, P, x, y, t.mark);
    p.text(t.t, x + 14 * k, y, f, 0, t.mark === 'note' ? 0.9 : 1);
    rects.push(Object.assign({ x: x - 3 * k, y: y + (step / 2 + 4) * k, w: w + 6 * k, h: (step - 2) * k }, t));
    x += w + 23 * k;
  }
  return rects;
}
// a line of stitches under what can be pressed
function printSeam(p, P, x, y, w) {
  const n = Math.max(1, Math.round(w / (9 * P.k)));
  for (let i = 0; i < n; i++)
    p.shape(
      [
        [x + (w * i) / n, y],
        [x + (w * (i + 0.62)) / n, y],
        [x + (w * (i + 0.62)) / n, y - 1.8 * P.k],
        [x + (w * i) / n, y - 1.8 * P.k]
      ],
      true,
      0,
      0.95
    );
}
// what he has to know in the first seconds: on a patch of signal colour what is overdue, beside it the alerts and what was not read
function printFacts(p, P, X, y, end, facts) {
  const Z = D.type.size,
    k = P.k,
    rects = [];
  let x = X;
  facts.forEach((o) => {
    const f = p.font(o.late ? 900 : 700, Z.know),
      pad = o.late ? 10 * k : 0,
      w = p.wide(o.t, f) + pad * 2;
    if (x > X && x + w > end - HEAD_FREE * k) {
      x = X;
      y -= HEAD.line * k;
    }
    if (o.late) p.patch(x - 1, y + 20.5 * k, w, 28 * k);
    p.sig = o.late;
    p.text(o.t, x + pad, y, f, 0, 1);
    p.sig = false;
    if (!o.late) printSeam(p, P, x, y - 6 * k, w);
    rects.push(Object.assign({ x: x - 2, y: y + 21 * k, w: w + 4, h: 29 * k }, o));
    x += w + 24 * k;
  });
  return { rects, y: y - HEAD.line * k };
}
// a window handled by fingers alone: then no key is named
const noKeys = () => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
// the words of the button for the list (90-list.js) and its key in a frame: printed, so that they lie on ironed cloth like all others
function printKey(p, P, right, y) {
  const k = P.k,
    w = 17 * k,
    f = p.font(700, D.type.size.tab);
  if (noKeys()) {
    const t = p.wide('글로 보기', f);
    p.text('글로 보기', right, y, f, 0, 1, 'right');
    return printSeam(p, P, right - t, y - 6 * k, t);
  }
  p.text('L', right - w / 2, y, p.font(800, 16, D.type.latin), 0, 1, 'center');
  p.shape(
    [
      [right - w, y + 15 * k],
      [right, y + 15 * k],
      [right, y - 4.5 * k],
      [right - w, y - 4.5 * k]
    ],
    false,
    0,
    1
  );
  p.text('글로 보기', right - w - 8 * k, y, f, 0, 1, 'right');
}
// lines that belong together and are pressed as one; on a patch of the signal colour when they press him
function printBlock(p, P, X, y, ls, loud) {
  const k = P.k,
    pad = loud ? 10 * k : 0,
    w = Math.max(...ls.map((l) => p.wide(l.t, l.f))),
    h = ls.length * HEAD.line * k;
  if (loud) p.patch(X - 1, y + 21 * k, w + pad * 2 + 2, h);
  p.sig = !!loud;
  ls.forEach((l, i) => p.text(l.t, X + pad, y - i * HEAD.line * k, l.f, 0, 1));
  p.sig = false;
  return { x: X - 2, y: y + 21 * k, w: w + pad * 2 + 4, h };
}
// the head of a narrow window: the same words, folded, one under the other. The age of the record stands right under the sentence, because the right edge cannot be seen
function printSlim(p, P, W, H, h) {
  const Z = D.type.size,
    X = P.x,
    k = P.k,
    end = -W / 2 + h.see - 22,
    rects = [],
    line = (t, dy, wt, px) => p.fit(t, X + 1, (y -= dy * k), wt, px, end - X, 0, 1);
  let y = H / 2;
  p.c.letterSpacing = -1.4 * p.k + 'px';
  h.bigs.forEach((t) => p.fit(t, X, (y -= HEAD.big * k), 900, h.old ? HEAD.oldSlim : Z.head, end - X, 0, 1));
  p.c.letterSpacing = '0px';
  y -= 6 * k;
  h.subs.forEach((t) => line(t, HEAD.time, 600, Z.note));
  p.fit(h.time, X + 1, (y -= HEAD.time * k), 700, Z.note, end - X - HEAD_FREE * k, 0, 1);
  rects.key = { x: end, y: y - 8 * k };
  printKey(p, P, end, rects.key.y);
  p.fit(h.time2, X + 1, (y -= HEAD.time * k), 600, Z.note, end - X - HEAD_FREE * k, 0, 0.97);
  y -= (HEAD.gap + HEAD.line - 8) * k;
  const block = (ls, loud, o) => {
    rects.push(Object.assign(printBlock(p, P, X, y, ls, loud), o));
    y -= (ls.length * HEAD.line + HEAD.gap) * k;
  };
  h.asks.slice(0, 3).forEach((a, i) => {
    const f = p.font(900, i ? Z.next : Z.first);
    block(a.ls.map((t) => ({ t, f })).concat({ t: a.till, f: p.font(600, Z.next - 2) }), !i, { q: a.q });
  });
  h.facts.forEach((o) => {
    const f = p.font(o.late ? 900 : 700, Z.know);
    if (!o.late) o.ls.forEach((t, i) => printSeam(p, P, X, y - (i * HEAD.line + 6) * k, p.wide(t, f)));
    block(
      o.ls.map((t) => ({ t, f })),
      o.late,
      o
    );
  });
  return Object.assign(rects.concat(printTabs(p, P, X, y - 2 * k, end, h.tabs, HEAD.tab, HEAD.tabs)), {
    key: rects.key
  });
}
// clear: where the column of the rolls begins; no tab goes past it
function printHead(p, P, W, H, h, clear) {
  if (h.slim) return printSlim(p, P, W, H, h);
  const Z = D.type.size,
    X = P.x,
    Y = H / 2,
    k = P.k,
    c = p.c,
    end = -W / 2 + (h.see || W) - 34, // the right edge of what the window shows at first
    side = end - X - 250 * k;
  let y = Y - (h.old ? HEAD.age : HEAD.big) * k,
    rects = [];
  c.letterSpacing = -1.4 * p.k + 'px';
  p.fit(h.big, X, y, 900, h.old ? Z.age : Z.head, side, 0, 1);
  c.letterSpacing = '0px';
  if (h.says) p.fit(h.sub, X + 1, (y -= HEAD.sub * k), 600, Z.note, side, 0, 0.95);
  if (h.asks.length || h.facts.length) y -= HEAD.first * k;
  if (h.asks.length) {
    const o = printStops(p, P, X, y, h.asks);
    rects = o.rects;
    y = o.y;
  }
  if (h.facts.length) {
    const o = printFacts(p, P, X, y, end, h.facts);
    rects = rects.concat(o.rects);
    y = o.y;
  }
  rects = rects.concat(printTabs(p, P, X, y + (HEAD.line - HEAD.row) * k, Math.min(end, clear), h.tabs, HEAD.row, 2));
  p.text(h.time, end, Y - 36 * k, p.font(700, Z.note), 0, 1, 'right');
  p.text(h.time2, end, Y - 55 * k, p.font(600, Z.note - 0.5), 0, 0.95, 'right');
  rects.key = { x: end, y: Y - 78 * k };
  printKey(p, P, end, rects.key.y);
  return rects;
}
// the steps, once, at the height at which every zip has them, and below them what a missing tooth means
function printAxis(p, P, M) {
  const Z = D.type.size,
    u = P.u,
    px = Math.max(Z.axisko, Math.min(Z.axis, (P.st * 0.72) / (P.u * P.t)));
  STEP.forEach((s, i) => {
    const y = P.by + (i + 0.5) * P.st - 6 * u,
      q = p.text(s, P.x, y, p.font(700, px, D.type.latin), 0, 0.97);
    p.text(STEP_SHORT[i], P.x + q + 6 * u, y, p.font(600, Z.axisko), 0, 0.95);
  });
  const log = M.blind.store_log,
    b = log || M.blind.files;
  const l = b
    ? [
        log ? '일의 기록을' : '일 폴더 파일을',
        '재지 못함.',
        b.at ? '마지막 잰 때' : '잰 적이 없음',
        b.at ? dayOf(b.at) : '',
        b.at ? clock(b.at) : ''
      ]
    : [when(M.start), '뒤로 이가 없으면', '기록이 없는 단계', '왼쪽 이만 있으면', '파일만 있는 단계'];
  l.forEach((s, i) =>
    p.text(s, P.x, P.by - (36 + i * 18 + (i > 2 && !b ? 6 : 0)) * P.k, p.font(600, Z.axisko), 0, b ? 1 : 0.95)
  );
}
// a title breaks at its spaces, a bare key at its hyphens
function linesOf(p, title, font, room) {
  const parts = title.includes(' ') ? title.split(' ').map((s, i) => (i ? ' ' : '') + s) : title.split(/(?<=-)/),
    lines = [];
  let l = '';
  parts.forEach((s) => {
    if (l && p.wide(l + s, font) > room) {
      lines.push(l);
      l = s.trim();
    } else l += s;
  });
  lines.push(l);
  return lines;
}
// under a zip: the name of the work, who leads it, and how it stands. Everything else is read in the opened zip
function printFoot(p, P, z, M) {
  const Z = D.type.size,
    k = P.k,
    w = z.w,
    o = standOf(M, w),
    room = Math.min(z.room - 12 * P.u, 190 * P.u),
    slack = 11.5 * P.u, // a word may use the room up to its neighbour before it is broken
    all = linesOf(p, w.title, p.font(800, Z.title), room + slack),
    // what does not fit is left out in the middle: the end of a key tells one work from another
    title = all.length > 3 ? [all[0], all[1], '…' + all[all.length - 1]] : all,
    rows = title
      .map((s) => [s, 800, Z.title, 1, 19.5])
      .concat(
        o.who
          ? linesOf(p, o.who, p.font(600, Z.name), p.wide(o.who, p.font(600, Z.name)) < room + slack ? 1e4 : room).map(
              (s) => [s, 600, Z.name, 0.97, 16]
            )
          : []
      )
      .concat([[o.t, 800, Z.state, 1, 18]])
      .concat(o.more ? [[o.more, 600, Z.name, 0.97, 16.5]] : []);
  // the rows close up when there are many, the letters stay as large as they are
  const need = rows.reduce((s, r) => s + r[4], 0),
    tight = Math.min(1, (D.plan.foot - 74 + 19.5 - 6) / need);
  let y = P.by - (72 - 19.5) * k;
  rows.forEach(([s, wt, px, al, step], i) => {
    y -= step * tight * k;
    if (i === title.length && tight === 1) y -= 1.5 * k;
    // a title that would touch its neighbour gets a little smaller, the small print keeps its size
    p.fit(s, z.home.bx, y, wt, px, i < title.length ? room : room + slack, 0, al, 'center');
  });
}
// on the lining: the rows go on, and where something was recorded, how much
function printLining(p, P, z) {
  const w = z.w,
    h = Object.assign({}, z, z.home);
  z.counts = [];
  for (let i = w.cur; i < 12; i++) {
    const s = w.st[i],
      v = (i + 1) * z.st,
      q = spot([], h, v, 0);
    if (i < 11) {
      const a = p.at(q[0] - z.G - 6, q[1]);
      p.c.fillStyle = 'rgba(0,255,0,.13)';
      p.c.fillRect(a[0], a[1], (z.G * 2 + 12) * p.k, 1.2 * p.k);
    }
    // behind the doll no number is printed; drawn down, the zip shows them all
    if (s.grade !== 'recorded' || i === w.cur || (z.held == null && z.dollTop && v - z.st < z.dollTop)) continue;
    const m = spot([], h, v - z.st / 2, 0),
      f = p.font(700, D.type.size.count),
      t = s.n + '건',
      open = z.held == null ? h : Object.assign({}, h, { S: 12 });
    if (z.held == null && v - z.st / 2 < z.S0 + 14 * P.u) continue; // it would lie under the slider
    if (gapAt(open, v - z.st * 0.75) <= p.wide(t, f) / 2 + 5 * P.u) continue;
    p.text(t, m[0], m[1] - 5 * P.u, f, 1, 0.95, 'center');
    z.counts.push({ i, x: m[0], y: m[1] });
  }
}
// a seam whose record was not read is only drawn with chalk
function printChalkSeam(p, P, z) {
  const rnd = seeded(31 + z.i),
    h = Object.assign({}, z, z.home);
  for (let v = 0; v < z.S0 - 24; v += z.st)
    p.chalk(spot([], h, v, 0), spot([], h, Math.min(z.S0 - 24, v + z.st), 0), rnd, 11 * P.u);
}
function printHost(p, P, W, H, o, i, last) {
  const Z = D.type.size,
    k = P.k,
    u = P.u,
    x = Math.max(P.x, o.x0 + 24 * u),
    right = last ? W / 2 - D.plan.corner * u : o.x1 - 22 * u,
    sx = o.x0 + 208 * u;
  // a line that would become too small to read breaks at its last dot
  const broken = (l, room) => {
    const at = l.t.lastIndexOf(' · ');
    if (l.loud || at < 0 || p.wide(l.t, p.font(600, Z.fact)) <= room) return [l];
    return [
      { ...l, t: l.t.slice(0, at) },
      { ...l, t: l.t.slice(at + 3) }
    ];
  };
  const put = (list, x, y, room) =>
    list
      .flatMap((l) => broken(l, room))
      .forEach((l) => {
        if (l.loud) y -= 2 * k;
        p.fit(
          l.t,
          x,
          y,
          l.loud ? 900 : 600,
          l.loud ? Z.loud : Z.fact,
          room - (l.loud ? 8 * u : 0),
          0,
          l.loud ? 1 : 0.97
        );
        y -= (l.loud ? 19.5 : 18) * k;
      });
  const y = P.hem - 29 * k,
    q = p.text(o.ko, x, y, p.font(900, Z.host), 0, 1);
  p.text(o.en, x + q + 7 * u, y, p.font(700, 18, D.type.latin), 0, 0.95);
  put(o.lines, x, y - 23 * k, (o.side.length ? sx - 14 * u : right) - x);
  if (o.side.length) put(o.side, sx, P.hem - (o.tear ? 66 : 35) * k, right - sx);
  if (!o.known) printChalkPiece(p, P, H, o, i);
}
// nobody watches it: the piece is only drawn with chalk and not yet sewn
function printChalkPiece(p, P, H, o, i) {
  const rnd = seeded(5 + i),
    e = 7 * P.u,
    low = -H / 2 + 6 * P.u,
    lean = ([x, y]) => [x + ((x > (o.x0 + o.x1) / 2 ? i + 1 : i) % 2 ? 1 : -1) * (y - P.hem + 59) * 0.16, y];
  const pts = [
    [o.x0 + e, P.hem - e],
    [o.x1 - e, P.hem - e],
    [o.x1 - e, low],
    [o.x0 + e, low]
  ].map(lean);
  pts.forEach((a, s) => p.chalk(a, pts[(s + 1) % 4], rnd));
}
function printBand(p, P, W, b) {
  const Z = D.type.size,
    y = (P.hem + P.band) / 2,
    q = p.text(b.ko, P.x, y - 7.5 * P.u, p.font(800, 23, D.type.latin), 1, 1);
  p.text(b.t, P.x + q + 12 * P.u, y - 5 * P.u, p.font(700, Z.fact), 1, 1);
  p.text(b.r, W / 2 - 34, y - 5 * P.u, p.font(600, Z.fact), 1, 0.95, 'right');
}
function drawPrint(cv, W, H, zs, M, head, hosts, look) {
  const P = zs.plan,
    p = penFor(cv, W, H, P, look),
    rects = printHead(p, P, W, H, head, M.rolls && M.rolls.length ? W / 2 - D.roll.col * P.u : W / 2);
  rects.boxes = p.boxes;
  if (M.refused) return rects;
  printAxis(p, P, M);
  zs.forEach((z) => {
    if (z.leg) return;
    printFoot(p, P, z, M);
    printLining(p, P, z);
    if (M.blind.store_log) printChalkSeam(p, P, z);
  });
  if (M.rolls.length) {
    const r = rollPlaces(M.rolls.length, W, P);
    p.fit(
      '말아 둔 일 ' + M.rolls.length,
      r[0].x,
      r[r.length - 1].y + r[0].pitch / 2 + 7 * P.u,
      700,
      D.type.size.fact,
      (D.roll.col - 16) * P.u,
      0,
      0.92,
      'center'
    );
  }
  printBand(p, P, W, hosts.band);
  hosts.forEach((o, i) => printHost(p, P, W, H, o, i, i === hosts.length - 1));
  return rects;
}
