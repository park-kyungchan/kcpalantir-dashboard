// Says that explanations were compared with their sources now: node stamp.mjs all | node stamp.mjs <id> ... ; node stamp.mjs known: takes the units and workflows of today as explained.
// Only after somebody has read the explanation against the file. It writes the SHA-256 of each file beside its passages; from then on the record tells when the file is another (LIVE.md).
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
const at = new URL('sources.json', import.meta.url),
  s = JSON.parse(fs.readFileSync(at, 'utf8')),
  want = process.argv.slice(2),
  repo = '/root/workspace/platforms/lifecycle-platform';
if (!want.length) throw new Error('name what was compared: all, known, or ids');
const names = (dir, end) =>
    fs
      .readdirSync(path.join(repo, dir))
      .filter((f) => end.test(f))
      .sort(),
  bad = [];
for (const item of s.items) {
  if (!want.includes('all') && !want.includes(item.id)) continue;
  for (const f of item.files) {
    const b = fs.readFileSync(f.path),
      t = b.toString('utf8');
    for (const p of f.passages) if (!t.includes(p)) bad.push(item.id + ': ' + f.path + ': ' + p.slice(0, 60));
    f.sha256 = createHash('sha256').update(b).digest('hex');
  }
}
const strange = want.filter((w) => w !== 'all' && w !== 'known' && !s.items.some((i) => i.id === w));
if (strange.length) bad.push('no such id: ' + strange.join(', '));
if (bad.length) {
  console.log(bad.join('\n'));
  process.exit(1);
}
if (want.includes('known') || want.includes('all'))
  s.known = { units: names('deploy', /[.](service|timer)$/), workflows: names('.github/workflows', /[.]yml$/) };
s.checked_at = new Date().toISOString().slice(0, 19) + 'Z';
fs.writeFileSync(at, JSON.stringify(s, null, 1) + '\n');
console.log(s.items.length, 'items,', s.known.units.length, 'units,', s.known.workflows.length, 'workflows');
