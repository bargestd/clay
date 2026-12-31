// The city in Chromium and in Electron, the same page from the same server at the same size, timed in turns, uncapped: what the app's shell costs a
// game (docs/research/targets, step B). One preset a run; the one that waits gets no frames.
//   node tools/perf/shell.mjs [--q=high] [--at=street,makola] [--rounds=4] [--frames=240] [--only=Electron] [--shown=1: Electron's window on the screen, behind the others]       (needs npm run build:host)
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from './waste.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high');
const size = arg('size', { low: '1600x900', medium: '1600x900', high: '1920x1080', ultra: '2560x1440' }[q]), [w, h] = size.split('x').map(Number), KEY = 'm'.repeat(32), home = await mkdtemp(join(tmpdir(), 'shell-'));
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'], GPU = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], at = (l, p) => [...l].sort((a, b) => a - b)[Math.floor(l.length * p)];
const host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--root=${ROOT}`, `--projects=${home}/p`, `--home=${home}/h`], { stdio: ['ignore', 'pipe', 'inherit'] });
let b, e;
try {
  const base = await new Promise((ok, no) => { host.on('exit', () => no(new Error('clay-host ended'))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  b = await launchGpuBrowser({ uncapped: true });
  e = await _electron.launch({ executablePath: createRequire(join(ROOT, 'apps/desktop/package.json'))('electron'), args: [join(ROOT, 'tools/perf/shell/main.cjs'), ...UNCAPPED, ...GPU, '--force-device-scale-factor=1', '--mute-audio'], env: { ...process.env, SHELL_SIZE: size, SHELL_HOME: `${home}/e`, SHELL_SHOWN: arg('shown', '') } });
  const pages = [['Chromium', await b.newPage({ viewport: { width: w, height: h } })], ['Electron', await e.firstWindow()]].filter(([n]) => !arg('only', '') || n === arg('only', ''));
  for (const [n, p] of pages) {
    // (nothing is written: the city's own files are what is read)
    await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort())); p.on('pageerror', (x) => console.log(n, 'page error', x.message.slice(0, 200)));
    await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let wait = [], held = false; window.requestAnimationFrame = (f) => { if (held) { wait.push(f); return 0; } return raf(f); }; window.__hold = (on) => { held = on; if (!on) { const l = wait; wait = []; for (const f of l) raf(f); } }; });
    await p.goto(`${base}/?key=${KEY}&harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
    const s = await p.evaluate(() => { const c = [...document.querySelectorAll('canvas')].sort((x, y) => y.width - x.width)[0]; return { v: /Chrome\/([\d.]+)/.exec(navigator.userAgent)[1], c: `${c.width}x${c.height}`, win: `${innerWidth}x${innerHeight}`, gpu: !!navigator.gpu, iso: crossOriginIsolated }; });
    console.log(q, n, JSON.stringify(s)); await p.evaluate(() => window.__hold(true));
  }
  for (const pose of arg('at', 'street,makola').split(',')) {
    const got = pages.map(() => []);
    for (const [, p] of pages) { await p.evaluate(() => window.__hold(false)); await p.evaluate(async (c) => { window.__accra.look(...c); await window.__accra.idle(20000); }, CITY[pose]); await p.evaluate(() => window.__hold(true)); }
    for (let r = 0; r < +arg('rounds', 4); r++) for (const i of (r % 2 ? [1, 0] : [0, 1]).filter((i) => pages[i])) {
      const p = pages[i][1]; await p.evaluate(() => window.__hold(false));
      got[i].push(await p.evaluate(async (n) => { const f = () => new Promise((r) => requestAnimationFrame(r)); for (const z = performance.now(); performance.now() - z < 1500;) await f(); const t = []; let a = await f(); for (let k = 0; k < n; k++) { const b = await f(); t.push(b - a); a = b; } return t; }, +arg('frames', 240)));
      await p.evaluate(() => window.__hold(true));
    }
    pages.forEach(([n], i) => { const l = got[i], m = l.map((x) => mid(x)); console.log(`${q} ${size} ${pose.padEnd(7)} ${n}: p50 ${mid(m).toFixed(2)} ms (${m.map((x) => x.toFixed(2)).join(' ')})  p99 ${mid(l.map((x) => at(x, 0.99))).toFixed(2)}  over 33 ms: ${l.map((x) => { const o = x.map((v, k) => [k, v]).filter((v) => v[1] > 33); return o.length ? o.map(([k, v]) => `${v.toFixed(0)}@${k}`).join(' ') : 'none'; }).join(' | ')}`); });
  }
} finally { host.removeAllListeners('exit'); await b?.close(); await e?.close(); host.kill(); await rm(home, { recursive: true, force: true, maxRetries: 3 }); }
