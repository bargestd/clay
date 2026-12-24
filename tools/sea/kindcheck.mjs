// node tools/sea/kindcheck.mjs [commit]: what lives under the water, laid out by the committed code (HEAD, or `commit`)
// and by this tree's, over the same made-up bed: nothing changed in the editor means the same to the byte; one kind
// changed means every other kind stays to the byte, fewer are some of the more, and twice as many is twice as many.
import { rolldown } from 'rolldown';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
const root = new URL('../..', import.meta.url).pathname, out = mkdtempSync(join(tmpdir(), 'kindcheck-')), commit = process.argv[2] ?? 'HEAD';
const show = (p) => execFileSync('git', ['show', `${commit}:${relative(root, p)}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const has = (p) => { try { execFileSync('git', ['cat-file', '-e', `${commit}:${relative(root, p)}`], { cwd: root, stdio: 'ignore' }); return true; } catch { return false; } };
/** every file of src read from the commit in place of the tree */
const old = {
  name: 'old', resolveId(id, from) {
    if (!from) return null;
    if (!id.startsWith('.')) return null;
    const base = join(dirname(from.replace('\0old:', '')), id);
    for (const p of [base, `${base}.ts`, `${base}.js`, join(base, 'index.ts')]) if (p.startsWith(join(root, 'src')) && has(p)) return `\0old:${p}`;
    return null;
  },
  load(id) { return id.startsWith('\0old:') ? { code: show(id.slice(5)), moduleType: id.endsWith('.js') ? 'js' : 'ts' } : null; },
};
const build = async (input, file, plugins) => {
  const b = await rolldown({ input, platform: 'node', logLevel: 'silent', plugins });
  await b.write({ file: join(out, file), format: 'esm', codeSplitting: false });
  return import(join(out, file));
};
const entry = (n) => join(root, 'tools/sea', n);
if (!existsSync(entry('kindcheck.ts'))) throw new Error('kindcheck.ts');
const was = await build(entry('kindcheckWas.ts'), 'was.mjs', [old]);
const now = await build(entry('kindcheck.ts'), 'now.mjs', []);
process.exit(now.run(was) ? 0 : 1);
