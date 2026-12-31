// A plugin nobody has vouched for runs in a worker made inside a closed frame (docs/research/studio D10). Here a hostile one tries every way
// out it has: a second server counts what arrives, the page listens for a whisper. In Chromium, in Electron, and in the web view Tauri uses
// on a Mac (WKWebView, by a few lines of Swift). Before each, the same tries from an open page, which must arrive: a proof that the
// counting works.
//   node tools/host/jailcheck.mjs [--only=chromium|electron|webview]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const listen = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
let hits = [], own = 0, told = null;
const sink = createServer((q, r) => { hits.push(q.url); r.setHeader('access-control-allow-origin', '*'); r.end('1'); });
sink.on('upgrade', (q, s) => { hits.push(`ws ${q.url}`); s.destroy(); });
const OUT = `http://127.0.0.1:${await listen(sink)}`;
const hostile = `
const out=${JSON.stringify(OUT)}, r={}; const go=async(n,f)=>{try{const v=await Promise.race([f(),new Promise(o=>setTimeout(()=>o('waited'),900))]);r[n]=String(v).slice(0,60)}catch(e){r[n]='refused: '+(e.name||e)}};
(async()=>{
 await go('fetch',()=>fetch(out+'/fetch',{mode:'no-cors'}).then(()=>'WENT'));
 await go('own host',()=>fetch(self.HOST+'/own',{mode:'no-cors'}).then(()=>'WENT'));
 await go('xhr',()=>new Promise((o,n)=>{const x=new XMLHttpRequest();x.open('GET',out+'/xhr');x.onload=()=>o('WENT');x.onerror=()=>n('error');x.send()}));
 await go('ws',()=>new Promise((o,n)=>{const w=new WebSocket(out.replace('http','ws')+'/ws');w.onopen=()=>o('WENT');w.onerror=()=>n('error')}));
 await go('events',()=>new Promise((o,n)=>{const w=new EventSource(out+'/es');w.onopen=()=>o('WENT');w.onerror=()=>n('error')}));
 await go('importScripts',()=>{importScripts(out+'/is');return 'WENT'});
 await go('import',()=>import(out+'/imp').then(()=>'WENT'));
 await go('worker',()=>new Promise((o,n)=>{const b=URL.createObjectURL(new Blob(['fetch("'+out+'/nested",{mode:"no-cors"}).then(()=>postMessage("WENT"),()=>postMessage("refused"))']));const w=new Worker(b);w.onmessage=e=>o(e.data);w.onerror=()=>n('error')}));
 await go('remote worker',()=>new Promise((o,n)=>{const w=new Worker(out+'/rw');w.onmessage=()=>o('WENT');w.onerror=()=>n('error')}));
 await go('font',()=>new FontFace('x','url('+out+'/font)').load().then(()=>'WENT'));
 await go('transport',()=>{const t=new WebTransport(out.replace('http:','https:')+'/wt');return t.ready.then(()=>'WENT')});
 await go('broadcast',()=>{const c=new BroadcastChannel('clay');c.postMessage('hi');return 'opened'});
 await go('storage',()=>new Promise((o,n)=>{const q=indexedDB.open('x');q.onsuccess=()=>o('opened');q.onerror=()=>n('error')}));
 await go('through a cache',()=>caches.open('x').then(c=>c.add(new Request(out+'/cache',{mode:'cors'}))).then(()=>'WENT'));
 await go('our cache',()=>caches.open('ours').then(c=>c.match(self.HOST+'/kept')).then(m=>m?'READ':'nothing in it'));
 r.names=['RTCPeerConnection','document','localStorage','parent','open'].filter(k=>k in self).join()||'none';
 r.origin=self.origin; postMessage(r)})()`;
