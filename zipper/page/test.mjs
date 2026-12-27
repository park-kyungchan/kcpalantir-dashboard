// node test.mjs: runs the parts that need no graphics over five records and 200 mixed colours; prints what is wrong. "bad": [] is green.
import fs from 'fs';
import { records, extra } from './records.mjs';
import { pack } from './pack.mjs';
const here = (f) => new URL(f, import.meta.url),
  src = fs
    .readdirSync(here('src'))
    .filter((f) => /^[0-9].*[.]js$/.test(f) && !/^95/.test(f))
    .sort()
    .map((f) => fs.readFileSync(here('src/' + f), 'utf8'))
    .join(String.fromCharCode(10));
const names =
  'explainedPart foldHead readRecord buildModel emptyModel cleanWish WISH codeOf wishOf keyCode headOf headHeight about hintOf standOf rowAt refusedHead bigOf layZips layHosts hostFacts hostWords stepWords askWords groupWords blockedWords answersOf drawPrint listAll stepFacts wholeOf workFacts rollLine rollPlaces dress dyed dyeAt sampleOf bleached contrast apart blend linOf hexOf wearable gapAt unit D STEP MAXZ poseOf homeOf ms when'.split(
    ' '
  );
const Z = new Function(src + '; return {' + names.join(',') + '};')();
const { D, STEP } = Z,
  { texts, waitTexts } = pack(),
  bad = [],
  out = {};
const check = (ok, ...what) => ok || bad.push(what);
const BROKEN = ['undefined', 'NaN', '[[', '{{', '[object', 'null', 'Invalid'];
const clean = (s, ...where) =>
  BROKEN.forEach(
    (x) => s.includes(x) && bad.push([...where, x, s.slice(Math.max(0, s.indexOf(x) - 50), s.indexOf(x) + 40)])
  );
// words that claim a present which only the record can know
const AGED = ['30일까지', '까지 쉬고 있습니다', '다음 실행은 1'];

// a state like that of the page, without graphics
function stateOf(record, now, wish, W = 1440, H = 844, more = {}) {
  const x = Z.readRecord(record);
  if (!x.ok) return { refused: x };
  const w = Z.cleanWish(wish),
    M = Object.assign(Z.buildModel(x.r, texts, waitTexts.waits, w), { wordsAt: Z.ms(waitTexts.read_at) }),
    see = more.see || W,
    h = Z.foldHead(Z.headOf(M, now, more), see, Z.unit(W, H) * D.sizes[w.size].cloth),
    zs = Z.layZips(M.open, W, H, {
      size: w.size,
      head: Z.headHeight(h, W, Z.unit(W, H)),
      rolls: M.rolls.length
    });
  const hosts = Z.layHosts(Z.hostFacts(M, now), W, zs.plan);
  return { M, W, H, zs, hosts, wish: w, head: () => h, h };
}
// letters are taken to be as wide as Gothic A1 draws them (about() of 12-say.js), so that what does not fit shows here
const inkOf = (S) => {
  const ink = [],
    own = { font: '10px x' },
    c = new Proxy(
      {
        measureText: (s) => ({ width: Z.about(s, parseFloat(own.font.split('px')[0].split(' ').pop())) }),
        fillText: (s) => ink.push(s)
      },
      { get: (t, k) => (k in t ? t[k] : k in own ? own[k] : () => {}), set: (t, k, v) => ((own[k] = v), true) }
    );
  const rects = Z.drawPrint({ width: 0, height: 0, getContext: () => c }, S.W, S.H, S.zs, S.M, S.h, S.hosts, {
    quiet: 0.8
  });
  return { ink, rects, boxes: rects.boxes };
};

const MIN = 6e4,
  made = Date.parse(records.today.made_at),
  clockOf = { stale: made + 190 * MIN };
