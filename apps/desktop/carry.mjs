// What a desktop app carries besides itself: the editor built for clay-host, clay-host, the blank template, and what of public/ a
// project's page asks for. Not the city: it is 2.7 GB, and is not the engine's.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { rustLicences } from './licences.mjs';

const TREE = resolve(import.meta.dirname, '../..'), exe = process.platform === 'win32' ? 'clay-host.exe' : 'clay-host';
/** what Rust builds says where it was built: the home folder of whoever packs is taken out of it. By letters of the same number, so that
 *  nothing in the file moves; a program changed so must be signed again */
export function noHome(file) {
  const b = readFileSync(file), home = Buffer.from(homedir()), as = Buffer.from('/build'.padEnd(home.length, '_').slice(0, home.length)); let n = 0;
  for (let i = b.indexOf(home); i >= 0; i = b.indexOf(home, i + home.length)) { as.copy(b, i); n++; }
  if (n) writeFileSync(file, b);
  return n;
}
export const sign = (at) => execFileSync('codesign', ['--force', '--deep', '--sign', '-', at], { stdio: ['ignore', 'ignore', 'inherit'] });
/** the kind of Mac it is for: --arch=x64 for Intel. Else this machine's own */
export const ARCH = process.argv.find((a) => a.startsWith('--arch='))?.slice(7) ?? process.arch;
export const TRIPLE = { arm64: 'aarch64-apple-darwin', x64: 'x86_64-apple-darwin' }[ARCH];
/** the apps and clay-host are one thing with one version: an update goes by it */
export const VERSION = (() => {
  const of = (f, r) => r.exec(readFileSync(join(TREE, f), 'utf8'))[1], l = [of('apps/desktop/package.json', /"version": "(.*?)"/), of('apps/desktop/tauri/tauri.conf.json', /"version": "(.*?)"/), of('wasm/clay-host/Cargo.toml', /^version = "(.*?)"/m)];
  if (new Set(l).size > 1) throw new Error(`three versions of one Clay (package.json, tauri.conf.json, clay-host's Cargo.toml): ${l.join(', ')}`);
  return l[0];
})();
const KIT = ['props.json', 'props_albedo.ktx2', 'props_normal.ktx2', 'props_orm.ktx2'];
export function carry(to = resolve(import.meta.dirname, 'out/clay')) {
  const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
  run('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], TREE);
  run('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.player.config.ts'], TREE);
  const cross = ARCH !== process.arch;
  run('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host', ...(cross ? ['--target', TRIPLE] : [])], join(TREE, 'wasm'));
  rmSync(to, { recursive: true, force: true }); mkdirSync(join(to, 'public'), { recursive: true });
  cpSync(join(TREE, 'dist-editor'), join(to, 'page'), { recursive: true, filter: (f) => !f.endsWith('/index.html') });
  // (what a project's exported game opens with: wasm/clay-host/src/export.rs)
  cpSync(join(TREE, 'dist-player'), join(to, 'player'), { recursive: true });
  cpSync(join(TREE, 'apps/desktop/game'), join(to, 'shell'), { recursive: true });
  cpSync(join(TREE, 'templates'), join(to, 'templates'), { recursive: true });
  for (const d of ['icons', 'basis', 'clay']) cpSync(join(TREE, 'public', d), join(to, 'public', d), { recursive: true });
  // (the Water pack's sea: src/render/water/openSea.ts)
  cpSync(join(TREE, 'public/water/own'), join(to, 'public/water/own'), { recursive: true });
  // (the Trees and plants pack: src/player/packs/plants.ts)
  for (const f of ['own', 'eden.bin', 'shrubs.bin']) cpSync(join(TREE, 'public/veg', f), join(to, 'public/veg', f), { recursive: true });
  // (the Cars pack: src/player/packs/cars.ts)
  cpSync(join(TREE, 'public/cars/own'), join(to, 'public/cars/own'), { recursive: true });
  // (what its roads are made of: src/render/roadMaterial.ts loadRoadTextures)
  for (const f of ['albedo', 'albedo_etc1s', 'normal', 'orm']) cpSync(join(TREE, `public/textures/roads_${f}.ktx2`), join(to, `public/textures/roads_${f}.ktx2`));
  // (the People pack: src/player/packs/people.ts; its files are not in the repository, tools/human/ownpack.mjs makes them)
  if (existsSync(join(TREE, 'public/people/own'))) cpSync(join(TREE, 'public/people/own'), join(to, 'public/people/own'), { recursive: true });
  // (what the library's own things are drawn with: src/render/kit/material.ts)
  for (const f of KIT) cpSync(join(TREE, 'public/textures', f), join(to, 'public/textures', f));
  for (const f of ['LICENSE', 'ATTRIBUTION.md']) cpSync(join(TREE, f), join(to, f));
  // (what helps while a script is written: TypeScript's own program for this kind of machine, wasm/clay-host/src/code.rs. Where the one who
  //  packs has it for another kind only, scripts are coloured there and not helped)
  const ts = join(TREE, 'node_modules/@typescript', `typescript-${process.platform}-${ARCH}`);
  if (existsSync(ts)) {
    mkdirSync(join(to, 'code'));
    for (const f of readdirSync(join(ts, 'lib'))) if (/^(tsc(\.exe)?|lib.*\.d\.ts)$/.test(f)) cpSync(join(ts, 'lib', f), join(to, 'code', f));
    for (const f of readdirSync(ts)) if (/^(LICENSE|NOTICE)/i.test(f)) cpSync(join(ts, f), join(to, `LICENCE-TYPESCRIPT-${f}`));
  } else console.log(`No TypeScript for ${process.platform}-${ARCH} here: this one has no help while scripts are written.`);
  writeFileSync(join(to, 'LICENCES-CODE.txt'), ['codemirror', 'lezer'].flatMap((o) => readdirSync(join(TREE, 'node_modules', `@${o}`)).map((m) => `@${o}/${m}\n\n${readFileSync(join(TREE, 'node_modules', `@${o}`, m, 'LICENSE'), 'utf8')}`)).join('\n\n'));
  cpSync(join(TREE, 'src/editor/frame/fonts/OFL.txt'), join(to, 'LICENCE-INTER.txt'));
  cpSync(join(TREE, 'wasm/target', cross ? TRIPLE : '', 'native', exe), join(to, exe));
  writeFileSync(join(to, 'LICENCES-RUST.txt'), rustLicences([join(TREE, 'wasm/Cargo.toml'), join(TREE, 'apps/desktop/tauri/Cargo.toml')]));
  for (const f of readdirSync(to, { recursive: true, withFileTypes: true })) if (f.isFile() && (f.name.endsWith('.wasm') || f.name === exe)) noHome(join(f.parentPath, f.name));
  if (process.platform === 'darwin') sign(join(to, exe));
  // (the icon, from the one the page has)
  const icns = resolve(to, '../clay.icns'), set = resolve(to, '../clay.iconset');
  if (process.platform === 'darwin' && !existsSync(icns)) {
    mkdirSync(set, { recursive: true });
    for (const n of [16, 32, 128, 256, 512]) for (const [k, s] of [[n, ''], [n * 2, '@2x']]) run('sips', ['-z', String(k), String(k), join(TREE, 'public/icons/icon-512-maskable.png'), '--out', join(set, `icon_${n}x${n}${s}.png`)]);
    run('iconutil', ['-c', 'icns', set, '-o', icns]); rmSync(set, { recursive: true });
  }
  return to;
}
if (process.argv[1] === import.meta.filename) carry();
