// The five records of the proof, all made from today's (../data/record.json). Only the first is real; the others are TEST DATA and never reach page.html.
// node records.mjs writes them to pc/records.json for the browser script.
import fs from 'fs';
const today = JSON.parse(fs.readFileSync(new URL('../data/record.json', import.meta.url), 'utf8'));
const copy = () => JSON.parse(JSON.stringify(today));
const before = (t, minutes) => new Date(Date.parse(t) - minutes * 6e4).toISOString().slice(0, 19) + 'Z';
const none = () => ({ grade: 'none', n: 0, last_at: null, running: 0 });

// something stands still for him: a round of an interview, and a question with a deadline that belongs to a Lead; one Lead may be asking in its terminal; a service has failed
function stopping() {
  const r = copy(),
    w = r.works.findIndex((x) => x.key === 'studio-music-art'),
    b = r.works.findIndex((x) => x.key === 'lc-opus56-brain');
  r.waits.unshift(
    {
      id: 'studio-music-art-r7',
      work: w,
      lead: r.works[w].leads[0],
      kind: 'interview',
      stops: true,
      since: before(r.made_at, 190),
      due_at: null,
      round: 7
    },
    {
      id: 'q-unknown-payment',
      work: b,
      lead: r.works[b].leads[0],
      kind: 'question',
      stops: true,
      since: before(r.made_at, 50),
      due_at: before(r.made_at, -3 * 1440),
      round: null
    }
  );
  r.leads.find((l) => l.role === 'lead-lesson-screen').state = 'blocked';
  r.alerts.server.unshift({ code: 'services', unit: 'cloud-cost-gate.service', n: 1, since: before(r.made_at, 300) });
  return r;
}
function empty() {
  const r = copy();
  Object.assign(r, { leads: [], works: [], events: [], events_left_out: 0, waits: [] });
  r.alerts.server = [];
  r.alerts.github = [];
  for (const k in r.totals) r.totals[k] = 0;
  return r;
}
// the sources failed two hours ago, and the record itself is old by the clock of the proof
function stale() {
  const r = copy(),
    at = before(r.made_at, 120);
  r.sources.forEach((s) => {
    if (['store_log', 'store_heads', 'panes', 'server', 'pc', 'gate', 'alerts'].includes(s.id))
      Object.assign(s, { ok: false, read_at: at });
  });
  Object.assign(r.hosts.server, { disk_free_gb: null, memory_free_mb: null, memory_total_mb: null, disk_series: [] });
  Object.assign(r.hosts.pc, { memory_free_mb: null, memory_line_mb: null, measured_at: at });
  Object.assign(r.gate, { state: 'unknown', used_pct: null, measured_at: null, service: 'unknown', stale: true });
  r.alerts.server = r.alerts.github = null;
  return r;
}
// as many works as the record can hold, with keys, ids and codes that this page has never seen
function sixteen() {
  const r = copy();
  for (let i = r.works.length; i < 16; i++) {
    const w = JSON.parse(JSON.stringify(r.works[4]));
    r.works.push(
      Object.assign(w, {
        key: 'zz-new-work-that-nobody-named-' + i,
        status: i % 2 ? 'assumed' : 'someday',
        leads: [],
        waits: []
      })
    );
    w.stations.forEach((s, k) => k > 8 && Object.assign(s, none()));
  }
  for (let i = 0; i < 14; i++)
    r.waits.push({
      id: 'q-strange-' + i,
      work: i < 9 ? 15 - i : null,
      lead: null,
      kind: ['question', 'act', 'interview', 'reminder'][i % 4],
      stops: i === 0,
      since: before(r.made_at, 60 * (i + 1)),
      due_at: null,
      round: i % 4 === 2 ? 2 : null
    });
  r.leads.push({
    name: 'lead-never-seen-9',
    role: 'lead-never-seen',
    state: 'dreaming',
    works: [],
    last_at: null,
    acts: 0
  });
  r.works[13].leads = [r.leads.length - 1];
  r.alerts.server.push({ code: 'volcano', unit: null, n: 3, since: before(r.made_at, 10) });
  r.events.push(Object.assign({}, r.events[0], { work: 14, what: 'sung', model: 'sage', at: r.made_at, end_at: null }));
  return r;
}
// the next record of today: one Lead has done something new
function next() {
  const r = copy(),
    w = r.works.findIndex((x) => x.key === 'lc-github-cicd'),
    t = before(r.made_at, -5);
  r.made_at = t;
  r.sources.forEach((s) => (s.read_at = t));
  Object.assign(r.works[w].stations[8], { grade: 'recorded', n: r.works[w].stations[8].n + 1, last_at: before(t, 1) });
  r.works[w].now = {
    station: 'merge',
    grade: 'recorded',
    what: 'merge_closed',
    at: before(t, 1),
    pr: 1175,
    model: null
  };
  r.events.push({
    work: w,
    station: 'merge',
    what: 'merge_closed',
    at: before(t, 1),
    end_at: null,
    pr: 1175,
    repo: 'lifecycle-platform',
    model: null,
    verdict: null,
    outcome: 'landed',
    round: null
  });
  return r;
}
export const records = { today, stopping: stopping(), empty: empty(), stale: stale(), sixteen: sixteen() };
export const extra = { next: next() };
if (process.argv[1] && process.argv[1].endsWith('records.mjs'))
  fs.writeFileSync(new URL('pc/records.json', import.meta.url), JSON.stringify(Object.assign({}, records, extra)));