for (const [name, record] of Object.entries(records)) {
  const now = clockOf[name] || made + 2 * MIN,
    S = stateOf(record, now),
    realNow = Date.now;
  if (S.refused) {
    bad.push([name, 'refused', S.refused]);
    continue;
  }
  Date.now = () => now;
  const { M, zs } = S,
    { ink, rects, boxes } = inkOf(S);
  if (name !== 'sixteen')
    boxes.forEach((b) => check(b.px >= 13.49, name, 'small print on home', b.s, +b.px.toFixed(1)));
  // counts come from stations and totals
  M.works.forEach((w, i) =>
    w.st.forEach((s, k) => check(s.n === record.works[i].stations[k].n, name, 'count', w.key, k))
  );
  // every text of every step, machine and wait
  let texts0 = 0,
    long = 0;
  M.works.forEach((w) =>
    STEP.forEach((_, i) => {
      const h = Z.stepWords(S, w, i);
      texts0++;
      long = Math.max(long, h.length);
      clean(h, name, w.key, STEP[i]);
      AGED.forEach((a) => check(!h.includes(a), name, w.key, STEP[i], 'grows old', a));
    })
  );
  S.hosts
    .map((h) => h.id)
    .concat('ontology')
    .forEach((id) => clean(Z.hostWords(S, id), name, 'host', id));
  M.waits.forEach((q) => {
    const a = Z.answersOf(S, q),
      h = Z.askWords(S, q, a);
    clean(h, name, 'wait', q.id);
    check(h.includes('class="know"'), name, 'nothing to read before the answers', q.id);
    check(!!q.text === a.length > 0, name, 'answers without words, or words without answers', q.id);
    if (!q.text)
      check(h.includes(q.id) && h.includes('이 화면에 없습니다'), name, 'a wait without words does not say so', q.id);
    if (q.text)
      check(
        h.indexOf('이미 있었던 일') < h.indexOf('답이 없으면') &&
          h.lastIndexOf('<section') === h.indexOf('<section class="know"') &&
          a.every((x) => x.then),
        name,
        'order',
        q.id
      );
  });
  M.blocked.forEach((l) => clean(Z.blockedWords(S, l), name, 'blocked', l.name));
  // every wait can be pressed on top, in the order of its urgency; what has no room is said and leads to the list
  const shown = rects.flatMap((r) => (r.q ? [r.q.id] : r.group ? r.list.map((q) => q.id) : [])),
    more = rects.some((r) => r.more);
  check(
    more || M.waits.length === shown.length,
    name,
    'a wait without its place on top',
    M.waits.map((q) => q.id).filter((x) => !shown.includes(x))
  );
  check(
    rects.every((r) => r.x + r.w <= S.W / 2 + 1),
    name,
    'a tab leaves the window'
  );
  const list = Z.listAll(S);
  clean(list, name, 'list');
  M.waits.forEach((q) => check(list.includes(q.title.replace(/&/g, '&amp;')), name, 'wait not in the list', q.id));
  M.works.forEach((w) => check(list.includes(w.title), name, 'work not in the list', w.key));
  check(list.includes(S.h.big), name, 'headline not in the list');
  // the headline
  const big = S.h.big;
  if (name === 'stale')
    check(
      /전의 모습입니다$/.test(big) && !/멈춘 일은|기다리며/.test(big),
      name,
      'an old record speaks in the present',
      big
    );
  else if (M.stops.length) check(big.includes('답이 없어') && big.includes('멈춰 있습니다'), name, big);
  else if (M.holding.length)
    check(
      /^주인님의 답을 기다리는 것이 .+ 있습니다$/.test(big) && !list.includes('답이 없어서 멈춘 일은 없습니다</h2>'),
      name,
      big
    );
  else if (M.asks.length) check(big === '주인님의 답이 없어서 멈춘 일은 없습니다', name, big);
  else check(big === '주인님을 기다리는 것이 없습니다', name, big);
  check(
    M.reminders.every((q) => !M.asks.includes(q) && !M.stops.includes(q)),
    name,
    'a reminder is counted as a question'
  );
  // the record knows of no other standstill than that for want of an answer: nothing on the cloth or in the list may say more
  check(
    !/멈춘 일은 없고|멈춘 것 없음 ·|늘 켜져/.test(ink.join('|') + list) || /답을 기다려 멈춘 것 없음/.test(list),
    name,
    'claims quiet'
  );
  // the line below the sentence: overdue and alerts, each can be pressed; what was not read is said
  const at = S.h.old ? M.end : now,
    late = M.asks.concat(M.reminders).filter((q) => q.due != null && q.due < at);
  check(!late.length || rects.some((r) => r.late && r.q === late[0]), name, 'an overdue question is not first');
  check(
    rects.some((r) => r.host),
    name,
    'no word on the alerts'
  );
  if (M.blind.alerts)
    check(
      S.h.facts.some((f) => /재지 못함/.test(f.t)),
      name,
      'unread alerts are quiet'
    );
  // one plain state under each name
  M.open.forEach((w) => {
    const s = Z.standOf(M, w);
    check(s.t && ink.includes(s.t), name, 'no state under a name', w.key, s.t);
    w.leads.forEach((l) => {
      const pose = Z.poseOf(M, l);
      if (!M.blind.panes)
        check(
          { working: 'still', idle: 'sit', blocked: 'card', done: 'done' }[l.state] === pose || pose === 'unknown',
          name,
          'pose',
          l.name
        );
    });
  });
  const kindsOf = [...new Set(M.asks.map((q) => q.group).filter(Boolean))];
  kindsOf.forEach((g) => {
    const l = M.asks.filter((q) => q.group === g),
      h = Z.groupWords(S, g, l);
    clean(h, name, 'group', g);
    l.forEach((q) =>
      check(h.includes('data-ask="' + q.id + '"') && h.includes(q.short), name, 'not in its group', q.id)
    );
  });
  // the word on a label stands in the row of its step
  zs.forEach((z) => check(Z.rowAt(z) === z.w.cur, name, 'a label beside another step', z.w.key, z.w.cur, Z.rowAt(z)));
  // the cloth
  const wanted = M.works.filter((w) => w.pinned).length;
  check(
    M.open.length <= D.open && M.open.length + M.rolls.length === M.works.length,
    name,
    'open and rolled',
    M.open.length,
    M.rolls.length
  );
  check(M.rolls.every((w) => !w.pinned) || wanted > D.open, name, 'a work that waits lies rolled');
  check(new Set(zs.map((z) => [z.by, z.st, z.a].join())).size <= 1, name, 'steps at different heights');
  check(zs.length + 4 <= Z.MAXZ, name, 'no room for three answers and a machine', zs.length);
  check(
    zs.every((z) => z.w.cur === 0 || z.w.act),
    name,
    'a slider without an act'
  );
  M.open.forEach((w) =>
    check(
      ink.some((s) => s.length > 1 && w.title.startsWith(s)),
      name,
      'title not printed',
      w.title
    )
  );
  clean(ink.join(' | '), name, 'print');
  M.rolls.forEach((w) => clean(Z.rollLine(w, M), name, 'roll'));
  if (name === 'stale') {
    check(
      zs.every((z) => z.w.st.every((s) => s.grade !== 'recorded' && s.grade !== 'none')),
      name,
      'an unread log is drawn as measured'
    );
    for (const id of ['server', 'pc'])
      check(
        !S.hosts.find((h) => h.id === id).known && S.hosts.find((h) => h.id === id).lines[0].t === '재지 못함',
        name,
        id,
        'is drawn as measured'
      );
    check(
      !S.hosts.some((h) => h.lines.concat(h.side).some((l) => l.t === '열린 경고 없음')),
      name,
      'unread alerts look like none'
    );
    M.open.forEach((w) =>
      w.leads.forEach((l) => check(Z.poseOf(M, l) === 'unknown', name, 'a Lead that was not read has a state', l.name))
    );
  }
  out[name] = {
    big,
    sub: S.h.sub,
    facts: S.h.facts.map((f) => f.t),
    ribbons: S.h.tabs.map((f) => f.t),
    stands: M.open.map((w) => w.title + ': ' + Object.values(Z.standOf(M, w)).filter(Boolean).join(' / ')),
    open: M.open.map((w) => w.key + ' ' + STEP[w.cur]),
    rolls: M.rolls.map((w) => w.key + ': ' + Z.rollLine(w, M)),
    tabs: shown.length + (more ? ' and the list' : ''),
    crowd: Math.round(zs.crowd),
    foot:
      name === 'today'
        ? zs.map(
            (z) =>
              Math.round(z.room) +
              ': ' +
              boxes
                .filter(
                  (b) => Math.abs(b.x + b.w / 2 - z.home.bx) < 1 && b.y < S.zs.plan.by - 50 && b.y > S.zs.plan.band
                )
                .map((b) => b.s + ' ' + Math.round(b.w) + '@' + b.px.toFixed(1))
                .join(' | ')
          )
        : undefined,
    texts: texts0,
    longest: long,
    hosts:
      name === 'sixteen'
        ? undefined
        : S.hosts.map(
            (h) =>
              h.id +
              ': ' +
              h.lines
                .concat(h.side)
                .map((l) => l.t)
                .join(' / ')
          )
  };
  Date.now = realNow;
}

