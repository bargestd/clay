// The count that is put in the loops of a script (wasm/clay-guard), without a browser (seconds). In Rust: every module in the repository is still a
// valid one with it; one does the same with and without, and how much slower; a loop that never ends is left, and the line that is told.
// In JavaScript: held against a whole parser (Vite's) on the files of every package here: each loop has its count, and nothing else is changed.
//   node tools/editor/guardcheck.mjs [--time]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseAst } from 'vite';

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

// ---- in JavaScript
const LOOPS = new Set(['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement']);
/** how many loops, and how many of them have the count of the name `ask` where it belongs */
const loops = (tree, ask) => {
  let all = 0, has = 0; const turn = (n) => n?.type === 'LogicalExpression' && n.right.type === 'CallExpression' && n.right.callee.name === ask, first = (n) => n?.type === 'SequenceExpression' && turn(n.expressions[0]);
  const go = (n) => { if (Array.isArray(n)) { for (const x of n) go(x); return; } if (!n || typeof n !== 'object') return; if (LOOPS.has(n.type)) { all++; if (first(/^For(Of|In)/.test(n.type) ? n.body.type === 'IfStatement' && n.body.test : n.test)) has++; } for (const k in n) if (typeof n[k] === 'object') go(n[k]); };
  go(tree); return { all, has };
};
const parsed = (t) => { for (const sourceType of ['module', 'commonjs']) try { return parseAst(t, { sourceType }); } catch { /* the other way */ } return null; };
const scripts = (d, out) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; const p = join(d, e.name); if (e.isDirectory()) scripts(p, out); else if (/\.m?js$/.test(e.name) && statSync(p).size < 4e5) out.push(p); } return out; };
const js = scripts(join(ROOT, 'node_modules'), scripts(join(ROOT, 'public/clay'), [])), odd = [], unread = []; let n = 0, inAll = 0, ms = 0, bytes = 0;
for (const f of js) {
  const text = readFileSync(f, 'utf8'), tree = parsed(text); if (!tree) continue;
  const t = performance.now(), to = g.counted(text); ms += performance.now() - t; bytes += text.length; n++;
  if (to === undefined) { unread.push(f); continue; }
  const k = loops(tree).all; inAll += k; if (!k) { if (to !== text) odd.push(f); continue; }
  const ask = /^var (\$clay_*)n=0;/.exec(to)?.[1], turn = `(${ask}n=${ask}n+1&255)||${ask}()`, after = parsed(to), l = after && loops(after, ask);
  const back = to.slice(to.indexOf('n=0}') + 4).replaceAll(`if(${turn},false);else `, '').replaceAll(`;(${turn},true)`, ';').replaceAll(`${turn},`, '');
  if (!l || l.all !== k || l.has !== k || back !== text) odd.push(`${f} (${k} loops, ${l ? `${l.has} counted` : 'not a script any more'})`);
}
check(!odd.length && unread.length < n / 1000 && inAll > 5000, `${inAll} loops in ${n} files of JavaScript: each counted, and nothing else changed (${unread.length} left as written; ${(bytes / 1e6).toFixed(0)} MB in ${ms.toFixed(0)} ms)`) || console.log(odd.slice(0, 12)); if (unread.length) console.log(unread.map((f) => `     as written: ${f.slice(ROOT.length + 1)}`).slice(0, 12).join('\n'));
// (what each does is what it did)
const does = (t) => { let calls = 0; globalThis[Symbol.for('clay.loop')] = () => { if (++calls > 2000) throw new Error('stopped'); }; try { return JSON.stringify(new Function(t)()); } catch (e) { return e.message; } };
const same = ['let s=0;a:for(let i=0;i<9;i++){for(const k of [1,2,3]){if(k===2)continue a;if(i===5)break a;s+=k*i}}return s', 'let s=0,i=0;do{if(i%2)continue;s+=i}while(++i<900);return s', 'let s="";for(const k in {a:1,b:2})if(k==="a")s+=k;else s+="-";return s', 'const f=[];for(let i=0;i<3;i++)f.push(()=>i);return f.map((x)=>x())', 'let s=0;if(s)for(const a of [1])if(a)s=1;else s=2;else s=3;return s', 'let i=0;for(;;)if(++i>700)return i', 'function*g(){let i=0;while(true)yield i++}let s=0;for(const v of g()){if(v>600)break;s+=v}return s'];
check(same.every((t) => does(t) === does(g.counted(t))), 'loops that end do what they did');
check(['while(true);', 'for(;;){}', 'do{}while(1)', 'for(;;)for(const a of [1]);', 'while(1){try{for(;;);}catch{}}', 'const g=function*(){while(1)yield 1};for(const a of g());'].every((t) => does(g.counted(t)) === 'stopped'), 'and those that do not are left');
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
