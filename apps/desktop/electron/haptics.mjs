// The trackpad's feedback for the Electron app (../haptics): built for this kind of Mac, or the one named, where it was not since it was
// changed. Gives the file, or null where there is none to have (not a Mac, or no Rust here: the app is the same without it).
//   node electron/haptics.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, renameSync, copyFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const AT = join(import.meta.dirname, '../haptics'), TRIPLES = { arm64: 'aarch64-apple-darwin', x64: 'x86_64-apple-darwin' };
export const hapticsFile = (arch = process.arch) => join(AT, 'target', `haptics-${arch}.node`);
export function haptics(arch = process.arch) {
  if (process.platform !== 'darwin') return null;
  const to = hapticsFile(arch), from = ['src/tap.rs', 'src/lib.rs', 'Cargo.toml', 'build.rs'].map((f) => statSync(join(AT, f)).mtimeMs);
  if (existsSync(to) && statSync(to).mtimeMs > Math.max(...from)) return to;
  const cross = arch !== process.arch;
  execFileSync('cargo', ['build', '-q', '--release', '--locked', ...(cross ? ['--target', TRIPLES[arch]] : [])], { cwd: AT, stdio: ['ignore', 'ignore', 'inherit'] });
  // (in one step: a program that has the old one open keeps it)
  copyFileSync(join(AT, 'target', cross ? TRIPLES[arch] : '', 'release/libclay_haptics.dylib'), `${to}.new`); renameSync(`${to}.new`, to);
  return to;
}
if (process.argv[1] === import.meta.filename) console.log(haptics() ?? 'Only a Mac has it');
