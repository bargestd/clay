// What a desktop app carries besides itself: the editor built for clay-host, clay-host, the blank template, and what of public/ a
// project's page asks for. Not the city: it is 2.7 GB, and is not the engine's.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TREE = resolve(import.meta.dirname, '../..'), exe = process.platform === 'win32' ? 'clay-host.exe' : 'clay-host';
export function carry(to = resolve(import.meta.dirname, 'out/clay')) {
  const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
  run('npx', ['vite', 'build', '--logLevel', 'error', '--config', 'tools/vite.host.config.ts'], TREE);
  run('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], join(TREE, 'wasm'));
  rmSync(to, { recursive: true, force: true }); mkdirSync(join(to, 'public'), { recursive: true });
  cpSync(join(TREE, 'dist-editor'), join(to, 'page'), { recursive: true, filter: (f) => !f.endsWith('/index.html') });
  cpSync(join(TREE, 'templates'), join(to, 'templates'), { recursive: true });
  for (const d of ['icons', 'basis', 'clay']) cpSync(join(TREE, 'public', d), join(to, 'public', d), { recursive: true });
  for (const f of ['LICENSE', 'ATTRIBUTION.md']) cpSync(join(TREE, f), join(to, f));
  cpSync(join(TREE, 'wasm/target/native', exe), join(to, exe));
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
