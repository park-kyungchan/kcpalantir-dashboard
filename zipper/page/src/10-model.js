// MODEL: the record turned into works, waits and rolls. Every number is taken from the record here, none is typed.
const KST = 9 * 36e5,
  HOUR = 36e5,
  two = (n) => String(n).padStart(2, '0');
function clock(t) {
  if (t == null) return '';
  const d = new Date(+new Date(t) + KST);
  return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
}
function dayOf(t) {
  const d = new Date(+new Date(t) + KST);
  return d.getUTCMonth() + 1 + '월 ' + d.getUTCDate() + '일';
}
// the moment at which everything is judged: now, or, in a snapshot, the time of its record
let fixedClock = null;
const CLOCK = () => (fixedClock == null ? Date.now() : fixedClock);
const when = (t) => dayOf(t) + ' ' + clock(t);
const ms = (t) => (t == null ? null : +new Date(t));
const roleOf = (name) => String(name).replace(/-\d+$/, '');
// what stops a work goes first, then what has a deadline, the nearest first, then what waits longest
const urgent = (a, b) =>
  (b.stops ? 1 : 0) - (a.stops ? 1 : 0) ||
  (a.due || 9e15) - (b.due || 9e15) ||
  a.since - b.since ||
  (a.id < b.id ? -1 : 1);

