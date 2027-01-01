// The count that is put in the loops of a script in Rust (wasm/clay-guard), without a browser (seconds): every module in the repository is still a
// valid one with it; one does the same with and without, and how much slower; a loop that never ends is left, and the line that is told.
//   node tools/editor/guardcheck.mjs [--time]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..'); let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; return ok; };
const g = await import(join(ROOT, 'src/wasm/guard/clay_guard.js')); g.initSync({ module: readFileSync(join(ROOT, 'src/wasm/guard/clay_guard_bg.wasm')) });
const all = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? all(p) : p.endsWith('.wasm') ? [p] : []; }), files = all(join(ROOT, 'src/wasm'));
let counted = 0, longest = 0; const wrong = [];
for (const f of files) { const b = readFileSync(f), t = performance.now(), to = g.guard(b); longest = Math.max(longest, performance.now() - t); if (to && WebAssembly.validate(to)) counted++; else wrong.push(`${f.slice(ROOT.length + 1)}${to ? '' : ' (not read)'}`); }
check(!wrong.length, `${counted} of ${files.length} modules are as valid with the count (the longest took ${longest.toFixed(0)} ms)`) || console.log(wrong);

// (func (export "f") (param $n i32) (result i32) (local $a i32) adds up $n, $n-1 … 1 and, for a negative one, never ends; kept with its line, 300)
const at = [0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 96, 1, 127, 1, 127, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 32, 1, 30, 1, 1, 127, 2, 64, 3, 64, 32, 0, 69, 13, 1, 32, 1, 32, 0, 106, 33, 1, 32, 0, 32, 0, 65, 0, 74, 107, 33, 0, 12, 0, 11, 11, 32, 1, 11];
at[28] = at.length - 29; at[30] = at.length - 31; const one = new Uint8Array([...at, 0, 13, 10, ...new TextEncoder().encode('clay.loops'), 0xac, 2]);
const PASS = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 1, 127, 0, 2, 7, 1, 1, 109, 1, 102, 0, 0, 7, 5, 1, 1, 102, 0, 0]);
if (check(WebAssembly.validate(one), 'the one to try it on is a module')) {
  let asked = 0, line = 0; const run = (b) => new WebAssembly.Instance(new WebAssembly.Module(b)).exports, a = run(one), b = run(g.guard(one));
  b['clay.loop'].set(0, new WebAssembly.Instance(new WebAssembly.Module(PASS), { m: { f: (l) => { line = l; if (++asked > 5000) throw new Error('stopped'); } } }).exports.f);
  check([0, 1, 255, 256, 1000, 70000].every((n) => a.f(n) === b.f(n)), 'it adds up the same'); check(asked > 250 && asked < 300, `asked every 256 turns (${asked})`);
  let said = ''; try { b.f(-1); } catch (e) { said = e.message; } check(said === 'stopped' && line === 300, `one that never ends is left, and its line told (${line})`);
  if (process.argv.includes('--time')) { asked = -1e9; const ms = (f) => { const l = []; for (let i = 0; i < 9; i++) { const t = performance.now(); f(5e7); l.push(performance.now() - t); } return l.sort((x, y) => x - y)[4]; }; ms(a.f); ms(b.f); console.log(`     50 million turns of next to nothing: ${ms(a.f).toFixed(1)} ms, with the count ${ms(b.f).toFixed(1)} ms`); }
}
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
