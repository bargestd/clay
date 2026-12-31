// The city open in a browser with the recorder in it, standing still at a place: what record.mjs and race.mjs both start from.
import { spawn } from 'node:child_process';
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../../../tools/lib.mjs';
import { CITY } from '../../../tools/perf/waste.mjs';

export const arg = (k, d) => process.argv.find((a) => a === `--${k}` || a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
export const mid = (l, at = 0.5) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * at)];
/** gives out a frame's folder (/frame/…) and the replay built for a page (/web/…); takes what is posted into the folder */
export async function serve(to, web = join(ROOT, 'engine/native/target/web')) {
  let bytes = 0;
  const TYPE = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' }, inside = (dir, f) => { const p = resolve(dir, decodeURIComponent(f)); return p.startsWith(resolve(dir) + sep) ? p : null; };
  const box = createServer(async (r, o) => {
    for (const k of ['Access-Control-Allow-Origin', 'Access-Control-Allow-Headers']) o.setHeader(k, '*'); o.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); const u = new URL(r.url, 'http://x');
    if (r.method === 'POST') { const f = to && inside(to, u.pathname.slice(1)); if (!f) { o.writeHead(400); o.end(); return; } const l = []; for await (const c of r) l.push(c); const b = Buffer.concat(l); bytes += b.length; await mkdir(dirname(f), { recursive: true }); await (r.url.endsWith('?more') ? appendFile : writeFile)(f, b); o.end('ok'); return; }
    if (r.method !== 'GET') { o.end(); return; } const [, dir, ...rest] = u.pathname.split('/'), f = rest.length && { frame: to, web }[dir] && inside({ frame: to, web }[dir], rest.join('/')), d = u.pathname === '/' ? '<!doctype html><canvas></canvas>' : f && await readFile(f).catch(() => null);
    if (!d) { o.writeHead(404); o.end(); return; } o.setHeader('Content-Type', u.pathname === '/' ? 'text/html' : TYPE[extname(f)] ?? 'application/octet-stream'); o.end(d);
  }); await new Promise((ok) => box.listen(0, '127.0.0.1', ok)); const put = `http://127.0.0.1:${box.address().port}/`;
  return { put, bytes: () => bytes, close: () => { box.close(); box.closeAllConnections(); } };
}
/** `to`: where the frame's files go */
export async function openCity(q, at, to) {
  const [width, height] = arg('size', { low: '1600x900', medium: '1600x900', high: '1920x1080', ultra: '2560x1440' }[q]).split('x').map(Number), KEY = 'm'.repeat(32), home = await mkdtemp(join(tmpdir(), 'rec-')), box = await serve(to), { put, bytes } = box;
  const host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--root=${ROOT}`, `--projects=${home}/p`, `--home=${home}/h`], { stdio: ['ignore', 'pipe', 'inherit'] }); let b;
  const close = async () => { host.removeAllListeners('exit'); await b?.close(); host.kill(); box.close(); await rm(home, { recursive: true, force: true, maxRetries: 3 }); };
  try {
    const base = await new Promise((ok, no) => { host.on('exit', () => no(new Error('clay-host ended'))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
    b = await launchGpuBrowser({ uncapped: true }); const p = await b.newPage({ viewport: { width, height } }); p.on('console', (m) => { if (/^packed textures/.test(m.text())) console.log(m.text()); }); p.on('crash', () => console.log('the page fell over')); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 300)));
    // (nothing of the city's is written, whatever the page asks)
    await p.route(`${base}/**`, (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort())); await p.addInitScript({ path: join(ROOT, 'engine/native/tools/recorder.js') });
    await p.goto(`${base}/?key=${KEY}&harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p); await p.evaluate(async (c) => { window.__accra.look(...c); await window.__accra.idle(20000); }, CITY[at]);
    return { b, p, put, close, width, height, bytes };
  } catch (e) { await close(); throw e; }
}
/** what the game itself takes, its own work and all, over n frames */
export const game = (p, n = 200) => p.evaluate(async (n) => { const f = () => new Promise((r) => requestAnimationFrame(r)); for (let i = 0; i < 60; i++) await f(); const t = []; let a = await f(); for (let i = 0; i < n; i++) { const b = await f(); t.push(b - a); a = b; } return t; }, n);
/** a frame's calls kept, and all they need sent to `to` */
export async function take(p, put, about) {
  const kept = await p.evaluate(() => window.__recorder.frame(300));
  // (straight to the disk, in pieces: Chrome itself falls over at one request of some 180 MB)
  await p.evaluate(async ([put, about]) => { const send = async (f, d) => { const b = new Blob([d]); for (let i = 0; i === 0 || i < b.size; i += 1 << 24) { const r = await fetch(`${put}${f}${i ? '?more' : ''}`, { method: 'POST', body: b.slice(i, i + (1 << 24)) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); } }, m = await window.__recorder.take(send); await send('frame.json', new Blob([JSON.stringify({ ...about, ...m })])); }, [put, about]);
  return kept;
}
/** the replay in a page of its own, over WebGPU, in a worker (which may wait for a file); kept as window.k, asked for turns by { n } */
export async function webgpu(b, put, width, height) {
  const w = await b.newPage({ viewport: { width, height } }); w.on('console', (m) => { if (!/favicon|404/.test(m.text())) console.log(`  webgpu: ${m.text().slice(0, 900)}`); }); await w.goto(put); await w.addStyleTag({ content: 'body { margin: 0 } canvas { display: block }' });
  await w.evaluate(([put, width, height]) => new Promise((ok, no) => {
    const code = `import init, { Page } from '${put}web/clay_replay.js'; let g; const read = (f) => { const x = new XMLHttpRequest(); x.open('GET', '${put}frame/' + f, false); x.responseType = 'arraybuffer'; x.send(); return x.status === 200 ? new Uint8Array(x.response) : null; }, turn = () => new Promise((r) => requestAnimationFrame(() => r(performance.now())));
      onmessage = async ({ data: d }) => { try { if (d.canvas) { await init(); g = await Page.new(d.canvas, read); postMessage(g.said()); return; }
        // two frames on their way at most, as the others have it
        const t = [], out = []; let a = 0; g.upto(d.upto ?? 1e9); for (let i = 0; i < d.n + 30; i++) { while (out.length >= 2) await out.shift(); const b = await turn(); g.frame(); out.push(g.drawn()); if (i >= 30) t.push(b - a); a = b; } await Promise.all(out); postMessage({ t }); } catch (e) { postMessage({ bad: String(e) }); } };`;
    const e = document.querySelector('canvas'); e.width = width; e.height = height; const k = (window.k = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), { type: 'module' })), o = e.transferControlToOffscreen(); k.onerror = (e) => no(new Error(e.message)); k.onmessage = ({ data }) => (data.bad ? no(new Error(data.bad)) : (console.log(data), ok())); k.postMessage({ canvas: o }, [o]);
  }), [put, width, height]);
  return { w, turn: async (n, upto) => { await w.bringToFront(); return (await w.evaluate(([n, upto]) => new Promise((ok, no) => { window.k.onmessage = ({ data }) => (data.bad ? no(new Error(data.bad)) : ok(data)); window.k.postMessage({ n, upto }); }), [n, upto])).t; } };
}
