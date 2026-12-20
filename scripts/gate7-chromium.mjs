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
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/api/v1/snapshot') {
        const r = getSnapshotResponse();
        if (r.delayMs) {
          setTimeout(() => {
            res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
            res.end(req.method === 'HEAD' ? undefined : r.body);
          }, r.delayMs);
          return;
        }
        res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : r.body);
        return;
      }
      if (urlPath === '/app.js' && getAppJs) {
        res.writeHead(200, { 'content-type': mime['.js'], 'cache-control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : getAppJs());
        return;
      }
      const isRootOrMobile = urlPath === '/' || urlPath === '/m' || urlPath === '/m/';
      const target = isRootOrMobile ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.join(DIST_WEB, target);
      if (!full.startsWith(DIST_WEB) || !fs.existsSync(full)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'content-type': mime[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(full));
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
    const timer = setTimeout(() => reject(new Error('Chromium DevTools startup timeout')), 45000);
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

const BANNED_METAPHORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'banned-metaphors.json'), 'utf8'));

async function createPage(browserWsBase, width, height, initScript = null, reducedMotion = 'no-preference', mobileOpts = null) {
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

  const isMobile = Boolean(mobileOpts && mobileOpts.mobile);
  const dpr = mobileOpts && mobileOpts.deviceScaleFactor ? mobileOpts.deviceScaleFactor : (isMobile ? 2 : 1);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: isMobile });
  if (isMobile) {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }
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

async function dispatchTap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 4, radiusY: 4, force: 1 }],
  });
  await new Promise((r) => setTimeout(r, 40));
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await new Promise((r) => setTimeout(r, 120));
}

async function auditMobileLayout(cdp, label) {
  const res = await cdp.eval(`(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docOverflow = document.documentElement.scrollWidth > vw + 1;
    const scrollOverflows = [];
    document.querySelectorAll('#mobile-shell .m-panel.is-active, #reading-stage.is-open .rs-body').forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 2) {
        scrollOverflows.push({ id: el.id || el.className, sw: el.scrollWidth, cw: el.clientWidth });
      }
    });
    const isChip = (el) => el.matches('.edge-jump-chip, .term-chip, .cat-pill, .m-cat-pill, .tc-jump-btn, .tc-rel-btn, .learn-toggle, .rs-btn');
    const badTargets = [];
    const occluded = [];
    const candidates = document.querySelectorAll('#mobile-shell button, #mobile-shell [role="tab"], #mobile-shell input[type="search"], #reading-stage.is-open button');
    candidates.forEach((el) => {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.pointerEvents === 'none') return;
      if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return;
      const minH = isChip(el) ? 34 : 43;
      const minW = isChip(el) ? 24 : 43;
      if (r.height < minH || r.width < minW) {
        badTargets.push({ tag: el.tagName, cls: el.className, text: (el.textContent || '').trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) });
      }
      // Check unoccluded only for fully in-viewport primary chrome controls
      if (r.top >= 4 && r.bottom <= vh - 4 && r.left >= 4 && r.right <= vw - 4 && el.matches('#mobile-topbar button, #mobile-tabbar button')) {
        const cx = Math.min(vw - 1, Math.max(1, r.left + r.width / 2));
        const cy = Math.min(vh - 1, Math.max(1, r.top + r.height / 2));
        const topEl = document.elementFromPoint(cx, cy);
        if (topEl && !el.contains(topEl) && !topEl.contains(el)) {
          occluded.push({ text: (el.textContent || '').trim().slice(0, 20), by: topEl.id || topEl.className || topEl.tagName });
        }
      }
    });
    return { vw, vh, docOverflow, docSw: document.documentElement.scrollWidth, scrollOverflows, badTargets, occluded };
  })()`);
  assert(!res.docOverflow, `${label}: horizontal overflow docSw=${res.docSw} > vw=${res.vw}`);
  assert(res.scrollOverflows.length === 0, `${label}: scroll container overflow ${JSON.stringify(res.scrollOverflows)}`);
  assert(res.badTargets.length === 0, `${label}: tap target violation ${JSON.stringify(res.badTargets.slice(0, 6))}`);
  assert(res.occluded.length === 0, `${label}: occluded primary controls ${JSON.stringify(res.occluded)}`);
  return res;
}

