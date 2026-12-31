// The Mac installers: a disk image with the packed app, the Applications folder to drag it to, and how to open it the first time (nobody
// has signed it, so the Mac warns). Of each app that is packed. No updates yet.
//   npm run electron:pack, npm run tauri:pack; then npm run dmg      into out/installers
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { noHome, sign } from './carry.mjs';

const HERE = import.meta.dirname, OUT = join(HERE, 'out/installers'), { version } = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')), arch = process.arch;
const FIRST = `Clay ${version}, for Macs with ${arch === 'arm64' ? 'an Apple chip (M1 and later)' : 'an Intel chip'}, macOS 13 or later

1. Drag Clay onto Applications.
2. Open Clay from Applications. The first time, your Mac says it could not check who made it: this version is not signed with Apple yet. Press Done.
3. Open System Settings, Privacy & Security, scroll down to where it speaks of Clay, and press Open Anyway.
   On macOS 13 and 14 you can also hold Control, click Clay, and choose Open.

You do this once. Only do it if you got this file from somebody you trust.
A new version does not come by itself yet: download it and put it in the place of the old one.
`;
export const APPS = [{ what: 'Electron', app: join(HERE, `out/Clay-darwin-${arch}/Clay.app`), dmg: `Clay-${version}-mac-${arch}.dmg` }, { what: 'Tauri', app: join(HERE, 'tauri/target/release/bundle/macos/Clay.app'), dmg: `Clay-${version}-mac-${arch}-small.dmg` }].map((a) => ({ ...a, dmg: join(OUT, a.dmg) }));
if (process.argv[1] === import.meta.filename) {
  mkdirSync(OUT, { recursive: true });
  for (const { what, app, dmg } of APPS) {
    if (!existsSync(app)) { console.log(`${what} is not packed: left out`); continue; }
    const tmp = mkdtempSync(join(tmpdir(), 'clay-dmg-')), to = join(tmp, 'Clay.app');
    try {
      // (a copy that takes no room on the disk until it is changed)
      execFileSync('cp', ['-cR', app, to]);
      let n = 0; for (const f of readdirSync(join(to, 'Contents/MacOS'))) n += noHome(join(to, 'Contents/MacOS', f));
      if (n) sign(to);
      execFileSync('codesign', ['--verify', '--deep', '--strict', to], { stdio: 'inherit' });
      symlinkSync('/Applications', join(tmp, 'Applications')); writeFileSync(join(tmp, 'Read me first.txt'), FIRST);
      execFileSync('hdiutil', ['create', '-quiet', '-ov', '-volname', 'Clay', '-fs', 'APFS', '-format', 'ULFO', '-srcfolder', tmp, dmg], { stdio: 'inherit' });
      console.log(`${dmg}\n  ${(statSync(dmg).size / 1e6).toFixed(0)} MB, sha256 ${createHash('sha256').update(readFileSync(dmg)).digest('hex')}`);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
}