// his own words move no slider, and a changed file only when nothing else is there
{
  const M = stateOf(records.today, made).M,
    of = (k) => M.works.find((w) => w.key === k);
  check(of('lc-recovery-and-alerts').act === null && of('lc-recovery-and-alerts').cur === 0, 'words moved a slider');
  check(of('studio-music-art').act.grade === 'recorded', 'a file moved a slider though the store holds an act');
  const n = stateOf(extra.next, made + 6 * MIN).M.works.find((w) => w.key === 'lc-github-cicd');
  check(STEP[n.cur] === 'Merge' && n.act.pr === 1175, 'a new act does not move the slider', n.act);
}
// what is refused: another form, a broken record, nothing
{
  const no = (f) => {
    const r = JSON.parse(JSON.stringify(records.today));
    f(r);
    return Z.readRecord(r);
  };
  const cases = [
    no((r) => (r.v = 'observatory-record/v3')),
    no((r) => delete r.v),
    no((r) => r.works[2].stations.pop()),
    no((r) => (r.waits[0].work = 99)),
    no((r) => (r.made_at = 'soon')),
    no((r) => delete r.totals),
    no((r) => (r.events = null)),
    Z.readRecord(null),
    Z.readRecord([])
  ];
  cases.forEach((x, i) => check(x.ok === false, 'accepted', i));
  cases.forEach((x) => {
    const h = Z.refusedHead(x);
    clean(h.big + h.sub, 'refusal');
    check(h.big === '기록을 읽지 못했습니다', 'refusal', h.big);
  });
  out.refused = cases.map((x) => x.why + ' ' + x.detail);
}
// colours: every sample, 200 mixed ones, and the bleached cloth of an old record
{
  let seed = 77;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    any = () =>
      '#' +
      [0, 0, 0]
        .map(() =>
          Math.floor(rnd() * 256)
            .toString(16)
            .padStart(2, '0')
        )
        .join('');
  const all = D.samples.concat(
    Array.from({ length: 200 }, (_, i) => ({ id: 'mix' + i, ko: '', cloth: i % 2 ? any() : Z.dyed(rnd(), rnd()) }))
  );
  const least = {};
  const keep = (what, v, floor, id) => {
    least[what] = Math.min(least[what] || 99, +v.toFixed(2));
    check(v >= floor, 'colour', id, what, v.toFixed(2));
  };
  for (const s of all) {
    const p = Z.dress(s),
      quiet = Z.hexOf(Z.blend(Z.linOf(p.cloth), Z.linOf(p.print), p.quiet));
    keep('print on cloth', Z.contrast(p.print, p.cloth), 4.5, s.id);
    keep('quiet print on cloth', Z.contrast(quiet, p.cloth), 4.5, s.id);
    keep('ink on lining', Z.contrast(p.ink, p.lining), 4.5, s.id);
    keep('type on signal', Z.contrast(p.signalink, p.signal), 4.5, s.id);
    keep('signal from cloth', Z.contrast(p.signal, p.cloth), D.keep.apart, s.id);
    keep('signal from cloth, OKLab', Z.apart(p.signal, p.cloth), D.keep.distance, s.id);
    const f = Z.bleached(p, 0.85);
    keep('print on bleached cloth', Z.contrast(f.print, f.cloth), 4.5, s.id);
    keep('signal from bleached cloth', Z.contrast(p.signal, f.cloth), D.keep.apart - 0.1, s.id);
  }
  const blues = D.samples.slice(0, 5);
  blues.forEach((a, i) =>
    blues
      .slice(i + 1)
      .forEach((b) => keep('between two blues, OKLab', Z.apart(a.cloth, b.cloth), 0.08, a.id + ' ' + b.id))
  );
  out.colours = {
    samples: D.samples.length,
    mixed: 200,
    least,
    signals: D.samples.map((s) => s.id + ' ' + Z.dress(s).signal + ' ' + Z.dress(s).signalink)
  };
}
// his choices: the code carries all of them; nothing broken gets in; what waits cannot be rolled
{
  const keys = records.today.works.map((w) => Z.keyCode(w.key)),
    w = Z.cleanWish({
      sample: 'dye',
      dye: '#336699',
      size: 2,
      sound: 1,
      order: keys.slice().reverse(),
      rolled: { [keys[0]]: 1, [keys[7]]: 1, [keys[1]]: 0 }
    });
  check(new Set(records.sixteen.works.map((x) => Z.keyCode(x.key))).size === 16, 'two works share a code');
  check(JSON.stringify(Z.wishOf(Z.codeOf(w))) === JSON.stringify(w), 'the code loses something', Z.codeOf(w));
  check(
    JSON.stringify(Z.wishOf(Z.codeOf(Z.cleanWish({})))) === JSON.stringify(Z.cleanWish({})),
    'the code of no choice'
  );
  check(
    Z.wishOf(Z.codeOf(w).replace('336699', '336698')) === null && Z.wishOf('hello') === null && Z.wishOf('') === null,
    'a wrong code is taken'
  );
  check(
    JSON.stringify(Z.cleanWish({ sample: 'x', size: 9, order: 7, rolled: [1], dye: 'red' })) ===
      JSON.stringify(Z.cleanWish({})),
    'a broken choice gets in'
  );
  const M = stateOf(records.today, made, w).M;
  check(
    M.rolls.some((x) => x.key === records.today.works[0].key),
    'a chosen roll lies open'
  );
  check(
    M.open.some((x) => x.key === 'lc-opus56-brain'),
    'a work that waits was rolled away'
  );
  check(
    M.open.some((x) => x.key === 'edu-math-theory-corpus'),
    'a roll that he opened is rolled'
  );
  check(M.open[0].i > M.open[M.open.length - 1].i, 'his order is not kept');
  for (const size of [0, 1, 2])
    for (const [W, H] of [
      [1440, 844],
      [1440, 800],
      [1920, 1080]
    ]) {
      const S = stateOf(records.today, made, { size }, W, H);
      check(
        S.zs.crowd < 9 && S.zs.plan.st > 18,
        'too narrow',
        size,
        W,
        H,
        Math.round(S.zs.crowd),
        Math.round(S.zs.plan.st)
      );
    }
  out.code = Z.codeOf(w);
}
// a phone: the frame shows a part of the picture, and in that part every line of the head is read whole and every wait is reached
for (const [name, record] of Object.entries(records)) {
  const W = 1440,
    H = D.pan.tall;
  for (const see of [430, 487, 560]) {
    const S = stateOf(record, clockOf[name] || made + 2 * MIN, null, W, H, { see });
    if (S.refused) continue;
    const { rects, boxes } = inkOf(S),
      foot = Math.min(...rects.map((r) => r.y - (r.h || 0))); // y grows upwards; the frame stands at the left edge at first
    boxes
      .filter((b) => b.y > foot && !b.s.startsWith('말아 둔 일')) // the rolls hang on the cloth, not in the head
      .forEach((b) =>
        check(
          b.x >= -W / 2 && b.x + b.w <= see - W / 2,
          name,
          see,
          'the window cuts a line of the head',
          b.s,
          Math.round(b.x),
          Math.round(b.w)
        )
      );
    const shown = rects.flatMap((r) => (r.q ? [r.q.id] : r.group ? r.list.map((q) => q.id) : []));
    check(rects.some((r) => r.more) || shown.length >= S.M.waits.length, name, see, 'a wait cannot be reached');
    check(!!rects.key, name, see, 'no way to the list');
  }
}
// an explanation tells whether its sources have changed; without a comparison it says that there was none
{
  const r = JSON.parse(JSON.stringify(records.today));
  r.explained = [
    { id: 'step-merge', state: 'changed', since: r.made_at },
    { id: 'host-pc', state: 'missing', since: null },
    { id: 'step-check-review', state: 'same', since: null }
  ];
  const S = stateOf(r, made + 2 * MIN),
    w = S.M.works[0],
    words = (i) => Z.stepWords(S, w, i),
    doubt = '아직 다시 확인하지 않았으니';
  check(
    words(8).includes(doubt) && words(8).indexOf(doubt) < words(8).indexOf('여기서 하는 일'),
    'a changed source is not told first'
  );
  check(words(7).includes('확인한 뒤로 그대로'), 'an unchanged source is not told');
  check(words(0).includes('대조하지 않았습니다'), 'what was not compared looks compared');
  check(Z.hostWords(S, 'pc').includes('그 자리에 없습니다'), 'a lost source of a machine is not told');
  [0, 7, 8].forEach((i) => clean(words(i), 'explained', i));
}
// the texts: terms known, nothing that must not leave the server, no words that a count must fill
{
  const all = JSON.stringify({ texts, waitTexts });
  const used = new Set([...all.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]));
  used.forEach((t) => check(texts.terms[t], 'no term', t));
  check(!/\{\{/.test(all), 'a count is left in the texts');
  check(!/(\d{1,3}\.){3}\d{1,3}|sk-|@[a-z]+\.|—|–|₩|\d+원/.test(all), 'a forbidden mark in the texts');
  Object.values(texts.works).forEach((w) => check(!w.now && !w.long, 'prose that grows old', w.title));
  records.today.waits.forEach((q) => check(waitTexts.waits[q.id], 'today a wait has no words', q.id));
}
console.log(JSON.stringify(Object.assign(out, { bad: bad.slice(0, 40), badCount: bad.length }), null, 1));
process.exit(bad.length ? 1 : 0);
