// The walk through the page. PARTS=home,read limits it. Pictures and log.json come to out/.
import { begin, page, pic, contrasts, done, end, rest, log, records } from './kit.mjs';
import fs from 'fs';
const only = (process.env.PARTS || (fs.existsSync('parts.txt') ? fs.readFileSync('parts.txt', 'utf8').trim() : ''))
    .split(',')
    .filter(Boolean),
  b = await begin();
async function part(name, f, o) {
  if (only.length && !only.includes(name)) return;
  const t = Date.now(),
    p = await page(b, name, o);
  try {
    await f(p);
  } catch (e) {
    p.errs.push(name + ': ' + String(e).slice(0, 300));
  }
  log[name] = { ...(log[name] || {}), s: Math.round((Date.now() - t) / 1000) };
  await done(p);
}
// read from the Worker of kcpalantir-dashboard, origin/main, 2026-12-26 (worker/src/index.js:3)
const POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
async function part0(name, f) {
  if (only.length && !only.includes(name)) return;
  try {
    await f();
  } catch (e) {
    note(name, { errs: [String(e).slice(0, 300)] });
  }
}
const note = (name, o) => (log[name] = { ...(log[name] || {}), ...o });
const zip = (p, key) => p.evaluate((k) => FORMS.zip.debug.zs.findIndex((z) => z.w.key === k), key);
const at0 = (p, i) =>
  p.evaluate((i) => {
    const r = FORMS.zip.debug.zs[i].tag.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + 24];
  }, i);
const read = (p, i, step) =>
  p.evaluate(
    ([i, s]) => {
      const d = FORMS.zip.debug;
      d.read(d.zs[i], s);
    },
    [i, step]
  );
const legs = (p) => p.evaluate(() => document.querySelectorAll('.tag.leg').length);
const scroll = (p, y) =>
  p.evaluate((y) => {
    document.querySelector('.scroll').scrollTop += y;
  }, y);
async function readOn(p) {
  await scroll(p, 8);
  await rest(p);
  for (let n = 0; n < 40 && !(await legs(p)); n++) {
    await scroll(p, 120);
    await rest(p);
  }
}
const close = async (p) => {
  await p.keyboard.press('Escape');
  await rest(p);
};

// is the word on each label beside the name of its step? is anything on home smaller than 13.5 px? what did a word on a label have to give way?
const facts = (p) =>
  p.evaluate(() => {
    const S = FORMS.zip.debug,
      P = S.zs.plan;
    return {
      row: +P.st.toFixed(1),
      beside: S.zs.map((z) => [z.w.title, z.w.cur, +((z.S - 38 * z.u) / P.st - z.w.cur).toFixed(2)]),
      small: S.boxes.filter((b) => b.px < 13.49).map((b) => [b.s, +b.px.toFixed(1)]),
      least: S.boxes.reduce((m, b) => Math.min(m, b.px), 99),
      squeezed: S.zs.filter((z) => z.pull.least < 1).map((z) => [z.w.title, +z.pull.least.toFixed(2)]),
      dom: [...document.querySelectorAll('.f-zip .flag,.f-zip .hem button,.f-zip kbd')]
        .map((e) => parseFloat(getComputedStyle(e).fontSize))
        .filter((x) => x < 13.5)
    };
  });