async function assertNoBannedMetaphorsInDom(cdp, label) {
  const txt = await cdp.eval(`document.getElementById('mobile-shell').innerText + '\\n' + (document.getElementById('reading-stage').classList.contains('is-open') ? document.getElementById('reading-stage').innerText : '')`);
  assert(!txt.includes('{{'), `${label}: unresolved template token in DOM`);
  for (const pat of BANNED_METAPHORS.patterns) {
    const rx = new RegExp(pat.regex);
    assert(!rx.test(txt), `${label}: banned metaphor ${pat.id} leaked into mobile DOM`);
  }
}

async function runGate7B(baseUrl, wsBase, fixtureState, shotDir) {
  const viewports = [
    { width: 390, height: 844, name: '390x844', shot: true },
    { width: 360, height: 800, name: '360x800', shot: false },
    { width: 430, height: 932, name: '430x932', shot: false },
    { width: 844, height: 390, name: '844x390-landscape', shot: false },
  ];
  const checked = [];

  // Static mobile assets served cleanly (manifest + icons + /m + /m/)
  for (const p of ['/m', '/m/', '/manifest.webmanifest', '/icons/icon.svg', '/icons/apple-touch-icon.png']) {
    const r = await fetch(baseUrl + p);
    assert(r.status === 200, `Mock server ${p} returned ${r.status}`);
  }

  for (const vp of viewports) {
    fixtureState.mode = 'v55';
    const p = await createPage(wsBase, vp.width, vp.height, `localStorage.setItem('kc01_theme_v2','dark');`, 'no-preference', { mobile: true, deviceScaleFactor: 2 });
    try {
      await p.cdp.send('Page.navigate', { url: baseUrl + '/m' });
      await waitFrames(p.cdp, 4);
      const dbg0 = await p.cdp.eval('window.__KC_DEBUG__');
      assert(dbg0 && dbg0.viewMode === 'mobile', `${vp.name}: expected mobile viewMode, got ${JSON.stringify(dbg0)}`);
      assert(dbg0.renderedNodeCount === 21 && dbg0.renderedEdgeCount === 40, `${vp.name}: node/edge counts wrong`);
      assert(dbg0.hitRadiusPx >= 32, `${vp.name}: hitRadiusPx < 32`);
      await auditMobileLayout(p.cdp, `${vp.name}-orbit`);
      await assertNoBannedMetaphorsInDom(p.cdp, `${vp.name}-orbit`);
      if (vp.shot && shotDir) {
        await saveShot(p.cdp, path.join(shotDir, 'kc-mobile-390x844-orbit.png'));
      }

      // Check all 5 tabs
      for (const tab of ['decks', 'ontology', 'flows', 'glossary']) {
        await p.cdp.eval(`KC.mobile.switchMobileTab('${tab}')`);
        await new Promise((r) => setTimeout(r, 80));
        await auditMobileLayout(p.cdp, `${vp.name}-${tab}`);
        await assertNoBannedMetaphorsInDom(p.cdp, `${vp.name}-${tab}`);
        if (vp.shot && shotDir && tab === 'decks') {
          await saveShot(p.cdp, path.join(shotDir, 'kc-mobile-390x844-decks.png'));
        }
        if (vp.shot && shotDir && tab === 'ontology') {
          await saveShot(p.cdp, path.join(shotDir, 'kc-mobile-390x844-ontology.png'));
        }
      }

      // Glossary search SO_PEERCRED overflow check
      await p.cdp.eval(`(() => { const inp = document.getElementById('mobile-glossary-search'); inp.value = 'SO_PEERCRED'; inp.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await new Promise((r) => setTimeout(r, 60));
      await auditMobileLayout(p.cdp, `${vp.name}-glossary-search`);

      // Detailed interaction suite on 390x844
      if (vp.name === '390x844') {
        // Real CDP touch tap on Decks card opens Bottom-Sheet Reader
        await p.cdp.eval(`KC.mobile.switchMobileTab('decks')`);
        await new Promise((r) => setTimeout(r, 80));
        const ctaRect = await p.cdp.eval(`(() => { const b = document.querySelector('#mpanel-decks .m-card-cta'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        await dispatchTap(p.cdp, ctaRect.x, ctaRect.y);
        await new Promise((r) => setTimeout(r, 150));
        const dbgSheet = await p.cdp.eval('window.__KC_DEBUG__');
        assert(dbgSheet.readerOpen === true && dbgSheet.sheetDetent === 'half', `390x844: touch tap on Decks did not open half sheet: ${JSON.stringify(dbgSheet)}`);
        await auditMobileLayout(p.cdp, '390x844-reader-half');
        await assertNoBannedMetaphorsInDom(p.cdp, '390x844-reader-half');
        if (shotDir) {
          await saveShot(p.cdp, path.join(shotDir, 'kc-mobile-390x844-reader.png'));
        }

        // Detents peek & full overflow check
        await p.cdp.eval(`KC.mobile.setSheetDetent('peek')`);
        await new Promise((r) => setTimeout(r, 80));
        await auditMobileLayout(p.cdp, '390x844-reader-peek');
        await p.cdp.eval(`KC.mobile.setSheetDetent('full')`);
        await new Promise((r) => setTimeout(r, 80));
        await auditMobileLayout(p.cdp, '390x844-reader-full');

        // Live snapshot refresh preserves Reader scroll & active inline term (KM-8)
        // Use 'half' detent and wait for height transition so #rs-body actually overflows and scrolls
        await p.cdp.eval(`KC.mobile.setSheetDetent('half')`);
        await new Promise((r) => setTimeout(r, 320));
        await p.cdp.eval(`(() => {
          const body = document.getElementById('rs-body');
          const chip = body.querySelector('.term-chip');
          if (chip) chip.click();
          body.scrollTop = Math.min(180, Math.max(0, body.scrollHeight - body.clientHeight));
        })()`);
        const beforeSnap = await p.cdp.eval(`(() => { const b = document.getElementById('rs-body'); return { st: b.scrollTop, sh: b.scrollHeight, ch: b.clientHeight, term: KC.state.activeInlineTerm }; })()`);
        assert(beforeSnap.st > 40, `390x844: Reader did not actually scroll before refresh (${JSON.stringify(beforeSnap)})`);
        assert(beforeSnap.term !== null, '390x844: No inline term opened before refresh');
        fixtureState.mode = 'v56';
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.applySnapshot(${JSON.stringify(makeFixture(FALLBACK_SNAP, { live_version: 56, owing_use: 29, refused: 9, snapshot_rev: 2000000056 }))})`);
        const afterSnap = await p.cdp.eval(`(() => ({
          st: document.getElementById('rs-body').scrollTop,
          term: KC.state.activeInlineTerm,
          inlineCardPresent: Boolean(document.querySelector('#rs-body .inline-concept-card')),
          ver: window.__KC_DEBUG__.liveVersion
        }))()`);
        assert(afterSnap.ver === 56, '390x844: snapshot refresh did not apply v56');
        assert(afterSnap.term === beforeSnap.term && afterSnap.inlineCardPresent, `390x844: active inline term DOM lost across refresh (${JSON.stringify(afterSnap)})`);
        assert(Math.abs(afterSnap.st - beforeSnap.st) <= 4, `390x844: reader scroll lost across refresh (${beforeSnap.st} -> ${afterSnap.st})`);

        // History Back closes Reader, Forward reopens it (KM-10)
        await p.cdp.eval(`window.history.back()`);
        await new Promise((r) => setTimeout(r, 180));
        assert((await p.cdp.eval('window.__KC_DEBUG__.readerOpen')) === false, '390x844: History Back did not close Reader');
        await p.cdp.eval(`window.history.forward()`);
        await new Promise((r) => setTimeout(r, 180));
        assert((await p.cdp.eval('window.__KC_DEBUG__.readerOpen')) === true, '390x844: History Forward did not reopen Reader');
        await p.cdp.eval(`KC.reader.closeNodeReader()`);

        // Off-Orbit Flows playback advances while RAF is paused (KM-7) + manual step URL sync (KF-5)
        await p.cdp.eval(`(() => { KC.mobile.switchMobileTab('flows'); KC.simulator.setMode('S1'); KC.state.playing = false; })()`);
        const rafOff = await p.cdp.eval('window.__KC_DEBUG__.rafActive');
        assert(rafOff === false, '390x844: RAF should pause on Flows tab');
        await p.cdp.eval(`document.querySelector('[data-m-step="1"]').click()`);
        await new Promise((r) => setTimeout(r, 80));
        const manualUrl = await p.cdp.eval('window.location.search');
        assert(manualUrl.includes('step=1'), `390x844: manual step did not sync ?step=1 (got ${manualUrl})`);
        await p.cdp.eval(`window.history.back()`);
        await new Promise((r) => setTimeout(r, 120));
        assert((await p.cdp.eval('window.__KC_DEBUG__.scenarioStep')) === 0, '390x844: Back did not restore step=0');
        await p.cdp.eval(`window.history.forward()`);
        await new Promise((r) => setTimeout(r, 120));
        assert((await p.cdp.eval('window.__KC_DEBUG__.scenarioStep')) === 1, '390x844: Forward did not restore step=1');
        // Now verify auto-play advances off-Orbit
        await p.cdp.eval(`(() => { KC.state.playing = true; KC.state.stepTimer = 4.95; })()`);
        const stepBefore = await p.cdp.eval('window.__KC_DEBUG__.scenarioStep');
        await new Promise((r) => setTimeout(r, 600));
        const stepAfter = await p.cdp.eval('window.__KC_DEBUG__.scenarioStep');
        assert(stepAfter !== stepBefore, `390x844: Flows playback did not advance off-Orbit (${stepBefore} -> ${stepAfter})`);

        // Returning to Orbit restarts RAF cleanly once and updates projections
        const framesBeforeBack = await p.cdp.eval('window.__KC_DEBUG__.completedFrames');
        await p.cdp.eval(`KC.mobile.switchMobileTab('orbit')`);
        await new Promise((r) => setTimeout(r, 180));
        const backDbg = await p.cdp.eval('window.__KC_DEBUG__');
        assert(backDbg.rafActive === true && backDbg.projectedCount === 21 && backDbg.completedFrames > framesBeforeBack, `390x844: Orbit RAF failed to restart (frames ${framesBeforeBack} -> ${backDbg.completedFrames}): ${JSON.stringify(backDbg)}`);

        // Real 2-finger pinch zooms without opening Reader (KM-7)
        const zoomBefore = await p.cdp.eval('window.__KC_DEBUG__.targetZoom');
        await p.cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [
            { x: 150, y: 380, id: 1, radiusX: 4, radiusY: 4, force: 1 },
            { x: 240, y: 380, id: 2, radiusX: 4, radiusY: 4, force: 1 },
          ],
        });
        await p.cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: 110, y: 380, id: 1, radiusX: 4, radiusY: 4, force: 1 },
            { x: 280, y: 380, id: 2, radiusX: 4, radiusY: 4, force: 1 },
          ],
        });
        await p.cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [{ x: 110, y: 380, id: 1, radiusX: 4, radiusY: 4, force: 1 }],
        });
        await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await new Promise((r) => setTimeout(r, 120));
        const pinchAfter = await p.cdp.eval('window.__KC_DEBUG__');
        assert(pinchAfter.targetZoom > zoomBefore + 0.1, `390x844: pinch did not zoom (${zoomBefore} -> ${pinchAfter.targetZoom})`);
        assert(pinchAfter.readerOpen === false, '390x844: pinch spuriously opened Reader');

        // Real CDP touch tap on Orbit node opens Bottom-Sheet Reader (KM-6)
        await p.cdp.eval(`KC.simulator.setMode('LIVE'); KC.simulator.setActiveLayer('ALL');`);
        await new Promise((r) => setTimeout(r, 250));
        const nodePt = await p.cdp.eval(`(() => {
          const r = document.getElementById('orbital-canvas').getBoundingClientRect();
          const p = KC.state.projected.get('pg17-corpus-work');
          return p ? { x: r.left + p.sx, y: r.top + p.sy } : null;
        })()`);
        assert(nodePt !== null, '390x844: missing projected pg17-corpus-work on Orbit');
        await new Promise((r) => setTimeout(r, 300)); // clear post-pinch tap suppression
        await dispatchTap(p.cdp, nodePt.x, nodePt.y);
        await new Promise((r) => setTimeout(r, 160));
        const tapDbg = await p.cdp.eval('window.__KC_DEBUG__');
        assert(tapDbg.readerOpen === true && tapDbg.selectedNodeId === 'pg17-corpus-work', `390x844: touch tap on Orbit node wrong target: ${JSON.stringify(tapDbg)}`);
        await p.cdp.eval(`KC.reader.closeNodeReader()`);

        // Mobile OFFLINE/LIVE/STALE/ERR/AUTH badge transitions via real fetchNow() (KM-5)
        assert((await p.cdp.eval(`document.getElementById('m-live-label').textContent`)) === 'OFFLINE', '390x844: initial OFFLINE badge mismatch');
        await p.cdp.eval(`window.KC_FORCE_LIVE = true; KC_DASHBOARD_ADAPTER.getState().mode = 'live';`);
        fixtureState.mode = 'v57';
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.fetchNow()`);
        assert((await p.cdp.eval(`document.getElementById('m-live-label').textContent`)) === 'LIVE', '390x844: LIVE badge mismatch');
        fixtureState.mode = 'short_sla_fresh_then_expire';
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.fetchNow()`);
        await new Promise((r) => setTimeout(r, 1200));
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.checkFreshness()`);
        assert((await p.cdp.eval(`document.getElementById('m-live-label').textContent`)) === 'STALE', '390x844: STALE badge mismatch');
        fixtureState.mode = 'http500';
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.fetchNow()`);
        assert((await p.cdp.eval(`document.getElementById('m-live-label').textContent`)) === 'ERR', '390x844: ERR badge mismatch');
        fixtureState.mode = 'http401';
        await p.cdp.eval(`KC_DASHBOARD_ADAPTER.fetchNow()`);
        assert((await p.cdp.eval(`document.getElementById('m-live-label').textContent`)) === 'AUTH', '390x844: AUTH badge mismatch');
      }

      // Reader usability & close/footer checks across ALL 4 mobile viewports and ALL 3 detents (KF-4)
      for (const det of ['peek', 'half', 'full']) {
        await p.cdp.eval(`KC.reader.openNodeReader('pg17-corpus-work', 1, { detent: '${det}' })`);
        await new Promise((r) => setTimeout(r, 260));
        const detCheck = await p.cdp.eval(`(() => {
          const body = document.getElementById('rs-body').getBoundingClientRect();
          const foot = document.getElementById('rs-tour-foot').getBoundingClientRect();
          const closeBtn = document.getElementById('btn-rs-close');
          const close = closeBtn.getBoundingClientRect();
          const topEl = document.elementFromPoint(close.left + close.width / 2, close.top + close.height / 2);
          return {
            bodyH: Math.round(body.height),
            footVisible: foot.height >= 36 && foot.bottom <= window.innerHeight + 1,
            closeOk: Boolean(topEl && (closeBtn.contains(topEl) || topEl.contains(closeBtn)))
          };
        })()`);
        assert(detCheck.closeOk && detCheck.footVisible, `${vp.name} Reader ${det} chrome failed: ${JSON.stringify(detCheck)}`);
        if (det !== 'peek') {
          assert(detCheck.bodyH >= 80, `${vp.name} Reader ${det} body too short: ${JSON.stringify(detCheck)}`);
        }
        await auditMobileLayout(p.cdp, `${vp.name}-reader-${det}`);
      }
      await p.cdp.eval(`KC.reader.closeNodeReader()`);

      assert(p.pageErrors.length === 0, `${vp.name}: pageErrors=${JSON.stringify(p.pageErrors)}`);
      assert(p.consoleErrors.length === 0, `${vp.name}: consoleErrors=${JSON.stringify(p.consoleErrors)}`);
      assert(p.externalRequests.length === 0, `${vp.name}: externalRequests=${JSON.stringify(p.externalRequests)}`);
      checked.push(vp.name);
    } finally {
      await p.close();
    }
  }

  // Routing precedence & 1-tap Desktop/Mobile switch without reload (KM-10)
  const pRouteM = await createPage(wsBase, 1280, 720, `sessionStorage.clear();`);
  try {
    await pRouteM.cdp.send('Page.navigate', { url: baseUrl + '/m' });
    await waitFrames(pRouteM.cdp, 2);
    assert((await pRouteM.cdp.eval('document.documentElement.dataset.view')) === 'mobile', '/m at 1280x720 did not force mobile');
    await pRouteM.cdp.send('Page.navigate', { url: baseUrl + '/?view=mobile' });
    await waitFrames(pRouteM.cdp, 2);
    assert((await pRouteM.cdp.eval('document.documentElement.dataset.view')) === 'mobile', '/?view=mobile at 1280x720 did not force mobile');
    await pRouteM.cdp.eval(`document.getElementById('m-btn-desktop').click()`);
    await new Promise((r) => setTimeout(r, 80));
    assert((await pRouteM.cdp.eval('document.documentElement.dataset.view')) === 'desktop', '1-tap PC switch failed');
    await pRouteM.cdp.eval(`document.getElementById('btn-switch-mobile').click()`);
    await new Promise((r) => setTimeout(r, 80));
    assert((await pRouteM.cdp.eval('document.documentElement.dataset.view')) === 'mobile', '1-tap 모바일 switch failed');
    // KF-2 regression: switching to Desktop from EVERY non-Orbit mobile tab restores Canvas visibility & input
    for (const tab of ['orbit', 'decks', 'ontology', 'flows', 'glossary']) {
      await pRouteM.cdp.eval(`KC.mobile.switchMobileTab('${tab}')`);
      await new Promise((r) => setTimeout(r, 40));
      await pRouteM.cdp.eval(`KC.mobile.switchViewMode('desktop')`);
      await new Promise((r) => setTimeout(r, 60));
      const cv = await pRouteM.cdp.eval(`(() => { const s = window.getComputedStyle(document.getElementById('orbital-canvas')); return { vis: s.visibility, pe: s.pointerEvents }; })()`);
      assert(cv.vis === 'visible' && cv.pe === 'auto', `KF-2: canvas hidden/blocked after switching from ${tab} to desktop: ${JSON.stringify(cv)}`);
      await pRouteM.cdp.eval(`KC.mobile.switchViewMode('mobile')`);
      await new Promise((r) => setTimeout(r, 40));
    }
  } finally {
    await pRouteM.close();
  }

  const pRouteD = await createPage(wsBase, 390, 844, `sessionStorage.clear();`, 'no-preference', { mobile: true, deviceScaleFactor: 2 });
  try {
    await pRouteD.cdp.send('Page.navigate', { url: baseUrl + '/?view=desktop' });
    await waitFrames(pRouteD.cdp, 2);
    assert((await pRouteD.cdp.eval('document.documentElement.dataset.view')) === 'desktop', '/?view=desktop at 390x844 did not force desktop');
  } finally {
    await pRouteD.close();
  }

  return {
    status: 'ok',
    viewports: checked,
    routingVerified: ['/m@1280', '?view=mobile@1280', '?view=desktop@390', '1tap_toggle'],
    interactionsVerified: ['decks_touch_open', 'orbit_node_touch_open', 'pinch_suppress', 'flows_off_orbit_autoplay', 'raf_restart', 'history_back_forward', 'snapshot_scroll_preserve'],
    screenshots: shotDir ? [
      'kc-mobile-390x844-orbit.png',
      'kc-mobile-390x844-decks.png',
      'kc-mobile-390x844-ontology.png',
      'kc-mobile-390x844-reader.png',
    ] : [],
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const chrome = findChromium();
  if (!chrome) {
    if (args.requireBrowser) {
      console.error('GATE 7 FAIL: Chromium binary not found (--require-browser)');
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
    if (args.screenshotDir && shot1280 && fs.existsSync(shot1280)) {
      fs.copyFileSync(shot1280, path.join(args.screenshotDir, 'kc-desktop-1280x720-verified.png'));
    }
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

    const gate7b = await runGate7B(baseUrl, wsBase, fixtureState, args.screenshotDir);

    console.log(JSON.stringify({
      status: 'ok',
      chromium: chrome,
      gate7a: {
        status: 'ok',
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
      },
      gate7b,
    }));
  } finally {
    server.close();
    proc.kill('SIGKILL');
    await new Promise((r) => {
      if (proc.exitCode !== null || proc.signalCode !== null) return r();
      const t = setTimeout(r, 1000);
      proc.once('exit', () => { clearTimeout(t); r(); });
    });
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch (_) {
      // Best-effort tmp profile cleanup; Chromium child helpers can still flush briefly after SIGKILL
    }
  }
}

main().catch((err) => {
  console.error(err.stack || err.message || String(err));
  process.exit(1);
});
