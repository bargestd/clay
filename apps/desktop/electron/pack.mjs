// Clay.app (or the folder with Clay.exe) in apps/desktop/out: Electron, the built editor, clay-host, the blank template and the few
// files a project's page asks for. Not signed by anybody: that is step 10.   npm run electron:pack
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { carry } from '../carry.mjs';

const HERE = resolve(import.meta.dirname, '..'), clay = carry(join(HERE, 'out/clay')), v = JSON.parse(execFileSync('node', ['-p', 'JSON.stringify(require("./package.json"))'], { cwd: HERE }));
const [dir] = await packager({
  dir: HERE, out: join(HERE, 'out'), name: 'Clay', overwrite: true, prune: false, electronVersion: v.devDependencies.electron, appBundleId: 'dev.clay.editor', appVersion: v.version, icon: join(HERE, 'out/clay.icns'),
  // (the app itself is three small files: nothing of node_modules is used when it runs)
  ignore: (p) => p !== '' && !/^\/(package\.json|electron(\/(main|host)\.mjs|\/preload\.cjs)?)$/.test(p),
  extraResource: [clay],
  extendInfo: { CFBundleDocumentTypes: [{ CFBundleTypeName: 'Clay project', CFBundleTypeRole: 'Editor', LSHandlerRank: 'Alternate', LSItemContentTypes: ['public.folder'] }] },
});
if (process.platform === 'darwin') execFileSync('codesign', ['--force', '--deep', '--sign', '-', join(dir, 'Clay.app')], { stdio: 'inherit' });
console.log(dir, readdirSync(dir).join(' '));