// the newest act that the store or Git recorded; a changed file only when nothing else is there; his own words never (DESIGN 3)
function newestStation(st) {
  for (const grade of ['recorded', 'file']) {
    const l = st.filter((s) => s.i > 0 && s.grade === grade && s.last != null);
    if (l.length) return l.reduce((a, b) => (b.last >= a.last ? b : a));
  }
  return null;
}
function actOf(w, i, st, r) {
  const s = newestStation(st);
  if (!s) return null;
  const act = {
    station: s.i,
    grade: s.grade,
    at: s.last,
    what: s.grade === 'file' ? 'file' : null,
    pr: null,
    model: null,
    verdict: null,
    outcome: null,
    open: false
  };
  if (s.grade === 'file') return act;
  const mine = r.events.filter((e) => e.work === i && e.station === STATIONS[s.i]),
    e = mine.filter((e) => ms(e.end_at || e.at) === s.last).pop();
  if (e)
    return Object.assign(act, {
      what: e.what,
      pr: e.pr,
      model: e.model,
      verdict: e.verdict,
      outcome: e.outcome,
      open: !e.end_at
    });
  const now = w.now;
  if (now && now.station === STATIONS[s.i] && now.grade === 'recorded')
    Object.assign(act, { what: now.what, pr: now.pr, model: now.model });
  return act;
}
function workOfRecord(w, i, r, texts) {
  const st = w.stations.map((s, k) => ({ i: k, grade: s.grade, n: s.n, last: ms(s.last_at), running: s.running || 0 })),
    t = (texts.works || {})[w.key] || {},
    act = actOf(w, i, st, r);
  const files = st.filter((s) => s.grade === 'file' && s.last != null && act && s.last > act.at);
  return {
    i,
    key: w.key,
    title: t.title || w.key,
    one: t.one || '',
    status: w.status,
    draft: w.status === 'draft',
    closed: !!w.closed_at || ['met', 'retired', 'superseded', 'closed', 'abandoned'].includes(w.status),
    held: !!w.held,
    criteria: w.criteria || { added: 0, waived: 0 },
    leads: w.leads.map((k) => r.leads[k]),
    st,
    act,
    changed: files.length ? files.reduce((a, b) => (b.last > a.last ? b : a)) : null, // files newer than the last recorded act
    cur: act ? act.station : 0,
    top: Math.max(act ? act.station : 0, ...st.filter((s) => s.grade === 'recorded').map((s) => s.i)),
    newest: Math.max(0, ...st.map((s) => s.last || 0)),
    ev: r.events.filter((e) => e.work === i)
  };
}
function titleOfWait(q, work, t) {
  if (t && t.title) return t.title;
  const of = work ? work.title + ': ' : '';
  if (q.kind === 'interview') return of + '인터뷰 라운드 ' + (q.round == null ? '' : q.round + '의 ') + '답';
  return of + { question: '글이 없는 물음', act: '직접 하실 일', reminder: '글이 없는 알림' }[q.kind];
}
// a question that the store ties to no work, whose words name the Lead who takes the answer: when that Lead leads one single work, it hangs there
function workOfWords(t, q, works) {
  if (!t || !t.to || q.stops) return null;
  const l = works.filter((w) => !w.closed && w.leads[0] && roleOf(w.leads[0].name) === t.to);
  return l.length === 1 ? l[0] : null;
}
function waitOfRecord(q, r, works, words) {
  const t = words[q.id] || null,
    work = q.work == null ? workOfWords(t, q, works) : works[q.work],
    title = titleOfWait(q, work, t);
  return {
    id: q.id,
    kind: q.kind,
    stops: q.stops && q.kind !== 'reminder',
    since: ms(q.since),
    due: ms(q.due_at),
    round: q.round,
    work,
    lead: q.lead == null ? null : r.leads[q.lead],
    text: t,
    group: (t && t.group) || null,
    title,
    short: (t && t.short) || title
  };
}
// a source that could not be read makes its part unmeasured: nothing of it is drawn as if it had been
function blindOf(r) {
  const o = {};
  for (const id of ['store_log', 'store_heads', 'panes', 'files', 'server', 'pc', 'cloud', 'gate', 'alerts']) {
    const s = r.sources.find((x) => x.id === id);
    o[id] = s && s.ok ? null : { at: s ? ms(s.read_at) : null };
  }
  return o;
}
const BY_FILE = [1, 3, 5, 7, 10]; // stations for which a file can be the proof
function dim(w, blind) {
  w.st.forEach((s) => {
    s.was = s.grade;
    if (blind.store_log && s.grade !== 'file') s.grade = 'blind';
    if (blind.files && s.grade !== 'recorded' && BY_FILE.includes(s.i)) s.grade = 'blind';
  });
}
// which works lie open, in which order, and why the others are rolled (DESIGN 7). What waits for him cannot be rolled away by a choice.
function spread(works, wish, end) {
  const code = (w) => keyCode(w.key),
    pinned = (w) => w.waits.some((q) => q.kind !== 'reminder'),
    quiet = (w) => end - w.newest > D.quiet * HOUR;
  works.forEach((w) => {
    const c = wish.rolled[code(w)];
    w.pinned = pinned(w);
    w.rolled = w.pinned ? null : c === 1 ? 'chosen' : c === 0 ? null : w.closed ? 'closed' : quiet(w) ? 'quiet' : null;
  });
  const rank = (w) => (w.stop ? 0 : w.pinned ? 1 : 2),
    open = works.filter((w) => !w.rolled).sort((a, b) => rank(a) - rank(b) || b.newest - a.newest);
  open.slice(D.open).forEach((w) => (w.rolled = 'full'));
  const place = (w) => {
    const i = wish.order.indexOf(code(w));
    return i < 0 ? 1e3 + w.i : i;
  };
  const inOrder = works.slice().sort((a, b) => place(a) - place(b));
  return { open: inOrder.filter((w) => !w.rolled), rolls: inOrder.filter((w) => w.rolled) };
}
function buildModel(r, texts, words, wish) {
  const works = r.works.map((w, i) => workOfRecord(w, i, r, texts)),
    waits = r.waits.map((q) => waitOfRecord(q, r, works, words)).sort(urgent),
    end = ms(r.made_at),
    blind = blindOf(r);
  works.forEach((w) => {
    w.waits = waits.filter((q) => q.work === w);
    w.stop = w.waits.find((q) => q.stops) || null;
    dim(w, blind);
  });
  const stops = waits.filter((q) => q.stops);
  works.forEach((w) => (w.first = !!w.stop && w.stop === stops.find((q) => q.work)));
  const M = {
    r,
    texts,
    works,
    waits,
    stops,
    asks: waits.filter((q) => !q.stops && q.kind !== 'reminder'),
    reminders: waits.filter((q) => q.kind === 'reminder'),
    holding: waits.filter((q) => !q.stops && q.kind !== 'reminder' && q.text && q.text.holds), // no work stands still, but something waits
    blocked: blind.panes ? [] : r.leads.filter((l) => l.state === 'blocked'),
    leads: r.leads,
    start: ms(r.window.from),
    end,
    blind,
    span: r.events.length ? ms(r.events[0].at) : null
  };
  Object.assign(M, spread(works, wish, end));
  M.home = homeOf(M);
  return M;
}
// a Lead of several works stands at the one with its newest act; the works it leads go before those it helps
function homeOf(M) {
  const at = new Map();
  M.open.forEach((w) =>
    w.leads.forEach((l, j) => {
      const was = at.get(l),
        worth = (j ? 0 : 1e14) + (w.act ? w.act.at : 0);
      if (!was || worth > was.worth) at.set(l, { w, worth });
    })
  );
  return new Map([...at].map(([l, x]) => [l, x.w]));
}
// who is shown at a work: the first Lead that stands there, else the first that leads it from another one
const standsAt = (M, w) => w.leads.find((l) => M.home.get(l) === w) || w.leads[0] || null;
const emptyModel = (refused) => ({
  refused,
  r: null,
  texts: {},
  works: [],
  open: [],
  rolls: [],
  waits: [],
  stops: [],
  asks: [],
  holding: [],
  reminders: [],
  blocked: [],
  leads: [],
  start: null,
  end: null,
  blind: {},
  span: null,
  home: new Map()
});
