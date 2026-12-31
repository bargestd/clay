// Clay.app (or the folder with Clay.exe) in apps/desktop/out: Electron, the built editor, clay-host, the blank template and the few
// files a project's page asks for. Not signed by anybody.   npm run electron:pack [-- --arch=x64]
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ARCH, VERSION, carry, sign } from '../carry.mjs';

const HERE = resolve(import.meta.dirname, '..'), clay = carry(join(HERE, 'out/clay')), v = JSON.parse(execFileSync('node', ['-p', 'JSON.stringify(require("./package.json"))'], { cwd: HERE }));
const [dir] = await packager({
  dir: HERE, arch: ARCH, out: join(HERE, 'out'), name: 'Clay', overwrite: true, prune: false, electronVersion: v.devDependencies.electron, appBundleId: 'dev.clay.editor', appVersion: VERSION, icon: join(HERE, 'out/clay.icns'),
  // (the app itself is three small files: nothing of node_modules is used when it runs)
  ignore: (p) => p !== '' && !/^\/(package\.json|electron(\/(main|host)\.mjs|\/preload\.cjs)?)$/.test(p),
  extraResource: [clay],
  extendInfo: { CFBundleDocumentTypes: [{ CFBundleTypeName: 'Clay project', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', LSItemContentTypes: ['public.folder'] }] },
});
// (Electron's own licences, which it leaves beside the app, go with it)
if (process.platform === 'darwin') { for (const f of ['LICENSE', 'LICENSES.chromium.html']) cpSync(join(dir, f), join(dir, 'Clay.app/Contents/Resources', `electron-${f}`)); sign(join(dir, 'Clay.app')); }
console.log(dir, readdirSync(dir).join(' '));
