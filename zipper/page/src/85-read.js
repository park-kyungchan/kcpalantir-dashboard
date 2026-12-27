// READ: a zip opened so far that a text fits in, and the question whose answers are the two legs of the zip.
function makeRead(S) {
  const { el } = S,
    box = document.createElement('div');
  box.className = 'read';
  box.hidden = true;
  box.innerHTML =
    '<div class="scroll" tabindex="0"><article></article></div><button type="button" class="shut">지퍼 닫기<small>Esc 또는 천을 누르세요</small></button>';
  el.appendChild(box);
  const sc = box.firstChild,
    art = sc.firstChild;
  let R = null,
    run = null,
    legs = [],
    back = null,
    tape = null;
  const eyeHalf = () => Math.min(D.eye.max, S.W * D.eye.half);
  // where the window ends below: on a phone the picture is taller than the window, but what he reads and answers stands in the window
  const low = () => S.H / 2 - S.tall;
  function target(foot) {
    const s = 260;
    return { a: 0, bend: 0, bx: 0, by: low() + foot - s, S: s, L: s + S.H + 700 };
  }
  function go(z, foot, body, mode) {
    if (run || (R && R.z !== z)) return;
    const first = !R;
    R = { z, foot, mode, to: target(foot) };
    S.reading = R;
    S.closeBook && S.closeBook();
    z.eye = eyeHalf() / (z.guest ? 1.02 : 1.12);
    S.zs.openZ = z;
    back = back || document.activeElement;
    art.innerHTML = body;
    art.className = mode;
    box.className = 'read ' + mode;
    box.hidden = false;
    sc.scrollTop = 0;
    el.classList.add('reading');
    S.toMiddle(true);
    S.cord && S.cord.show(false);
    S.cl.field.uDent.value.z = 0;
    S.cl.field.uCordPull.value = 0;
    el.style.cursor = '';
    if (z.held != null) z.held = null;
    z.strain = 0;
    z.vel = 0;
    z.from = { a: z.a, bend: z.bend, bx: z.bx, by: z.by, S: z.S, L: z.L };
    z.o0 = z.open;
    art.querySelectorAll('.hz').forEach((b) => hzip(S, b));
    measure();
    z.slider.visible = true;
    z.hide = null;
    run = {
      t: 0,
      d: D.time.open,
      a: z.open,
      b: 1,
      end() {
        shape();
        box.classList.add('on');
        S.noted('read');
        sc.focus({ preventScroll: true });
      }
    };
    if (!first) box.classList.remove('on');
    S.dirt(7);
  }
  function shut() {
    if (!R || run) return;
    const z = R.z;
    box.classList.remove('on');
    clearLegs();
    if (tape) {
      tape.remove();
      tape = null;
    }
    z.slider.visible = z.pull.g.visible = true;
    z.hide = null;
    run = {
      t: 0,
      d: D.time.close,
      a: 1,
      b: 0,
      end() {
        box.hidden = true;
        art.innerHTML = '';
        R = null;
        reset(z);
        S.print();
        S.settle();
        const b = back;
        back = null;
        b && b.focus && document.contains(b) && b.focus({ preventScroll: true });
        S.dirt(7);
      }
    };
    S.dirt(7);
  }
  S.tick.push((dt) => {
    if (!run) return legTick(dt);
    run.t = S.still ? run.d : run.t + dt;
    const q = clamp(run.t / run.d, 0, 1),
      e = ease(q),
      z = R.z,
      o = (z.open = mix(run.a, run.b, e)),
      A = z.home,
      B = R.to;
    const src = run.b ? z.from : A,
      k = run.b ? (run.a === 1 ? e : o) : o;
    for (const n of ['a', 'bend', 'bx', 'by', 'S', 'L']) z[n] = mix(src[n], B[n], k);
    aside(z, o);
    if (run.each) run.each(e);
    else if (Math.floor(run.t * 60) % 2) S.click && S.click(1200 * (run.b ? -1 : 1), !run.b);
    S.dirt(7);
    if (q >= 1) {
      const f = run.end;
      run = null;
      f();
    }
    return true;
  });
  // the opening pushes the other seams out of the window and takes the print off the cloth, so that nothing stands behind the text
  function aside(z, o) {
    S.zs.forEach((n) => {
      if (n !== z && !n.leg) n.bx = n.home.bx + (n.home.bx < z.home.bx ? -1 : 1) * S.W * o;
    });
    S.cl.main.uInkOn.value = Math.max(0, 1 - 2.5 * o);
    S.cl.hem.uHem.value.w = Math.max(0, 1 - 1.6 * o);
    if (S.stuff) S.stuff.mesh.visible = o < 0.3;
    if (S.rolls) S.rolls.show(o < 0.05);
  }
  // everything back to where the record says it stands
  function reset(z) {
    aside(z, 0);
    S.zs.openZ = null;
    hush(z);
    Object.assign(z, z.home);
    if (z.guest) {
      S.zs.splice(S.zs.indexOf(z), 1);
      S.scene.remove(z.slider);
      z.pull.dispose();
      z.tag.remove();
    }
    z.rail = z.hide = null;
    z.phase = 0;
    z.open = 0;
    z.slider.visible = z.pull.g.visible = true;
    S.reading = null;
    el.classList.remove('reading');
    S.toMiddle(false);
    S.cord && S.cord.show(true);
  }
  // the opening as a clip for the text, so that no line runs over the teeth
  function shape() {
    const z = R.z,
      pts = [[], []];
    for (let y = -10; y <= S.tall - R.foot + 4; y += 10) {
      const v = S.H / 2 - y - z.by,
        g = Math.max(0, gapAt(z, v) - 24);
      pts[0].push((S.W / 2 - g).toFixed(1) + 'px ' + y + 'px');
      pts[1].unshift((S.W / 2 + g).toFixed(1) + 'px ' + y + 'px');
    }
    const c = 'polygon(' + pts[0].concat(pts[1]).join(',') + ')';
    sc.style.clipPath = c;
    // the text fades out before the narrow end of the opening, the notes beside it earlier, so that no line is cut by the teeth
    const fade = (a, b) =>
        'linear-gradient(#000 calc(100% - ' + (R.foot + b) + 'px), transparent calc(100% - ' + (R.foot + a) + 'px))',
      put = (k, v) => ['webkitMask' + k, 'mask' + k].forEach((n) => (sc.style[n] = v));
    put('Image', fade(60, 122) + ',' + fade(130, 170));
    put('Size', Math.min(660, S.see) + 'px 100%, 100% 100%');
    put('Position', '50% 0, 0 0');
    put('Repeat', 'no-repeat');
    sc.style.paddingBottom = R.foot + 170 + 'px';
  }
  // a passage without proof has no teeth beside it
  let spans = [];
  function measure() {
    spans = [...art.querySelectorAll('section')].map((s) => [s.offsetTop, s.offsetTop + s.offsetHeight, !!s.dataset.r]);
    if (!R) return;
    R.z.rail = (v, sg) => {
      if (sg < 0) return true;
      const y = S.H / 2 - (R.z.by + v) + sc.scrollTop;
      if (y < 0) return true;
      const s = spans.find((s) => y >= s[0] - 6 && y < s[1] - 6);
      return s ? s[2] : true;
    };
    S.dirt(2);
  }
  S.measure = measure;
  S.on(sc, 'scroll', () => {
    if (!R) return;
    const z = R.z,
      was = Math.floor(z.phase / 18);
    z.phase = sc.scrollTop;
    const now = Math.floor(z.phase / 18);
    if (was !== now) S.click(700, now < was);
    S.dirt(2);
    if (sc.scrollTop > 4) R.moved = true;
    look();
  });
  S.on(box, 'click', (e) => {
    const t = e.target,
      s = t.closest('.snap');
    if (t.closest('.shut')) return shut();
    if (s) {
      const o = s.getAttribute('aria-expanded') === 'true';
      s.setAttribute('aria-expanded', String(!o));
      const g =
        s.nextElementSibling && s.nextElementSibling === s.nextSibling && s.nextElementSibling.classList.contains('ko')
          ? s.nextElementSibling
          : s;
      if (o) {
        const f = g.nextSibling;
        f && f.classList && f.classList.contains('flap') && f.remove();
      } else {
        const f = document.createElement('span');
        f.className = 'flap';
        f.innerHTML = '<b>' + s.textContent + '</b> ' + esc(s.dataset.say).replace(/\[\[|\]\]/g, '');
        g.after(f);
      }
      S.click(300);
      return measure();
    }
    const m = t.closest('[data-host]');
    if (m && R.mode === 'machine') {
      turnTo(() => {
        art.innerHTML = hostWords(S, m.dataset.host);
        hostSays(R.z, m.dataset.host);
      });
      return;
    }
    const one = t.closest('[data-ask]');
    if (one && R.group)
      return turnTo(() =>
        put(
          R.group.list.find((q) => q.id === one.dataset.ask),
          true
        )
      );
    if (t.closest('[data-all]') && R.group) return turnTo(all);
    const n = t.closest('[data-go]');
    if (n) {
      const z = R.z,
        i = +n.dataset.go;
      turnTo(() => {
        art.innerHTML = stepWords(S, z.w, i);
        R.i = i;
        talk(z, i, '아래로 당기면 이어집니다');
      });
    }
  });
  const turnTo = (f) => {
    box.classList.remove('on');
    setTimeout(
      () => {
        if (!R) return;
        f();
        art.querySelectorAll('.hz').forEach((b) => hzip(S, b));
        sc.scrollTop = 0;
        measure();
        box.classList.add('on');
      },
      S.still ? 0 : 160
    );
  };
  S.on(el, 'pointerdown', (e) => {
    if (!R || run || e.button) return;
    if (e.target.closest('.shut,.leg,.tape,.snap,.hzb,nav')) return;
    const r = el.getBoundingClientRect(),
      x = (e.clientX - r.left) / S.k - S.W / 2,
      y = S.H / 2 - (e.clientY - r.top) / S.k,
      g = gapAt(R.z, y - R.z.by);
    if (e.target.closest('.tag')) {
      pull = { y: e.clientY, s: sc.scrollTop };
      return;
    }
    if (Math.abs(x) > g + 40 && !(R.out && y < R.z.by + R.z.S)) shut();
  });
  let pull = null;
  S.on(window, 'pointermove', (e) => {
    if (pull) sc.scrollTop = pull.s + (e.clientY - pull.y) * 2.2;
  });
  S.on(window, 'pointerup', () => {
    if (pull && sc.scrollTop === pull.s) sc.scrollTop += 160;
    pull = null; // it was only pressed
  });
  S.on(
    el,
    'wheel',
    (e) => {
      if (R && !e.target.closest('.scroll')) sc.scrollTop += e.deltaY;
    },
    { passive: true }
  );
  S.on(window, 'keydown', (e) => {
    if (!R || !el.isConnected) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      shut();
    } else if (R.mode === 'step' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const b = art.querySelectorAll('nav [data-go]'),
        n = [...b].find((x) => +x.dataset.go === R.i + (e.key === 'ArrowRight' ? 1 : -1));
      n && n.click();
    }
  });
  S.read = (z, i) => {
    if (S.reading) return;
    z.reprint = false;
    go(z, D.eye.foot, stepWords(S, z.w, i), 'step');
    if (R) R.i = i;
    talk(z, i, '아래로 당기면 이어집니다');
  };
  // the words of a wait and what the label beside them says; back: it is one of several, and the way back to them stands above it
  function put(q, back) {
    const a = answersOf(S, q),
      z = R.z;
    unleg();
    art.innerHTML = askWords(S, q, a, back && R.group ? R.group.list.length : 0);
    Object.assign(R, { q, ans: a, moved: false });
    z.pull.say(a.length ? '답' : KIND_KO[q.kind], a.length ? '끝까지 읽으면' : '글은 여기 없음');
    say(
      z,
      a.length
        ? S.slim
          ? '끝까지 읽으시면 고르실 답이 나옵니다'
          : '아래로 당기면 이어집니다. 끝까지 읽으시면 고르실 답이 나옵니다'
        : '아래로 당기면 이어집니다'
    );
  }
  // questions of one kind: first all of them by their subject, then the one that he presses
  function all() {
    const l = R.group.list;
    unleg();
    art.innerHTML = groupWords(S, R.group.id, l);
    Object.assign(R, { q: null, ans: [], moved: false });
    R.z.pull.say('물음', kinds(l.length));
    say(R.z, '하나를 누르면 그 물음이 펼쳐집니다');
  }
  S.askGroup = (id, list, place) => {
    if (S.reading) return;
    go(guest('', ...place), D.eye.foot, '', 'ask');
    if (!R) return;
    R.group = { id, list };
    all();
    measure();
  };
  // a wait opens like every text; the answers come out only when everything before them, up to what silence means, was in the window to its last line.
  // It opens out of its zip; without one, out of the place where it stands in the sentence on top (place: x, y of the scene)
  S.ask = (q, z, place) => {
    if (S.reading) return;
    const own = z || S.zs.find((n) => n.w === q.work && !n.leg) || null,
      from = own || guest(q.title, ...(place || [-S.W / 4, S.H / 2 - 150]));
    go(from, D.eye.foot, '', 'ask');
    if (!R) return;
    put(q);
    measure();
    const end = run.end;
    run.end = () => {
      end();
      look();
    };
  };
  S.askLead = (l, place) => {
    if (S.reading) return;
    const z = guest(l.name, ...place);
    go(z, D.eye.foot, blockedWords(S, l), 'ask');
    R.ans = [];
    z.pull.say('Lead', '터미널을 보세요');
    say(z, '아래로 당기면 이어집니다');
  };
  // a new record no longer holds the question that lies open. The text stays under his eyes and says so; the cloth follows when he closes it
  S.answered = () => {
    if (!R || !R.q || R.gone === R.q.id) return;
    R.gone = R.q.id;
    const n = document.createElement('p'),
      old = sc.scrollHeight;
    n.className = 'gone';
    n.setAttribute('role', 'status');
    n.textContent =
      '새 기록에는 이 물음이 없습니다. 답이 적혔거나 물음이 거두어진 것입니다. 지퍼를 닫으시면 천에서도 사라집니다.';
    if (tape) {
      const b = tape.querySelector('button');
      tape.querySelector('.nt').replaceChildren(n);
      b.textContent = '지퍼 닫기';
      b.onclick = shut;
      return;
    }
    art.prepend(n);
    measure();
    if (sc.scrollTop > 4) sc.scrollTop += sc.scrollHeight - old; // the line that he reads stays where it is
    say(R.z, '이 물음은 새 기록에 없습니다');
  };
  function say(z, t) {
    z.said = 'own';
    z.tag.querySelector('.b').innerHTML = esc(t);
    z.tag.style.setProperty('--half', z.pull.half + 'px');
    z.tag.classList.toggle('talk', !!t);
  }
  function look() {
    if (!R || run || R.mode !== 'ask' || R.out || !R.ans.length || !R.moved) return;
    const n = art.querySelector('section.know');
    const last = n ? n.offsetTop + n.offsetHeight : 0;
    if (last - 40 - sc.scrollTop > S.tall - R.foot - 100) return;
    R.out = true;
    const z = R.z,
      f1 = Math.round(S.tall * D.eye.ask),
      s0 = sc.scrollTop,
      s1 = Math.max(0, last - 26 - (S.tall - f1 - 126)); // the last line that he read stays just above the answers
    z.from = { a: z.a, bend: z.bend, bx: z.bx, by: z.by, S: z.S, L: z.L };
    R.foot = f1;
    R.to = target(f1);
    z.slider.visible = z.pull.g.visible = false;
    z.tag.classList.remove('talk');
    z.hide = (v) => v < z.S + 2;
    shape();
    run = {
      t: 0,
      d: D.time.legs,
      a: 1,
      b: 1,
      each(e) {
        shape();
        sc.scrollTop = mix(s0, s1, e);
      },
      end() {
        shape();
        sc.scrollTop = s1;
        makeLegs(z, R.q, R.ans);
        S.noted('answers');
      }
    };
    S.dirt(7);
  }
  // the answers are taken away again, the opening is as long as before them
  function unleg() {
    if (!R.out) return;
    clearLegs();
    if (tape) tape.remove();
    tape = null;
    R.out = false;
    R.foot = D.eye.foot;
    R.to = target(R.foot);
    Object.assign(R.z, R.to);
    R.z.hide = null;
    R.z.slider.visible = R.z.pull.g.visible = true;
    shape();
    S.dirt(7);
  }
  // a small zip that is there only while it is open: for a machine, or for a wait that belongs to no zip on the cloth
  function guest(title, x, y) {
    const z = {
      guest: true,
      leg: true,
      i: S.zs.length,
      a: 0,
      bx: x,
      by: y,
      L: 96,
      bend: 0,
      S: 88,
      S0: 88,
      st: 8,
      G: 30,
      u: S.zs.plan.u,
      open: 0,
      strain: 0,
      swing: 0,
      sv: 0,
      vel: 0,
      lap: 0,
      phase: 0,
      w: { cur: 0, title, leads: [], waits: [], st: Array.from({ length: 12 }, () => ({ grade: 'recorded' })) }
    };
    z.home = { bx: x, by: y, a: 0, L: 96, bend: 0, S: 88 };
    z.slider = S.metal.slider();
    S.scene.add(z.slider);
    z.tag = document.createElement('button');
    z.tag.type = 'button';
    z.tag.className = 'tag';
    z.tag.innerHTML = '<span class="vo"><span class="b"></span></span>';
    z.tag.tabIndex = -1;
    S.layer.appendChild(z.tag);
    z.pull = makePull(S, z);
    S.zs.push(z);
    return z;
  }
  // a machine opens where its piece of the hem is
  S.host = (id) => {
    if (S.reading) return;
    const h = S.hosts.find((x) => x.id === id),
      z = guest(h ? h.ko : 'Ontology', h ? (h.x0 + h.x1) / 2 : 0, h ? -S.H / 2 + 14 : S.zs.plan.hem);
    go(z, D.eye.foot, hostWords(S, id), 'machine');
    hostSays(z, id);
  };
  const hostSays = (z, id) => {
    const t = ((S.M.texts.hosts || {})[id] || {}).title || '',
      h = S.hosts.find((x) => x.id === id);
    z.pull.say(
      h ? h.ko : 'Ontology',
      { server: '기록이 있는 곳', pc: '작업장', cloud: '빌리는 곳', github: '원본', ontology: '말의 틀' }[id] || t
    );
    say(z, '아래로 당기면 이어집니다');
  };
  function makeLegs(z, q, ans) {
    clearLegs();
    lift.textContent = '지퍼를 ' + ans[0].hint;
    box.appendChild(lift);
    const n = ans.length,
      foot = low() + R.foot,
      by = low() + D.eye.base,
      sp = Math.min(300, S.W * 0.21, S.see * 0.25);
    ans.forEach((a, i) => {
      const f = n === 1 ? 0 : (i / (n - 1)) * 2 - 1,
        x0 = f * sp,
        x1 = f * sp * 0.46,
        y1 = foot + 64,
        L = Math.hypot(x1 - x0, y1 - by),
        l = {
          leg: true,
          i: S.zs.length,
          a: Math.atan2(x1 - x0, y1 - by),
          bx: x0,
          by,
          L,
          bend: -f * 12,
          S: 16,
          S0: 16,
          st: L / 12,
          G: Math.min(64, sp * 0.5),
          open: 0,
          strain: 0,
          swing: 0,
          sv: 0,
          lap: 0,
          vel: 0,
          phase: 0,
          w: { st: Array.from({ length: 12 }, () => ({ grade: 'recorded' })) },
          ans: a,
          hide(v) {
            return this.by + v * Math.cos(this.a) > foot + 6;
          }
        };
      l.full = Math.min(L - 40, (foot - 18 - by) / Math.cos(l.a));
      l.slider = S.metal.slider();
      S.scene.add(l.slider);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag leg';
      b.innerHTML = '<b>' + esc(a.label) + '</b><span>' + esc(a.then || '') + '</span>';
      b.setAttribute('aria-label', [a.label, a.then, a.hint].filter(Boolean).join('. '));
      l.tag = b;
      S.layer.appendChild(b);
      S.zs.push(l);
      legs.push(l);
      let d = null;
      b.addEventListener('pointerdown', (e) => {
        if (l.done) return;
        d = { y: e.clientY, s: l.S, far: 0 };
        b.setPointerCapture(e.pointerId);
        e.stopPropagation();
      });
      b.addEventListener('pointermove', (e) => {
        if (!d) return;
        const m = d.y - e.clientY;
        d.far = Math.max(d.far, Math.abs(m));
        l.held = clamp(d.s + m, 16, l.full);
        S.dirt(4);
      });
      b.addEventListener('pointerup', () => {
        if (!d) return;
        const far = d.far;
        d = null;
        if (far < 5 || l.S > L * 0.55) {
          l.aim = l.full;
          if (a.link) window.open(a.link, '_blank', 'noopener');
        }
        l.held = null;
        S.dirt(4);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0 && !l.done) {
          l.aim = l.full;
          if (a.link) window.open(a.link, '_blank', 'noopener');
          S.dirt(4);
        }
      });
    });
    S.dirt(7);
  }
  function legTick(dt) {
    let go = false;
    for (const l of legs) {
      const aim = l.held != null ? l.held : l.aim || 16,
        o = l.S;
      l.S = S.still ? aim : mix(l.S, aim, Math.min(1, dt * (l.held != null ? 30 : 9)));
      if (Math.abs(l.S - aim) < 0.4) l.S = aim;
      if (Math.abs(o - l.S) > 0.01) {
        if (Math.floor(o / 6) !== Math.floor(l.S / 6)) S.click(900, l.S > o);
        S.dirt(6);
        go = true;
      }
      if (l.aim && !l.done && l.held == null && l.S >= l.aim - 1) {
        l.done = true;
        l.tag.classList.add('done');
        given(l);
      }
    }
    return go;
  }
  const lift = document.createElement('p');
  lift.className = 'lift';
  function clearLegs() {
    lift.remove();
    legs.forEach((l) => {
      S.scene.remove(l.slider);
      l.tag.remove();
      if (l.tack) S.scene.remove(l.tack);
    });
    if (legs.length) {
      const n = S.zs.length - legs.length;
      S.zs.length = n;
    }
    legs = [];
  }
  function given(l) {
    legs.forEach((o) => {
      if (o !== l) {
        o.aim = null;
        o.done = false;
        o.tag.classList.remove('done');
      }
    });
    l.tack = tack(S, l, 5);
    const a = l.ans;
    if (a.link) {
      ribbon(
        '<div class="tx"><a href="' +
          esc(a.link) +
          '" target="_blank" rel="noopener">' +
          esc(a.link) +
          '</a></div><div class="nt"><b>새 창에서 열립니다.</b> 열리지 않으면 위 주소를 누르세요. ' +
          esc(a.where) +
          ' <span>여기서는 답이 전해지지 않습니다.</span></div>',
        l
      );
      S.dirt(7);
      return;
    }
    copy(a.copy).then((ok) => {
      if (!R) return;
      ribbon(
        '<div class="tx">' +
          esc(a.copy) +
          '</div><div class="nt"><b>' +
          (ok ? '복사했습니다.' : '복사하지 못했습니다. 위 글을 끌어서 복사하세요.') +
          '</b> ' +
          esc(a.where) +
          ' <span>아직 답이 전해진 것은 아닙니다.</span></div>',
        l
      );
      if (ok) {
        const m = S.mem.get('given') || {};
        m[R.q.id] = { label: a.label, at: Date.now() };
        S.mem.set('given', m);
        S.marks();
        S.noted('copy');
      }
    });
    S.dirt(7);
  }
  // the woven band that comes out of a drawn answer
  function ribbon(html, l) {
    if (tape) tape.remove();
    tape = document.createElement('div');
    tape.className = 'tape';
    tape.setAttribute('role', 'status');
    tape.innerHTML = html + '<button type="button">다시 고르기</button>';
    box.appendChild(tape);
    tape.querySelector('button').onclick = () => {
      tape.remove();
      tape = null;
      l.done = false;
      l.tag.classList.remove('done');
      l.aim = null;
      if (l.tack) {
        S.scene.remove(l.tack);
        l.tack = null;
      }
      const m = S.mem.get('given') || {};
      delete m[R.q.id];
      S.mem.set('given', m);
      S.marks();
      S.dirt(7);
    };
  }
  S.shut = shut;
  S.dropRead = () => {
    if (!R) return;
    clearLegs();
    if (tape) {
      tape.remove();
      tape = null;
    }
    const z = R.z;
    run = null;
    R = null;
    back = null;
    box.hidden = true;
    box.classList.remove('on');
    reset(z);
  };
  S.legsNow = () => legs;
}
async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch (e) {
    const a = document.createElement('textarea');
    a.value = t;
    a.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(a);
    a.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (x) {}
    a.remove();
    return ok;
  }
}
// long white stitches: closed for now, not yet for good
function tack(S, z, n) {
  const THREE = S.THREE,
    g = new THREE.Group(),
    m = S.tackMat || (S.tackMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 })),
    geo = S.tackGeo || (S.tackGeo = new THREE.CylinderGeometry(1.7, 1.7, 1, 8));
  S.scene.add(g);
  g.redraw = () => {
    while (g.children.length) g.remove(g.children[0]);
    for (let i = 0; i < n; i++) {
      const top = z.leg ? z.full - 24 : Math.max(z.L - 40, mix(z.S, z.L, 0.6)),
        lo = z.leg ? 40 : Math.min(z.S + 150, mix(z.S, z.L, 0.3)),
        v = mix(lo, top, n > 1 ? i / (n - 1) : 0.5),
        w = gapAt(z, v) + (z.lapAt ? z.lapAt(v) * 0.6 : 0) + 15,
        a = spot(S.zs, z, v - 9, -w),
        b = spot(S.zs, z, v + 9, w),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        c = new THREE.Mesh(geo, m);
      c.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 24);
      c.scale.y = l;
      c.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
      c.castShadow = true;
      g.add(c);
    }
  };
  g.redraw();
  return g;
}
