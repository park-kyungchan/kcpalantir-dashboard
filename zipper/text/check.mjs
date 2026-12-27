// node check.mjs: reads texts.json and waits.json against the record: is there a text for each thing, is each term explained, does a forbidden mark stand anywhere. Exit 1 when something is wrong.
import fs from 'fs';
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8')),
  T = read('texts.json'),
  A = read('waits.json'),
  r = read('../data/record.json'),
  bad = [],
  note = [];
const say = (...a) => bad.push(a.join(' '));
const terms = new Set([...(JSON.stringify(T) + JSON.stringify(A)).matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]));
for (const t of terms) if (!T.terms[t] && t !== 'term') say('no term', t);
for (const w of r.works) if (!T.works[w.key]) note.push('work without a title: ' + w.key);
for (const q of r.waits) if (!A.waits[q.id]) note.push('wait without words: ' + q.id);
for (const [id, q] of Object.entries(A.waits)) {
  for (const k of ['title', 'short', 'what', 'happened', 'silent', 'to', 'answers']) if (!q[k]) say(id, 'has no', k);
  for (const a of q.answers || []) if (!a.label || !a.paste) say(id, 'an answer without label or sentence');
  if (!r.waits.some((x) => x.id === id)) note.push('words for a wait that is no longer in the record: ' + id);
}
// an address, a key, a mail address, a sum of money, a dash that Korean prose does not use
const all = JSON.stringify(T) + JSON.stringify(A);
for (const [n, x] of Object.entries({
  address: /(\d{1,3}\.){3}\d{1,3}/,
  key: /sk-[a-z0-9]{8}/i,
  mail: /[a-z0-9]@[a-z]+\./i,
  money: /[0-9][0-9,.]*\s?(원|만원|달러|USD)(?![가-힣])|[$₩]\s?[0-9]/,
  dash: /[—–]/,
  token: /\{\{/
})) {
  const m = x.exec(all);
  if (m) say('forbidden', n, 'at', all.slice(Math.max(0, m.index - 30), m.index + 30));
}
console.log(
  JSON.stringify(
    { terms: terms.size, works: Object.keys(T.works).length, waits: Object.keys(A.waits).length, note, bad },
    null,
    1
  )
);
process.exit(bad.length ? 1 : 0);
