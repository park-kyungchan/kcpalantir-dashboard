// Joins src/ into form.js and form.css and makes page.html (one file: code, texts, cast, and the record or the address of records).
// LOCAL=1       three.js and the fonts are taken from beside the page, no other host is asked (fetch them once: node fetch-local.mjs); the page goes to site/
// SNAPSHOT=1    the page carries one record, is judged at the time of that record and never renews itself; it goes to snapshot/index.html
// RECORD_URL=x  the page loads its record from x every minute instead of carrying one
import fs from 'fs';
import { execFileSync } from 'child_process';
import { pack } from './pack.mjs';
const here = (f) => new URL(f, import.meta.url),
  read = (f) => fs.readFileSync(here(f), 'utf8'),
  local = process.env.LOCAL === '1',
  snapshot = process.env.SNAPSHOT === '1',
  url = process.env.RECORD_URL || '';
const src = fs
  .readdirSync(here('src'))
  .filter((f) => /^[0-9].*[.]js$/.test(f))
  .sort();
const NL = String.fromCharCode(10),
  form = '(function(){"use strict";' + NL + src.map((f) => read('src/' + f)).join(NL) + '})();' + NL,
  css = read('src/form.css');
fs.writeFileSync(here('form.js'), form);
fs.writeFileSync(here('form.css'), css);
execFileSync(process.execPath, ['--check', here('form.js').pathname]);
// a "<" inside the data is written as its code, so that no text can end the script
const LESS = String.fromCharCode(92) + 'u003c',
  data = (o) => JSON.stringify(o).split('<').join(LESS),
  { texts, waitTexts } = pack(),
  record = url ? '' : 'record:' + data(JSON.parse(read('../data/record.json'))) + ',';
const FONTS =
  'https://fonts.googleapis.com/css2?family=Gothic+A1:wght@500;600;700;800;900&family=Hahmlet:wght@400;600;700&family=Sofia+Sans+Extra+Condensed:wght@700;800&display=swap';
const fonts = local
    ? '<link rel="stylesheet" href="fonts/fonts.css">'
    : '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="' +
      FONTS +
      '">',
  three = local ? 'three.min.js' : 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const TITLE = '지퍼로 보는 나의 일들',
  SAYS =
    'An interactive picture of all the work that runs on one private server, drawn as zips on a piece of cloth. The height of each slider shows which of twelve steps a work has reached, and small figures show whether the AI session that leads it works or rests. Questions that wait for an answer, open alerts and the state of the machines can be opened and read. It shows one moment and does not renew itself.';
if (snapshot && (url || local)) throw new Error('SNAPSHOT=1 carries its record and is built alone');
const page = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${TITLE}</title>${snapshot ? '<meta name="claude:search" content="' + SAYS + '">' : ''}${fonts}
<style>html,body{margin:0;height:100%}#f{position:fixed;inset:0}
${css}</style></head><body><div id="f"></div>
<script src="${three}"></script><script>${read('../cast/cast.js')}</script><script>${form}</script>
<script>FORMS.zip.mount(document.getElementById('f'),{THREE:window.THREE,CAST:window.CAST,${snapshot ? 'snapshot:true,' : ''}${record}${url ? 'url:' + data(url) + ',' : ''}texts:${data(texts)},waitTexts:${data(waitTexts)}});</script></body></html>`;
if (snapshot) {
  fs.mkdirSync(here('snapshot/'), { recursive: true });
  fs.writeFileSync(here('snapshot/index.html'), page);
  console.log('snapshot/index.html', page.length);
} else if (local) {
  fs.mkdirSync(here('site/'), { recursive: true });
  fs.copyFileSync(here('pc/three-r128.min.js'), here('site/three.min.js'));
  fs.writeFileSync(here('site/index.html'), page);
  console.log(
    'site/index.html',
    page.length,
    fs.existsSync(here('site/fonts/fonts.css')) ? 'fonts beside it' : 'NO FONTS YET: node fetch-local.mjs'
  );
} else {
  fs.writeFileSync(here('page.html'), page);
  fs.writeFileSync(here('pc/page.html'), page);
  console.log('page.html', page.length, 'record', url || 'inside');
}