await part('home', async (p) => {
  await pic(p, 'home');
  note('home', { facts: await facts(p) });
});
// what the note beside the hand says of the small doll, the balloon, a number and a Lead; what the line on the cloth does once he has tried it
await part('note', async (p) => {
  const said = {},
    over = async (name, x, y) => {
      await p.mouse.move(x, y);
      await rest(p);
      said[name] = await p.evaluate(() => {
        const n = document.querySelector('.note');
        return n.hidden ? null : n.textContent;
      });
    };
  const at = await p.evaluate(() => {
    const S = FORMS.zip.debug,
      d = (f) => {
        const o = S.dolls.find(f),
          g = o && o.d.group.position;
        return o && [S.W / 2 + g.x, S.H / 2 - g.y - o.h * 0.4];
      },
      z = S.zs.find((z) => (z.counts || []).length),
      n = z && z.counts[z.counts.length - 1];
    return {
      helper: d((o) => o.j),
      balloon: d((o) => o.worker != null),
      lead: d((o) => !o.j && o.worker == null),
      number: n && [S.W / 2 + n.x, S.H / 2 - n.y]
    };
  });
  for (const k in at) if (at[k]) await over(k, ...at[k]);
  if (at.helper) {
    await p.mouse.click(...at.helper);
    await rest(p);
    said.helperPressed = await p.evaluate(() => [
      FORMS.zip.debug.reading ? 'opened' : 'nothing opened',
      document.querySelector('.note').textContent
    ]);
    await pic(p, 'note');
  }
  const hint = () =>
    p.evaluate(() =>
      FORMS.zip.debug
        .head()
        .tabs.filter((t) => t.hint)
        .map((t) => t.t)
        .join()
    );
  said.hint = [await hint()];
  await p.evaluate(() => document.querySelectorAll('.name')[1].click());
  await rest(p);
  await close(p);
  said.hint.push(await hint());
  const i = await zip(p, 'lc-github-cicd'),
    a = await at0(p, i);
  await p.mouse.move(...a);
  await p.mouse.down();
  await p.mouse.move(a[0], a[1] + 60);
  await p.mouse.up();
  await rest(p);
  said.hint.push(await hint());
  note('note', { said });
});
// the ribbon of the questions of one kind, one of them opened, and back
await part('group', async (p) => {
  await p.click('.asked[data-group]');
  await rest(p);
  await p.waitForTimeout(300);
  await pic(p, 'group');
  const names = await p.evaluate(() => [...document.querySelectorAll('[data-ask]')].map((b) => b.textContent));
  await p.click('[data-ask="q-cap-35cfcb426935a2243b1254662782a6db"]');
  await p.waitForTimeout(400);
  await rest(p);
  await pic(p, 'group-one');
  await readOn(p);
  await p.waitForTimeout(400);
  await pic(p, 'group-answers');
  const n = await legs(p);
  await p.evaluate(() => document.querySelector('[data-all]').click());
  await p.waitForTimeout(400);
  await rest(p);
  note('group', {
    names,
    legs: n,
    afterBack: [await legs(p), await p.evaluate(() => document.querySelectorAll('[data-ask]').length)]
  });
  await pic(p, 'group-back');
});
// the page that he gets first: days after its record, no storage, no network but the libraries
await part(
  'snapshot',
  async (p) => {
    const s = await pic(p, 'snapshot');
    note('snapshot', {
      contrast: await contrasts(p, s),
      head: await p.evaluate(() => {
        const h = FORMS.zip.debug.head();
        return [h.big, h.time, h.time2, h.old, document.title];
      })
    });
    await p.click('.asked');
    await rest(p);
    await readOn(p);
    await p.waitForTimeout(400);
    await pic(p, 'snapshot-late');
  },
  {
    file: 'snapshot.html',
    after: 4320,
    init: "Object.defineProperty(window, 'localStorage', { get() { throw new Error('no storage'); } }); window.fetch = () => { throw new Error('no fetch'); };"
  }
);
await part(
  'w800',
  async (p) => {
    await pic(p, 'home-1440x800');
  },
  { h: 800 }
);
await part(
  'w1920',
  async (p) => {
    await pic(p, 'home-1920x1080');
  },
  { w: 1920, h: 1080 }
);
// windows too small for the whole picture: the zips stand there, never the list by itself; the frame moves; a text is read in the middle; the list opens and closes
for (const [n, w, h] of [
  ['panel', 900, 760],
  ['column', 620, 900],
  ['phone', 390, 780],
  ['lying', 844, 390]
])
  await part(
    'small-' + n,
    async (p) => {
      const at = () =>
          p.evaluate(() => {
            const h = document.getElementById('f'),
              S = FORMS.zip.debug,
              a = document.querySelector('article').getBoundingClientRect(),
              s = document.querySelector('.shut').getBoundingClientRect();
            return {
              list: S.listShown(),
              zips: S.zs.length,
              k: +S.k.toFixed(3),
              stage: [S.W, S.H],
              frame: [h.scrollLeft, h.scrollTop, h.clientWidth, h.clientHeight, h.scrollWidth, h.scrollHeight].map(
                Math.round
              ),
              article: [Math.round(a.left), Math.round(a.right)],
              shut: [Math.round(s.left), Math.round(s.right), Math.round(s.top)]
            };
          }),
        o = { home: await at() };
      await pic(p, 'small-' + n);
      await p.mouse.move(w - 40, 60);
      await p.mouse.down();
      await p.mouse.move(w - 140, 60, { steps: 4 });
      await p.mouse.move(w - 240, 60, { steps: 4 });
      await p.mouse.up();
      await rest(p);
      o.drawn = await at();
      o.nothingOpened = await p.evaluate(() => !FORMS.zip.debug.reading);
      // one press on a button still opens what it stands for
      await p.evaluate(() => (document.getElementById('f').scrollLeft = 0));
      const b = await p.evaluate(() => {
        const r = document.querySelector('.asked').getBoundingClientRect();
        return [r.left + 20, r.top + r.height / 2];
      });
      await p.mouse.click(...b);
      await rest(p);
      o.pressed = await p.evaluate(() => !!FORMS.zip.debug.reading);
      await pic(p, 'small-' + n + '-ask');
      await close(p);
      await read(p, 1, 3);
      await rest(p);
      o.read = await at();
      await pic(p, 'small-' + n + '-read');
      await close(p);
      o.back = await at();
      await p.keyboard.press('l');
      await rest(p);
      o.list = await at();
      await pic(p, 'small-' + n + '-list');
      await p.click('.list .back');
      await rest(p);
      o.after = await at();
      await p.setViewportSize({ width: 1440, height: 844 });
      await p.waitForTimeout(400);
      await rest(p);
      o.large = await at();
      note('small-' + n, o);
    },
    { w, h }
  );
