// what every look needs: the page with one of the records, at a chosen moment, a picture, a log
import { launch, open } from './browser.mjs';
import fs from 'fs';
export const log = {};
const records = JSON.parse(fs.readFileSync('records.json', 'utf8')),
  html = fs.readFileSync('page.html', 'utf8');
let fonts = null;
export async function begin() {
  const b = await launch(),
    make = b.newContext.bind(b);
  b.newContext = async (o) => {
    const c = await make(o);
    await c.route(/cdnjs/, (r) =>
      r.fulfill({ body: fs.readFileSync('three-r128.min.js'), contentType: 'text/javascript' })
    );
    return c;
  };
  log.drawer = b.drawer;
  return b;
}
// the page as it is built, with another record in the place of its own
function pageWith(name, patch) {
  const r = JSON.parse(JSON.stringify(records[name]));
  if (patch) patch(r);
  const a = html.lastIndexOf(',record:'),
    z = html.indexOf(',texts:', a),
    data = JSON.stringify(r).split('<').join('');
  fs.writeFileSync('page-' + name + '.html', html.slice(0, a) + ',record:' + data + html.slice(z));
  return 'page-' + name + '.html';
}
// o.record: name of a record; o.after: minutes between the record and the clock of the page
export async function page(b, name, o = {}) {
  const which = o.record || 'today',
    made = Date.parse(records[which].made_at) + (o.after == null ? 2 : o.after) * 6e4,
    clock = 'const real = Date.now.bind(Date), shift = ' + made + ' - real(); Date.now = () => real() + shift;';
  const p = await open(b, o.file || pageWith(which, o.patch), {
    w: 1440,
    h: 844,
    wait: 1500,
    still: true,
    ...o,
    init: clock + (o.init || '')
  });
  p.nm = name;
  try {
    await p.waitForFunction(() => window.FORMS && FORMS.zip.debug && FORMS.zip.debug.frames > 0, null, {
      timeout: 60000
    });
  } catch (e) {
    p.errs.push('NO FRAME');
  }
  await p.waitForTimeout(600);
  if (!fonts)
    log.fonts = fonts = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length);
  await rest(p);
  return p;
}
export async function rest(p) {
  await p.waitForTimeout(150);
  try {
    await p.waitForFunction(() => !FORMS.zip.debug.busy, null, { timeout: 40000 });
  } catch (e) {
    p.errs.push('NOT AT REST');
  }
  await p.waitForTimeout(80);
}
// the contrast of every printed line as the picture shows it. The letters: the twentieth part of the pixels in its box that lies furthest to their side (light or dark);
// what lies under them: the pixel three tenths in from the other side. whole = the line, least = its worst stretch of three letters. Lines under a label or a ribbon are left out
export async function contrasts(p, shot) {
  const png = shot.toString('base64');
  return p.evaluate(async (png) => {
    const S = FORMS.zip.debug,
      i = new Image();
    i.src = 'data:image/png;base64,' + png;
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.width;
    c.height = i.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(i, 0, 0);
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const lum = (h) =>
        [1, 3, 5].reduce((s, i, k) => s + lin(parseInt(h.slice(i, i + 2), 16)) * [0.2126, 0.7152, 0.0722][k], 0),
      isDark = (b) => (b.sig ? lum(S.dress.signalink) < lum(S.dress.signal) : b.ch === 1 || S.dress.dark);
    const of = (dark, l, t, w, h) => {
      l = Math.max(0, Math.round(l));
      t = Math.max(0, Math.round(t));
      w = Math.min(i.width - l, Math.round(w));
      h = Math.min(i.height - t, Math.round(h));
      if (w < 3 || h < 3) return null;
      const d = x.getImageData(l, t, w, h).data,
        y = [];
      for (let k = 0; k < d.length; k += 4)
        y.push(0.2126 * lin(d[k]) + 0.7152 * lin(d[k + 1]) + 0.0722 * lin(d[k + 2]));
      y.sort((a, b) => a - b);
      const n = Math.max(3, Math.round(y.length * 0.05)),
        type = (dark ? y.slice(0, n) : y.slice(-n)).reduce((a, b) => a + b) / n,
        under = y[Math.floor(y.length * (dark ? 0.7 : 0.3))];
      return (Math.max(type, under) + 0.05) / (Math.min(type, under) + 0.05);
    };
    const covered = [...document.querySelectorAll('.flag,.tag')].map((e) => e.getBoundingClientRect());
    const all = S.boxes
      .filter((b) => b.w > 8)
      .map((b) => {
        const l = S.W / 2 + b.x,
          t = S.H / 2 - b.y - b.px * 0.86,
          h = b.px * 1.08,
          part = b.px * 3;
        if (covered.some((r) => r.width && l < r.right && l + b.w > r.left && t < r.bottom && t + h > r.top))
          return null;
        const whole = of(isDark(b), l, t, b.w, h);
        let least = whole;
        for (let u = 0; u + part * 0.7 < b.w; u += part)
          least = Math.min(least, of(isDark(b), l + u, t, Math.min(part, b.w - u), h) || 99);
        return { s: b.s.slice(0, 26), px: +b.px.toFixed(1), whole: +whole.toFixed(2), least: +least.toFixed(2) };
      })
      .filter(Boolean);
    all.sort((a, b) => a.whole - b.whole);
    return {
      lines: all.length,
      least: all[0],
      below: all.filter((b) => b.whole < 4.5).slice(0, 12),
      parts: all
        .filter((b) => b.least < 4.5)
        .sort((a, b) => a.least - b.least)
        .slice(0, 8)
    };
  }, png);
}
export const pic = (p, f, clip) => p.screenshot({ path: 'out/' + f + '.png', ...(clip ? { clip } : {}) });
export async function done(p) {
  const hosts = [...new Set(p.reqs.map((u) => new URL(u).host))];
  log[p.nm] = { ...(log[p.nm] || {}), errs: p.errs.slice(0, 8), hosts };
  fs.writeFileSync('out/log.json', JSON.stringify(log, null, 1));
  await p.context().close();
}
export async function end(b) {
  fs.writeFileSync('out/log.json', JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log, null, 1));
  await b.close();
}
export { records };
