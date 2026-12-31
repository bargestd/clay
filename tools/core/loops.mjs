// Loops in our shaders with no fixed first and last step: `while`, or a `for` whose bounds are worked out in the shader. Chrome on a Mac (ANGLE, Metal) guards such a loop against
// never ending, and the guard makes the whole shader slow for every pixel, run or not: the lamps' two cost Medium 2.75 of 5.6 ms a picture by day, when no lamp is lit (30 Dec 2026, tools/perf/shade.mjs).
// Written `for (int i = 0; i < 32; i++) { if (done) break; ... }` it costs what it runs.   node tools/core/loops.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'vendor' ? [] : e.isDirectory() ? files(join(d, e.name)) : /\.(ts|tsx|glsl)$/.test(e.name) && !e.name.endsWith('.d.ts') ? [join(d, e.name)] : []));
const FIXED = /^-?[\d.]+[uU]?$|^[A-Z][A-Z0-9_]*$|^(int\()?\$\{[^}]*\}\)?$/, END = /^\w+\s*(<|<=|>|>=)\s*(-?[\d.]+[uU]?|[A-Z][A-Z0-9_]*|(int\()?\$\{[^}]*\}\)?)(\s*[-+/*]\s*[\dA-Z_]+)?$/;
export function loops() {
  const out = [];
  for (const f of files('src')) readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    const s = l.replace(/\/\/.*/, '').replace(/^\s*\*.*/, '');
    for (const m of s.matchAll(/\bfor\s*\(\s*(?:u?int|float)\s+\w+\s*=\s*([^;]*);([^;]*);([^)]*)\)/g)) if (!FIXED.test(m[1].trim()) || !END.test(m[2].trim()) || !/^\s*\w+\s*(\+\+|--|[+-]=\s*\d+)\s*$/.test(m[3])) out.push([f, i + 1, m[0]]);
    if (/\bwhile\s*\(/.test(s) && /\b0u\b|\bfloat\b|\bvec[234]\b/.test(s)) out.push([f, i + 1, s.trim().slice(0, 90)]);
  });
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const l = loops(); for (const [f, n, s] of l) console.log(`${f}:${n}  ${s}`); console.log(`${l.length} loops without a fixed end`); process.exit(l.length ? 1 : 0); }
