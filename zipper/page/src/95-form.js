// FORM: mounts the page, takes in records, keeps the clock, and draws only when something has changed.
let F = null;
const noCord = { step: () => false };
function makeState(host, ctx) {
  const el = document.createElement('div'),
    off = [],
    mem = store();
  host.appendChild(el);
  host.classList.add('f-zip-host');
  el.classList.add('f-zip');
  const old = mem.get('pair'),
    wish = cleanWish(mem.get('wish') || (old ? { sample: old } : null));
  return {
    THREE: ctx.THREE,
    el,
    mem,
    off,
    wish,
    caster: ctx.CAST || STANDIN,
    still: matchMedia('(prefers-reduced-motion: reduce)').matches,
    on(t, e, f, o) {
      t.addEventListener(e, f, o);
      off.push(() => t.removeEventListener(e, f, o));
    },
    M: emptyModel({ why: 'none' }),
    zs: Object.assign([], { plan: null }),
    dolls: [],
    asked: [],
    hosts: [],
    tick: [],
    dress: dress(sampleOf(wish)),
    W: 0,
    H: 0,
    k: 1,
    raf: 0,
    last: 0,
    dirty: 7,
    frames: 0,
    record: null,
    snapshot: !!ctx.snapshot, // the page carries one record, is judged at its time and never renews itself
    late: null,
    writing: false, // the server is writing a new record for this page
    rests: null, // until when the server writes none
    trouble: ''
  };
}
// n: 1 draw, 2 the shape of the cloth changed, 4 something stands elsewhere
function makeLoop(S) {
  S.dirt = (n) => {
    S.dirty |= n || 1;
    if (!S.raf && F && S.W) S.raf = requestAnimationFrame(frame);
  };
  function frame(t) {
    if (!F) return;
    S.raf = -1; // busy: a change signalled during this frame belongs to it and starts no second loop
    const gone = S.last ? (t - S.last) / 1000 : 0.016,
      dt = Math.min(0.05, gone), // what hangs on a spring takes small steps
      was = S.dirty;
    if (S.last) S.frameTook(gone * 1000);
    S.gone = Math.min(1, gone); // what lasts a number of seconds lasts it on a slow machine, too
    S.last = t;
    S.dirty = 0;
    let go = false;
    for (const f of S.tick) if (f(dt)) go = true;
    if (lean(S, dt)) go = true;
    if (stepDolls(S, dt)) go = true;
    const n = was | S.dirty;
    if (n & 2) {
      pushProfiles(S.cl, S.zs);
      setTeeth(S.metal, S.zs);
      S.cl.update();
    }
    if (n & 6) placeAll(S);
    S.dirty = 0;
    placeCamera(S);
    S.renderer.render(S.scene, S.cam);
    S.frames++;
    S.raf = go ? requestAnimationFrame(frame) : 0;
    if (!go) S.last = 0;
  }
}
// dolls rest. One moves for a while when his hand passes it, or when a new record brings an act of that Lead
function stepDolls(S, dt) {
  let go = false;
  S.dolls.forEach((o) => {
    if (o.awake <= 0) return;
    o.d.step(dt);
    o.awake -= S.gone;
    if (o.awake <= 0 && o.acting) {
      o.acting = false;
      o.d.pose(o.pose);
      o.awake = 1.2;
    }
    if (o.awake > 0) go = true;
  });
  return go;
}
function makeWaking(S) {
  S.wake = (o, seconds) => {
    if (S.still) return;
    o.awake = Math.max(o.awake, seconds);
    S.dirt(1);
  };
  S.act = (o) => {
    if (S.still) return;
    o.acting = true;
    o.d.pose('act');
    S.wake(o, D.time.act);
  };
}
// ---- records
function makeFeed(S, ctx) {
  const texts = ctx.texts || {};
  const baked = ctx.waitTexts || {}; // written by hand with this release; what a Lead wrote since then goes before it
  let words = baked;
  const model = (r) => Object.assign(buildModel(r, texts, words.waits || {}, S.wish), { wordsAt: ms(words.read_at) });
  const busy = () => S.reading || S.bookOpen || S.zs.some((z) => z.held != null || z.dragged);
  function show(x) {
    const was = new Map(S.M.works.map((w) => [w.key, w.act ? w.act.at : 0])),
      first = !S.record;
    S.record = x.ok ? x.r : null;
    fixedClock = S.snapshot && x.ok ? ms(x.r.made_at) : null;
    S.M = x.ok ? model(x.r) : emptyModel(x);
    if (!S.W) return;
    build(S);
    if (!first)
      S.dolls.forEach((o) => o.lead && !o.j && o.z.w.act && o.z.w.act.at > (was.get(o.z.w.key) || 0) && S.act(o));
  }
  S.feed = (raw, w) => {
    const x = readRecord(raw),
      now = w && isObject(w.waits) ? Object.assign({}, baked.waits, w.waits) : null,
      told = !!now && JSON.stringify(now) !== JSON.stringify(words.waits);
    if (told) words = { read_at: baked.read_at, waits: now };
    // a record that cannot be read never takes away the last one that could: the scene stays, grows old, and says why
    if (!x.ok && S.record) {
      S.trouble = x.why === 'form' ? '새 기록의 형식을 이 화면이 모름' : '새 기록이 온전하지 않음';
      S.unread = x.why === 'form' ? 'form' : 'broken';
      return false;
    }
    if (x.ok) S.unread = '';
    if (x.ok && S.record && ms(x.r.made_at) <= S.M.end && !told) return false;
    if (S.reading && S.reading.q && x.ok && !x.r.waits.some((q) => q.id === S.reading.q.id)) S.answered();
    if (busy()) S.late = x;
    else show(x);
    return true;
  };
  // after a text or the book is closed: what arrived meanwhile, and what the clock changed
  S.settle = () => {
    if (busy()) return;
    const x = S.late;
    S.late = null;
    if (x) show(x);
    else S.lookAtClock();
  };
  S.remodel = () => {
    if (S.record) S.M = model(S.record);
    build(S);
  };
  S.head = () =>
    S.M.refused
      ? refusedHead(S.M.refused)
      : headOf(S.M, CLOCK(), {
          given: S.mem.get('given'),
          did: S.did(),
          trouble: S.trouble,
          unread: S.unread,
          writing: S.writing,
          rests: S.rests,
          snapshot: S.snapshot
        });
  // the same as it is printed: folded where the window is narrow
  S.printedHead = () => foldHead(S.head(), S.see, unit(S.W, S.H) * D.sizes[S.wish.size].cloth);
  S.lookAtClock = () => {
    if (busy() || !S.W) return;
    const old = S.wasOld,
      said = S.didSay,
      h = S.head();
    S.wasOld = h.old;
    S.didSay = h.says; // one line more on top: the zips below make room for it
    if (old !== undefined && (old !== h.old || said !== h.says)) return build(S);
    if (S.wasOld && bleached(dress(sampleOf(S.wish)), bleach(S.M, CLOCK())).cloth !== S.dress.cloth) wear(S);
    if (toldBy(S, S.head()) !== S.told) S.print();
  };
}
// Asking for the record wakes the server: it writes a new one when the last is older than two minutes. The answer says so in its head:
// x-observatory: fresh | writing | resting | failed, x-observatory-until: when it writes again. While it writes, the page asks every few seconds.
// The words of questions live beside the record (/waits.json), so that a question of today is not mute until the next release
function makeLoader(S, url, waitsUrl) {
  let since = null,
    t = 0,
    asking = false;
  const get = (u) => fetch(u, { cache: 'no-store', credentials: 'same-origin' });
  const next = () => {
    clearTimeout(t);
    t = setTimeout(S.load, (S.writing ? D.fresh.writing : D.fresh.load) * 1000);
  };
  const lost = (what) => {
    since = since || Date.now();
    S.trouble = what + ' · ' + clock(since) + '부터';
    S.lookAtClock();
  };
  S.load = async () => {
    clearTimeout(t);
    if (document.hidden || asking) return;
    asking = true;
    try {
      const a = await get(url + S.seenNote());
      if (!a.ok) throw new Error('answer ' + a.status);
      const says = a.headers.get('x-observatory') || '',
        raw = await a.json(),
        words = waitsUrl
          ? await get(waitsUrl)
              .then((b) => (b.ok ? b.json() : null))
              .catch(() => null)
          : null;
      if (!F || F.S !== S) return;
      S.writing = says === 'writing';
      S.rests = says === 'resting' ? a.headers.get('x-observatory-until') || 'open' : null;
      if (says === 'failed') lost('새 기록을 적지 못함');
      else {
        since = null;
        S.trouble = '';
      }
      if (!S.feed(raw, words)) S.lookAtClock();
    } catch (e) {
      if (!F || F.S !== S) return;
      S.writing = false;
      lost('서버에 닿지 못함');
    } finally {
      asking = false;
      if (F && F.S === S) next();
    }
  };
  S.off.push(() => clearTimeout(t));
  S.on(document, 'visibilitychange', S.load);
  S.load();
}
// ---- the first use proves itself: how large the window is, whether a finger moved the frame and drew a label, whether a text was opened and an answer copied, and how long a frame takes while something moves.
// It travels in the query of the next request to his own server and nowhere else; the book of samples says so
function makeSeen(S) {
  const did = new Set(),
    took = [];
  let sent = '';
  S.noted = (what) => did.add(what);
  S.frameTook = (ms) => ms < 1000 && took.push(ms) > 240 && took.shift();
  S.seenNote = () => {
    const l = took.slice().sort((a, b) => a - b),
      q = new URLSearchParams({
        w: innerWidth,
        h: innerHeight,
        touch: navigator.maxTouchPoints > 0 ? 1 : 0,
        did: [...did].sort().join('.'),
        ms: l.length > 30 ? Math.round(l[l.length >> 1]) : ''
      }).toString();
    if (q === sent) return '';
    sent = q;
    return '?' + q;
  };
  S.on(S.host0, 'scroll', () => S.finger && S.noted('pan'), { passive: true });
  S.on(S.host0, 'pointerdown', (e) => (S.finger = e.pointerType === 'touch'), { capture: true, passive: true });
}
// ---- his choices, and what he has tried once: the line on the cloth that tells of it goes then
function makeWishes(S) {
  const did = Object.assign({}, S.mem.get('did'));
  S.did = () => did;
  S.tried = (what) => {
    if (did[what]) return;
    did[what] = 1;
    S.noted(what);
    S.mem.set('did', did);
    if (!S.reading) S.print();
  };
  S.setWish = (o, rebuild, light) => {
    S.wish = cleanWish(Object.assign({}, S.wish, o));
    S.mem.set('wish', S.wish);
    if (rebuild) S.remodel();
    else {
      wear(S, light);
      if (!light) S.print();
    }
    S.showWish();
  };
}
function loadFonts(S) {
  if (!document.fonts) return;
  const T = D.type,
    list = ['900 44px ', '800 12px ', '700 12px ', '600 12px ', '500 12px ']
      .map((x) => x + T.cloth)
      .concat(['700 17px ' + T.latin, '800 27px ' + T.latin, '400 20px ' + T.read]);
  Promise.all(list.map((f) => document.fonts.load(f, '가Ab').catch(() => 0))).then(() => {
    if (!F || F.S !== S || !S.W) return;
    S.makeBook && !S.M.refused && S.makeBook();
    wear(S);
    S.print();
  });
}
function watchWindow(S, host) {
  S.on(S.el, 'pointermove', (e) => {
    const r = S.el.getBoundingClientRect();
    S.sway.px = ((e.clientX - r.left) / r.width) * 2 - 1;
    S.sway.py = 1 - ((e.clientY - r.top) / r.height) * 2;
    S.pointer = [(S.sway.px * S.W) / 2, (S.sway.py * S.H) / 2];
    S.dirt(1);
  });
  const ro = new ResizeObserver(() => {
    const [w, h] = S.window;
    if (Math.abs(host.clientWidth - w) + Math.abs(host.clientHeight - h) > 1 && fitWindow(S)) build(S);
  });
  ro.observe(host);
  S.off.push(() => ro.disconnect());
}
// ctx: THREE (r128), CAST, texts, waitTexts, and a record or the url from which records are loaded
function mount(host, ctx) {
  const S = makeState(host, ctx);
  F = { S, stop: () => stop(S, host) };
  makeScene(S, host);
  makePan(S);
  makeLoop(S);
  makeWaking(S);
  makeWishes(S);
  makeSeen(S);
  makeFeed(S, ctx);
  S.print = () => printCloth(S);
  S.marks = () => markGiven(S);
  S.colours = (light) => wear(S, light);
  Object.defineProperty(S, 'busy', { get: () => !!S.raf });
  makeHand(S);
  makeRead(S);
  makeArrange(S);
  makeBook(S);
  makeList(S);
  S.tick.push((dt) => (S.reading ? noCord : S.cord || noCord).step(dt));
  if (ctx.record !== undefined) S.feed(ctx.record);
  if (fitWindow(S)) build(S);
  watchWindow(S, host);
  if (ctx.url) makeLoader(S, ctx.url, ctx.waitsUrl);
  const t = setInterval(S.lookAtClock, D.fresh.look * 1000);
  S.off.push(() => clearInterval(t));
  loadFonts(S);
}
function stop(S, host) {
  cancelAnimationFrame(S.raf);
  F = null;
  fixedClock = null;
  S.off.forEach((f) => f());
  clearScene(S);
  [S.cl, S.metal, S.env, S.printed, S.floor.geometry, S.floor.material].forEach((x) => x.dispose());
  if (S.sun.shadow.map) S.sun.shadow.map.dispose();
  S.tackGeo && S.tackGeo.dispose();
  S.tackMat && S.tackMat.dispose();
  S.renderer.dispose();
  S.renderer.forceContextLoss && S.renderer.forceContextLoss();
  S.el.remove();
  host.classList.remove('f-zip-host', 'pan', 'slim');
}
(window.FORMS = window.FORMS || {}).zip = {
  mount(el, ctx) {
    if (F) F.stop();
    mount(el, ctx);
  },
  unmount() {
    if (F) F.stop();
  },
  // a new record for the page that is open; false: it is not newer than the one that is shown
  feed: (record) => (F ? F.S.feed(record) : false),
  // for proofs only
  get debug() {
    return F && F.S;
  }
};
