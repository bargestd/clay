// clay-host and the dev server asked the same things, each on a small project of its own: every answer and every file left behind is held
// against the other's. Then what only clay-host does: who is let in, files given out, a changed file told.
//   node tools/host/samecheck.mjs [--build] [--host=<the clay-host program>]
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:net';
import { serveAlone } from './shim.mjs';

const ROOT = new URL('../..', import.meta.url).pathname, args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const PROGRAM = args.host ?? join(ROOT, 'wasm/target/native/clay-host'), KEY = 'checkcheckcheckcheck';
if ('build' in args) execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
let bad = 0, n = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const tmp = await mkdtemp(join(tmpdir(), 'clay-host-')), A = join(tmp, 'dev'), B = join(tmp, 'host');
const WORLD = JSON.stringify({ v: 1, settings: {}, blocks: {}, landmarks: {}, assetFiles: [{ id: 'imported/kept', file: 'kept.glb' }] }, null, 1), CITY = '{"v":1,"structures":[],"areas":[]}';
for (const r of [A, B]) {
  for (const d of ['public/edits/assets', 'public/textures', 'public/models', 'src/game/tables', 'src/game/screens', 'pipeline', 'page/assets', 'projects']) await mkdir(join(r, d), { recursive: true });
  await cp(join(ROOT, 'templates/blank'), join(r, 'templates/blank'), { recursive: true });
  await writeFile(join(r, 'public/edits/world.json'), WORLD); await writeFile(join(r, 'public/edits/city-edits.json'), CITY);
  for (const f of ['kept', 'loose']) await writeFile(join(r, `public/edits/assets/${f}.glb`), f);
  await writeFile(join(r, 'src/game/tables/a.table.json'), '{"rows":[1,2.5,"x"],"o":{}}'); await writeFile(join(r, 'src/game/screens/theme.json'), '{"a":"é"}'); await writeFile(join(r, 'src/game/screens/bad.screen.json'), '{');
  await writeFile(join(r, 'page/index.html'), '<title>page</title>'); await writeFile(join(r, 'page/assets/x-123.js'), 'let a = 1;'); await writeFile(join(r, 'public/textures/t.png'), '0123456789');
  await writeFile(join(r, 'secret.txt'), 'secret'); await symlink(join(r, 'secret.txt'), join(r, 'public/link.txt'));
}
const [{ cityEdits }, { worldEdits }, { projects }, { engineFiles }] = await Promise.all(['edits', 'world', 'projects', 'engine'].map((f) => import(`../vite.${f}.ts`)));
const dev = await serveAlone(A, [cityEdits(A), worldEdits(A), projects(A), engineFiles(A)]);
// (a home of its own: with yours, the city last opened in Clay is the game it writes to, and these files went into the real one, 2 Jan 2027)
const host = spawn(PROGRAM, [`--root=${B}`, `--home=${join(tmp, 'home')}`, '--port=0', `--key=${KEY}`, `--page=${join(B, 'page')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
const PORT = await new Promise((ok, no) => { host.on('error', no); host.on('exit', (c) => no(new Error(`clay-host ended (${c})`))); host.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(d); if (m) ok(Number(m[1])); }); });

const ask = (port, method, path, { body, heads = {}, key = true, host: as } = {}) => new Promise((ok, no) => {
  const b = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const q = request({ host: '127.0.0.1', port, method, path, setHost: false, headers: { Host: as ?? `localhost:${port}`, ...(key ? { 'x-clay-key': KEY } : {}), ...(b ? { 'Content-Length': b.length } : {}), ...heads } }, (r) => {
    const l = []; r.on('data', (c) => l.push(c)); r.on('end', () => ok({ code: r.statusCode, heads: r.headers, body: Buffer.concat(l) }));
  });
  q.on('error', no); if (b) q.write(b); q.end();
});
const files = async (dir, at = '') => { const o = {}; for (const e of await readdir(join(dir, at), { withFileTypes: true })) { const p = join(at, e.name); if (e.isDirectory()) Object.assign(o, await files(dir, p)); else o[p] = sha(await readFile(join(dir, p))); } return o; };
const json = (b) => { try { return JSON.parse(b); } catch { return undefined; } };
/** the same of both. `words`: an error's own words may differ (they are the JSON readers'), its code not */
async function same(what, method, path, o = {}) {
  const [a, b] = await Promise.all([ask(dev.address().port, method, path, o), ask(PORT, method, path, o)]);
  const ja = json(a.body), jb = json(b.body), strip = (j) => JSON.stringify(j, (k, v) => (k === 'at' ? 0 : k === 'error' && o.words ? '' : v));
  let why = a.code !== b.code ? `${a.code} and ${b.code}: ${b.body}` : '';
  if (!why && !o.words && (ja !== undefined ? strip(ja) !== strip(jb) : !a.body.equals(b.body))) why = `“${a.body}” and “${b.body}”`;
  if (!why && o.words && ja && strip(ja) !== strip(jb)) why = `${strip(ja)} and ${strip(jb)}`;
  const type = (r) => (r.heads['content-type'] ?? '').split(';')[0];
  if (!why && a.code === 200 && type(a) && type(a) !== type(b)) why = `${type(a)} and ${type(b)}`;
  // (the world as it was is kept by clay-host alone: livecheck and backupcheck prove that)
  const kept = (o) => Object.fromEntries(Object.entries(o).filter(([f]) => !/^projects\/[^/]+\/backups\//.test(f))), [fa, fb] = (await Promise.all([files(A), files(B)])).map(kept);
  if (!why && JSON.stringify(Object.entries(fa).sort()) !== JSON.stringify(Object.entries(fb).sort())) why = `the files differ: ${[...new Set([...Object.keys(fa), ...Object.keys(fb)])].filter((f) => fa[f] !== fb[f]).join(', ')}`;
  n++;
  if (why) check(false, `${what} (${method} ${path}): ${why}`);
}
try {
  for (const [at, file, was, now] of [['/__world', 'public/edits/world.json', WORLD, WORLD.replace('"settings": {}', '"settings": {"a": 1.50, "é": "ɔ"}')], ['/__edits', 'public/edits/city-edits.json', CITY, CITY.replace('[]', '[{"id":1}]')]]) {
    await same('read by address', 'GET', at);
    await same('no version said', 'POST', at, { body: now }); await same('another version', 'POST', at, { body: now, heads: { 'x-onto': sha('no') } });
    await same('not JSON', 'POST', at, { body: '{"v":1,', heads: { 'x-onto': sha(was) }, words: true }); await same('not edits', 'POST', at, { body: { v: 2 }, heads: { 'x-onto': sha(was) }, words: true });
    await same('a list for a part', 'POST', at, { body: { v: 1, settings: [], blocks: {}, landmarks: {}, structures: {}, areas: [] }, heads: { 'x-onto': sha(was) }, words: true });
    await same('saved', 'POST', at, { body: now, heads: { 'x-onto': sha(was) } }); await same('saved twice', 'POST', at, { body: now, heads: { 'x-onto': sha(was) } });
    check(await readFile(join(B, file), 'utf8') === now, `${at}: a Save is written as it was sent, and only onto what was read`);
    await same('back', 'POST', at, { body: was, heads: { 'x-onto': sha(now) } });
  }
  for (const m of ['Big Tree (2).GLB', 'a.b.glTF', '.glb', '', 'x.exe', '../../up.glb', `${'long '.repeat(30)}.glb`, 'Café.glb', '%%%.glb']) await same('a model kept', 'POST', `/__asset?name=${encodeURIComponent(m)}`, { body: Buffer.from([1, 2, 3, 0, 255]) });
  for (const m of ['kept.glb', 'loose.glb', 'none.glb', '../world.json', 'big-tree-2.glb']) await same('a copy deleted', 'DELETE', `/__asset?name=${encodeURIComponent(m)}`);
  await same('assets listed', 'GET', '/__asset');
  await same('no projects', 'GET', '/__projects');
  const names = ['My World', 'My World', 'Café Ñandú!', 'Ɔdɔ Ɛyɛ', 'İstanbul Ế Å', '한국 2', '日本', '..', '  spaced  ', 'x'.repeat(60), 'x'.repeat(61), '   ', '"quoted" \\ back', '😀'.repeat(30), '😀'.repeat(31), `${'ab '.repeat(17)}cd`];
  for (const name of names) await same(`a project named ${name}`, 'POST', '/__projects', { body: { name } });
  await same('what it is for, as it is made', 'POST', '/__projects', { body: { name: 'Aimed', targets: { web: {}, xbox: {} } } });
  for (const t of [{ dos: {} }, null, [], { web: 1 }]) await same('for what is not a target', 'POST', '/__projects', { body: { name: 'z', targets: t } });
  for (const t of [{}, { web: {}, mac: { a: 1.5 } }, { dos: {} }, []]) await same('what it is for, later', 'POST', '/__projects/aimed/targets', { body: t });
  for (const t of [{ sky: {} }, { sky: {}, water: {} }, {}, { moon: {} }, [], { sky: 1 }]) await same('the packs it has on', 'POST', '/__projects/aimed/packs', { body: t });
  await same('and its file after', 'GET', '/__projects/aimed/clay.project.json'); await same('packs of no project', 'POST', '/__projects/none/packs', { body: {} });
  await same('of no project', 'POST', '/__projects/none/targets', { body: {} }); await same('a game for what cannot be built yet', 'POST', '/__projects/aimed/export', { body: { target: 'xbox' } });
  for (const body of ['', '{', '{"name":5}', '[]', 'x'.repeat(200)]) await same('no name', 'POST', '/__projects', { body, words: true });
  const ids = async (p) => json((await ask(p, 'GET', '/__projects')).body).map((x) => `${x.id}|${x.name}`).sort().join();
  check(await ids(PORT) === await ids(dev.address().port) && (await ids(PORT)).split(',').length === names.length - 3 + 1, 'the same projects under the same names');
  const p = '/__projects/my-world', blank = sha(await readFile(join(B, 'projects/my-world/world.json')));
  for (const f of ['clay.project.json', 'world.json', 'nothing.json', '..%2fmy-world-2%2fworld.json', 'assets/a.glb', 'assets', '', '%zz']) for (const m of ['GET', 'HEAD']) await same('a file of it', m, `${p}/${f}`, { words: f === '%zz' });
  for (const id of ['none', '-x', 'A', '%2e%2e']) await same('no such project', 'GET', `/__projects/${id}/world.json`), await same('no such project', 'POST', `/__projects/${id}/world.json`, { body: WORLD });
  await same('its world', 'POST', `${p}/world.json`, { body: WORLD, heads: { 'x-onto': blank } }); await same('its world, late', 'POST', `${p}/world.json`, { body: WORLD, heads: { 'x-onto': blank } });
  await same('not a world', 'POST', `${p}/world.json`, { body: '[]', heads: { 'x-onto': sha(WORLD) }, words: true }); await same('its name written', 'POST', `${p}/clay.project.json`, { body: '{}' });
  for (const f of ['kept.glb', 'free.gltf', 'Bad.glb', 'a.exe']) await same('its model', 'POST', `${p}/assets/${f}`, { body: 'model' });
  for (const f of ['kept.glb', 'free.gltf']) await same('its copy deleted', 'DELETE', `${p}/assets/${f}`, { words: true });
  const one = 'export default 1;\n', two = 'export default 2;\n', q1 = `${p}/scripts/spin.js`;
  await same('no scripts yet', 'GET', `${p}/scripts`);
  for (const f of ['Spin.js', 'a.ts', '-a.js', '..%2fworld.js', `${'a'.repeat(61)}.js`, 'A/b.js', 'a/b/c/d/e/f/g/h/i/j.js', 'a%2f..%2fb.js']) for (const m of ['GET', 'POST']) await same('a script of a wrong name', m, `${p}/scripts/${f}`, { ...(m === 'POST' ? { body: one, heads: { 'x-onto': '' } } : {}), words: true });
  await same('a script made', 'POST', q1, { body: one, heads: { 'x-onto': '' } }); await same('made twice', 'POST', q1, { body: two, heads: { 'x-onto': '' }, words: true }); await same('no version said', 'POST', q1, { body: two, words: true });
  await same('read', 'GET', q1); await same('written on', 'POST', q1, { body: two, heads: { 'x-onto': sha(one) } }); await same('late', 'POST', q1, { body: one, heads: { 'x-onto': sha(one) }, words: true });
  await same('listed', 'GET', `${p}/scripts`); await same('one that is not there', 'GET', `${p}/scripts/none.js`, { words: true }); await same('of no project', 'GET', '/__projects/none/scripts', { words: true });
  const put = (what) => ['POST', `${p}/scripts`, { body: JSON.stringify(what), words: true }];
  for (const [n, w] of [['made', { folder: 'foes' }], ['made again', { folder: 'foes' }], ['of a wrong name', { folder: 'Foes' }], ['out of the project', { folder: '../up' }], ['in it, one more', { folder: 'foes/boss' }], ['a script into it', { move: 'spin.js', to: 'foes/spin.js' }], ['one that is not there', { move: 'none.js', to: 'foes/none.js' }],
    ['deleted, not empty', { drop: 'foes' }], ['into itself', { move: 'foes', to: 'foes/boss/foes' }], ['called another name', { move: 'foes', to: 'people' }], ['onto one that is there', { move: 'people/boss', to: 'people' }], ['an empty one deleted', { drop: 'people/boss' }], ['deleted twice', { drop: 'people/boss' }], ['nothing said', {}]]) { await same(`a folder ${n}`, ...put(w)); await same(`and the list`, 'GET', `${p}/scripts`); }
  await same('read where it went', 'GET', `${p}/scripts/people/spin.js`); await same('and back', ...put({ move: 'people/spin.js', to: 'spin.js' })); await same('its folder deleted', ...put({ drop: 'people' }));
  await same('deleted late', 'DELETE', q1, { heads: { 'x-onto': sha(one) }, words: true }); await same('deleted', 'DELETE', q1, { heads: { 'x-onto': sha(two) } }); await same('none again', 'GET', `${p}/scripts`);
  // the whole game's own scripts, and what would open one elsewhere (only where there is nothing to open: nothing is shown on this screen)
  const c1 = '/__city/scripts/rules.js';
  await same('the city has none', 'GET', '/__city/scripts'); await same('not its world', 'GET', '/__city/world.json', { words: true }); await same('a wrong name', 'POST', '/__city/scripts/..%2frules.js', { body: one, heads: { 'x-onto': '' }, words: true });
  await same('one made', 'POST', c1, { body: one, heads: { 'x-onto': '' } }); await same('listed', 'GET', '/__city/scripts'); await same('read', 'GET', c1); await same('late', 'POST', c1, { body: two, heads: { 'x-onto': '' }, words: true });
  for (const how of ['open', 'folder', 'run']) await same('one that is not there, opened', 'POST', `/__city/scripts/none.js/${how}`, { body: '', words: true });
  await same('deleted', 'DELETE', c1, { heads: { 'x-onto': sha(one) } }); await same('none again', 'GET', '/__city/scripts');
  const g = `${p}/plugins`, held = (x) => ({ heads: { 'x-onto': x }, words: true });
  await same('no plugins yet', 'GET', g);
  for (const f of ['ama.js', 'ama/main.js', 'Ama.row/main.js', 'ama.row.x/main.js', 'ama.row/other.js', 'ama.row/plugin.json/x', '..%2f..%2fworld.json', 'world.json', `${'a'.repeat(41)}.row/main.js`]) for (const m of ['GET', 'POST', 'DELETE']) await same(`a plugin's file of a wrong name (${f})`, m, `${g}/${f}`, { ...(m === 'POST' ? { body: one } : {}), ...held('') });
  await same('its code alone', 'POST', `${g}/ama.row/main.js`, { body: one, ...held('') }); await same('is no plugin yet', 'GET', g);
  await same('its manifest', 'POST', `${g}/ama.row/plugin.json`, { body: '{}', ...held('') }); await same('now it is', 'GET', g); await same('read', 'GET', `${g}/ama.row/main.js`, { words: true });
  await same('written late', 'POST', `${g}/ama.row/main.js`, { body: two, ...held('') }); await same('what is allowed', 'POST', `${g}/allowed.json`, { body: '{}', ...held('') }); await same('is not in the list', 'GET', g);
  await same('its code out', 'DELETE', `${g}/ama.row/main.js`, held(sha(one))); await same('and its manifest', 'DELETE', `${g}/ama.row/plugin.json`, held(sha('{}'))); await same('no plugins again', 'GET', g);
  await same('another site', 'POST', '/__projects', { body: { name: 'z' }, heads: { 'sec-fetch-site': 'cross-site' } });
  for (const w of ['tables', 'screens', 'other', '']) await same('the tables', 'GET', `/__engine/${w}`, { words: true });
  for (const [w, body] of [['tables', { file: 'b.table.json', data: { n: 1, l: [], o: {}, t: 'é\n', d: [[1, 2], { a: null }] } }], ['tables', { file: 'c.table.json', data: [1] }], ['tables', { file: 'b.table.json', drop: true }], ['tables', { file: 'b.table.json', drop: true }], ['tables', { file: '../x.table.json', data: {} }],
    ['tables', { file: 'x.screen.json', data: {} }], ['screens', { file: 'theme.json', data: { a: 1 } }], ['screens', { file: 'x.piece.json', data: { a: 1 } }], ['screens', { file: 'x.screen.json' }], ['screens', { file: 'x.screen.json', data: 5 }], ['screens', '{']]) await same('a table', 'POST', `/__engine/${w}`, { body, words: true });
  check(!bad, `${n} requests: the same answers, and the same files after each`);

  // what only clay-host does
  const q = (...a) => ask(PORT, ...a), no = async (what, code, ...a) => { const r = await q(...a); check(r.code === code && !/secret/.test(r.body), `${what}: ${r.code}`); };
  // (a browser takes the dots out before it asks; where they come anyway, the dev server follows them and this does not)
  for (const f of ['../my-world-2/world.json', '%2e%2e/my-world-2/world.json']) await no(`from one project into another: ${f}`, 404, 'GET', `${p}/${f}`);
  await no('another name for this machine', 421, 'GET', '/', { host: `evil.example:${PORT}` });
  await no('no key, a file of the project', 403, 'GET', `${p}/world.json`, { key: false }); await no('no key, a Save', 403, 'POST', '/__world', { key: false, body: WORLD });
  await no('no key, the page', 403, 'GET', '/', { key: false }); await no('a wrong key', 403, 'GET', '/', { key: false, heads: { 'x-clay-key': 'checkcheckcheckchecj' } });
  await no('a Save from another site, even with the key', 403, 'POST', '/__world', { body: WORLD, heads: { origin: 'http://evil.example' } }); await no('from another program’s page on this machine', 403, 'POST', '/__world', { body: WORLD, heads: { origin: 'http://localhost:1' } });
  const door = await q('GET', `/?a=1&key=${KEY}&b=2`, { key: false }), cookie = door.heads['set-cookie']?.[0] ?? '';
  check(door.code === 302 && door.heads.location === '/?a=1&b=2' && /HttpOnly; SameSite=Strict/.test(cookie), 'the address with the key lets the browser in, and the key leaves the address');
  check((await q('GET', `//evil.example/x.html?key=${KEY}`, { key: false })).heads.location === '/evil.example/x.html', 'it cannot be made to send the browser elsewhere');
  check((await q('GET', '/', { key: false, heads: { cookie: cookie.split(';')[0] } })).body.toString() === '<title>page</title>', 'with it, the page');
  for (const f of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/link.txt', '/.git/config', '/textures/../../secret.txt', '/textures']) await no(`not given out: ${f}`, 404, 'GET', f);
  const t = await q('GET', '/textures/t.png'), part = await q('GET', '/textures/t.png', { heads: { range: 'bytes=2-4' } });
  check(t.heads['content-type'] === 'image/png' && t.heads['cross-origin-embedder-policy'] === 'require-corp' && part.code === 206 && part.body.toString() === '234' && part.heads['content-range'] === 'bytes 2-4/10', 'a picture, and a part of it');
  check((await q('GET', '/textures/t.png', { heads: { 'if-none-match': t.heads.etag } })).code === 304 && /immutable/.test((await q('GET', '/assets/x-123.js')).heads['cache-control']), 'not sent again while it is the same');
  await no('a range outside it', 416, 'GET', '/textures/t.png', { heads: { range: 'bytes=20-' } });
  const raw = (text) => new Promise((ok) => { const s = connect(PORT, '127.0.0.1'); let o = ''; s.on('data', (d) => { o += d; }); s.on('close', () => ok(o)); s.on('error', () => ok(o)); s.end(text); });
  const h = `Host: localhost:${PORT}\r\nx-clay-key: ${KEY}\r\n`;
  check(/ 400 /.test(await raw(`POST /__world HTTP/1.1\r\n${h}Content-Length: 1\r\nContent-Length: 2\r\n\r\nab`)) && / 411 /.test(await raw(`POST /__world HTTP/1.1\r\n${h}Transfer-Encoding: chunked\r\n\r\n0\r\n\r\n`))
    && / 413 /.test(await raw(`POST /__world HTTP/1.1\r\n${h}Content-Length: 99999999999\r\n\r\n`)) && / 431 /.test(await raw(`GET / HTTP/1.1\r\n${h}X: ${'y'.repeat(70000)}\r\n\r\n`)) && / 400 /.test(await raw('hello\r\n\r\n')), 'requests made to confuse it are refused');
  check((await raw(`GET /textures/t.png HTTP/1.1\r\n${h}\r\nGET /textures/t.png HTTP/1.1\r\n${h}Connection: close\r\n\r\n`)).match(/0123456789/g)?.length === 2, 'two on one connection');
  // a changed file
  const heard = [], news = request({ host: '127.0.0.1', port: PORT, path: '/__watch?p=my-world', headers: { Host: `localhost:${PORT}`, 'x-clay-key': KEY } }, (r) => r.on('data', (d) => heard.push(String(d))));
  news.on('error', () => {}); news.end();
  const until = async (f) => { for (let i = 0; i < 60; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  await until(() => heard.join('').includes('ready'));
  const t0 = Date.now(); await writeFile(join(B, 'public/textures/t.png'), 'changed'); await writeFile(join(B, 'projects/my-world/assets/new.glb'), 'x');
  check(await until(() => /"url":"\/textures\/t\.png","gone":false/.test(heard.join('')) && /my-world\/assets\/new\.glb/.test(heard.join(''))), `a changed texture and a new model are told (${Date.now() - t0} ms)`);
  await rm(join(B, 'projects/my-world/assets/new.glb'));
  check(await until(() => /new\.glb","gone":true/.test(heard.join(''))), 'and one that is gone');
  news.destroy();
  await no('a tool that bakes, in a project with none', 502, 'GET', '/__bake');
} finally {
  host.removeAllListeners('exit'); host.kill(); dev.close(); dev.closeAllConnections();
  await rm(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
