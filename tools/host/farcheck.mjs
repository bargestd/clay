// clay-host reached from another machine: what is shut to whoever was not invited, that the owner's key opens nothing from there, that an
// invitation goes to no other machine than the one it names, and that files, news and edits pass whole. No page; the encrypted side is
// spoken to by hand and through a second clay-host.   node tools/host/farcheck.mjs [--build]
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:tls';

const ROOT = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(join(tmpdir(), 'clay-far-')), KEY = 'k'.repeat(32);
if (process.argv.includes('--build')) execFileSync('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
let bad = 0; const ran = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(30); } return false; };
/** a machine: its folder, its own secrets */
const machine = async (name, more = []) => {
  const root = join(tmp, name); mkdirSync(join(root, 'public/edits'), { recursive: true }); mkdirSync(join(root, 'public/icons')); mkdirSync(join(root, 'page/assets'), { recursive: true });
  cpSync(join(ROOT, 'templates'), join(root, 'templates'), { recursive: true }); writeFileSync(join(root, 'page/project.html'), '<title>page</title>'); writeFileSync(join(root, 'page/assets/a.js'), '1'); writeFileSync(join(root, 'public/edits/world.json'), '{"v":1}'); writeFileSync(join(root, 'public/icons/i.png'), 'i');
  const h = spawn(join(ROOT, 'wasm/target/native/clay-host'), [`--root=${root}`, `--page=${join(root, 'page')}`, `--home=${join(root, 'home')}`, '--port=0', `--key=${KEY}`, '--far=127.0.0.1:0', ...more], { stdio: ['ignore', 'pipe', 'inherit'] }); ran.push(h);
  const base = await new Promise((ok, no) => { h.on('exit', () => no(new Error('clay-host ended'))); h.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  const ask = (path, o = {}) => fetch(base + path, { ...o, headers: { 'x-clay-key': KEY, ...o.headers } });
  return { root, base, ask, do: async (id, op, m = {}) => { const r = await ask(`/__live/${id}/do`, { method: 'POST', body: JSON.stringify({ op, ...m }) }); const t = await r.text(); try { return { code: r.status, ...JSON.parse(t) }; } catch { return { code: r.status, text: t }; } } };
};
const post = (o) => ({ method: 'POST', body: JSON.stringify(o) });
/** asked over the encrypted line, by hand */
const far = (port, path, o = {}) => new Promise((ok) => { const r = request({ host: '127.0.0.1', port, path, method: o.method ?? 'GET', headers: o.headers, rejectUnauthorized: false, agent: false, timeout: 4000 }, (a) => { let t = ''; a.on('data', (d) => { t += d; if (o.first) { r.destroy(); ok({ code: a.statusCode, t, heads: a.headers }); } }); a.on('end', () => ok({ code: a.statusCode, t, heads: a.headers })); }); r.on('error', (e) => ok({ code: 0, t: e.code ?? e.message })); r.on('timeout', () => { r.destroy(); ok({ code: 0, t: 'silent' }); }); r.end(o.body); });
try {
  const [a, b] = await Promise.all([machine('a'), machine('b')]);
  const id = (await (await a.ask('/__projects', post({ name: 'Mine' }))).json()).id; await a.ask('/__projects', post({ name: 'Other' }));
  check((await (await a.ask('/__share')).json()).on === false, 'not reached from other machines until its owner says so');
  check((await a.do(id, 'invite', { name: 'Near', role: 'builder' })).address.startsWith('http://localhost:'), 'an invitation made before that is for this machine');
  const { at } = await (await a.ask('/__share', post({ on: true }))).json(), port = +at.split(':')[1];
  check(port > 0, `then it is (${at.replace(/\d+$/, '…')})`);
  if (process.platform !== 'win32') check((statSync(join(a.root, 'home/machine.key')).mode & 0o777) === 0o600 && (statSync(join(a.root, 'home')).mode & 0o777) === 0o700, "its key is in a file only its owner's account can read");

  const inv = (await a.do(id, 'invite', { name: 'Kofi', role: 'builder' })), way = inv.address, [, secret, sum] = /#(\w{32})\.(\w{64})$/.exec(way), G = { 'x-clay-key': `${id}~${secret}` };
  const all = ['/', '/project.html', '/assets/a.js', '/icons/i.png', '/edits/world.json', '/__clay', '/__projects', `/__projects/${id}/world.json`, `/__live/${id}`, `/__live/${id}/news`, `/__watch?p=${id}`, '/__share', '/__join', '/__update', '/__google', '/__cars', '/project.html?key=zzz'];
  const codes = async (heads) => Promise.all(all.map(async (p) => (await far(port, p, { headers: heads })).code));
  check((await codes({})).every((c) => c === 403), 'not invited: nothing is shown, not even the page');
  check((await codes({ 'x-clay-key': KEY })).every((c) => c === 403) && (await far(port, `/project.html?key=${KEY}`)).code === 403, "the owner's own key opens nothing from there");
  check((await codes({ 'x-clay-key': `${id}~${'0'.repeat(32)}` })).every((c) => c === 403), 'nor does a made-up one');
  const shut = ['/edits/world.json', '/__projects', '/__projects/other/world.json', '/__live/other/news', '/__watch', '/__share', '/__join', '/__update', '/__cars', '/__engine/tables', '/data/v1/ways-baked.json'];
  const got = await Promise.all(shut.map(async (p) => (await far(port, p, { headers: G })).code));
  check(got.every((c) => c === 403 || c === 404), `invited: still not the city, the other projects or the machine's own switches (${got})`);
  check((await far(port, `/__projects/${id}/world.json`, { headers: G })).code === 200 && (await far(port, '/icons/i.png', { headers: G })).code === 200, 'but their project, and what the page is drawn with');
  const cookie = await far(port, `/project.html?p=${id}&key=${id}~${secret}`); check(cookie.code === 302 && /Secure/.test(cookie.heads['set-cookie']?.[0]) && !/key/.test(cookie.heads.location), 'by a browser: the key into a cookie that only goes over an encrypted line');
  check((await far(port, `/__live/${id}/do`, { method: 'POST', headers: { ...G, origin: 'https://elsewhere.example' }, body: '{"op":"history"}' })).code === 403, "another site's page cannot use it");
  const plain = await new Promise((ok) => { let t = ''; const s = connect(port, '127.0.0.1', () => s.write('GET /project.html HTTP/1.1\r\nHost: x\r\n\r\n')); s.on('data', (d) => { t += d.toString('latin1'); }); s.on('close', () => ok(t)); s.on('error', () => ok(t)); });
  check(!plain.includes('HTTP/'), 'not encrypted: no answer');
  const idle = Array.from({ length: 300 }, () => connect(port, '127.0.0.1').on('error', () => {})); await wait(400);
  check((await a.ask('/__clay')).status === 200, 'three hundred that knock and say nothing do not keep the owner out'); for (const s of idle) s.destroy(); await wait(300);

  // the other machine
  const join_ = (m, invite) => m.ask('/__join', post({ invite }));
  check((await join_(b, 'https://x.example/')).status === 400, 'what is not an invitation is not taken for one');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-pkeyopt', 'ec_param_enc:named_curve', '-nodes', '-keyout', join(tmp, 'k.pem'), '-out', join(tmp, 'c.pem'), '-days', '3', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
  let heardThere = ''; const liar = createServer({ key: readFileSync(join(tmp, 'k.pem')), cert: readFileSync(join(tmp, 'c.pem')) }, (s) => { s.on('data', (d) => { heardThere += d; }); s.on('error', () => {}); }); liar.on('tlsClientError', () => {}); await new Promise((r) => liar.listen(0, '127.0.0.1', r));
  const lied = await join_(b, way.replace(`:${port}/`, `:${liar.address().port}/`)), why = await lied.text();
  check(lied.status === 502 && /not the one that invited/.test(why) && heardThere === '', `another machine in its place: refused, and not a word of the key said to it (${why})`); liar.close();
  const j = await (await join_(b, way)).json(); check(/^mine-\w{8}$/.test(j.id), 'the right one: joined');
  check((await (await b.ask('/__projects')).json()).some((p) => p.id === j.id && p.name === 'Mine' && p.on) && !JSON.stringify(await (await b.ask('/__projects')).json()).includes(secret), 'it is in their list, without its key');
  check((await fetch(`${b.base}/__projects/${j.id}/world.json`)).status === 403, "through their own Clay only with that Clay's key");
  const model = randomBytes(20e6); model.write('glTF', 0); check((await b.ask(`/__projects/${j.id}/assets/big.glb`, { method: 'POST', body: model })).ok && readFileSync(join(a.root, `projects/${id}/assets/big.glb`)).equals(model), 'a 20 MB model goes there whole');
  const t0 = Date.now(), back = Buffer.from(await (await b.ask(`/__projects/${j.id}/assets/big.glb`)).arrayBuffer()); check(back.equals(model), `and comes back whole (${Date.now() - t0} ms)`);
  const watch = await b.ask(`/__watch?p=${j.id}`); let said = ''; void (async () => { try { for await (const c of watch.body) said += Buffer.from(c).toString(); } catch { /* cut */ } })(); await until(() => said.includes('ready')); await wait(500); writeFileSync(join(a.root, `projects/${id}/assets/big.glb`), 'glTF2');
  check(await until(() => said.includes(`/__projects/${j.id}/assets/big.glb`)) && !said.includes(`/__projects/${id}/`), 'a file changed there is told of here, by its address here');
  const news = await b.ask(`/__live/${j.id}/news?`); let told = '', ended = false; void (async () => { try { for await (const c of news.body) told += Buffer.from(c).toString(); } catch { /* cut */ } ended = true; })(); await until(() => told.includes('event: whole'));
  const times = []; for (let i = 0; i < 150; i++) { const t = performance.now(); await b.do(j.id, 'edit', { step: 1, label: 'Move', changes: [{ path: ['assets', { by: 'id', id: 'hut' }], now: { id: 'hut', x: i, y: 1 } }] }); times.push(performance.now() - t); }
  times.sort((x, y) => x - y); check(await until(() => (told.match(/"edit"/g) ?? []).length === 150), `150 edits there and the news of each back (half within ${times[75].toFixed(1)} ms, the slowest ${times[149].toFixed(1)})`);
  await a.ask('/__share', post({ on: false })); check(await until(() => ended) && (await far(port, '/project.html')).code === 0 && (await b.do(j.id, 'history')).code === 502, 'switched off: cut off at once, and nobody answers');
  check((await a.ask('/__clay')).status === 200, 'its own pages go on');

  // a company's own certificate, and shared from the start
  const c = await machine('c', ['--share', `--cert=${join(tmp, 'c.pem')}`, `--cert-key=${join(tmp, 'k.pem')}`, '--name=localhost']), cid = (await (await c.ask('/__projects', post({ name: 'Works' }))).json()).id, link = (await c.do(cid, 'invite', { name: 'Esi', role: 'viewer' })).address;
  check(link.startsWith('https://localhost:'), "with a company's certificate: an address any browser opens");
  const u = new URL(link); check((await far(+u.port, u.pathname + u.search, { headers: { host: u.host } })).code === 302 && (await far(+u.port, u.pathname + u.search, { headers: { host: 'other.example' } })).code === 421, 'by its own name, and no other');
  const s1 = (await (await c.ask('/__share')).json()).on; check(s1, 'on from the start when it is started so');
  // again after a restart: the same certificate, so old invitations stay good
  const cert = readFileSync(join(a.root, 'home/machine.cert')); await a.ask('/__share', post({ on: true })); check(readFileSync(join(a.root, 'home/machine.cert')).equals(cert) && (await a.do(id, 'invite', { name: 'Yaw', role: 'viewer' })).address.endsWith(sum), 'the same certificate each time');
} catch (e) { check(false, e instanceof Error ? (e.stack ?? e.message).split('\n').slice(0, 3).join(' ') : String(e)); } finally { for (const h of ran) { h.removeAllListeners('exit'); h.kill(); } await wait(100); rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
