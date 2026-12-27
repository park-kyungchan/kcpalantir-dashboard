// The live page as his server gives it, on a phone and on his PC: the strict policy, the head x-observatory, words of questions from /waits.json, a finger.
// Needs pc/site (LOCAL=1 RECORD_URL=/record.json WAITS_URL=/waits.json, copied here) and pc/records.json. cloud-look <this> live.mjs
import { launch } from './browser.mjs';
import fs from 'fs';
const records = JSON.parse(fs.readFileSync('records.json', 'utf8')),
  log = {},
  POLICY =
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const b = await launch();
async function visit(name, w, h, f) {
  const phone = w < 761,
    t0 = Date.now(),
    o = (log[name] = { errs: [], asked: [], outside: [] }),
    c = await b.newContext({
      viewport: { width: w, height: h },
      hasTouch: phone,
      isMobile: phone,
      deviceScaleFactor: phone ? 2 : 1,
      reducedMotion: 'reduce',
      permissions: ['clipboard-read', 'clipboard-write']
    }),
    p = await c.newPage(),
    now = { says: 'writing', record: JSON.parse(JSON.stringify(records.today)), waits: {} };
  const made = Date.parse(now.record.made_at) + 2 * 6e4;
  await p.addInitScript(
    'const real = Date.now.bind(Date), shift = ' + made + ' - real(); Date.now = () => real() + shift;'
  );
  p.on(
    'console',
    (m) =>
      ['error', 'warning'].includes(m.type()) && !m.text().includes('GL Driver') && o.errs.push(m.text().slice(0, 300))
  );
  p.on('pageerror', (e) => o.errs.push(String(e.stack || e).slice(0, 400)));
  await c.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.host !== 'observatory.test') return (o.outside.push(u.host), r.abort());
    if (u.pathname === '/record.json') {
      o.asked.push(u.search);
      return r.fulfill({ json: now.record, headers: { 'x-observatory': now.says } });
    }
    if (u.pathname === '/waits.json') return r.fulfill({ json: { waits: now.waits } });
    const file = 'site' + (u.pathname === '/' ? '/index.html' : u.pathname);
    if (!fs.existsSync(file)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({
      body: fs.readFileSync(file),
      contentType: TYPE[file.split('.').pop()],
      headers: { 'content-security-policy': POLICY }
    });
  });
  const rest = async () => {
      await p.waitForTimeout(200);
      await p
        .waitForFunction(() => !FORMS.zip.debug.busy, null, { timeout: 40000 })
        .catch(() => o.errs.push('NOT AT REST'));
      await p.waitForTimeout(100);
    },
    pic = (n) => p.screenshot({ path: 'out/live-' + name + '-' + n + '.png', timeout: 120000 }),
    again = async () => {
      await p.evaluate(() => FORMS.zip.debug.load());
      await rest();
    };
  try {
    await p.goto('https://observatory.test/');
    await p.waitForFunction(
      () => window.FORMS && FORMS.zip.debug && FORMS.zip.debug.frames > 0 && FORMS.zip.debug.record,
      null,
      { timeout: 90000 }
    );
    await rest();
    await f({ p, o, now, rest, pic, again, c });
  } catch (e) {
    o.errs.push('STOPPED ' + String(e).slice(0, 400));
    await pic('stopped').catch(() => 0);
  }
  o.s = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync('out/live.json', JSON.stringify(log, null, 1));
  await c.close();
}
const FD = 'q-owner-fd-credential-rotation-remind-20261217';
// a finger from one place to another, in steps
async function finger(c, p, a, z) {
  const s = await c.newCDPSession(p),
    at = (q) => [{ x: q[0], y: q[1] }];
  await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(a) });
  for (let i = 1; z && i <= 12; i++) {
    await s.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at([a[0] + ((z[0] - a[0]) * i) / 12, a[1] + ((z[1] - a[1]) * i) / 12])
    });
    await p.waitForTimeout(30);
  }
  const held = await p.evaluate(() => FORMS.zip.debug.zs.findIndex((z) => z.held != null));
  await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return held; // which zip hung on the finger before it let go
}
async function round({ p, o, now, rest, pic, again, c }) {
  await pic('1-writing');
  now.says = 'fresh';
  now.record.made_at = new Date(Date.parse(now.record.made_at) + 3e4).toISOString().slice(0, 19) + 'Z';
  now.record.explained = [{ id: 'step-merge', state: 'changed', since: now.record.made_at }];
  now.record.road = { check_s: 327, check_since: null, looks: 40, repairs: 24 };
  const own = now.record.waits.find((q) => q.id === FD);
  now.waits[FD] = {
    at: now.record.made_at,
    title: '시험용 물음: 새 글이 왔는지',
    short: '시험용 물음',
    what: '이 글은 시험 자료입니다. 화면에 새 글이 스스로 나타나는지 봅니다.',
    why: '페이지에 들어 있던 글보다 나중에 온 글이 앞서야 합니다.',
    silent: '아무 일도 일어나지 않습니다.',
    to: 'lead-security',
    answers: [
      { label: '왔습니다', paste: '시험: 왔습니다', then: '시험이 끝납니다.' },
      { label: '안 왔습니다', paste: '시험: 안 왔습니다', then: '고칩니다.' }
    ]
  };
  o.own = !!own;
  await again();
  await pic('2-fresh');
  o.window = await p.evaluate(() => ({
    w: FORMS.zip.debug.W,
    see: FORMS.zip.debug.see,
    scroll: document.getElementById('f').scrollWidth
  }));
  o.cut = await p.evaluate(() => {
    const S = FORMS.zip.debug,
      see = S.see || S.W;
    return S.boxes
      .filter((b) => b.y > S.H / 2 - 420 && b.x < 0 && b.x + b.w > see - S.W / 2 && b.x < see - S.W / 2)
      .map((b) => b.s)
      .slice(0, 12);
  });
  if (p.viewportSize().width < 761) {
    const left = () =>
      p.evaluate(() => [document.getElementById('f').scrollLeft, document.getElementById('f').scrollTop]);
    o.before = await left();
    const vh = p.viewportSize().height;
    await finger(c, p, [330, vh - 60], [90, vh - 160]);
    await p.waitForTimeout(900);
    o.after = await left();
    await rest();
    await pic('3-moved');
    // the label of the first zip in the frame, drawn down by a finger
    const l = await p.evaluate(() => {
      const S = FORMS.zip.debug,
        i = S.zs.findIndex((z) => {
          const r = z.tag.getBoundingClientRect();
          return r.left > 10 && r.right < innerWidth - 10 && r.top > 60 && r.bottom < innerHeight - 120;
        });
      if (i < 0) return null;
      const r = S.zs[i].tag.getBoundingClientRect();
      return { i, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    o.label = l;
    if (l) {
      // a pull follows the finger and springs back; a tap opens
      o.pulled = (await finger(c, p, [l.x, l.y], [l.x, l.y + 90])) === l.i;
      await rest();
      o.back = await p.evaluate(() => !FORMS.zip.debug.reading);
      await finger(c, p, [l.x, l.y]);
      await p.waitForFunction(() => FORMS.zip.debug.reading, null, { timeout: 20000 }).catch(() => 0);
      o.opened = await p.evaluate(() => !!FORMS.zip.debug.reading);
      await rest();
      await pic('4-opened');
      if (o.opened) await p.evaluate(() => FORMS.zip.debug.shut());
      await p.waitForTimeout(500);
      await rest();
    }
    await p.evaluate(() => document.getElementById('f').scrollTo(0, 0));
    await rest();
  }
  // the whole round: a question opened, read to its end, answered, copied, then gone from the record
  await p.evaluate((id) => {
    const S = FORMS.zip.debug;
    S.ask(S.M.waits.find((q) => q.id === id));
  }, FD);
  await rest();
  await pic('5-question');
  const legs = () => p.evaluate(() => document.querySelectorAll('.tag.leg').length);
  for (let n = 0; n < 40 && !(await legs()); n++) {
    await p.evaluate(() => (document.querySelector('.scroll').scrollTop += 90));
    await rest();
  }
  await pic('6-answers');
  await p.focus('.tag.leg');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(900);
  await rest();
  await pic('7-copied');
  o.clip = await p.evaluate(() => navigator.clipboard.readText().catch((e) => String(e)));
  now.record = JSON.parse(JSON.stringify(now.record));
  now.record.waits = now.record.waits.filter((q) => q.id !== FD);
  now.record.made_at = new Date(Date.parse(now.record.made_at) + 3e4).toISOString().slice(0, 19) + 'Z';
  await again();
  await pic('8-answered');
  o.gone = await p.evaluate(() => (document.querySelector('.gone') || {}).textContent || null);
  await p.evaluate(() => FORMS.zip.debug.shut());
  await p.waitForTimeout(500);
  await rest();
  o.left = await p.evaluate((id) => FORMS.zip.debug.M.waits.some((q) => q.id === id), FD);
  await p.evaluate(() => {
    const S = FORMS.zip.debug;
    S.read(S.zs[0], 8);
  });
  await rest();
  await pic('9-explained');
  await p.evaluate(() => (document.querySelector('.scroll').scrollTop += 700));
  await rest();
  await pic('10-explained-on');
  await p.evaluate(() => FORMS.zip.debug.shut());
  await p.waitForTimeout(500);
  await rest();
  await p.evaluate(() => FORMS.zip.debug.host('github'));
  await rest();
  await pic('11-github');
  await p.evaluate(() => FORMS.zip.debug.shut());
  await p.waitForTimeout(500);
  await rest();
  // a record of another form: the scene stays and says why
  now.record = { v: 'observatory-record/v3' };
  await again();
  await pic('12-other-form');
  o.kept = await p.evaluate(() => [FORMS.zip.debug.zs.length, FORMS.zip.debug.trouble]);
  await p.keyboard.press('l');
  await rest();
  await pic('13-list');
}
await visit('phone', 390, 780, round);
await visit('pc', 1440, 844, round);
console.log(JSON.stringify(log, null, 1));
await b.close();
