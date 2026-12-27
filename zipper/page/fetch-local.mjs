// Fetches the fonts once, so that the page of LOCAL=1 asks no other host. Google cuts a Korean font into many pieces by unicode-range; pieces that hold a letter of this page's texts are taken, and every piece with Korean syllables, because the words of a new question come while the page is in use.
import fs from 'fs';
import { pack } from './pack.mjs';
const here = (f) => new URL(f, import.meta.url),
  build = fs.readFileSync(here('build.mjs'), 'utf8'),
  url = /https:[/][/]fonts[.]googleapis[^']+/.exec(build)[0],
  agent = {
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
    }
  };
const words =
    JSON.stringify(pack()) +
    fs
      .readdirSync(here('src'))
      .map((f) => fs.readFileSync(here('src/' + f), 'utf8'))
      .join(''),
  letters = new Set([...words].map((c) => c.codePointAt(0)));
const holds = (range) =>
  range.split(',').some((r) => {
    const [a, b] = r
      .trim()
      .slice(2)
      .split('-')
      .map((x) => parseInt(x, 16));
    if (a <= 0xd7a3 && (b || a) >= 0xac00) return true;
    for (let c = a; c <= (b || a); c++) if (letters.has(c)) return true;
    return false;
  });
const css = await (await fetch(url, agent)).text(),
  faces = css
    .split('@font-face')
    .slice(1)
    .map((x) => '@font-face' + x.slice(0, x.indexOf('}') + 1)),
  wanted = faces.filter((f) => holds((/unicode-range: ([^;]+)/.exec(f) || [0, 'U+0-FF'])[1]));
fs.mkdirSync(here('site/fonts/'), { recursive: true });
const files = new Map();
let out = '';
for (const f of wanted) {
  const u = /url[(]([^)]+)[)]/.exec(f)[1];
  if (!files.has(u)) files.set(u, 'f' + files.size + '.woff2');
  out += f.replace(u, files.get(u)) + String.fromCharCode(10);
}
const list = [...files];
let bytes = 0;
for (let i = 0; i < list.length; i += 8)
  await Promise.all(
    list.slice(i, i + 8).map(async ([u, n]) => {
      const a = await fetch(u, agent);
      if (!a.ok) throw new Error(a.status + ' ' + u);
      const d = Buffer.from(await a.arrayBuffer());
      bytes += d.length;
      fs.writeFileSync(here('site/fonts/' + n), d);
    })
  );
fs.writeFileSync(here('site/fonts/fonts.css'), out);
console.log(faces.length, 'pieces offered,', list.length, 'files taken,', Math.round(bytes / 1024), 'kB');
