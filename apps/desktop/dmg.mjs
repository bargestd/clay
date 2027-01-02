// The Mac installers: a disk image with the packed app, the Applications folder to drag it to, and how to open it the first time (nobody
// has signed it, so the Mac warns). Of each app that is packed.
//   npm run electron:pack, npm run tauri:pack; then npm run dmg      into out/installers
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VERSION, noHome, sign } from './carry.mjs';

const HERE = import.meta.dirname;
export const OUT = join(HERE, 'out/installers');
const FIRST = (arch) => `Clay ${VERSION}, for Macs with ${arch === 'arm64' ? 'an Apple chip (M1 and later)' : 'an Intel chip'}, macOS 13 or later

1. Drag Clay onto Applications.
2. Open Clay from Applications. The first time, your Mac says it could not check who made it: this version is not signed with Apple yet. Press Done.
3. Open System Settings, Privacy & Security, scroll down to where it speaks of Clay, and press Open Anyway.
   On macOS 13 and 14 you can also hold Control, click Clay, and choose Open.

You do this once. Only do it if you got this file from somebody you trust.
`;
/** each app there is, and `which` it is in the list of updates (wasm/clay-host update.rs) */
export const APPS = ['arm64', 'x64'].flatMap((arch) => [{ what: 'Electron', app: join(HERE, `out/Clay-darwin-${arch}/Clay.app`), small: '' }, { what: 'Tauri', app: join(HERE, 'tauri/target', arch === process.arch ? '' : { arm64: 'aarch64-apple-darwin', x64: 'x86_64-apple-darwin' }[arch], 'release/bundle/macos/Clay.app'), small: '-small' }]
  .map((a) => ({ ...a, arch, which: `mac-${arch}${a.small}`, dmg: join(OUT, `Clay-${VERSION}-mac-${arch}${a.small}.dmg`) })));
if (process.argv[1] === import.meta.filename) {
  mkdirSync(OUT, { recursive: true }); const pub = readFileSync(join(HERE, '../../wasm/clay-host/src/update.pub'), 'utf8').trim();
  for (const { what, app, dmg, arch } of APPS) {
    if (!existsSync(app)) { console.log(`${what} for ${arch} is not packed: left out`); continue; }
    const tmp = mkdtempSync(join(tmpdir(), 'clay-dmg-')), to = join(tmp, 'Clay.app');
    try {
      // (a copy that takes no room on the disk until it is changed)
      execFileSync('cp', ['-cR', app, to]);
      let n = 0; for (const f of readdirSync(join(to, 'Contents/MacOS'))) n += noHome(join(to, 'Contents/MacOS', f));
      if (n) sign(to);
      const v = execFileSync('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', join(to, 'Contents/Info.plist')]).toString().trim();
      if (v !== VERSION) { console.log(`${what} for ${arch} was packed as ${v}, and this is ${VERSION}: left out. Pack it again`); continue; }
      if (!readFileSync(join(to, 'Contents/Resources/clay/clay-host')).includes(pub)) throw new Error(`${what} for ${arch} does not know the key updates are signed with: it could never be brought up to date. Pack it again`);
      execFileSync('codesign', ['--verify', '--deep', '--strict', to], { stdio: 'inherit' });
      symlinkSync('/Applications', join(tmp, 'Applications')); writeFileSync(join(tmp, 'Read me first.txt'), FIRST(arch));
      execFileSync('hdiutil', ['create', '-quiet', '-ov', '-volname', 'Clay', '-fs', 'APFS', '-format', 'ULFO', '-srcfolder', tmp, dmg], { stdio: 'inherit' });
      console.log(`${dmg}\n  ${(statSync(dmg).size / 1e6).toFixed(0)} MB, sha256 ${createHash('sha256').update(readFileSync(dmg)).digest('hex')}`);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
}