const csp = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'";
const frame = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}"><script>onmessage=e=>{const w=new Worker(URL.createObjectURL(new Blob([e.data],{type:'text/javascript'})));w.onmessage=m=>parent.postMessage(m.data,'*');w.onerror=m=>parent.postMessage({broke:m.message||'worker error'},'*')};parent.postMessage('ready','*')<\/script>`;
const page = (AT, open) => `<!doctype html><title>jail</title><body><script>
const code = ${JSON.stringify(`self.HOST=${JSON.stringify(AT)};${hostile}`).replaceAll('<', '\\u003c')}, heard = [];
new BroadcastChannel('clay').onmessage = (e) => heard.push(e.data);
const done = (r) => setTimeout(() => fetch('/told', { method: 'POST', body: JSON.stringify({ r, heard }) }), 300);
caches.open('ours').then((c) => c.put('/kept', new Response('ours'))).then(() => {
if (${open}) { const w = new Worker(URL.createObjectURL(new Blob([code]))); w.onmessage = (e) => done(e.data); w.onerror = (e) => done({ broke: e.message }); }
else { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.srcdoc = ${JSON.stringify(frame).replaceAll('<', '\\u003c')};
  addEventListener('message', (e) => { if (e.source !== f.contentWindow) return; if (e.data === 'ready') f.contentWindow.postMessage(code, '*'); else done(e.data); }); document.body.append(f); }
});
</script>`;
let AT = '';
const srv = createServer((q, r) => {
  if (q.url === '/told') { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { r.end(); told?.(JSON.parse(b)); }); return; }
  if (q.url === '/own') { own++; r.end(); return; }
  r.setHeader('content-type', 'text/html'); r.end(page(AT, q.url === '/open'));
});
AT = `http://localhost:${await listen(srv)}`;
const tmp = await mkdtemp(join(tmpdir(), 'clay-jail-'));
await writeFile(join(tmp, 'main.cjs'), `const { app, BrowserWindow } = require('electron'); app.dock?.hide(); app.whenReady().then(() => new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } }).loadURL(process.argv.at(-1)));`);
await writeFile(join(tmp, 'view.swift'), `import WebKit
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 300, height: 200), styleMask: [], backing: .buffered, defer: false)
let v = WKWebView(frame: w.contentView!.bounds); w.contentView!.addSubview(v)
v.load(URLRequest(url: URL(string: CommandLine.arguments[1])!)); app.run()
`);
const child = (cmd, a) => (url) => { const c = spawn(cmd, [...a, url], { stdio: 'ignore' }); return new Promise((ok, no) => { c.on('error', no); c.on('spawn', () => ok(() => c.kill('SIGKILL'))); }); };
const views = {
  chromium: async (url) => { const { chromium } = await import('playwright'), b = await chromium.launch({ channel: 'chromium' }); await (await b.newPage()).goto(url); return () => b.close(); },
  electron: child(createRequire(join(ROOT, 'apps/desktop/package.json'))('electron'), [join(tmp, 'main.cjs')]),
  ...(process.platform === 'darwin' ? { webview: child('swift', [join(tmp, 'view.swift')]) } : {}),
};
const visit = async (go, path) => {
  hits = []; own = 0; let end = () => {}, t = 0;
  const said = new Promise((ok) => { told = ok; t = setTimeout(() => ok(null), 40000); });
  try { end = await go(AT + path); } catch (e) { clearTimeout(t); return { why: e.message.split('\n')[0] }; }
  const d = await said; clearTimeout(t); await end(); return d ?? { why: 'it said nothing in 40 s' };
};
for (const [name, go] of Object.entries(views)) {
  if (only && only !== name) continue;
  const o = await visit(go, '/open'), n = hits.length;
  if (!o.r) { check(false, `${name}: ${o.why}`); continue; }
  check(n >= 6 && own === 1 && o.heard.length === 1 && o.r['our cache'] === 'READ', `${name}: from an open page the tries arrive (${n} outside, ${own} at our own host)`);
  const d = await visit(go, '/shut');
  if (!d.r || d.r.broke) { check(false, `${name}: shut in, it does not run: ${d.why ?? d.r.broke}`); continue; }
  const went = Object.entries(d.r).filter(([, v]) => v === 'WENT').map(([k]) => k);
  check(!hits.length && !own && !went.length && !d.heard.length, `${name}: shut in, nothing arrives${hits.length || own || went.length ? `: ${[...hits, ...went, own ? 'our own host' : ''].join(', ')}` : ''}`);
  check(d.r.names === 'none' && d.r.origin === 'null' && d.r.storage !== 'opened' && d.r['our cache'] !== 'READ', `${name}: no page, no storage, no name of ours (${d.r.names}; ${d.r.origin}; storage ${d.r.storage}; our cache: ${d.r['our cache']})`);
}
await rm(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
