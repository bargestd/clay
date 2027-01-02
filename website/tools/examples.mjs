// Every example of the site opened as somebody would who has just got it: no error, it plays, does what its page says, stops with all back in
// its place, and is made into a game that starts in a browser. Takes its picture too.   node website/tools/examples.mjs [collect|lakeside|…]
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openClay, PLAYER, ROOT } from './clay.mjs';

const DIR = join(ROOT, 'website/examples'), OUT = join(ROOT, 'website/pictures'), all = JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')), list = all.filter((e) => !process.argv[2] || e.id === process.argv[2]);
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, clay = await openClay(); mkdirSync(OUT, { recursive: true });
setTimeout(() => { console.log('FAIL it did not end in time'); clay.close().then(() => process.exit(1)); }, 90000).unref();
const LOOK = { collect: { x: 4, y: 7, z: 10, yaw: 0.12, pitch: -0.26 }, lakeside: { x: 26, y: 7, z: 50, yaw: 0.75, pitch: -0.16 }, crossing: { x: 24, y: 10, z: 31, yaw: 0.72, pitch: -0.3 } };
const at = (p, v) => p.evaluate((w) => window.__accra.editor.host.cam.set(w), v), said = (p, r) => p.getByText(r).first().waitFor({ timeout: 6000 }).then(() => true, () => false);
/** what each page says of it, seen to be so while it plays */
const DOES = {
  async collect(p) {
    check(await said(p, 'Find all 6 crates'), 'collect: it says how many there are');
    let n = 0; for (const [x, y] of [[0, 12], [-17, 24], [19, 30], [-4, 44], [27, 7]]) { await at(p, { x, y: 2, z: -y, yaw: 0, pitch: 0 }); if (await said(p, `${n + 1} of 6`)) n++; } check(n === 5, `collect: ${n} of 5 crates counted`);
    await at(p, { x: -25, y: 2, z: 2, yaw: 0, pitch: 0 }); check(await said(p, 'There is one in here'), 'collect: the area gives its hint');
    await at(p, { x: -29, y: 2, z: -3, yaw: 0, pitch: 0 }); check(await said(p, /All of them, in \d+ seconds\. 10 points/), 'collect: the end, with the score');
  },
  async lakeside() {},
  async crossing(p) {
    // (the road alone, no sky in it: what changes there is the traffic)
    const clip = { x: 400, y: 380, width: 440, height: 300 }, one = await p.screenshot({ clip }); await p.waitForTimeout(2000); check(!one.equals(await p.screenshot({ clip })), 'crossing: the traffic moves');
    // and at noon every lamp is put out by its script
    const noon = JSON.parse(readFileSync(join(DIR, 'crossing/world.json'), 'utf8')); noon.settings.sky.time = 0.5; await clay.add('noon', join(DIR, 'crossing')); writeFileSync(join(clay.tmp, 'projects/noon/world.json'), JSON.stringify(noon));
    const q = await clay.page(1000, 700, 1); await clay.open(q, 'noon'); await q.waitForTimeout(1500);
    await q.evaluate(() => { const L = window.__accra.editor.host.lights, was = L.play.bind(L); L.play = (m) => { if (m) window.__out = [...m.values()].filter((l) => l.off).length; return was(m); }; });
    await q.getByRole('button', { name: 'Play', exact: true }).last().click(); await q.waitForTimeout(1500); const out = await q.evaluate(() => window.__out ?? 0), lamps = noon.lights.lights.length; check(out === lamps, `crossing: at noon ${out} of ${lamps} lamps are out`); await q.close();
  },
};
async function one(e) {
  await clay.add(e.id, join(DIR, e.id)); const p = await clay.page(1280, 800); await clay.open(p, e.id); await at(p, LOOK[e.id]); await p.waitForTimeout(8000);
  const before = await p.evaluate(() => JSON.stringify(Object.values(window.__accra.editor.store.getState().entities).map((x) => [x.id, x.position, x.rotation])));
  await p.getByRole('button', { name: 'Play', exact: true }).last().click(); await p.waitForTimeout(1200);
  await DOES[e.id](p); await p.getByRole('button', { name: 'Stop', exact: true }).last().click(); await p.waitForTimeout(500);
  check(before === await p.evaluate(() => JSON.stringify(Object.values(window.__accra.editor.store.getState().entities).map((x) => [x.id, x.position, x.rotation]))), `${e.id}: all is back after Stop`);
  check(!p.errors.length, `${e.id}: the editor says nothing is wrong${p.errors.length ? `: ${p.errors.slice(0, 3).join(' | ')}` : ''}`);
  await p.close();
  const made = execFileSync(join(ROOT, 'wasm/target/native/clay-host'), [`--root=${clay.tmp}`, `--player=${PLAYER}`, `--home=${join(clay.tmp, 'home')}`, `--export=${join(clay.tmp, 'projects', e.id)}`, `--start=${JSON.stringify(LOOK[e.id])}`], { encoding: 'utf8' });
  const port = 5490 + all.indexOf(e), web = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', join(clay.tmp, 'projects', e.id, 'builds/web')], { stdio: 'ignore' });
  try {
    await new Promise((r) => setTimeout(r, 700)); const g = await (await clay.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage(), wrong = []; g.on('pageerror', (x) => wrong.push(x.message)); g.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) wrong.push(`${r.status()} ${r.url()}`); });
    const says = e.id === 'collect' ? g.goto(`http://127.0.0.1:${port}/`).then(() => g.getByText('Find all 6 crates').first().waitFor({ timeout: 20000 })).then(() => true, () => false) : await g.goto(`http://127.0.0.1:${port}/`) && null; const opened = await g.locator('#loading').waitFor({ state: 'detached', timeout: 30000 }).then(() => true, () => false); await g.waitForTimeout(e.id === 'collect' ? 1500 : 15000);
    if (e.id === 'collect') check(await says, 'collect: the game itself says what to do');
    const png = join(clay.tmp, `${e.id}.png`); await g.screenshot({ path: png }); execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', png, '--out', join(OUT, `example-${e.id}.jpg`)], { stdio: 'ignore' });
    check(opened && await g.title() === e.title && !wrong.length, `${e.id}: made into a game, and it starts ${/"bytes":(\d+)/.exec(made)?.[1] ?? ''}${wrong.length ? ` ${wrong.slice(0, 3)}` : ''}`); await g.close();
  } finally { web.kill(); }
}
try { await Promise.all(list.map(one)); } catch (e) { bad++; console.log(`FAIL ${e.message}`); } finally { await clay.close(); }
console.log(bad ? `${bad} wrong` : 'ok'); process.exit(bad ? 1 : 0);
