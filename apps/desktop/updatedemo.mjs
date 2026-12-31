// An update fetched from GitHub itself: a demo release is put there, the app takes it, and it is taken away again. It reaches nobody who has
// Clay: it is a pre-release, so it is never the latest one, which is all an app looks at; and its list, signed with a key made here for this
// one time, never leaves this machine. The real list is asked too, with the real key, by clay-host as it is built here.
//   npm run tauri:pack, npm run dmg; then node updatedemo.mjs [--keep]      (it sends 50 MB: as long as the line takes)
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sign } from './carry.mjs';
import { APPS } from './dmg.mjs';
import { half, list } from './release.mjs';

// (the updater under test is the one built here, whenever the app was packed)
const HOST = join(import.meta.dirname, '../../wasm/target/native/clay-host'), REPO = 'bargestd/clay', TAG = 'update-demo', NEW = '9.9.9', { dmg, which } = APPS.find((a) => a.what === 'Tauri' && a.arch === process.arch);
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { try { if (await f()) return true; } catch { /* not yet */ } await wait(500); } return false; };
const sh = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(), gh = (...a) => { for (let n = 1; ; n++) try { return sh('gh', ...a, '--repo', REPO); } catch (e) { if (n > 5 || !/timeout|EOF|reset|resolve|connect/i.test(String(e.stderr))) throw e; } };
const latest = () => JSON.parse(gh('release', 'list', '--json', 'tagName,isLatest')).find((r) => r.isLatest)?.tagName, version = (a) => sh('plutil', '-extract', 'CFBundleShortVersionString', 'raw', join(a, 'Contents/Info.plist'));
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'clay-demo-'))), apps = join(tmp, 'Applications'), old = join(apps, 'Clay.app'), disk = join(tmp, 'disk'), file = join(tmp, `Clay-${NEW}-${which}-demo.dmg`);
const pids = () => { try { return sh('pgrep', '-f', `^${old}/Contents/`).split('\n').map(Number); } catch { return []; } }, left = () => readdirSync(apps).filter((f) => f !== 'Clay.app');
let srv, put = false; const before = latest();
try {
  // the app as people have it, out of its installer; and one that says it is newer
  const vol = join(tmp, 'vol'); for (const d of [vol, apps, disk]) mkdirSync(d);
  sh('hdiutil', 'attach', '-quiet', '-nobrowse', '-readonly', '-mountpoint', vol, dmg); try { sh('ditto', join(vol, 'Clay.app'), old); } finally { sh('hdiutil', 'detach', '-quiet', '-force', vol); }
  sh('cp', HOST, join(old, 'Contents/Resources/clay/clay-host')); sign(old);
  sh('cp', '-cR', old, join(disk, 'Clay.app')); sh('plutil', '-replace', 'CFBundleShortVersionString', '-string', NEW, join(disk, 'Clay.app/Contents/Info.plist')); sign(join(disk, 'Clay.app'));
  sh('hdiutil', 'create', '-quiet', '-volname', 'Clay', '-fs', 'APFS', '-format', 'ULFO', '-srcfolder', disk, file);
  const was = version(old), key = 'd'.repeat(32), host = spawn(HOST, [`--root=${join(old, 'Contents/Resources/clay')}`, `--app=${old}`, '--kind=tauri', '--port=0', `--key=${key}`, `--home=${join(tmp, 'home0')}`, `--projects=${join(tmp, 'own0')}`], { stdio: ['pipe', 'pipe', 'inherit'] });
  const base = await new Promise((ok, no) => { host.on('exit', () => no(new Error('clay-host ended'))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  const ask = async (o) => (await fetch(`${base}/__update`, { headers: { 'x-clay-key': key, ...(o && { origin: base }) }, ...(o && { method: 'POST', body: JSON.stringify(o) }) })).json();
  let s = {}; await ask({ do: 'look' }); await until(async () => !['idle', 'looking'].includes((s = await ask()).stage), 130000); host.kill();
  check(s.stage === 'none', `Clay ${was} asks GitHub's real list, under the real key: ${s.stage === 'none' ? 'nothing newer' : `${s.stage} ${s.why}`}`);

  console.log(`     sending ${(statSync(file).size / 1e6).toFixed(0)} MB`); const t = Date.now(); put = true;
  gh('release', 'create', TAG, '--prerelease', '--latest=false', '--title', 'Update test, not for use', '--notes', 'A test of how Clay updates itself. It is taken away again within the hour: please do not install it.');
  for (let n = 1; ; n++) try { gh('release', 'upload', TAG, file, '--clobber'); break; } catch (e) { if (n > 6) throw e; console.log(`     sent again: ${String(e.stderr).trim().split('\n')[0]}`); }
  console.log(`     sent in ${Math.round((Date.now() - t) / 1000)} s`);
  check(latest() === before, `the latest release is still ${before}: no Clay out there is told of the demo`);

  const { privateKey } = generateKeyPairSync('ed25519'), l = list(privateKey, NEW, `https://github.com/${REPO}/releases/download/${TAG}/`, [[which, file]], 'A test');
  srv = createServer((q, r) => r.end(q.url.endsWith('.sig') ? l.sig : l.text)); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const env = { CLAY_PROJECTS: join(tmp, 'own'), CLAY_HOME: join(tmp, 'home'), CLAY_USER_DATA: join(tmp, 'user'), CLAY_UPDATE_FEED: `http://127.0.0.1:${srv.address().port}/latest.json`, CLAY_UPDATE_KEY: half(privateKey), CLAY_HIDDEN: '1' }, t1 = Date.now();
  sh('open', '-n', '-g', '-a', old, ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]), '--args', '-ApplePersistenceIgnoreState', 'YES');
  check(await until(() => left().some((f) => f.includes(NEW)) && sh('codesign', '--verify', '--deep', '--strict', join(apps, left()[0])) === '', 600000), `the app ${was} fetches ${NEW} from GitHub by itself, whole (${Math.round((Date.now() - t1) / 1000)} s)`);
  await wait(1500); process.kill(Number(sh('pgrep', '-o', '-f', `^${old}/Contents/MacOS/`)));
  check(await until(() => version(old) === NEW && !left().length && !pids().length, 60000), `closed: ${version(old)} is in its place, and nothing is left beside it`);
} catch (e) { check(false, `${e.stderr ?? ''}${e.stack.split('\n').slice(0, 5).join('\n')}`); } finally {
  srv?.close(); for (const p of pids()) try { process.kill(p); } catch { /* gone */ }
  if (put && !process.argv.includes('--keep')) {
    try { gh('release', 'delete', TAG, '--yes', '--cleanup-tag'); } catch (e) { console.log(`     ${String(e.stderr).trim()}`); }
    const there = JSON.parse(gh('release', 'list', '--json', 'tagName')).some((r) => r.tagName === TAG), tag = sh('git', 'ls-remote', '--tags', `https://github.com/${REPO}.git`, TAG);
    check(!there && !tag && latest() === before, `the demo and its tag are gone, and the latest is ${before}`);
  }
  await wait(500); rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
