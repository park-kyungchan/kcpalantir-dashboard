// BUILD: from the model to the things on the cloth: zips, dolls, buttons, print. Runs anew when the record, the window or his choices change.
// a doll shows what the terminal of its Lead says and nothing else: neither the age of an act nor a question that lies in the store (DESIGN 6)
const POSE = { working: 'still', idle: 'sit', blocked: 'card', done: 'done' };
const poseOf = (M, l) => (M.blind.panes ? 'unknown' : POSE[l.state] || 'unknown');
function addDolls(S, z) {
  const M = S.M,
    P = S.zs.plan,
    cast = (o) => S.caster.make(S.THREE, Object.assign({ set: S.caster.sets[0].id, scope: 'f-zip' }, o)),
    put = (d, h, pose, o) => {
      d.group.scale.setScalar(h / (d.height || 1));
      d.group.traverse((x) => x.isMesh && (x.castShadow = true));
      d.pose(pose, { now: true });
      S.scene.add(d.group);
      S.dolls.push(Object.assign({ d, z, h, pose, awake: 0 }, o));
    };
  z.w.leads
    .filter((l) => M.home.get(l) === z.w)
    .forEach((l, j) => {
      const room = z.bx > S.W * 0.2 ? 1e4 : Math.max(60, P.floor - z.by - z.S0 - 15 * P.u);
      const pose = poseOf(M, l),
        h = (j ? D.doll.second : D.doll.lead) * (pose === 'unknown' ? D.doll.sack : 1);
      if (!j) z.dollTop = z.S0 + 15 * P.u + Math.min(h * P.u, room);
      put(cast({ role: 'lead', name: l.name }), Math.min(h * P.u, room), pose, { j, lead: l });
    });
  if (M.blind.store_log) return;
  const run = z.w.ev.filter((e) => e.what === 'run' && !e.end_at).slice(-Math.min(4, z.w.st[6].running));
  if (z.w.st[6].running)
    run.forEach((e, j) =>
      put(cast({ role: 'worker', model: e.model || 'other' }), D.doll.worker * P.u, 'still', { worker: j, run: e })
    );
}
function clearScene(S) {
  S.zs.forEach((z) => {
    z.tack && S.scene.remove(z.tack);
    S.scene.remove(z.slider);
    z.lapel && z.lapel.dispose();
    z.pull && z.pull.dispose();
    z.tag && z.tag.remove();
    z.flag && z.flag.remove();
  });
  S.dolls.forEach((o) => {
    S.scene.remove(o.d.group);
    o.d.dispose();
  });
  S.dolls = [];
  for (const k of ['stuff', 'rolls', 'cord'])
    if (S[k]) {
      S[k].dispose();
      S[k] = null;
    }
}
function hostButtons(S) {
  const { W, H, layer } = S,
    P = S.zs.plan;
  layer.querySelectorAll('.host').forEach((b) => b.remove());
  const put = (id, x0, x1, y0, y1, say) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'host';
    b.style.cssText =
      'left:' + (W / 2 + x0) + 'px;top:' + (H / 2 - y1) + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px';
    b.setAttribute('aria-label', say + '. 누르면 자세히');
    b.onclick = () => S.host(id);
    layer.appendChild(b);
  };
  put('ontology', -W / 2, W / 2, P.hem, P.band, 'Ontology. ' + S.hosts.band.r);
  S.hosts.forEach((h, i) => {
    const right = i === S.hosts.length - 1 ? W / 2 - D.plan.corner * P.u : h.x1 - 10;
    put(
      h.id,
      h.x0 + 10,
      right,
      -H / 2 + 4,
      P.hem - 4,
      [h.ko].concat(h.lines.concat(h.side).map((l) => l.t)).join('. ')
    );
  });
}
// buttons over what stands in the sentence on top
function headButtons(S, rects) {
  const { W, H } = S;
  S.asked.forEach((b) => b.remove());
  S.asked = rects.map((r) => {
    const b = document.createElement('button'),
      place = [r.x + Math.min(r.w, 160) / 2, r.y - 60];
    b.type = 'button';
    b.className = 'asked';
    b.style.cssText =
      'left:' + (W / 2 + r.x) + 'px;top:' + (H / 2 - r.y) + 'px;width:' + r.w + 'px;height:' + r.h + 'px';
    if (r.more) {
      b.setAttribute('aria-label', r.t);
      b.onclick = () => S.list(true);
    } else if (r.host) {
      b.setAttribute('aria-label', r.t);
      b.onclick = () => S.host(r.host);
    } else if (r.group) {
      b.dataset.group = r.group;
      b.setAttribute('aria-label', r.t + ': ' + r.list.map((q) => q.short).join(', '));
      b.onclick = () => S.askGroup(r.group, r.list, place);
    } else if (r.lead) {
      b.setAttribute('aria-label', r.lead.name + ' 터미널에서 무언가 묻고 있을 수 있습니다');
      b.onclick = () => S.askLead(r.lead, place);
    } else {
      b.dataset.wait = r.q.id;
      b.setAttribute('aria-label', KIND_KO[r.q.kind] + ': ' + r.q.title + '. ' + till(r.q, CLOCK()));
      b.title = r.q.title;
      b.onclick = () => S.ask(r.q, null, place);
    }
    return b;
  });
  S.layer.prepend(...S.asked);
}
// what the head says, as one string: when it changes with the clock, the cloth is printed anew
const toldBy = (S, h) =>
  [h.big, h.time2, S.dress.cloth]
    .concat(h.facts.map((f) => f.t))
    .concat(h.tabs.map((t) => t.t))
    .join('|');
