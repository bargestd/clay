// A project made into a folder for Windows (docs/research/targets, step B), as far as another computer can tell: Electron's files are fetched and
// held to their sum, the program still is one and says the game's name and shows its icon (read by a reader that is not ours), and the game in it is the web
// export's. That it OPENS has to be seen on a Windows PC.
//   node tools/host/wincheck.mjs [--build] [--keep=<folder>: the made folder is left there]
// Electron's file is taken from apps/desktop/out where it is there (159 MB; else it comes from GitHub, and stays there).
import { execFile, execFileSync } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
if ('build' in args) {
  execFileSync('cargo', ['build', '-q', '--offline', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
  execFileSync('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.player.config.ts'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const files = async (dir, at = '') => (await Promise.all((await readdir(join(dir, at), { withFileTypes: true })).map((e) => (e.isDirectory() ? files(dir, join(at, e.name)) : [join(at, e.name)])))).flat().sort();
const V = JSON.parse(await readFile(join(ROOT, 'apps/desktop/package.json'), 'utf8')).devDependencies.electron, name = `electron-v${V}-win32-x64.zip`, zip = join(ROOT, 'apps/desktop/out', name);
const tmp = await mkdtemp(join(tmpdir(), 'clay-win-')), P = join(tmp, 'my-game'), home = join(tmp, 'home');
let from;
try {
  if (!existsSync(zip)) { await mkdir(join(ROOT, 'apps/desktop/out'), { recursive: true }); execFileSync('curl', ['-fsSL', '-o', zip, `https://github.com/electron/electron/releases/download/v${V}/${name}`]); }
  let asked = 0; from = createServer((q, r) => { asked++; if (q.url === '/bad') r.end('not it'); else createReadStream(zip).pipe(r); }); await new Promise((ok) => from.listen(0, '127.0.0.1', ok));
  await cp(join(ROOT, 'templates/blank'), P, { recursive: true });
  const about = JSON.parse(await readFile(join(P, 'clay.project.json'), 'utf8')), title = 'Kɛntɛ <2>: é';
  await writeFile(join(P, 'clay.project.json'), JSON.stringify({ ...about, name: title, targets: { windows: {} } }));
  const make = async (target, way = '') => JSON.parse((await promisify(execFile)(join(ROOT, 'wasm/target/native/clay-host'), [`--root=${ROOT}`, `--home=${home}`, `--export=${P}`, `--target=${target}`], { env: { ...process.env, CLAY_WINDOWS_FROM: `http://127.0.0.1:${from.address().port}/${way}` } })).stdout);
  let no = ''; try { await make('windows', 'bad'); } catch (e) { no = e.stderr; }
  check(/thrown away/.test(no) && !(await readdir(join(home, 'shells'))).length && !existsSync(join(P, 'builds')), 'a file that is not Electron’s is refused, and nothing of it is left');
  let t = Date.now(); const made = await make('windows'); console.log(`     ${made.files} files, ${(made.bytes / 1e6).toFixed(0)} MB, in ${Date.now() - t} ms with Electron's files brought`);
  t = Date.now(); const again = await make('windows'); check(asked === 2 && again.files === made.files, `made again without fetching (${Date.now() - t} ms)`);
  const file = 'Kɛntɛ -2-- é', at = join(P, 'builds/windows'), G = join(at, file);
  check((await readdir(at)).map((f) => f.normalize()).sort().join() === ['clay-build.json', file].sort().join(), 'one folder, by a name Windows takes');

  // the program: read by the reader electron-packager uses
  const need = createRequire(join(ROOT, 'apps/desktop/package.json')), load = (m) => import(pathToFileURL(need.resolve(m))), { NtExecutable, NtExecutableResource } = await load('pe-library'), { Resource, Data } = await load('resedit');
  const kept = join(home, 'shells', `electron-${V}-windows-x64`), old = await readFile(join(kept, 'electron.exe')), now = await readFile(join(G, `${file}.exe`));
  const read = (b) => { const exe = NtExecutable.from(b); return { exe, res: NtExecutableResource.from(exe) }; }, A = read(old), B = read(now);
  const [v] = Resource.VersionInfo.fromEntries(B.res.entries), said = v.getStringValues(v.getAllLanguagesForStringValues()[0]);
  check(said.ProductName === title && said.FileDescription === title && said.OriginalFilename === `${file}.exe` && !JSON.stringify(said).includes('lectron'), `it says it is ${said.ProductName}`);
  const [g] = Resource.IconGroupEntry.fromEntries(B.res.entries), ico = Data.IconFile.from(await readFile(join(ROOT, 'apps/desktop/game/game.ico'))), pics = g.getIconItemsFromEntries(B.res.entries);
  check(pics.length === 7 && pics.every((p, i) => Buffer.from(p.bin ?? p.generate()).equals(Buffer.from(ico.icons[i].data.bin ?? ico.icons[i].data.generate()))), `its icon, in ${pics.length} sizes`);
  const other = (r) => r.entries.filter((e) => ![3, 14, 16].includes(e.type)).map((e) => [e.type, e.id, e.lang, Buffer.from(e.bin).toString('base64')].join()).sort().join('\n');
  check(other(A.res) === other(B.res) && other(A.res).length > 1000, 'all else it carries is as it was');
  const S = (x) => x.exe.getAllSections().filter((s) => !s.info.name.startsWith('.rsrc')); check(S(A).length === S(B).length && S(A).every((s, i) => s.info.virtualAddress === S(B)[i].info.virtualAddress && Buffer.from(s.data ?? []).equals(Buffer.from(S(B)[i].data ?? []))), 'and its code to the last byte');
  const last = B.exe.getAllSections().at(-1).info, ends = B.exe.newHeader.optionalHeader; check(ends.sizeOfImage === Math.ceil((last.virtualAddress + last.virtualSize) / ends.sectionAlignment) * ends.sectionAlignment && now.length === last.pointerToRawData + last.sizeOfRawData, 'its header adds up');

  // what is beside it
  const l = await files(G), e = (await files(kept)).filter((f) => !/default_app|^version$|^electron\.exe$|^LICENSE/.test(f));
  let same = true; for (const f of e) if ((await stat(join(kept, f))).size !== (await stat(join(G, f)).catch(() => ({}))).size) same = false;
  check(same && !l.includes('resources/default_app.asar') && l.includes('electron-LICENSE') && l.includes('electron-LICENSES.chromium.html'), `Electron's ${e.length} other files and its licences`);
  await make('web'); const web = join(P, 'builds/web'), W = (await files(web)).filter((f) => f !== 'clay-build.json'), inside = join(G, 'resources/app');
  let alike = (await files(join(inside, 'game'))).join() === W.join(); for (const f of W) if (!(await readFile(join(web, f))).equals(await readFile(join(inside, 'game', f)))) alike = false;
  check(alike, `the game in it is the web's, all ${W.length} files`);
  check((await files(inside)).filter((f) => !f.startsWith('game/')).join() === 'main.js,package.json' && (await readFile(join(inside, 'main.js'))).equals(await readFile(join(ROOT, 'apps/desktop/game/main.js'))), 'and the window is the Mac’s own (maccheck opens that)');
  check(l.every((f) => f.length < 160 && !/[<>:"|?*]/.test(f)), 'no name in it that Windows refuses');
  if (args.keep) { await cp(at, args.keep, { recursive: true }); console.log(`     left in ${args.keep}`); }
} catch (e) { check(false, String(e.stack).split('\n').slice(0, 6).join('\n') + (e.stderr ?? '')); }
finally { from?.close(); from?.closeAllConnections(); await rm(tmp, { recursive: true, force: true, maxRetries: 3 }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
