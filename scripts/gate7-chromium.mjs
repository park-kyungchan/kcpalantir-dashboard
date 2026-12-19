#!/usr/bin/env node
/**
 * Gate 7A — Zero-dependency Headless Chromium CDP runtime verifier
 * (MF-04, MF-05, MF-08, MF-12, SF-01, SF-02, SF-06, SF-07, SF-08).
 * Uses Node v22+/v24 built-in fetch + WebSocket directly against Chromium.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_WEB = path.join(ROOT, 'dist', 'web');
const OFFLINE_HTML = path.join(ROOT, 'dist', 'kc-01-orbital-diorama-globe.html');
const FALLBACK_SNAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'snapshot.fallback.json'), 'utf8'));

function parseArgs(argv) {
  const out = { requireBrowser: false, screenshotDir: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--require-browser') out.requireBrowser = true;
    else if (argv[i] === '--screenshot-dir' && argv[i + 1]) {
      out.screenshotDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return out;
}

function findChromium() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const cacheDirs = [
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    '/root/.cache',
    '/ms-playwright',
  ];
  for (const base of cacheDirs) {
    if (!fs.existsSync(base)) continue;
    const entries = fs.readdirSync(base).sort().reverse();
    for (const ent of entries) {
      if (ent === 'ms-playwright') {
        const sub = path.join(base, ent);
        for (const s of fs.readdirSync(sub).sort().reverse()) {
          if (!s.startsWith('chromium-')) continue;
          const p1 = path.join(sub, s, 'chrome-linux64', 'chrome');
          if (fs.existsSync(p1)) return p1;
        }
        continue;
      }
      if (!ent.startsWith('chromium-')) continue;
      const p1 = path.join(base, ent, 'chrome-linux64', 'chrome');
      const p2 = path.join(base, ent, 'chrome-linux', 'chrome');
      if (fs.existsSync(p1)) return p1;
      if (fs.existsSync(p2)) return p2;
    }
  }
  return null;
}

function makeFixture(base, overrides) {
  const copy = JSON.parse(JSON.stringify(base));
  copy.generated_at = overrides.generated_at ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  copy.freshness_sla_seconds = overrides.freshness_sla_seconds ?? 120;
  copy.ontology_schema.live_version = overrides.live_version;
  copy.counter_kpis.units_owing_use.canonical_count = overrides.owing_use;
  copy.live_metrics.action_log_1h.refused = overrides.refused;
  copy.snapshot_rev = overrides.snapshot_rev ?? (2000000000 + overrides.live_version);
  return copy;
}

function startStaticServer(getSnapshotResponse, getAppJs) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/api/v1/snapshot') {
        const r = getSnapshotResponse();
        if (r.delayMs) {
          setTimeout(() => {
            res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
            res.end(r.body);
          }, r.delayMs);
          return;
        }
        res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(r.body);
        return;
      }
      if (urlPath === '/app.js' && getAppJs) {
        res.writeHead(200, { 'content-type': mime['.js'], 'cache-control': 'no-store' });
        res.end(getAppJs());
        return;
      }
      const target = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.join(DIST_WEB, target);
      if (!full.startsWith(DIST_WEB) || !fs.existsSync(full)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'content-type': mime[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(fs.readFileSync(full));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, timer } = this.pending.get(msg.id);
        clearTimeout(timer);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.events.get(msg.method) || [];
        handlers.forEach((fn) => fn(msg.params));
      }
    });
  }
  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }
  send(method, params = {}, timeoutMs = 15000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression, awaitPromise = true) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (res.exceptionDetails) {
      throw new Error('JS eval exception: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result ? res.result.value : undefined;
  }
  close() {
    for (const [, p] of this.pending) clearTimeout(p.timer);
    this.pending.clear();
    try { this.ws.close(); } catch (_) {}
  }
}

async function waitForPort(proc) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chromium DevTools startup timeout')), 15000);
    proc.stderr.on('data', (chunk) => {
      buf += String(chunk);
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited early with code ${code}: ${buf.slice(-400)}`));
    });
  });
}

async function createPage(browserWsBase, width, height, initScript = null, reducedMotion = 'no-preference') {
  const port = new URL(browserWsBase).port;
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = new CDPClient(target.webSocketDebuggerUrl);
  await cdp.ready;

  const pageErrors = [];
  const consoleErrors = [];
  const blockedExternalRequests = [];

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  // Hard-block all non-loopback HTTP/HTTPS requests via CDP Fetch interception (MF-05)
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'http://*' }, { urlPattern: 'https://*' }] });
  cdp.on('Fetch.requestPaused', (p) => {
    const u = p.request?.url || '';
    if (u.startsWith('http://127.0.0.1:')) {
      cdp.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    } else {
      blockedExternalRequests.push(u);
      cdp.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    }
  });

  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion }] });

  cdp.on('Runtime.exceptionThrown', (p) => {
    const desc = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception';
    pageErrors.push(desc);
  });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
  });

  if (initScript) {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
  }

  return {
    cdp,
    targetId: target.id,
    pageErrors,
    consoleErrors,
    externalRequests: blockedExternalRequests,
    close: async () => {
      cdp.close();
      await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
    },
  };
}

async function waitFrames(cdp, minFrames = 3) {
  await cdp.eval(`new Promise((resolve) => {
    const start = Date.now();
    function tick() {
      const dbg = window.__KC_DEBUG__;
      if (dbg && (dbg.completedFrames >= ${minFrames} || dbg.lastError)) return resolve(dbg);
      if (Date.now() - start > 6000) return resolve(dbg || null);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })`);
}

async function measureCanvasComposited(cdp) {
  return cdp.eval(`(() => {
    const c = document.getElementById('orbital-canvas');
    const bgHex = document.documentElement.getAttribute('data-theme') === 'light' ? '#ece7db' : '#060a14';
    const tmp = document.createElement('canvas');
    tmp.width = c.width;
    tmp.height = c.height;
    const tctx = tmp.getContext('2d');
    tctx.fillStyle = bgHex;
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    tctx.drawImage(c, 0, 0);
    const data = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
    const bgR = parseInt(bgHex.slice(1,3), 16);
    const bgG = parseInt(bgHex.slice(3,5), 16);
    const bgB = parseInt(bgHex.slice(5,7), 16);

    const w = tmp.width, h = tmp.height;
    const x0 = Math.floor(w * 0.2), x1 = Math.floor(w * 0.8);
    const y0 = Math.floor(h * 0.2), y1 = Math.floor(h * 0.8);
    let total = 0, nonBg = 0, sumL = 0, sumL2 = 0;
    const buckets = new Set();
    const rawData = c.getContext('2d').getImageData(0, 0, w, h).data;

    for (let y = y0; y < y1; y += 2) {
      for (let x = x0; x < x1; x += 2) {
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i+1], b = data[i+2];
        const a = rawData[i+3];
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist > 28) {
          nonBg++;
          if (a > 120) buckets.add((r >> 6) + ',' + (g >> 6) + ',' + (b >> 6));
        }
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sumL += luma;
        sumL2 += luma * luma;
        total++;
      }
    }
    const mean = sumL / total;
    const lumaVariance = sumL2 / total - mean * mean;
    return {
      nonBgRatio: nonBg / total,
      lumaVariance,
      distinctBuckets: buckets.size,
      bgHex,
    };
  })()`);
}

async function checkGeometry(cdp, width, height, minX = 40, maxX = width - 40, minY = 85, maxY = height - 70, checkOverlap = true) {
  return cdp.eval(`(() => {
    const entries = Array.from(KC.state.projected.entries()).map(([id, p]) => ({ id, ...p }));
    const bad = entries.filter(e => !Number.isFinite(e.sx) || !Number.isFinite(e.sy) || !Number.isFinite(e.hitRadius) || e.sx < ${minX} || e.sx > ${maxX} || e.sy < ${minY} || e.sy > ${maxY});
    const overlaps = [];
    if (${checkOverlap}) {
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const a = entries[i], b = entries[j];
          const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
          if (d < a.hitRadius + b.hitRadius) {
            overlaps.push({ a: a.id, b: b.id, dist: +d.toFixed(1), req: +(a.hitRadius + b.hitRadius).toFixed(1) });
          }
        }
      }
    }
    return { count: entries.length, outOfBounds: bad, overlaps };
  })()`);
}

async function saveShot(cdp, outPath) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
}

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAIL: ' + msg);
}

// Shared positive/negative core assertion used by BOTH real runs and negative fault proofs (MF-04)
function assertCoreResult(label, dbg, px, geom, pageErrors, consoleErrors, externalRequests) {
  assert(dbg && !dbg.lastError, `${label}: render error: ${dbg?.lastError}`);
  assert(pageErrors.length === 0, `${label}: pageErrors=${JSON.stringify(pageErrors)}`);
  assert(consoleErrors.length === 0, `${label}: consoleErrors=${JSON.stringify(consoleErrors)}`);
  assert(externalRequests.length === 0, `${label}: externalRequests=${JSON.stringify(externalRequests)}`);
  assert(dbg.projectedCount === 21, `${label}: projectedCount=${dbg.projectedCount}`);
  assert(dbg.renderedNodeCount === 21, `${label}: renderedNodeCount=${dbg.renderedNodeCount}`);
  assert(dbg.renderedEdgeCount === 40, `${label}: renderedEdgeCount=${dbg.renderedEdgeCount}`);
  assert(dbg.completedFrames >= 3, `${label}: completedFrames=${dbg.completedFrames}`);
  assert(geom.outOfBounds.length === 0, `${label}: outOfBounds=${JSON.stringify(geom.outOfBounds)}`);
  assert(geom.overlaps.length === 0, `${label}: overlaps=${JSON.stringify(geom.overlaps)}`);
  assert(px.nonBgRatio >= 0.035, `${label}: nonBgRatio=${px.nonBgRatio.toFixed(4)} < 0.035`);
  assert(px.lumaVariance >= 120, `${label}: lumaVariance=${px.lumaVariance.toFixed(1)} < 120`);
  assert(px.distinctBuckets >= 4, `${label}: distinctBuckets=${px.distinctBuckets} < 4`);
}

async function runCoreChecks(baseUrl, wsBase, width, height, shotPath, label, failShotDir) {
  const p = await createPage(wsBase, width, height, `localStorage.setItem('kc01_theme_v2','dark');`);
  try {
    await p.cdp.send('Page.navigate', { url: baseUrl });
    await waitFrames(p.cdp, 4);
    const dbg = await p.cdp.eval('window.__KC_DEBUG__');
    const geom = await checkGeometry(p.cdp, width, height);
    const px = await measureCanvasComposited(p.cdp);
    assertCoreResult(label, dbg, px, geom, p.pageErrors, p.consoleErrors, p.externalRequests);

    if (shotPath) {
      await p.cdp.eval(`KC.state.autoOrbit = false; KC.state.yaw = 0; KC.state.targetYaw = 0; KC.engine3d.drawScene();`);
      await waitFrames(p.cdp, dbg.completedFrames + 1);
      await saveShot(p.cdp, shotPath);
    }
    return { dbg, px, geom };
  } catch (err) {
    if (failShotDir) {
      await saveShot(p.cdp, path.join(failShotDir, `fail-${label}.png`)).catch(() => {});
    }
    throw err;
  } finally {
    await p.close();
  }
}

async function runInteractiveAndLiveTests(wsBase, fixtureState, baseUrl, shotDir) {
  const initLive = `
    window.KC_FORCE_LIVE = true;
    localStorage.setItem('kc01_theme_v2','dark');
    window.__KC_TEXTS__ = [];
    window.__KC_STROKES__ = [];
    const _origFillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      window.__KC_TEXTS__.push(String(text));
      return _origFillText.call(this, text, x, y, maxWidth);
    };
    const _origStroke = CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke = function (...args) {
      window.__KC_STROKES__.push({ color: String(this.strokeStyle), width: this.lineWidth });
      return _origStroke.apply(this, args);
    };
  `;
  const p = await createPage(wsBase, 1280, 720, initLive);
  try {
    fixtureState.mode = 'v55';
    await p.cdp.send('Page.navigate', { url: baseUrl });
    await waitFrames(p.cdp, 4);
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    await waitFrames(p.cdp, 6);

    // MF-05: Fixture A (work@55, owing_use=11, refused=3)
    const hudA = await p.cdp.eval(`document.getElementById('hud-live-label').textContent`);
    assert(hudA.includes('LIVE KV') && hudA.includes('work@55'), `Fixture A HUD mismatch: ${hudA}`);
    assert((await p.cdp.eval(`document.getElementById('ont-strip-owing').textContent`)) === '11', 'Fixture A owing_use mismatch');
    assert((await p.cdp.eval(`document.getElementById('ont-strip-refused').textContent`)) === '3', 'Fixture A refused mismatch');

    // Hover nameplate (SF-01: .is-visible, aria-hidden="false", opacity > 0.8)
    await p.cdp.eval(`KC.state.autoOrbit = false; KC.state.yaw = 0; KC.state.targetYaw = 0; KC.engine3d.drawScene();`);
    const pt = await p.cdp.eval(`(() => { const q = KC.state.projected.get('ont-semantic-model'); return { x: q.sx, y: q.sy }; })()`);
    await p.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
    await new Promise((r) => setTimeout(r, 200));
    const hoverA = await p.cdp.eval(`(() => {
      const el = document.getElementById('hover-plate');
      return {
        vis: el.classList.contains('is-visible'),
        hidden: el.getAttribute('aria-hidden'),
        opacity: parseFloat(getComputedStyle(el).opacity || '0'),
        name: document.getElementById('hp-name').textContent,
        metric: document.getElementById('hp-metric-val').textContent,
      };
    })()`);
    assert(hoverA.vis && hoverA.hidden === 'false' && hoverA.opacity > 0.8, `Hover not visible/opaque: ${JSON.stringify(hoverA)}`);
    assert(hoverA.name.includes('work@55'), `Hover name not updated to work@55: ${hoverA.name}`);
    assert(!hoverA.metric.includes('{{') && !hoverA.metric.includes('[object Object]'), `Bad hover metric: ${hoverA.metric}`);

    // Click to open Reading Stage on ont-semantic-model
    await p.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await p.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await new Promise((r) => setTimeout(r, 320));
    // Snap spring targets for deterministic bounds check (MF-12)
    await p.cdp.eval(`
      KC.state.stageShiftRatio = KC.state.targetStageShiftRatio;
      KC.state.zoom = KC.state.targetZoom;
      KC.state.focusX = KC.state.targetFocusX;
      KC.state.focusY = KC.state.targetFocusY;
      KC.state.focusZ = KC.state.targetFocusZ;
      KC.engine3d.drawScene();
    `);
    const readerBox = await p.cdp.eval(`(() => {
      const r = document.getElementById('reading-stage').getBoundingClientRect();
      return { left: r.left, width: r.width };
    })()`);
    const readerGeom = await checkGeometry(p.cdp, 1280, 720, 12, Math.floor(readerBox.left - 8), 75, 650, false);
    assert(readerGeom.outOfBounds.length === 0, `Reader-open outOfBounds (MF-12): ${JSON.stringify(readerGeom.outOfBounds)} readerLeft=${readerBox.left}`);

    const rsA = await p.cdp.eval(`(() => {
      const rs = document.getElementById('reading-stage');
      return {
        open: rs.classList.contains('is-open'),
        hidden: rs.getAttribute('aria-hidden'),
        title: document.getElementById('rs-title').textContent,
        hasPillars: Boolean(rs.querySelector('.ontology-pillars')),
        bodyText: rs.textContent,
      };
    })()`);
    assert(rsA.open && rsA.hidden === 'false' && rsA.hasPillars, `Reading Stage invalid`);
    assert(rsA.title.includes('work@55'), `Reading Stage title mismatch: ${rsA.title}`);
    assert(!rsA.bodyText.includes('{{') && !rsA.bodyText.includes('[object Object]'), 'Reading Stage unresolved token or [object Object]');
    if (shotDir) {
      await saveShot(p.cdp, path.join(shotDir, 'kc-v2-reader-1280x720.png'));
    }

    // MF-05: Fixture B (work@56, owing_use=29, refused=9) — deterministic await fetchNow() + verify HUD, sub-strip, Reading Stage, Hover, AND real Canvas fillText()!
    fixtureState.mode = 'v56';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    const hudB = await p.cdp.eval(`document.getElementById('hud-live-label').textContent`);
    assert(hudB.includes('work@56'), `Fixture B HUD mismatch: ${hudB}`);
    assert((await p.cdp.eval(`document.getElementById('ont-strip-owing').textContent`)) === '29', 'Fixture B owing_use mismatch');
    assert((await p.cdp.eval(`document.getElementById('ont-strip-refused').textContent`)) === '9', 'Fixture B refused mismatch');
    assert((await p.cdp.eval(`document.getElementById('rs-title').textContent`)).includes('work@56'), 'Fixture B Reading Stage title did not update');

    // Hover check (unhovered -> draw real canvas label pill -> hover -> check hover nameplate)
    await p.cdp.eval(`
      KC.state.hoveredNodeId = null;
      window.__KC_TEXTS__.length = 0;
      KC.engine3d.drawScene();
    `);
    const canvasTexts = await p.cdp.eval(`window.__KC_TEXTS__.slice()`);
    assert(canvasTexts.some((t) => t.includes('work@56')), `Fixture B Canvas fillText() did not render work@56! texts=${JSON.stringify(canvasTexts.slice(0, 10))}`);

    await p.cdp.eval(`
      KC.state.hoveredNodeId = 'ont-semantic-model';
      KC.engine3d.updateHoverNameplate();
    `);
    assert((await p.cdp.eval(`document.getElementById('hp-name').textContent`)).includes('work@56'), 'Fixture B Hover nameplate did not update');
    await p.cdp.eval(`KC.state.hoveredNodeId = null; KC.engine3d.updateHoverNameplate();`);

    // MF-05 / SF-08: Reject out-of-order older revision (work@55 rev < work@56 rev)
    fixtureState.mode = 'v55';
    const appliedOld = await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert(appliedOld === false, 'Stale older revision should be rejected');
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('work@56'), 'Older revision overwrote work@56');

    // Legacy ID alias open test (MF-08)
    await p.cdp.eval(`KC.reader.openNodeReader('work54-criteria', 1)`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.selectedNodeId`)) === 'work-criteria', 'Legacy ID did not resolve to work-criteria');

    // Tabs 2 & 3 + Concept Atlas (52 terms) + SF-04 live snapshot refresh while Atlas is open
    await p.cdp.eval(`document.querySelector('[data-rtab="2"]').click(); document.querySelector('[data-rtab="3"]').click(); document.getElementById('btn-atlas').click();`);
    const atlasCount = await p.cdp.eval(`document.querySelectorAll('#atlas-grid .term-card').length`);
    assert(atlasCount === 52, `Concept Atlas expected 52 cards, got ${atlasCount}`);
    // Verify Concept Atlas updates dynamic node jump button labels when snapshot advances
    const atlasHasV56 = await p.cdp.eval(`document.getElementById('atlas-grid').textContent.includes('work@56')`);
    assert(atlasHasV56, 'Concept Atlas did not render work@56 node jump labels');
    fixtureState.mode = 'v57';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    const atlasHasV57 = await p.cdp.eval(`document.getElementById('atlas-grid').textContent.includes('work@57')`);
    assert(atlasHasV57, 'Open Concept Atlas did not refresh dynamically to work@57 (SF-04)');
    await p.cdp.eval(`document.getElementById('btn-atlas-close').click(); document.getElementById('btn-rs-close').click();`);

    // Layer Filter pills
    await p.cdp.eval(`document.querySelector('[data-layer-filter="l3"]').click()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.activeLayer`)) === 'l3', 'Layer filter l3 failed');
    await p.cdp.eval(`document.querySelector('[data-layer-filter="ALL"]').click()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.activeLayer`)) === 'ALL', 'Layer filter ALL reset failed');

    // Deterministic S1..S7 step-by-step exact badge + directional edges check (MF-08, SF-02)
    for (const sc of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']) {
      await p.cdp.eval(`document.querySelector('[data-mode="${sc}"]').click()`);
      const len = await p.cdp.eval(`KC.SCENARIOS['${sc}'].steps.length`);
      for (let i = 0; i < len; i += 1) {
        const check = await p.cdp.eval(`(() => {
          const badge = document.getElementById('sc-step-badge').textContent;
          const step = KC.engine3d.getActiveScenarioStep();
          const allEdgesValid = step.edges.every(([a, b]) => KC.EDGES.some(e => e.from === a && e.to === b));
          const allNodesValid = step.nodes.every(nid => Boolean(KC.NODE_MAP[nid]));
          return { badge, allEdgesValid, allNodesValid, edgeCount: step.edges.length };
        })()`);
        assert(check.badge === `${sc} · ${i + 1}/${len}`, `Scenario ${sc} exact badge mismatch: got ${check.badge}`);
        assert(check.allEdgesValid && check.allNodesValid && check.edgeCount > 0, `Scenario ${sc}[${i}] invalid highlight graph: ${JSON.stringify(check)}`);
        await p.cdp.eval(`document.getElementById('btn-sc-next').click()`);
      }
    }
    await p.cdp.eval(`document.querySelector('[data-mode="LIVE"]').click()`);

    // What-if 3x node statuses AND independent canvas edge highlight strokes (MF-08)
    for (const [btnId, nodeId, expectedKind, expectedColorExpr, minWidth] of [
      ['sim-pc', 'local-pc-workers', 'err', 'pal.err', 2.0],
      ['sim-g1', 'work-criteria', 'err', 'pal.err', 2.3],
      ['sim-rb', 'sqlite-rollback', 'warn', 'pal.warn', 2.5],
    ]) {
      const check = await p.cdp.eval(`(() => {
        window.__KC_STROKES__.length = 0;
        document.getElementById('${btnId}').click();
        KC.engine3d.drawScene();
        const pal = KC.engine3d.themeColors();
        const target = (${expectedColorExpr}).toLowerCase();
        const matchedStroke = window.__KC_STROKES__.some(s => s.color.toLowerCase() === target && s.width >= ${minWidth});
        const statusKind = KC.bindings.evalStatus(KC.NODE_MAP['${nodeId}'], KC.snap, KC.state.sim).kind;
        document.getElementById('${btnId}').click();
        return { matchedStroke, statusKind };
      })()`);
      assert(check.statusKind === expectedKind && check.matchedStroke, `Independent What-if ${btnId} failed: ${JSON.stringify(check)}`);
    }

    // Light theme smoke
    await p.cdp.eval(`document.getElementById('btn-theme').click()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.theme`)) === 'light', 'Theme switch light failed');
    await waitFrames(p.cdp, 15);
    await p.cdp.eval(`document.getElementById('btn-theme').click()`);

    // SF-08: Exact SLA timer auto-transition (1s SLA -> auto stale=true after ~1.25s without manual call)
    fixtureState.mode = 'short_sla_fresh_then_expire';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterStale`)) === false, 'Fresh 1s-SLA snapshot should start fresh');
    await new Promise((r) => setTimeout(r, 1300));
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterStale`)) === true, '1s-SLA snapshot did not auto-expire to stale=true!');

    // MF-05: Non-string generated_at (e.g. array) must be rejected and preserve previous snapshot
    const badGen = makeFixture(FALLBACK_SNAP, { live_version: 99, owing_use: 1, refused: 0, snapshot_rev: 2000000099 });
    badGen.generated_at = ['2026-12-19T00:00:00Z'];
    const rejectedArr = await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.applySnapshot(${JSON.stringify(badGen)})`);
    assert(rejectedArr === false && (await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === true, 'Array generated_at was NOT rejected!');
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('work@57'), 'Bad generated_at overwrote previous snapshot!');

    // Invalid schema HTTP 200 -> fetchError (MF-05)
    fixtureState.mode = 'invalid200';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === true, 'Invalid schema HTTP 200 did not trigger fetchError!');

    // Recover clean state, then verify HTTP 200 JSON null -> fetchError (MF-05)
    fixtureState.mode = 'v58';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === false, 'Recovery to v58 failed');
    fixtureState.mode = 'null200';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === true, 'HTTP 200 JSON null did not trigger fetchError!');

    // Recover clean state, then verify HTTP 500 -> fetchError independently
    fixtureState.mode = 'v59';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === false, 'Recovery to v59 failed');
    fixtureState.mode = 'http500';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === true, 'HTTP 500 fetchError not flagged');
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('REFRESH ERROR'), 'HTTP 500 HUD label mismatch');

    // SF-08: Delayed older HTTP 500 must NOT overwrite newer successful snapshot
    fixtureState.mode = 'delayed500';
    const pSlow = p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    await new Promise((r) => setTimeout(r, 40));
    fixtureState.mode = 'v60';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    await pSlow;
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterFetchError`)) === false, 'Late older HTTP 500 clobbered newer v60 success!');
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('work@60'), 'HUD lost work@60 after late HTTP 500');

    // HTTP 401 -> sticky authExpired (subsequent valid applySnapshot must NOT clear authExpired!)
    fixtureState.mode = 'http401';
    await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.fetchNow()`);
    assert((await p.cdp.eval(`window.__KC_DEBUG__.adapterAuthExpired`)) === true, 'HTTP 401 authExpired not flagged');
    const afterAuth = await p.cdp.eval(`window.KC_DASHBOARD_ADAPTER.applySnapshot(${JSON.stringify(makeFixture(FALLBACK_SNAP, { live_version: 61, owing_use: 1, refused: 0, snapshot_rev: 2000000061 }))})`);
    assert(afterAuth === false && (await p.cdp.eval(`window.__KC_DEBUG__.adapterAuthExpired`)) === true, 'authExpired was cleared by late snapshot!');
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('AUTH EXPIRED'), 'HTTP 401 HUD label mismatch');

    assert(p.pageErrors.length === 0, `Interactive pageErrors=${JSON.stringify(p.pageErrors)}`);
    assert(p.consoleErrors.length === 0, `Interactive consoleErrors=${JSON.stringify(p.consoleErrors)}`);
    assert(p.externalRequests.length === 0, `Interactive externalRequests=${JSON.stringify(p.externalRequests)}`);
  } catch (err) {
    if (shotDir) await saveShot(p.cdp, path.join(shotDir, 'fail-interactive.png')).catch(() => {});
    throw err;
  } finally {
    await p.close();
  }
}

async function runReducedMotionCheck(baseUrl, wsBase, failShotDir) {
  const p = await createPage(wsBase, 1280, 720, `localStorage.setItem('kc01_theme_v2','dark');`, 'reduce');
  try {
    await p.cdp.send('Page.navigate', { url: baseUrl });
    await waitFrames(p.cdp, 3);
    const info = await p.cdp.eval(`({ rm: KC.REDUCED_MOTION, auto: KC.state.autoOrbit, dbg: window.__KC_DEBUG__ })`);
    assert(info.rm === true && info.auto === false && info.dbg.renderedNodeCount === 21, `Reduced-motion check failed: ${JSON.stringify(info)}`);
    assert(p.pageErrors.length === 0 && p.consoleErrors.length === 0, 'Reduced-motion errors');
  } catch (err) {
    if (failShotDir) await saveShot(p.cdp, path.join(failShotDir, 'fail-reduced-motion.png')).catch(() => {});
    throw err;
  } finally {
    await p.close();
  }
}

async function runNegativeFaultProof(wsBase, modeName, patchFn) {
  const realAppJs = fs.readFileSync(path.join(DIST_WEB, 'app.js'), 'utf8');
  const patched = patchFn(realAppJs);
  assert(patched !== realAppJs, `Fault patch ${modeName} did not modify app.js`);
  const { server, baseUrl } = await startStaticServer(
    () => ({ status: 200, body: JSON.stringify(FALLBACK_SNAP) }),
    () => patched
  );
  const p = await createPage(wsBase, 1280, 720);
  let failedAsExpected = false;
  try {
    await p.cdp.send('Page.navigate', { url: baseUrl });
    await waitFrames(p.cdp, 4);
    const dbg = await p.cdp.eval('window.__KC_DEBUG__');
    const px = await measureCanvasComposited(p.cdp);
    const geom = await checkGeometry(p.cdp, 1280, 720);
    // Run the EXACT SAME core assertion — MUST throw on every injected fault (MF-04)!
    try {
      assertCoreResult(`fault-${modeName}`, dbg, px, geom, p.pageErrors, p.consoleErrors, p.externalRequests);
    } catch (_expectedErr) {
      failedAsExpected = true;
    }
    if (modeName === 'reference-error') {
      const bannerFlag = await p.cdp.eval(`document.getElementById('render-error-banner')?.getAttribute('data-render-error')`);
      assert(bannerFlag === '1' && p.pageErrors.length >= 1, `reference-error banner missing: flag=${bannerFlag}`);
    }
    assert(failedAsExpected, `Negative regression ${modeName} unexpectedly PASSED assertCoreResult!`);
  } finally {
    await p.close();
    server.close();
  }
}

async function runOfflineBundleCheck(wsBase, failShotDir) {
  const p = await createPage(wsBase, 1280, 720, `localStorage.setItem('kc01_theme_v2','dark');`);
  try {
    await p.cdp.send('Page.navigate', { url: 'file://' + OFFLINE_HTML });
    await waitFrames(p.cdp, 4);
    const dbg = await p.cdp.eval('window.__KC_DEBUG__');
    assert(dbg && !dbg.lastError, `Offline bundle error: ${dbg?.lastError}`);
    assert(dbg.projectedCount === 21 && dbg.renderedNodeCount === 21 && dbg.renderedEdgeCount === 40, `Offline counts mismatch: ${JSON.stringify(dbg)}`);
    assert((await p.cdp.eval(`document.getElementById('hud-live-label').textContent`)).includes('OFFLINE FALLBACK'), 'Offline label missing');
    assert(p.pageErrors.length === 0 && p.consoleErrors.length === 0 && p.externalRequests.length === 0, 'Offline errors or external requests');
  } catch (err) {
    if (failShotDir) await saveShot(p.cdp, path.join(failShotDir, 'fail-offline.png')).catch(() => {});
    throw err;
  } finally {
    await p.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const chrome = findChromium();
  if (!chrome) {
    if (args.requireBrowser) {
      console.error('GATE 7A FAIL: Chromium binary not found (--require-browser)');
      process.exit(1);
    }
    console.log(JSON.stringify({ gate7: 'skipped_no_browser' }));
    return;
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-gate7-'));
  const proc = spawn(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const fixtureState = { mode: 'v55' };
  const fixA = makeFixture(FALLBACK_SNAP, { live_version: 55, owing_use: 11, refused: 3, snapshot_rev: 2000000055 });
  const fixB = makeFixture(FALLBACK_SNAP, { live_version: 56, owing_use: 29, refused: 9, snapshot_rev: 2000000056 });
  const fixC = makeFixture(FALLBACK_SNAP, { live_version: 57, owing_use: 30, refused: 10, snapshot_rev: 2000000057 });
  const fixD = makeFixture(FALLBACK_SNAP, { live_version: 58, owing_use: 31, refused: 11, snapshot_rev: 2000000058 });
  const fixE = makeFixture(FALLBACK_SNAP, { live_version: 59, owing_use: 32, refused: 12, snapshot_rev: 2000000059 });
  const fixF = makeFixture(FALLBACK_SNAP, { live_version: 60, owing_use: 33, refused: 13, snapshot_rev: 2000000060 });

  const { server, baseUrl } = await startStaticServer(() => {
    if (fixtureState.mode === 'v55') return { status: 200, body: JSON.stringify(fixA) };
    if (fixtureState.mode === 'v56') return { status: 200, body: JSON.stringify(fixB) };
    if (fixtureState.mode === 'v57') return { status: 200, body: JSON.stringify(fixC) };
    if (fixtureState.mode === 'v58') return { status: 200, body: JSON.stringify(fixD) };
    if (fixtureState.mode === 'v59') return { status: 200, body: JSON.stringify(fixE) };
    if (fixtureState.mode === 'v60') return { status: 200, body: JSON.stringify(fixF) };
    if (fixtureState.mode === 'short_sla_fresh_then_expire') {
      const s = makeFixture(FALLBACK_SNAP, {
        live_version: 57, owing_use: 30, refused: 10, snapshot_rev: 2000000057,
        freshness_sla_seconds: 1,
        generated_at: new Date().toISOString(),
      });
      return { status: 200, body: JSON.stringify(s) };
    }
    if (fixtureState.mode === 'invalid200') return { status: 200, body: '{"schema_version_format":"lifecycle-arch-snapshot/v1","ontology_schema":{"live_version":99}}' };
    if (fixtureState.mode === 'null200') return { status: 200, body: 'null' };
    if (fixtureState.mode === 'http500') return { status: 500, body: '{"error":"boom"}' };
    if (fixtureState.mode === 'delayed500') return { status: 500, body: '{"error":"late-boom"}', delayMs: 220 };
    if (fixtureState.mode === 'http401') return { status: 401, body: '{"error":"unauth"}' };
    return { status: 200, body: JSON.stringify(FALLBACK_SNAP) };
  });

  try {
    const wsBase = await waitForPort(proc);
    const shot1280 = args.screenshotDir ? path.join(args.screenshotDir, 'kc-v2-verified-1280x720.png') : null;
    const shot1920 = args.screenshotDir ? path.join(args.screenshotDir, 'kc-v2-verified-1920x1080.png') : null;

    const r1280 = await runCoreChecks(baseUrl, wsBase, 1280, 720, shot1280, '1280x720', args.screenshotDir);
    const r1920 = await runCoreChecks(baseUrl, wsBase, 1920, 1080, shot1920, '1920x1080', args.screenshotDir);
    await runInteractiveAndLiveTests(wsBase, fixtureState, baseUrl, args.screenshotDir);
    await runReducedMotionCheck(baseUrl, wsBase, args.screenshotDir);
    await runOfflineBundleCheck(wsBase, args.screenshotDir);

    // MF-04: 3 genuine negative regression proofs run through exact assertCoreResult()
    await runNegativeFaultProof(wsBase, 'rings-only', (js) =>
      js.replace(
        'state.projected.clear();',
        'state.renderedNodeCount = 0; state.renderedEdgeCount = 0; return; state.projected.clear();'
      )
    );
    await runNegativeFaultProof(wsBase, 'skipped-node-render', (js) =>
      js.replace(
        'drawNodeGeometry(node, p, isInTerm ? palette.violet : color, alpha, isSelected || isInScenario || isInTerm, isHovered, palette, forceLabel);\n      renderedNodes += 1;',
        '/* MF-04 fault: skip actual node draw */'
      )
    );
    await runNegativeFaultProof(wsBase, 'reference-error', (js) =>
      js.replace(
        'drawVerticalSpines(palette);',
        'drawVerticalSpines(palette); throw new ReferenceError("INJECTED_GATE7_FAULT");'
      )
    );

    console.log(JSON.stringify({
      status: 'ok',
      chromium: chrome,
      r1280: {
        nonBgRatio: +r1280.px.nonBgRatio.toFixed(4),
        lumaVariance: +r1280.px.lumaVariance.toFixed(1),
        distinctBuckets: r1280.px.distinctBuckets,
        overlaps: r1280.geom.overlaps.length,
      },
      r1920: {
        nonBgRatio: +r1920.px.nonBgRatio.toFixed(4),
        lumaVariance: +r1920.px.lumaVariance.toFixed(1),
        distinctBuckets: r1920.px.distinctBuckets,
        overlaps: r1920.geom.overlaps.length,
      },
      liveAdapterTested: ['v55', 'v56', 'reject_old_rev', 'short_sla_stale', 'invalid200', 'http500', 'sticky_http401'],
      scenariosTested: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'],
      reducedMotionOk: true,
      readerOpenBoundsOk: true,
      negativeProofsCaught: ['rings-only', 'skipped-node-render', 'reference-error'],
      offlineBundleOk: true,
    }));
  } finally {
    server.close();
    proc.kill('SIGKILL');
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err.stack || err.message || String(err));
  process.exit(1);
});
