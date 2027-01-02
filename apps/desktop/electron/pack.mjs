// Clay.app (or the folder with Clay.exe) in apps/desktop/out: Electron, the built editor, clay-host, the blank template and the few
// files a project's page asks for. Not signed by anybody.   npm run electron:pack [-- --arch=x64]
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ARCH, VERSION, carry, noHome, sign } from '../carry.mjs';
import { haptics } from './haptics.mjs';

const HERE = resolve(import.meta.dirname, '..'), clay = carry(join(HERE, 'out/clay')), v = JSON.parse(execFileSync('node', ['-p', 'JSON.stringify(require("./package.json"))'], { cwd: HERE }));
// (the trackpad's feedback, under the name main.mjs looks for; signed by itself, as every program in the app is)
const made = haptics(ARCH), feel = made && join(HERE, 'out/haptics.node');
if (feel) { cpSync(made, feel); noHome(feel); sign(feel); }
const [dir] = await packager({
  dir: HERE, arch: ARCH, out: join(HERE, 'out'), name: 'Clay', overwrite: true, prune: false, electronVersion: v.devDependencies.electron, appBundleId: 'dev.clay.editor', appVersion: VERSION, icon: join(HERE, 'out/clay.icns'),
  // (the app itself is a few small files: nothing of node_modules is used when it runs)
  ignore: (p) => p !== '' && !/^\/(package\.json|menu\.json|electron(\/(main|host|menu|haptics)\.mjs|\/preload\.cjs)?)$/.test(p),
  extraResource: [clay, ...(feel ? [feel] : [])],
  extendInfo: { CFBundleDocumentTypes: [{ CFBundleTypeName: 'Clay project', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', LSItemContentTypes: ['public.folder'] }] },
});
// (Electron's own licences, which it leaves beside the app, go with it)
if (process.platform === 'darwin') { for (const f of ['LICENSE', 'LICENSES.chromium.html']) cpSync(join(dir, f), join(dir, 'Clay.app/Contents/Resources', `electron-${f}`)); sign(join(dir, 'Clay.app')); }
console.log(dir, readdirSync(dir).join(' '));
