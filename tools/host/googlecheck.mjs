// Coming in with a Google account (wasm/clay-host google.rs), against a stand-in for Google on this machine: by an address, by a whole
// company, from another Clay and in a browser; and what must not come in. The window under Share and the page of projects as people use them.
//   npm run build:host; node tools/host/googlecheck.mjs [--build] [--shots=<folder>]
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(join(tmpdir(), 'clay-google-')), KEY = 'k'.repeat(32), PAGE = join(ROOT, 'dist-editor'), shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (process.argv.includes('--build')) execFileSync('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
let bad = 0; const ran = [], check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (o) => ({ method: 'POST', body: JSON.stringify(o) }), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const CLIENT = '123-abc.apps.googleusercontent.com', SECRET = 'the-secret';
// ---- the stand-in: whoever `now` is signs in; a code is good once, for who asked, with what they asked it with
let now = {}, askedToken = 0; const codes = new Map();
const google = createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/auth') {
    const p = Object.fromEntries(u.searchParams), code = randomBytes(9).toString('base64url'); codes.set(code, { ...p, who: { ...now } });
    r.writeHead(302, { location: `${p.redirect_uri}?state=${encodeURIComponent(p.state)}&code=${code}` }).end();
  } else {
    let t = ''; q.on('data', (d) => { t += d; }).on('end', () => {
      askedToken++;
      const f = Object.fromEntries(new URLSearchParams(t)), c = codes.get(f.code); codes.delete(f.code);
      const ok = c && c.scope === 'openid email profile' && f.client_id === c.client_id && f.client_secret === SECRET && f.redirect_uri === c.redirect_uri && createHash('sha256').update(f.code_verifier).digest('base64url') === c.code_challenge;
      r.writeHead(ok ? 200 : 400, { 'content-type': 'application/json' }).end(ok ? JSON.stringify({ id_token: `${b64({ alg: 'RS256' })}.${b64({ iss: 'https://accounts.google.com', aud: c.client_id, exp: Math.floor(Date.now() / 1000) + 3600, nonce: c.nonce, email_verified: true, ...c.who })}.sig` }) : '{"error":"invalid_grant"}');
    });
  }
}); await new Promise((r) => google.listen(0, '127.0.0.1', r));
const machine = async (name, more = []) => {
  const root = join(tmp, name); mkdirSync(join(root, 'public'), { recursive: true }); cpSync(join(ROOT, 'templates'), join(root, 'templates'), { recursive: true }); cpSync(join(ROOT, 'public/icons'), join(root, 'public/icons'), { recursive: true });
  const h = spawn(join(ROOT, 'wasm/target/native/clay-host'), [`--root=${root}`, `--page=${PAGE}`, `--home=${join(root, 'home')}`, '--port=0', `--key=${KEY}`, '--far=127.0.0.1:0', ...more], { env: { ...process.env, CLAY_GOOGLE: `http://127.0.0.1:${google.address().port}` }, stdio: ['ignore', 'pipe', 'inherit'] }); ran.push(h);
  const base = await new Promise((ok, no) => { h.on('exit', () => no(new Error('clay-host ended'))); h.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  const ask = (path, o = {}) => fetch(base + path, { ...o, headers: { 'x-clay-key': KEY, ...o.headers } });
  return { root, base, ask, do: async (id, op, m = {}) => { const r = await ask(`/__live/${id}/do`, post({ op, ...m })), t = await r.text(); try { return { code: r.status, ...JSON.parse(t) }; } catch { return { code: r.status, text: t }; } } };
};
const far = (port, path, o = {}) => new Promise((ok) => { const r = request({ host: '127.0.0.1', port, path, method: o.method ?? 'GET', headers: o.headers, rejectUnauthorized: false, agent: false, timeout: 8000 }, (a) => { let t = ''; a.on('data', (d) => { t += d; }).on('end', () => ok({ code: a.statusCode, text: t, heads: a.headers })); }); r.on('error', () => ok({ code: 0, text: '' })); r.end(o.body); });
/** by another Clay, as the page does it: the browser's part is done here */
const signIn = async (m, o, person) => {
  now = person; const r = await m.ask('/__join', post(o)); if (!r.ok) return { code: r.status, text: await r.text() };
  const { sign } = await r.json(), back = await (await fetch(sign)).text();
  for (let i = 0; i < 80; i++) { const g = await m.ask('/__join'), t = await g.text(); if (!g.ok) return { code: g.status, text: t, back, sign }; const j = JSON.parse(t); if (j.id) return { ...j, back, sign }; await wait(50); }
  return { code: 0, text: 'no end' };
};
const W = 'works.example', person = (sub, name, more = {}) => ({ sub, name, email: `${name.toLowerCase()}@${W}`, hd: W, ...more });
try {
  const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((n) => machine(n)));
  const id = (await (await a.ask('/__projects', post({ name: 'Mine' }))).json()).id;
  check((await a.do(id, 'invite', { name: 'Ama', mail: `ama@${W}`, role: 'builder' })).code === 409, 'no invitation by address before it is set up');
  check((await a.ask('/__google', post({ id: 'evil.example', secret: 'x' }))).status === 400, 'only a client of Google’s is taken');
  const set = await (await a.ask('/__google', post({ id: CLIENT, secret: SECRET }))).text(); check(set.includes(CLIENT) && !set.includes(SECRET) && !(await (await a.ask('/__google')).text()).includes(SECRET) && (statSync(join(a.root, 'home/google.json')).mode & 0o777) === 0o600, 'set up: the secret is never said again, and only its owner’s account can read it');
  check(/Other machines/.test((await a.do(id, 'invite', { name: 'Ama', mail: `ama@${W}`, role: 'builder' })).text), 'nor before other machines are let in');
  const port = +(await (await a.ask('/__share', post({ on: true }))).json()).at.split(':')[1];
  const inv = await a.do(id, 'invite', { name: `ama@${W}`, mail: `Ama@${W}`, role: 'builder' }), way = inv.address; check(new RegExp(`^clay://127\\.0\\.0\\.1:${port}/mine#google\\.\\w{64}$`).test(way), 'the invitation has no secret in it');
  check((await a.do(id, 'invite', { name: 'All', mail: '@gmail.com', role: 'viewer' })).code === 400 && (await a.do(id, 'invite', { name: 'All', mail: `@${W}`, role: 'admin' })).code === 400, 'everybody at Gmail is no company, and no whole company are admins');
  const people = () => JSON.parse(readFileSync(join(a.root, 'projects', id, 'people.json'), 'utf8')), read = (m, i) => m.ask(`/__projects/${i}/world.json`).then((r) => r.status);

  const no = await signIn(c, { invite: way }, person('9', 'Kojo')); check(no.code === 403 && /kojo@works.example was not invited/.test(no.text) && Object.keys(people()).length === 1, `somebody else with it does not come in (${no.text})`);
  const odd = await signIn(c, { invite: way }, { sub: '8', name: 'Ama', email: `ama@${W}` }); check(odd.code === 403 && /looks after/.test(odd.text), 'nor one who only says that address is theirs, without the company behind it');
  const t = await signIn(b, { invite: way }, person('1', 'Ama')); check(t.id?.startsWith('mine-') && /signed in/.test(t.back) && await read(b, t.id) === 200, 'the one invited does, from their own Clay');
  check(Object.values(people())[0].name === 'Ama' && !readFileSync(join(a.root, 'projects', id, 'people.json'), 'utf8').includes('~') && !JSON.stringify(await (await b.ask('/__projects')).json()).includes('~'), 'under their own name; their key is kept as a sum there, and not said in their list');
  check((await b.do(t.id, 'edit', { step: 1, label: 'x', changes: [{ path: ['assets', { by: 'id', id: 'hut' }], now: { id: 'hut', x: 1, y: 1 } }] })).code === 200, 'and they build');
  // what signs in elsewhere cannot be taken here
  const evil = async (sum) => { const salt = 's', verifier = 'v'.repeat(43), q = new URLSearchParams({ client_id: CLIENT, redirect_uri: 'http://127.0.0.1:9', state: 'x', scope: 'openid email profile', code_challenge: createHash('sha256').update(verifier).digest('base64url'), nonce: createHash('sha256').update(`clay ${sum} ${salt}`).digest('hex') });
    now = person('1', 'Ama'); const r = await fetch(`http://127.0.0.1:${google.address().port}/auth?${q}`, { redirect: 'manual' }), code = new URL(r.headers.get('location')).searchParams.get('code'); return far(port, '/__google', { method: 'POST', body: JSON.stringify({ p: id, code, verifier, back: 'http://127.0.0.1:9', salt }) }); };
  const e = await evil('0'.repeat(64)); check(e.code === 403 && /another machine/.test(e.text), 'a sign-in made for another machine and passed on is refused'); check((await evil(way.split('.').at(-1))).code === 200, '(the same made for this one is taken)');
  const n = askedToken; check((await far(port, '/__google', { method: 'POST', body: JSON.stringify({ p: 'nothing', code: 'x', verifier: 'x', back: 'x', salt: 'x' }) })).code === 403 && askedToken === n, 'for a project that is not there Google is not even asked');
  check((await far(port, '/__google', { headers: { 'x-clay-key': `${id}~${'0'.repeat(32)}` } })).text === `{"client":"${CLIENT}"}` && (await far(port, '/__google', { method: 'POST', body: JSON.stringify({ id: '', secret: '' }) })).code === 400 && existsSync(join(a.root, 'home/google.json')), 'strangers see which client it is, and change nothing');
  // a whole company
  check((await a.do(id, 'invite', { name: `Anyone at ${W}`, mail: `@${W}`, role: 'viewer' })).code === 200, 'a whole company is invited');
  const k = await signIn(c, { invite: way }, person('9', 'Kojo')); check(await read(c, k.id) === 200 && (await c.do(k.id, 'edit', { step: 1, label: 'x', changes: [{ path: ['assets', { by: 'id', id: 'hut' }], now: { id: 'hut', x: 2, y: 1 } }] })).no === 'may not', 'one of them comes in, to look and not to build');
  check((await signIn(c, { invite: way }, { sub: '77', name: 'Eve', email: `eve@${W}`, hd: 'other.example' })).code === 403, 'one of another company does not, whatever their address says');
  const kojo = Object.entries(people()).find((x) => x[1].google === '9')[0]; await a.do(id, 'expel', { id: kojo });
  check(await read(c, k.id) === 403 && (await signIn(c, { again: k.id }, person('9', 'Kojo'))).code === 403, 'taken out, they are out, and do not come back as one of the company');
  // the same person with another address; a month later
  check((await signIn(b, { again: t.id }, person('1', 'Ama', { email: `ama.new@${W}` }))).id === t.id && Object.values(people()).filter((x) => x.google === '1').length === 1, 'the same account with a new address is the same person');
  const row = (await (await b.ask('/__projects')).json()).find((p) => p.id === t.id); check(row.google === true, 'their list knows that they sign in there');

  // a company's own certificate: all of it in the browser
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-pkeyopt', 'ec_param_enc:named_curve', '-nodes', '-keyout', join(tmp, 'k.pem'), '-out', join(tmp, 'c.pem'), '-days', '3', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
  const o = await machine('o', ['--share', `--cert=${join(tmp, 'c.pem')}`, `--cert-key=${join(tmp, 'k.pem')}`, '--name=localhost']), oid = (await (await o.ask('/__projects', post({ name: 'Works' }))).json()).id;
  await o.ask('/__google', post({ id: CLIENT, secret: SECRET })); const link = (await o.do(oid, 'invite', { name: 'Works', mail: `@${W}`, role: 'builder' })).address; check(/^https:\/\/localhost:\d+\/__google\?p=works$/.test(link), 'with a company’s own certificate the invitation is an address for the browser');
  const br = await chromium.launch(); try {
    const ctx = await br.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); now = person('5', 'Esi'); await p.goto(link); await p.waitForURL(/project\.html\?p=works$/, { timeout: 15000 }); await p.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000, polling: 200 });
    check(/Works/.test(await p.title()) && (await ctx.cookies()).some((x) => x.value.startsWith('works~') && x.httpOnly && x.secure && x.sameSite === 'Strict'), 'and the project opens in it');
    const u = new URL(link), other = await br.newContext({ ignoreHTTPSErrors: true }), begun = await far(+u.port, u.pathname + u.search, { headers: { host: u.host } }), there = await fetch(begun.heads.location, { redirect: 'manual' }), q = await other.newPage(); const said = await q.goto(there.headers.get('location'));
    check(said.status() === 403 && !(await other.cookies()).length, 'a sign-in begun by somebody else is not taken in this browser'); await other.close();
    // the window under Share, and the page of projects
    const own = await br.newContext({ viewport: { width: 1280, height: 800 } }), g = await own.newPage(); await g.goto(`${c.base}/project.html?key=${KEY}`); now = person('9', 'Kojo');
    const nid = (await (await a.ask('/__projects', post({ name: 'New one' }))).json()).id, s = await own.newPage(); await a.ask('/__google', post({ id: '', secret: '' })); await s.goto(`${a.base}/project.html?p=${nid}&key=${KEY}`); await s.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000, polling: 200 });
    await s.locator('.lv-share').click(); await s.getByRole('button', { name: 'Set up' }).click(); if (shots) await s.screenshot({ path: join(shots, 'google-1-setup.png') });
    await s.getByLabel('Client ID').fill(CLIENT); await s.getByLabel('Client secret').fill(SECRET); await s.getByRole('button', { name: 'Keep' }).click(); await s.getByText('Set up: invite').waitFor();
    await s.getByLabel('Name of who to invite').fill(`@${W}`); await s.getByRole('button', { name: 'Invite', exact: true }).click(); const field = s.getByLabel('Invitation'); await field.waitFor(); const inv2 = await field.inputValue(); if (shots) { await wait(300); await s.screenshot({ path: join(shots, 'google-2-invited.png') }); }
    check(/#google\./.test(inv2), 'under Share: set up, and a company invited');
    await g.getByLabel('Invitation').fill(inv2); await g.getByRole('button', { name: 'Join' }).click(); const a1 = g.getByText('Open that page again'); await a1.waitFor(); if (shots) await g.screenshot({ path: join(shots, 'google-3-joining.png') });
    await fetch(await a1.getAttribute('href')); await g.waitForURL(/\?p=new-one-/, { timeout: 15000 }); await g.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000, polling: 200 }); check(/New one/.test(await g.title()), 'on the page of projects: pasted, signed in, and it opens by itself');
    await g.goto(`${c.base}/project.html`); check(await g.getByRole('button', { name: 'Sign in again' }).count() >= 1, 'and may be signed in to again from there'); if (shots) await g.screenshot({ path: join(shots, 'google-4-list.png') });
  } finally { await br.close(); }
} catch (e) { check(false, e instanceof Error ? (e.stack ?? e.message).split('\n').slice(0, 6).join('\n') : String(e)); } finally { for (const h of ran) { h.removeAllListeners('exit'); h.kill(); } google.close(); await wait(100); rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
