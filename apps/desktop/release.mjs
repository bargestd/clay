// What every Clay out there looks at to know of a new version: a list of the installers with their sums, signed (wasm/clay-host update.rs).
//   npm run release -- key                      once: the key the lists are signed with. Its secret half is in ~/.clay-release, and for GitHub's own
//                                               run (.github/workflows/installers.yml) in CLAY_UPDATE_KEY; never in the repository: whoever has it can put any program on every Clay, and without it
//                                               no Clay that is out can be brought up to date. Its public half goes into clay-host
//   npm run release -- list [--notes="…"]       out/installers/latest.json and its signature, of the installers that are there
//   npm run release -- publish [--notes="…"] [--all: only with every installer]    the list, and all of it put into the release that merging Release Please's pull request made
//                                               (docs/releasing.md), which is then the one every Clay finds. From a clean copy at its tag only; the notes are the release's own
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { VERSION } from './carry.mjs';
import { APPS, OUT } from './dmg.mjs';

const REPO = 'bargestd/clay', SECRET = join(homedir(), '.clay-release/update.key'), PUBLIC = resolve(import.meta.dirname, '../../wasm/clay-host/src/update.pub');
/** the public half as clay-host has it: 32 bytes in hex */
export const half = (key) => createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
/** `files`: [which, path]. The list's text and its signature */
export function list(key, version, at, files, notes = '') {
  const text = `${JSON.stringify({ version, notes, at, files: Object.fromEntries(files.map(([which, f]) => [which, { name: basename(f), size: statSync(f).size, sha256: createHash('sha256').update(readFileSync(f)).digest('hex') }])) }, null, 1)}\n`;
  return { text, sig: sign(null, Buffer.from(text), key).toString('hex') };
}
/** a release's notes as plain lines, for Clay's own window: no headings, links or commit numbers */
export const plain = (md) => md.split('\n').filter((l) => /^\s*[*-] /.test(l)).map((l) => l.replace(/^\s*[*-] /, '').replace(/\s*\(\[[^\]]*\]\([^)]*\)\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim()).filter(Boolean).join('\n');
if (process.argv[1] === import.meta.filename) {
  const [what, ...more] = process.argv.slice(2); let notes = more.find((a) => a.startsWith('--notes='))?.slice(8) ?? '';
  if (what === 'key') {
    if (existsSync(SECRET)) throw new Error(`there is a key already: ${SECRET}. With another, no Clay that is out could be brought up to date`);
    const { privateKey } = generateKeyPairSync('ed25519');
    mkdirSync(join(SECRET, '..'), { recursive: true, mode: 0o700 }); writeFileSync(SECRET, privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600, flag: 'wx' }); writeFileSync(PUBLIC, `${half(privateKey)}\n`);
    console.log(`The key is in ${SECRET}. Keep a copy somewhere safe, and show it to nobody.\nPack the apps again: they carry its public half.`);
  } else if (what === 'list' || what === 'publish') {
    const pem = process.env.CLAY_UPDATE_KEY || (existsSync(SECRET) && readFileSync(SECRET)); delete process.env.CLAY_UPDATE_KEY;
    if (!pem) throw new Error('no key yet: npm run release -- key');
    const key = createPrivateKey(pem), files = APPS.filter((a) => existsSync(a.dmg));
    if (half(key) !== readFileSync(PUBLIC, 'utf8').trim()) throw new Error('the key is not the one clay-host has the public half of');
    if (!files.length) throw new Error(`no installers of ${VERSION}: npm run dmg`);
    if (more.includes('--all') && files.length < APPS.length) throw new Error(`not every installer is there: ${APPS.filter((a) => !files.includes(a)).map((a) => a.which).join(', ')}`);
    const v = `v${VERSION}`, gh = (...a) => execFileSync('gh', a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    const stands = () => { try { return JSON.parse(gh('release', 'view', v, '--repo', REPO, '--json', 'isDraft,assets,body')); } catch (e) { if (/release not found/.test(e.stderr)) return null; throw e; } };
    if (what === 'publish') {
      const there = stands();
      if (!there) throw new Error(`there is no release of ${VERSION} yet: merge Release Please's pull request first (docs/releasing.md)`);
      // (public since the merge, but not "latest", which is the one every Clay asks for: it becomes that here, once it is whole)
      if (JSON.parse(gh('release', 'list', '--repo', REPO, '--json', 'tagName,isLatest')).some((r) => r.isLatest && r.tagName === v)) throw new Error(`${VERSION} is out already: a new one needs a new version`);
      notes ||= plain(there.body);
    }
    const l = list(key, VERSION, `https://github.com/${REPO}/releases/download/v${VERSION}/`, files.map((a) => [a.which, a.dmg]), notes);
    // (what is given out is what everybody can read on GitHub: several sessions work in one folder, and what one has not finished is in what is packed there)
    const git = (...a) => execFileSync('git', a, { cwd: import.meta.dirname }).toString().trim(), at = git('rev-parse', 'HEAD');
    if (what === 'publish') {
      const loose = git('status', '--porcelain', '--untracked-files=all', ':/').split('\n').filter((f) => f && !/(node_modules|target)$/.test(f));
      if (loose.length) throw new Error(`pack and publish from a clean copy of main (git worktree add): ${loose.length} files here are not committed, ${loose[0].trim()} for one`);
      if (!git('branch', '-r', '--contains', at).includes('origin/main')) throw new Error('this commit is not on GitHub yet: push it first');
      const tagged = git('ls-remote', '--tags', 'origin', `refs/tags/${v}`, `refs/tags/${v}^{}`).split('\n').pop().split(/\s/)[0];
      if (tagged !== at) throw new Error(`this is not what ${v} names on GitHub: pack and publish from a copy at that tag (docs/releasing.md)`);
    }
    writeFileSync(join(OUT, 'latest.json'), l.text); writeFileSync(join(OUT, 'latest.json.sig'), l.sig); console.log(l.text);
    if (what === 'publish') {
      // (a slow line drops: everything goes one by one into a release no Clay looks at yet, what is there already is not sent again, and it is "latest" only when whole)
      const all = [...files.map((a) => a.dmg), join(OUT, 'latest.json'), join(OUT, 'latest.json.sig')].sort((a, b) => statSync(a).size - statSync(b).size);
      const digest = (f) => `sha256:${createHash('sha256').update(readFileSync(f)).digest('hex')}`, left = () => { const l = stands().assets; return all.filter((f) => !l.some((a) => a.name === basename(f) && a.state === 'uploaded' && a.digest === digest(f))); };
      for (let n = 1, l = left(); l.length; l = left(), n++) {
        if (n > 8) throw new Error(`the line keeps dropping. ${l.length} are left; publish again goes on from here`);
        for (const f of l) { const t = Date.now(); try { gh('release', 'upload', v, f, '--clobber', '--repo', REPO); console.log(`sent ${basename(f)} in ${Math.round((Date.now() - t) / 1000)} s`); } catch (e) { console.log(`${basename(f)} did not get there: ${String(e.stderr || e.message).trim().split('\n')[0]}`); } }
      }
      gh('release', 'edit', v, '--repo', REPO, '--title', `Clay ${VERSION}`, '--draft=false', '--latest'); console.log(`Clay ${VERSION} is out`);
    }
  } else console.log('key, list or publish');
}
