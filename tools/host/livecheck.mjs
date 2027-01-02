// Several people in one project on clay-host: what each may do and reach, who holds what, that all of them end with the same world,
// and that it is all there after a restart. On a project of its own; no page.   node tools/host/livecheck.mjs [--build]
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(join(tmpdir(), 'clay-live-')), dir = join(tmp, 'projects/two-hands');
if (process.argv.includes('--build')) execFileSync('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await wait(20); } return false; };
mkdirSync(join(dir, 'assets'), { recursive: true }); cpSync(join(ROOT, 'templates/blank'), dir, { recursive: true });
cpSync(dir, join(tmp, 'projects/other'), { recursive: true });
let run, base, KEY = 'k'.repeat(32);
const start = async (port = 0) => {
  run = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--shell', `--root=${ROOT}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`, `--port=${port}`, `--key=${KEY}`], { stdio: ['pipe', 'pipe', 'inherit'] });
  base = await new Promise((ok, no) => { run.on('exit', () => no(new Error('clay-host ended'))); run.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
};
const stop = async () => { run.removeAllListeners('exit'); const gone = new Promise((r) => run.on('exit', r)); run.stdin.end(); await gone; };
/** one person's page: what it was told, laid up */
class One {
  constructor(key) { this.key = key; this.told = []; this.at = {}; }
  ask(path, o = {}) { return fetch(base + path, { ...o, headers: { 'x-clay-key': this.key, ...o.headers } }); }
  async do(op, more = {}) { const r = await this.ask('/__live/two-hands/do', { method: 'POST', body: JSON.stringify({ op, ...more }) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { text: t }; } return { ...(Array.isArray(j) ? { list: j } : j), code: r.status }; }
  edit(id, x, more = {}) { return this.do('edit', { step: 1, label: 'Move', changes: [{ path: ['assets', { by: 'id', id }], now: { id, x, y: 10 } }], ...more }); }
  async listen(q = '') {
    this.stop = new AbortController();
    const r = await this.ask(`/__live/two-hands/news?${q}`, { signal: this.stop.signal });
    void (async () => { let b = ''; const d = new TextDecoder(); try { for await (const c of r.body) { b += d.decode(c, { stream: true }); for (let i; (i = b.indexOf('\n\n')) >= 0; b = b.slice(i + 2)) { const e = /event: (\w+)\ndata: (.*)/.exec(b.slice(0, i)); if (e) this.hear(e[1], JSON.parse(e[2])); } } } catch { /* stopped */ } })();
    await until(() => this.whole);
  }
  hear(e, d) {
    if (e === 'whole') { this.whole = d; this.things = new Map((d.world.assets ?? []).map((a) => [a.id, a])); this.n = d.n; }
    else if (e === 'at') this.at[d.who] = d.at;
    else { this.told.push(d); if (d.n !== this.n + 1) this.gap = true; this.n = d.n; for (const c of d.edit?.changes ?? []) if (c.path[0] === 'assets') { if (c.now) this.things.set(c.path[1].id, c.now); else this.things.delete(c.path[1].id); } }
  }
  /** the things it has, in one order: where a thing comes in the list is checked in Rust (clay-live's tests) */
  get has() { return JSON.stringify([...this.things.values()].sort((a, b) => (a.id < b.id ? -1 : 1))); }
}
const file = () => JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8'));
try {
  await start();
  const boss = new One(KEY); await boss.listen();
  check(boss.whole.me === 'owner' && boss.whole.world.v === 1, 'the owner opens it, and has the whole of it');
  const invite = async (name, role, by = boss) => { const r = await by.do('invite', { name, role }); return r.address ? Object.assign(new One(new URL(r.address).searchParams.get('key')), { id: r.id, address: r.address }) : r; };
  const ama = await invite('Ama', 'builder'), kofi = await invite('Kofi', 'builder'), yaw = await invite('Yaw', 'viewer');
  await Promise.all([ama.listen(), kofi.listen(), yaw.listen()]);
  check(!readFileSync(join(dir, 'people.json'), 'utf8').includes(ama.key.split('~')[1]), 'three invited; their keys are not in the file');
  check(await until(() => boss.told.some((t) => t.person?.name === 'Ama' && t.person.here)), 'and seen to come in');

  // what a guest may reach
  const code = async (who, path, o) => (await who.ask(path, o)).status, post = (body = '{}') => ({ method: 'POST', body });
  const codes = await Promise.all(['/__projects', '/__projects/other/world.json', '/__live/other/news', '/__watch', '/__watch?p=other', '/__cars', '/__engine/tables'].map((p) => code(ama, p)));
  check(codes.every((c) => c === 403), `a guest reaches no other project, no list, none of the city's tools (${codes})`);
  check(await code(ama, '/__projects/two-hands/world.json') === 200 && await code(ama, '/__projects/two-hands/world.json', post()) === 403 && await code(ama, '/__world', post()) === 403, 'reads the project, and writes no file of it');
  check(await code(yaw, '/__projects/two-hands/assets/a.glb', post('x')) === 403 && await code(new One('two-hands~' + 'a'.repeat(32)), '/__live/two-hands/news') === 403, 'a viewer adds no model; a made-up key opens nothing');
  check((await fetch(ama.address, { redirect: 'manual' })).status === 302 && (await fetch(ama.address.replace(/.{4}$/, 'aaaa'), { redirect: 'manual' })).status !== 302, 'the invitation opens the page, and no other does');
  check(await code(boss, '/__projects/two-hands/world.json', post(JSON.stringify(file()))) === 423, 'while it is open together nothing else saves over it');
  check((await invite('X', 'viewer', ama)).code === 403, 'a builder invites nobody');
  const root = await invite('Esi', 'owner'), adm = await invite('Kwame', 'admin', root); await Promise.all([root.listen(), adm.listen()]);
  check(adm.id && (await adm.do('role', { id: yaw.id, role: 'admin' })).code === 403 && (await adm.do('expel', { id: root.id })).code === 403 && (await invite('X', 'owner', adm)).code === 403, 'a team has more than one owner; an admin makes no admins and takes out no owner');
  check((await root.do('role', { id: adm.id, role: 'viewer' })).code === 200 && (await invite('X', 'viewer', adm)).code === 403 && await until(() => boss.told.some((t) => t.person?.id === adm.id && t.person.role === 'viewer')), 'a role is changed while they are in, and holds from then on');
  const put = (who, name, text, onto = '', method = 'POST') => who.ask(`/__projects/two-hands/scripts/${name}`, { method, body: method === 'POST' ? text : undefined, headers: { 'x-onto': onto } }).then((r) => r.status), sum = (t) => createHash('sha256').update(t).digest('hex');
  await root.do('role', { id: adm.id, role: 'admin' });
  check(await put(ama, 'lamp.js', 'a') === 403 && await put(yaw, 'lamp.js', 'a') === 403 && await put(ama, '../scripts/lamp.js', 'a') === 403 && await put(ama, '%2e%2e/scripts/lamp.js', 'a') === 403 && (await ama.ask('/__projects/two-hands/%73cripts/lamp.js', post('a'))).status === 403, 'a script is written by no builder and no viewer, however the address is spelt');
  check(await put(adm, 'lamp.js', 'a') === 200 && await put(root, 'lamp.js', 'b', sum('a')) === 200 && await put(boss, 'fan.js', 'c') === 200, 'an admin and an owner write them');
  check((await (await ama.ask('/__projects/two-hands/scripts')).json()).join() === 'fan.js,lamp.js' && await (await yaw.ask('/__projects/two-hands/scripts/lamp.js')).text() === 'b', 'everybody has those that are there');
  check(await put(adm, 'lamp.js', 'z', sum('a')) === 409 && await put(adm, 'Bad Name.js', 'z') === 400 && await put(adm, 'x.html', 'z') === 400, 'never over what somebody else changed since, nor under any name');
  check(await put(ama, 'fan.js', '', sum('c'), 'DELETE') === 403 && await put(adm, 'fan.js', '', sum('c'), 'DELETE') === 200 && await code(ama, '/__projects/two-hands/scripts/fan.js') === 404, 'and taken out by an admin alone');
  const plug = (who, name, onto = '', method = 'POST') => who.ask(`/__projects/two-hands/plugins/${name}`, { method, body: method === 'POST' ? '{}' : undefined, headers: { 'x-onto': onto } }).then((r) => r.status);
  check(await plug(ama, 'ama.row/main.js') === 403 && await plug(ama, 'allowed.json') === 403 && await plug(yaw, 'allowed.json') === 403 && await plug(ama, '%2e%2e/PLUGINS/allowed.json') !== 200 && await plug(adm, 'ama.row/plugin.json') === 200 && await plug(adm, 'allowed.json') === 200, 'plugins too are put in and allowed by admins and owners alone');
  check(await (await ama.ask('/__projects/two-hands/plugins')).text() === '["ama.row"]' && await plug(ama, 'ama.row/plugin.json', sum('{}'), 'DELETE') === 403, 'and are there for everybody');
  // backups: kept before the first write over, seen and brought back by admins and owners alone, for everyone in it
  const back = (who, t = '', m = 'GET') => who.ask(`/__projects/two-hands/backups${t}`, { method: m }), was = boss.has;
  await ama.edit('bk', 12); await until(() => file().assets?.some((a) => a.id === 'bk')); const l0 = await (await back(adm)).json();
  check(l0.length >= 1 && (await back(ama)).status === 403 && (await back(ama, `/${l0[0][0]}`, 'POST')).status === 403 && (await back(adm, '/12', 'POST')).status === 404 && (await back(adm, '/..%2fworld', 'POST')).status === 400, 'the world as it was is kept, for admins and owners');
  check((await back(adm, `/${l0[0][0]}`, 'POST')).status === 200 && await until(() => !ama.things.has('bk') && !kofi.things.has('bk')) && ama.has === kofi.has && !file().assets?.some((a) => a.id === 'bk'), 'brought back, it is what everybody has');
  const l1 = await (await back(adm)).json(); check(l1.length > l0.length && (await back(adm, `/${l1[0][0]}`, 'POST')).status === 200 && await until(() => ama.things.has('bk')), 'and what was there before that can be brought back too');
  await ama.do('release', { key: ama.told.map((t) => t.claim?.key).filter(Boolean).at(-1) ?? '' });
  check((await root.do('expel', { id: 'owner' })).code === 404 && (await boss.do('expel', { id: root.id })).code === 200 && (await boss.do('expel', { id: adm.id })).code === 200, 'nobody takes out whoever is at the machine itself, who can take out anybody');

  // claims
  const a1 = await ama.edit('hut', 10);
  check(a1.claimed && Object.keys(a1.claimed).length === 1, `the first edit claims its block (${Object.keys(a1.claimed ?? {})})`);
  const key = Object.keys(a1.claimed)[0], late = await kofi.edit('hut', 20);
  check(late.code === 409 && late.no === 'held' && late.by === ama.id && (await kofi.do('drafts')).list.length === 1, 'another is refused, told by whom, and keeps what they made');
  check((await yaw.edit('tree', 900)).no === 'may not', 'a viewer changes nothing');
  check(await until(() => yaw.things.get('hut')?.x === 10), 'everyone sees it');
  check((await kofi.do('release', { key })).code === 409 && (await boss.do('release', { key })).code === 200, 'only an admin or the owner lets go of somebody else\'s');
  check((await ama.edit('hut', 30, { under: a1.claimed })).no === 'late', 'what was made before that is late, not lost');
  await boss.do('hand', { key, to: kofi.id }); check((await kofi.edit('hut', 40)).code === 200, 'handed to another, who goes on');
  await kofi.do('at', { at: { x: 5 } }); check(await until(() => ama.at[kofi.id]?.x === 5), 'where people are is seen');
  const line = (to) => ({ changes: [{ path: ['bridges', { by: 'id', id: 'long' }], now: { id: 'long', nodes: [{ x: 900, y: 10 }, { x: to, y: 10 }] } }] });
  const w = await ama.do('edit', line(10));
  check(w.waits && w.on[0] === kofi.id, 'a line into somebody\'s block waits for them');
  check((await ama.do('answer', { id: w.waits, yes: true })).code === 409 && (await kofi.do('answer', { id: w.waits, yes: true })).code === 200 && await until(() => boss.told.some((t) => t.edit?.changes[0].path[0] === 'bridges')), 'they say yes, and it is in');

  // what must not be able to break it
  const rot = [{ path: [], now: {} }, { path: ['v'], now: 2 }, { path: ['blocks'], now: 3 }, { path: ['blocks', { by: 'id', id: 'x' }], now: { id: 'x' } }, { path: ['assets', 'x'], now: 1 }, { path: ['assets', { by: 'id', id: 'q' }], now: { id: 'other' } }, { path: ['a', 'b', 'c', 'd'], now: 1 }, { path: 'assets' }, 7, { path: ['settings'] }];
  const got = []; for (const c of rot) got.push((await boss.do('edit', { changes: [c] })).code);
  check(got.every((c) => c === 400 || c === 409), `ten broken edits refused (${got})`);
  check((await boss.ask('/__live/two-hands/do', { method: 'POST', body: '{"op":"edit","changes":[{' })).status === 400 && (await boss.do('nothing')).code === 400, 'and what is no request at all');

  // three at once
  let went = 0, refused = 0;
  const work = async (who, k) => { for (let i = 0; i < 150; i++) { const r = await who.edit(`n${(i * k) % 12}`, ((i * k * 97) % 1800) - 900); if (r.code === 200) went++; else refused++; if (i % 10 === 9) await Promise.all([...new Set(who.told.filter((t) => t.claim?.holder === (who.id ?? 'owner')).map((t) => t.claim.key))].map((key) => who.do('release', { key }))); } };
  const t0 = performance.now(); await Promise.all([work(boss, 1), work(ama, 5), work(kofi, 7)]); const ms = performance.now() - t0;
  const all = [boss, ama, kofi, yaw]; await until(() => new Set(all.map((p) => p.n)).size === 1);
  check(new Set(all.map((p) => p.has)).size === 1 && !all.some((p) => p.gap) && went > 50 && refused > 20, `three at once: ${went} edits in, ${refused} refused, all four have the same, nothing missed (${Math.round(ms / (went + refused))} ms an edit)`);

  // away and back, and changed by another program
  ama.stop.abort(); const from = ama.n; check(await until(() => boss.told.some((t) => t.person?.id === ama.id && !t.person.here), 12000), 'someone who goes is seen to go');
  await kofi.do('claim', { keys: ['settings:sky'] }); await kofi.do('edit', { changes: [{ path: ['settings', 'sky', 'haze'], now: 3 }] });
  const heard = ama.told.length, wholes = ama.whole; await ama.listen(`run=${ama.whole.run}&after=${from}`);
  check(await until(() => ama.told.slice(heard).some((t) => t.edit?.changes[0].path[2] === 'haze')) && ama.whole === wholes, 'back again: only what was missed');
  await until(() => file().settings.sky?.haze === 3);
  const f = file(); f.assets.push({ id: 'byhand', x: 1, y: 1 }); writeFileSync(join(dir, 'world.json'), JSON.stringify(f, null, 1)); await boss.edit('n1', 5);
  check(await until(() => boss.things.has('byhand') && file().assets.some((a) => a.id === 'byhand')), 'the file changed by another program: taken in, not written over');

  // stopped and started
  const had = boss.has, holds = (await boss.do('history')).list.length; await stop(); await start();
  const again = new One(KEY), kofi2 = new One(kofi.key); await Promise.all([again.listen(), kofi2.listen()]);
  check(again.has === had && again.whole.claims.some((c) => c.key === 'settings:sky' && c.holder === kofi.id) && (await again.do('history')).list.length === holds && (await kofi2.do('drafts')).list.length > 0, 'started again: the world, the claims, the drafts and the history are there');
  await again.do('expel', { id: kofi.id }); check(await code(kofi2, '/__live/two-hands/news') === 403 && await until(() => again.told.some((t) => t.claim?.key === 'settings:sky' && !t.claim.holder)), 'sent away: the key opens nothing, and what they held is free');
} catch (e) { check(false, e instanceof Error ? `${e.message} ${e.stack?.split('\n')[1]}` : String(e)); } finally { try { run?.kill(); } catch { /* ended */ } rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
