// The browser of the proof: the Playwright of this host, with a Korean text font so that widths are real.
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(process.env.KIT_MODULES || '/root/workspace/tools/rea/node_modules/')(
  'playwright-core'
);
const KIT = path.dirname(fileURLToPath(import.meta.url)),
  conf = path.join(os.tmpdir(), 'interview-kit-fonts.conf');
fs.writeFileSync(
  conf,
  `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${KIT}/fonts/proof</dir><dir>/usr/share/fonts</dir><cachedir>${KIT}/.cache/fc</cachedir></fontconfig>`
);
process.env.FONTCONFIG_FILE = conf;
const home = process.env.KIT_BROWSERS || '/root/.cache/ms-playwright',
  shell = fs
    .readdirSync(home)
    .filter((d) => d.startsWith('chromium_headless'))
    .sort()
    .pop();
// Drawing stays in software on every host: on 2026-12-25 the PC went down with its graphics driver. The three come last, so that KIT_ARGS cannot undo them; launch() reads back who draws and stops when it is not SwiftShader.
const SOFT = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const drawer = () => {
  const g = document.createElement('canvas').getContext('webgl2'),
    x = g && g.getExtension('WEBGL_debug_renderer_info');
  return g ? String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'no WebGL';
};
export const launch = async () => {
  const b = await chromium.launch({
    executablePath: `${home}/${shell}/chrome-headless-shell-linux64/chrome-headless-shell`,
    args: [...(process.env.KIT_ARGS || '').split(' ').filter(Boolean), ...SOFT]
  });
  try {
    const p = await b.newPage(),
      who = await p.evaluate(drawer);
    await p.close();
    if (!who.includes('SwiftShader')) throw new Error('not_software@browser.mjs: ' + who);
    b.drawer = who;
    return b;
  } catch (e) {
    await b.close();
    throw e;
  }
};
export async function open(
  b,
  file,
  { w = 1280, h = 800, dark = false, still = true, ratio, init, wait = 250, flat = false } = {}
) {
  const ph = w < 761,
    c = await b.newContext({
      viewport: { width: w, height: h },
      colorScheme: dark ? 'dark' : 'light',
      reducedMotion: still ? 'reduce' : 'no-preference',
      hasTouch: ph,
      isMobile: ph,
      deviceScaleFactor: ratio || (ph ? 2 : 1),
      permissions: ['clipboard-read', 'clipboard-write']
    });
  const p = await c.newPage();
  p.errs = [];
  p.reqs = [];
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !m.text().includes('GL Driver Message')) p.errs.push(m.text());
  });
  p.on('pageerror', (e) => p.errs.push(String(e.stack || e).slice(0, 400)));
  p.on('request', (r) => {
    if (!/^(data|file):/.test(r.url())) p.reqs.push(r.url());
  });
  if (!flat) await p.addInitScript('window.SPACE_KEEP = true');
  if (init) await p.addInitScript(init); // this host has no graphics chip: the bodies are drawn only when asked for
  await p.goto('file://' + path.resolve(file), { timeout: 180000 });
  await p.waitForTimeout(wait);
  return p;
}