function printCloth(S) {
  if (S.reading) return;
  const h = S.printedHead();
  const rects = drawPrint(S.paper, S.W, S.H, S.zs, S.M, h, S.hosts, S.dress);
  S.boxes = rects.boxes;
  headButtons(S, rects);
  S.told = toldBy(S, h);
  S.placeKey(rects.key);
  S.printed.needsUpdate = true;
  S.dirt(1);
}
// what he copied is marked with long white stitches until the record knows it
function markGiven(S) {
  const g = S.mem.get('given') || {};
  S.zs.forEach((z) => {
    if (z.leg) return;
    const a = z.w.stop && g[z.w.stop.id];
    z.how = a ? '답을 복사하심' : null;
    if (a && !z.tack) z.tack = tack(S, z, 5);
    if (!a && z.tack) {
      S.scene.remove(z.tack);
      z.tack = null;
    }
    if (!z.said) z.pull.rest();
    if (z.flag) flagWords(z, g);
  });
  printCloth(S);
  S.dirt(4);
}
const cssNames = ['cloth', 'lining', 'ink', 'print', 'signal', 'signalink'];
// light: while he is still choosing, only what is drawn by the shader and the page style
function wear(S, light) {
  const p = dress(sampleOf(S.wish)),
    k = S.M.refused ? 0 : bleach(S.M, CLOCK());
  S.dress = k ? bleached(p, k) : p;
  S.cl.colours(S.dress);
  S.metal.mat.color.copy(S.cl.lin(S.dress.metal));
  cssNames.forEach((n) => S.el.style.setProperty('--' + n, S.dress[n]));
  const signal = S.cl.lin(S.dress.signal);
  S.cord && S.cord.colour(signal);
  S.zs.forEach((z) => z.lapel && z.lapel.colour(signal));
  S.dressBook();
  if (!light) {
    S.zs.forEach((z) => z.pull && z.pull.draw());
    S.rolls && S.rolls.dress();
  }
  S.dirt(1);
}
function writeSizes(S) {
  S.el.style.setProperty('--t', D.sizes[S.wish.size].cloth);
  const k = D.sizes[S.wish.size].read,
    keep = { h1: 1, readline: 1, aside: Math.sqrt(k), h1ko: Math.sqrt(k), ask: Math.sqrt(k), leg: 1 };
  for (const n in D.text) {
    const v = D.text[n];
    S.el.style.setProperty('--t-' + n, /px$/.test(v) ? (parseFloat(v) * (keep[n] || k)).toFixed(1) + 'px' : v);
  }
}
function build(S) {
  const M = S.M,
    was = new Map(S.zs.filter((z) => !z.leg).map((z) => [z.w.key, z]));
  S.dropRead();
  clearScene(S);
  writeSizes(S);
  const h = S.printedHead(),
    u = unit(S.W, S.H);
  S.hosts = M.refused ? Object.assign([], { band: { r: '' } }) : hostFacts(M, CLOCK());
  S.zs = layZips(M.open, S.W, S.H, {
    size: S.wish.size,
    head: headHeight(h, S.W, u),
    rolls: M.rolls.length
  });
  S.zs.warp = S.W * 0.62;
  S.zs.openZ = null;
  const P = S.zs.plan;
  S.dress = dress(sampleOf(S.wish));
  layHosts(S.hosts, S.W, P);
  setHem(S.cl, S.hosts, S.W, P, M.refused ? 0 : 1);
  S.stuff = makeStuff(
    S,
    S.hosts.filter((x) => x.tear).map((x) => x.tear)
  );
  if (S.bookOpen) S.stuff.mesh.visible = false;
  S.el.classList.toggle('refused', !!M.refused);
  if (!M.refused) hostButtons(S);
  S.zs.forEach((z) => {
    z.slider = S.metal.slider();
    S.scene.add(z.slider);
    if (z.lap) z.lapel = makeLapel(S.THREE, S.scene, z, S.cl.lin(S.dress.signal));
    addDolls(S, z);
    tag(S, z);
  });
  S.makeNames();
  if (M.rolls.length) S.rolls = makeRolls(S);
  if (!M.refused) S.makeBook();
  S.showBook(!M.refused);
  const wz = S.zs.find((z) => z.w.first);
  if (wz) S.cord = makeCord(S, wz);
  S.dropped = false;
  // where the zips stood before: from there they go to their new place and step
  if (was.size && !S.still)
    S.zs.forEach((z) => {
      const o = was.get(z.w.key);
      z.bx = o ? o.bx : S.W / 2 + 70 * u;
      if (o) z.S = clamp(o.S, 12, z.L - 6);
    });
  wear(S);
  markGiven(S);
  S.dirt(7);
  S.refill();
}
