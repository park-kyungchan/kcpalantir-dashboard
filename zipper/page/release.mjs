// One release of the live page: node release.mjs <new directory>. It holds site/ (LOCAL=1), sources.json and release.json, and nothing else (LIVE.md).
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
const to = process.argv[2],
  here = path.dirname(new URL(import.meta.url).pathname);
if (!to || fs.existsSync(to)) throw new Error('name a directory that does not exist yet');
const sources = JSON.parse(fs.readFileSync(path.join(here, '../text/sources.json'), 'utf8'));
if (!sources.known || sources.items.some((i) => i.files.some((f) => !f.sha256)))
  throw new Error('not stamped: text/stamp.mjs');
execFileSync('node', ['build.mjs'], {
  cwd: here,
  env: { ...process.env, LOCAL: '1', RECORD_URL: '/record.json', WAITS_URL: '/waits.json' },
  stdio: 'inherit'
});
fs.mkdirSync(to, { recursive: true });
fs.cpSync(path.join(here, 'site'), path.join(to, 'site'), { recursive: true });
fs.writeFileSync(
  path.join(to, 'sources.json'),
  JSON.stringify((({ v, checked_at, items, known }) => ({ v, checked_at, items, known }))(sources))
); // only what the record reads: another member makes it refuse the file
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: here }).toString().trim(),
  clean = !execFileSync('git', ['status', '--porcelain', '--', '..'], { cwd: here }).toString().trim();
fs.writeFileSync(
  path.join(to, 'release.json'),
  JSON.stringify({ forms: ['observatory-record/v2'], commit, clean, made_at: new Date().toISOString() }) + '\n'
);
console.log(to, commit.slice(0, 7), clean ? 'clean' : 'WITH CHANGES THAT ARE NOT COMMITTED');
