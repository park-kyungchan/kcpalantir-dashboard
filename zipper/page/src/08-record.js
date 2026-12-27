// RECORD: the one door for data (../data/CONTRACT.md). A form that this page does not know, or a broken record, is refused with a reason; nothing is guessed.
const FORM = 'observatory-record/v2';
const STATIONS = 'request interview intent design spec order build check merge install use close'.split(' ');
const GRADES = ['recorded', 'file', 'none'],
  KINDS = ['question', 'interview', 'act', 'reminder'];
const isTime = (t) => typeof t === 'string' && Number.isFinite(Date.parse(t));
const isCount = (n) => Number.isInteger(n) && n >= 0;
const isObject = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function faultOfWork(w, r) {
  if (!isObject(w) || typeof w.key !== 'string' || !w.key) return 'key';
  if (!Array.isArray(w.stations) || w.stations.length !== STATIONS.length) return 'stations';
  if (
    !w.stations.every(
      (s) => isObject(s) && GRADES.includes(s.grade) && isCount(s.n) && (s.last_at == null || isTime(s.last_at))
    )
  )
    return 'station';
  if (!Array.isArray(w.leads) || !w.leads.every((i) => isCount(i) && i < r.leads.length)) return 'leads';
  return null;
}
function faultOfWait(q, r) {
  if (!isObject(q) || typeof q.id !== 'string' || !KINDS.includes(q.kind) || !isTime(q.since)) return 'wait';
  if (typeof q.stops !== 'boolean' || (q.due_at != null && !isTime(q.due_at))) return 'wait';
  if (q.work != null && !(isCount(q.work) && q.work < r.works.length)) return 'wait.work';
  if (q.lead != null && !(isCount(q.lead) && q.lead < r.leads.length)) return 'wait.lead';
  return null;
}
function faultOf(r) {
  if (!isTime(r.made_at)) return 'made_at';
  if (!isObject(r.window) || !isTime(r.window.from)) return 'window';
  if (JSON.stringify(r.stations) !== JSON.stringify(STATIONS)) return 'stations';
  for (const k of ['sources', 'leads', 'works', 'events', 'waits']) if (!Array.isArray(r[k])) return k;
  for (const k of ['gate', 'hosts', 'alerts', 'totals']) if (!isObject(r[k])) return k;
  for (const k of ['server', 'pc', 'cloud']) if (!isObject(r.hosts[k])) return 'hosts.' + k;
  if (!r.sources.every((s) => isObject(s) && typeof s.id === 'string' && typeof s.ok === 'boolean')) return 'sources';
  if (!r.leads.every((l) => isObject(l) && typeof l.name === 'string')) return 'leads';
  if (!r.events.every((e) => isObject(e) && STATIONS.includes(e.station) && isTime(e.at))) return 'events';
  const of = (list, f) => list.map((x) => f(x, r)).find(Boolean);
  return of(r.works, faultOfWork) || of(r.waits, faultOfWait) || null;
}
function readRecord(raw) {
  const no = (why, detail) => ({ ok: false, why, detail: String(detail || '').slice(0, 60) });
  if (!isObject(raw)) return no('broken', 'record');
  if (raw.v !== FORM) return no('form', raw.v || '이름 없음');
  const fault = faultOf(raw);
  return fault ? no('broken', fault) : { ok: true, r: raw };
}