await part('draw', async (p) => {
  const i = await zip(p, 'lc-one-work-form'),
    a = await at0(p, i);
  await p.mouse.move(...a);
  await p.mouse.down();
  await p.mouse.move(a[0], a[1] + 40);
  await p.mouse.move(a[0] + 14, a[1] + 150);
  await rest(p);
  await pic(p, 'drawn');
  await p.mouse.move(a[0], a[1] - 160);
  await rest(p);
  await pic(p, 'strain');
  await p.mouse.up();
});
await part('step', async (p) => {
  await read(p, await zip(p, 'lc-opus56-brain'), 7);
  await rest(p);
  await p.waitForTimeout(300);
  await pic(p, 'step');
  await scroll(p, 620);
  await rest(p);
  await pic(p, 'step-2');
  note('step', {
    over: await p.evaluate(() =>
      [...document.querySelectorAll('article *')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline')
        .map((e) => e.className + ' ' + e.textContent.slice(0, 40))
        .slice(0, 8)
    )
  });
});
// every wait of today: pressed, it opens something that carries its own title
await part('waits', async (p) => {
  const ids = await p.evaluate(() => [...document.querySelectorAll('.asked[data-wait]')].map((b) => b.dataset.wait)),
    opened = {};
  for (const id of ids) {
    await p.click('.asked[data-wait="' + id + '"]');
    await rest(p);
    opened[id] = await p.evaluate(() => document.querySelector('h1.q') && document.querySelector('h1.q').textContent);
    await close(p);
  }
  note('waits', { ofRecord: records.today.waits.length, opened });
});
await part('ask', async (p) => {
  await p.click('.asked[data-wait="q-owner-fd-credential-rotation-remind-20261217"]');
  await rest(p);
  await p.waitForTimeout(300);
  await pic(p, 'wait-words');
  const before = await legs(p);
  await readOn(p);
  await p.waitForTimeout(500);
  await pic(p, 'wait-answers');
  await p.focus('.tag.leg');
  await p.keyboard.press('Enter');
  await rest(p);
  await p.waitForTimeout(600);
  await pic(p, 'wait-copied');
  note('ask', {
    before,
    after: await legs(p),
    clip: await p.evaluate(() => navigator.clipboard.readText().catch((e) => String(e)))
  });
});
await part(
  'stops',
  async (p) => {
    await pic(p, 'stops');
    await p.click('.asked[data-wait="q-unknown-payment"]');
    await rest(p);
    await p.waitForTimeout(300);
    await pic(p, 'wait-wordless');
    await close(p);
    await p.click('.asked[aria-label*="lead-lesson-screen"]');
    await rest(p);
    await p.waitForTimeout(300);
    await pic(p, 'wait-blocked');
  },
  { record: 'stopping' }
);
await part('host', async (p) => {
  await p.click('.host[aria-label^="서버"]');
  await rest(p);
  await p.waitForTimeout(300);
  await pic(p, 'machine');
});
await part('book', async (p) => {
  await p.click('.corner');
  await rest(p);
  await p.waitForTimeout(400);
  await pic(p, 'book');
  await pic(p, 'book-near', { x: 0, y: 640, width: 1440, height: 204 });
  // a sample is pulled up half way over the cloth
  const s = await p.evaluate(() => {
    const r = document.querySelector('.swatch[data-id=sky]').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + 40];
  });
  await p.mouse.move(...s);
  await p.mouse.down();
  await p.mouse.move(s[0], s[1] - 60);
  await p.mouse.move(s[0] - 20, 420);
  await rest(p);
  await pic(p, 'book-pulled');
  await p.mouse.move(s[0], s[1] - 8);
  await p.mouse.up();
  await rest(p);
  note('book', { afterLetGo: await p.evaluate(() => FORMS.zip.debug.wish.sample) });
});
// every sample, and on each the contrast of every line as the picture shows it
await part('contrast', async (p) => {
  const o = {};
  for (const id of await p.evaluate(() =>
    [...document.querySelectorAll('.swatch:not(.dye)')].map((b) => b.dataset.id)
  )) {
    await p.evaluate((id) => FORMS.zip.debug.setWish({ sample: id }), id);
    await rest(p);
    o[id] = await contrasts(p, await pic(p, 'cloth-' + id));
    note('contrast', { cloths: o });
  }
});
await part('cloths', async (p) => {
  await p.click('.corner');
  await rest(p);
  const r = await p.evaluate(() => {
    const r = document.querySelector('.swatch.dye').getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  });
  await p.mouse.move(r[0] + r[2] * 0.82, r[1] + r[3] * 0.62);
  await p.mouse.down();
  await p.mouse.up();
  await rest(p);
  await pic(p, 'cloth-mixed-open');
  await close(p);
  await p.waitForTimeout(300);
  await rest(p);
  await pic(p, 'cloth-mixed');
  note('cloths', {
    wish: await p.evaluate(() => FORMS.zip.debug.wish),
    dress: await p.evaluate(() => FORMS.zip.debug.dress)
  });
});
// rolled, unrolled, put into another order, larger writing, and all of it carried over by the code
await part('arrange', async (p) => {
  const names = () => p.evaluate(() => FORMS.zip.debug.M.open.map((w) => w.key)),
    first = await names();
  await p.click('.roll');
  await rest(p);
  const unrolled = await names();
  await p.click('.corner');
  await rest(p);
  await p.focus('.name');
  await p.keyboard.press('ArrowRight');
  await rest(p);
  const moved = await names();
  await p.evaluate(() => document.querySelectorAll('.name')[2].click());
  await rest(p);
  const rolled = await names();
  await p.click('[data-size="2"]');
  await rest(p);
  note('arrange', {
    frames: await p.evaluate(async () => {
      const a = FORMS.zip.debug.frames;
      await new Promise((r) => setTimeout(r, 3000));
      return FORMS.zip.debug.frames - a;
    })
  });
  await pic(p, 'arranged-open');
  const code = await p.evaluate(() => document.querySelector('.code').textContent);
  await close(p);
  await p.waitForTimeout(300);
  await rest(p);
  await pic(p, 'arranged');
  note('arrange', { first, unrolled, moved, rolled, code });
});
await part(
  'stale',
  async (p) => {
    await pic(p, 'stale');
    await p.click('.host[aria-label^="서버"]');
    await rest(p);
    await p.waitForTimeout(300);
    await pic(p, 'stale-machine');
  },
  { record: 'stale', after: 190 }
);
await part(
  'empty',
  async (p) => {
    await pic(p, 'empty');
  },
  { record: 'empty' }
);
await part(
  'sixteen',
  async (p) => {
    await pic(p, 'sixteen');
  },
  { record: 'sixteen' }
);
await part(
  'refused',
  async (p) => {
    await pic(p, 'refused');
  },
  {
    patch: (r) => {
      r.v = 'observatory-record/v3';
    }
  }
);
await part('list', async (p) => {
  await p.keyboard.press('l');
  await rest(p);
  await pic(p, 'list');
});
// with movement: at rest nothing is drawn; a doll moves when the hand passes; a new record lets the slider travel, then all is at rest again
await part(
  'motion',
  async (p) => {
    const frames = () => p.evaluate(() => FORMS.zip.debug.frames),
      o = {};
    await p.waitForTimeout(2500);
    await rest(p);
    let f = await frames();
    await p.waitForTimeout(3000);
    o.framesIn3sAtRest = (await frames()) - f;
    const d = await p.evaluate(() => {
      const s = FORMS.zip.debug,
        g = s.dolls[0].d.group.position;
      return [s.W / 2 + g.x, s.H / 2 - g.y - 40];
    });
    f = await frames();
    await p.mouse.move(...d);
    await p.waitForTimeout(1200);
    o.framesWhenPassed = (await frames()) - f;
    o.awake = await p.evaluate(() => FORMS.zip.debug.dolls.filter((x) => x.awake > 0).length);
    await p.mouse.move(700, 130);
    await p.waitForTimeout(6000);
    await rest(p);
    const i = await zip(p, 'lc-github-cicd'),
      S = () =>
        p.evaluate((i) => {
          const z = FORMS.zip.debug.zs[i];
          return [Math.round(z.S), Math.round(z.S0), z.w.cur];
        }, i);
    o.before = await S();
    o.taken = await p.evaluate((r) => FORMS.zip.feed(r), records.next);
    await p.waitForTimeout(250);
    o.underWay = await S();
    await p.waitForTimeout(9000);
    await rest(p);
    o.after = await S();
    o.again = await p.evaluate((r) => FORMS.zip.feed(r), records.next);
    f = await frames();
    await p.waitForTimeout(3000);
    o.framesIn3sAfter = (await frames()) - f;
    await p.click('.corner');
    await p.waitForTimeout(700);
    await pic(p, 'book-on-its-way');
    await rest(p);
    await p.click('.swatch[data-id=pine]');
    await p.waitForTimeout(1200);
    await pic(p, 'cloth-on-its-way');
    await rest(p);
    o.worn = await p.evaluate(() => FORMS.zip.debug.wish.sample);
    o.draw = await p.evaluate(() => {
      const r = FORMS.zip.debug.renderer.info;
      return { calls: r.render.calls, triangles: r.render.triangles };
    });
    o.left = await p.evaluate(() => {
      const h = document.getElementById('f');
      FORMS.zip.unmount();
      return h.children.length;
    });
    note('motion', o);
  },
  { still: false }
);
// the page as the site would serve it: every file from one host, under the site's own policy, the record loaded from an address
await part0('local', async () => {
  const c = await b.newContext({ viewport: { width: 1440, height: 844 }, reducedMotion: 'reduce' }),
    asked = [],
    errs = [],
    types = {
      html: 'text/html; charset=utf-8',
      js: 'text/javascript',
      css: 'text/css',
      json: 'application/json',
      woff2: 'font/woff2'
    };
  let record = records.today;
  await c.route('**/*', (r) => {
    const u = new URL(r.request().url()),
      f = 'site' + (u.pathname === '/' ? '/index.html' : u.pathname);
    asked.push(u.host);
    if (u.host !== 'page.local') return r.abort();
    if (u.pathname === '/record.json') return r.fulfill({ body: JSON.stringify(record), contentType: types.json });
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({
      body: fs.readFileSync(f),
      headers: { 'content-type': types[f.split('.').pop()], 'content-security-policy': POLICY }
    });
  });
  const p = await c.newPage(),
    made = Date.parse(records.today.made_at) + 12e4;
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript(
    'const real = Date.now.bind(Date), shift = ' + made + ' - real(); Date.now = () => real() + shift;'
  );
  await p.goto('http://page.local/');
  await p.waitForFunction(() => window.FORMS && FORMS.zip.debug && FORMS.zip.debug.record, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await rest(Object.assign(p, { errs }));
  await pic(p, 'local');
  const act = () => p.evaluate(() => FORMS.zip.debug.M.end),
    before = await act();
  record = records.next;
  await p.evaluate(() => FORMS.zip.debug.load());
  await rest(p);
  note('local', {
    hosts: [...new Set(asked)],
    requests: asked.length,
    fonts: await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length),
    newRecordTaken: (await act()) > before,
    errs
  });
  await c.close();
});
await end(b);
