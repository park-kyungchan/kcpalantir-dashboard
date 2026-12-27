// what the page carries of the texts: only what stays true, plus the words of the waits
import fs from 'fs';
const J = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
export function pack() {
  const t = J('../text/texts.json'),
    w = J('../text/waits.json');
  return {
    texts: {
      works: t.works,
      steps: t.steps,
      decisions: t.decisions,
      cases: t.cases,
      gate: t.gate,
      hosts: t.hosts,
      terms: t.terms,
      groups: w.groups
    },
    waitTexts: { read_at: w.read_at, waits: w.waits }
  };
}
