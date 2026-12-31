// Backups in the editor (wasm/clay-host backups.rs, Share): alone in a project a world is saved, changed, brought back as it was, and the
// newer one brought back after it; then the same with somebody else in it, who sees it happen. On a project of its own.
//   node tools/editor/backupcheck.mjs [--build] [--shots=<folder>]
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) { execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' }); execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], { cwd: ROOT, stdio: 'inherit' }); }
const KEY = 'b'.repeat(32), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const until = async (f, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms;) { try { if (await f()) return true; } catch { /* the page is loading */ } await wait(60); } return false; };
const tmp = await mkdtemp(join(tmpdir(), 'clay-back-')), P = join(tmp, 'projects/mine');
let host, browser;
try {
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true }); await cp(join(ROOT, 'public/icons'), join(tmp, 'public/icons'), { recursive: true }); await mkdir(join(P, 'assets'), { recursive: true });
  host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--port=0', `--key=${KEY}`, `--page=${join(ROOT, 'dist-editor')}`, `--root=${tmp}`, `--home=${join(tmp, 'home')}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('error', no); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  const errors = [], ready = (p) => p.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 40000 });
  const open = async (url) => { const p = await (await browser.newContext({ viewport: { width: 1360, height: 820 } })).newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); await ready(p); return p; };
  const add = async (p, x) => { await p.evaluate((x) => { const s = window.__accra.editor.store.getState(); s.pushHistory('Place'); s.addEntity({ id: `asset:h${x}`, kind: 'asset', name: `Thing ${x}`, parentId: 'g:assets', position: [x * 4, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], visible: true, locked: false, data: { assetId: 'proc/barrel', dz: 0, fit: true, model: '', colour: '' } }); }, x); await wait(400); };
  const has = (p) => p.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'asset').map((e) => e.name).sort().join());
  const file = async () => ((JSON.parse(await readFile(join(P, 'world.json'), 'utf8')).assets ?? []).length), kept = async () => (await readdir(join(P, 'backups')).catch(() => [])).filter((f) => f.endsWith('.json')).length;
  const share = async (p) => { if (!await p.locator('.lv-pop').count()) await p.locator('.lv-share').click(); await p.getByRole('tab', { name: 'Backups' }).click(); await p.locator('.lv-pop .lv-row').first().waitFor(); };
  const back = async (p, n) => { await share(p); const r = p.locator('.lv-pop .lv-row').nth(n); await r.getByRole('button', { name: 'Bring back' }).click(); await r.getByRole('button', { name: 'Yes, bring it back' }).click(); };

  const page = await open(`${base}/project.html?key=${KEY}&p=mine`), me = page;
  check(await kept() === 0, 'a new project has none');
  await add(me, 1); await me.keyboard.press('ControlOrMeta+s'); check(await until(async () => await file() === 1), 'a thing placed is saved');
  check(await kept() === 1, 'the first Save keeps what was there before it');
  await add(me, 2); await share(me); if (args.shots) await me.screenshot({ path: join(args.shots, 'b1.png') });
  await Promise.all([me.waitForEvent('load'), back(me, 0)]); await ready(me);
  check(await until(async () => await has(me) === '') && await file() === 0, 'brought back: the world is as it was before anything was placed');
  await Promise.all([me.waitForEvent('load'), back(me, 0)]); await ready(me);
  check(await until(async () => await has(me) === 'Thing 1,Thing 2'), 'and the newest is what was there before, with what had not been saved yet');

  // with somebody else in it
  await me.locator('.lv-share').click(); await me.getByRole('tab', { name: 'People' }).click(); await me.getByLabel(/name/i).first().fill('Ama'); await me.getByRole('button', { name: 'Invite' }).click();
  const link = await me.locator('.lv-pop input[readonly], .lv-pop code').first().evaluate((e) => e.value ?? e.textContent), ama = await open(link);
  check(await until(async () => await has(ama) === 'Thing 1,Thing 2'), 'somebody invited has the same world');
  await ama.locator('.lv-share').click(); check(await ama.getByRole('tab', { name: 'Backups' }).count() === 0, 'a builder is shown no backups');
  await back(me, (await kept()) - 1); if (args.shots) { await wait(500); await me.screenshot({ path: join(args.shots, 'b2.png') }); }
  check(await until(async () => await has(ama) === '' && await has(me) === ''), 'brought back by an owner, both have it, with no page loaded again');
  check(!errors.length, `no errors in the page${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) { check(false, e.stack.split('\n').slice(0, 7).join('\n')); } finally { await browser?.close(); host?.kill(); await rm(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
