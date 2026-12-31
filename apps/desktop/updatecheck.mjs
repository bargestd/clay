// The apps brought up to date, for real: each is copied into a folder of this check's own, a newer one is made from it, and a server on this
// machine gives that out under a key of the check's. What is not signed by that key, or not whole, is refused.
//   npm run electron:pack, npm run tauri:pack; then node updatecheck.mjs [--only=electron|tauri] [--shots=<folder>]
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sign } from './carry.mjs';
import { APPS } from './dmg.mjs';
import { half, list } from './release.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), { _electron } = await import(join(resolve(import.meta.dirname, '../..'), 'node_modules/playwright/index.mjs'));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms;) { try { if (await f()) return true; } catch { /* not yet */ } await wait(200); } return false; };
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'clay-update-'))), sh = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const version = (app) => sh('plutil', '-extract', 'CFBundleShortVersionString', 'raw', join(app, 'Contents/Info.plist')), pids = (app) => { try { return sh('pgrep', '-f', app.endsWith('.app') ? `^${app}/Contents/` : `^${app}/`).split('\n').map(Number); } catch { return []; } };
// (the updater under test is the one built here, whenever the app was packed)
const renew = (a) => { sh('cp', join(import.meta.dirname, '../../wasm/target/native/clay-host'), join(a, 'Contents/Resources/clay/clay-host')); sign(a); };
const { privateKey } = generateKeyPairSync('ed25519'), { privateKey: other } = generateKeyPairSync('ed25519'), own = join(homedir(), '.clay/updates');
let give = {}; const asked = [], drops = new Set(), went = [], srv = createServer((q, r) => { asked.push(q.url); const b = give[q.url.slice(1)], from = Number(/bytes=(\d+)-/.exec(q.headers.range)?.[1] ?? 0);
  if (!b) { r.writeHead(404); r.end(); return; }
  r.writeHead(from ? 206 : 200, { 'content-length': b.length - from, ...(from && { 'content-range': `bytes ${from}-${b.length - 1}/${b.length}` }) });
  // (the line drops half way, the first time an installer is asked for in a true list)
  if (drops.delete(q.url)) r.write(b.subarray(0, b.length >> 1), () => setTimeout(() => r.destroy(), 100)); else { if (from) went.push(q.url); r.end(from ? b.subarray(from) : b); } }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const at = `http://127.0.0.1:${srv.address().port}/`;
try {
  await Promise.all(APPS.filter((a) => a.arch === process.arch && (!args.only || args.only === a.what.toLowerCase())).map(async ({ what, app, which }) => {
    const dir = join(tmp, what), old = join(dir, 'Applications/Clay.app'), disk = join(dir, 'disk'), dmg = join(dir, `${which}.dmg`); mkdirSync(join(dir, 'Applications'), { recursive: true }); mkdirSync(disk);
    sh('cp', '-cR', app, old); renew(old); sh('cp', '-cR', app, join(disk, 'Clay.app')); sh('plutil', '-replace', 'CFBundleShortVersionString', '-string', '9.9.9', join(disk, 'Clay.app/Contents/Info.plist')); sign(join(disk, 'Clay.app'));
    sh('hdiutil', 'create', '-quiet', '-volname', 'Clay', '-fs', 'APFS', '-format', 'ULFO', '-srcfolder', disk, dmg);
    const whole = readFileSync(dmg), l = list(privateKey, '9.9.9', at, [[which, dmg]], 'Things that are new'), feed = `${what}.json`, set = (o) => { give = { ...give, ...o }; }, was = version(old);
    const env = { CLAY_PROJECTS: join(dir, 'own'), CLAY_HOME: join(dir, 'home'), CLAY_USER_DATA: join(dir, 'user'), CLAY_UPDATE_FEED: at + feed, CLAY_UPDATE_KEY: half(privateKey), CLAY_HIDDEN: '1' };
    const left = () => readdirSync(join(dir, 'Applications')).filter((f) => f !== 'Clay.app');
    set({ [feed]: l.text, [`${feed}.sig`]: list(other, '9.9.9', at, [[which, dmg]], 'Things that are new').sig, [`${which}.dmg`]: whole });
    if (what === 'Electron') {
      const run = await _electron.launch({ executablePath: join(old, 'Contents/MacOS/Clay'), env: { ...process.env, ...env } }), page = await run.firstWindow();
      const ask = (o) => page.evaluate(async (o) => { const r = await fetch('/__update', o ? { method: 'POST', body: JSON.stringify(o) } : {}); return r.json(); }, o), settled = async () => { let s; await until(async () => { s = await ask(); return !['idle', 'looking', 'getting'].includes(s.stage); }, 60000); return s; };
      await page.waitForLoadState(); let s = await settled();
      check(s.now === was && s.stage === 'failed' && /not signed/.test(s.why), `${what} ${was}: a list signed by somebody else is refused (${s.why})`);
      const spoilt = Buffer.from(whole); spoilt[spoilt.length >> 1] ^= 1; set({ [`${feed}.sig`]: l.sig, [`${which}.dmg`]: spoilt });
      await ask({ do: 'look' }); s = await settled(); check(s.stage === 'failed' && /thrown away/.test(s.why) && !left().length, 'an installer with one letter changed on the way is refused, and nothing of it is left');
      const o = list(privateKey, '0.0.1', at, [[which, dmg]]); set({ [feed]: o.text, [`${feed}.sig`]: o.sig }); await ask({ do: 'look' }); s = await settled(); check(s.stage === 'none', 'an older one, though signed, is not taken');
      set({ [feed]: l.text, [`${feed}.sig`]: l.sig, [`${which}.dmg`]: whole }); drops.add(`/${which}.dmg`); await ask({ do: 'look' }); s = await settled();
      check(s.stage === 'ready' && s.version === '9.9.9' && version(old) === was, `the true one is fetched and made ready beside it, while Clay goes on ${s.why}`); check(went.includes(`/${which}.dmg`), 'though the line dropped half way: it went on from there');
      await page.getByText('New project', { exact: false }).first().waitFor(); const id = (await page.evaluate(async () => (await (await fetch('/__projects', { method: 'POST', body: '{"name":"Mine"}' })).json()).id));
      await page.evaluate((id) => { location.href = `/project.html?p=${id}`; }, id); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 60000, polling: 200 });
      await page.evaluate(() => { window.__accra.editor.host.worldEdits.put('settings', 'updatecheck', { a: 1 }); window.__accra.editor.store.setState((s) => ({ dirty: s.dirty + 1 })); });
      const b = page.locator('.fr-update'); await b.waitFor(); await b.click(); if (args.shots) { await wait(300); await page.screenshot({ path: join(args.shots, 'update.png') }); }
      const first = pids(old); await page.getByText('Save, restart and update').click();
      check(await until(() => version(old) === '9.9.9' && !first.some((p) => pids(old).includes(p))), 'asked to restart: the old one is gone and the new one stands in its place');
      check(JSON.parse(readFileSync(join(dir, 'own', id, 'world.json'), 'utf8')).settings.updatecheck?.a === 1, 'what was not saved yet was saved first');
      check(await until(() => pids(old).some((p) => /clay-host/.test(sh('ps', '-o', 'command=', '-p', String(p))))), 'and it is open again');
      check(await until(() => !left().length), 'the old one is cleared away');
      await wait(2500); const main = Number(sh('pgrep', '-o', '-f', `^${old}/Contents/MacOS/`)); process.kill(main); check(await until(() => !pids(old).length) && version(old) === '9.9.9', 'closed, it stays as it is');
    } else {
      drops.add(`/${which}.dmg`); set({ [`${feed}.sig`]: l.sig }); sh('open', '-n', '-g', '-a', old, ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]), '--args', '-ApplePersistenceIgnoreState', 'YES');
      check(await until(() => left().some((f) => f.includes('9.9.9')) && asked.includes(`/${which}.dmg`), 60000), `${what} ${was}: the new one is fetched by itself`);
      await until(() => { try { sh('codesign', '--verify', '--deep', '--strict', join(dir, 'Applications', left()[0])); return true; } catch { return false; } }); await wait(1500);
      process.kill(Number(sh('pgrep', '-o', '-f', `^${old}/Contents/MacOS/`)));
      check(await until(() => version(old) === '9.9.9' && !left().length && !pids(old).length), 'closed: the new one is in its place, and is not opened unasked');
    }
  }));
  let mine = []; try { mine = readdirSync(own); } catch { /* none, as it should be */ } check(!mine.length, "nothing of it in this person's own folder");
} catch (e) { check(false, e.stack.split('\n').slice(0, 6).join('\n')); } finally { srv.close(); for (const w of ['Electron', 'Tauri']) for (const p of pids(join(tmp, w))) { try { process.kill(p); } catch { /* gone */ } } await wait(500); rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
