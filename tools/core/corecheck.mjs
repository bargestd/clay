// No system decides for itself what the core decides for all (CLAUDE.md "The core decides what runs"; docs/core/README.md): this counts, file by file, the lines where one does, and
// fails when a file has more of them than it had. What was there on 30 Dec 2026 is in allowed.json and only ever goes down.
//   node tools/core/corecheck.mjs            fails on a new one, and says what to use instead
//   node tools/core/corecheck.mjs --lower    after some were taken out: writes the lower counts (never a higher one)
//   node tools/core/corecheck.mjs --list     every file and its counts
// A line that has to stay says why on itself: // core: <the reason>. It is not counted then.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loops } from './loops.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url)), KEPT = join(dirname(fileURLToPath(import.meta.url)), 'allowed.json'), has = (k) => process.argv.includes(`--${k}`);
const KINDS = {
  'out of every shared test': [/\.frustumCulled\s*=\s*false/, 'give it its bounds (boundingSphere) instead: out of three\'s test it is out of the occlusion and the shadows\' choice too'],
  'a view test of its own': [/new\s+(THREE\.)?Frustum\s*\(/, 'viewCull (src/render/viewCull.ts), widened and kept once for all'],
  'a refill on a turn of its own': [/viewCull\.version/, 'the kit store (docs/core part 5); until it is built, a row in a system that has one'],
  'a frame loop of its own': [/(?<![\w.])(window\.)?requestAnimationFrame\s*\(/, 'an update called from the frame (src/main.ts), so it can rest'],
  'a watch on the scene of its own': [/addEventListener\(\s*'child(added|removed)'/, 'the scene\'s registry (docs/core part 1)'],
  'an off-screen picture of its own': [/\.setRenderTarget\s*\((?!\s*(null|was|back|keep|old|prev))/, 'plan.part(...).due(...) for when it is needed, and into(...) to draw it (src/core/frame; docs/core part 4)'],
  'its own shadow flag': [/\.castShadow\s*=\s*true/, 'the core chooses the casters (docs/core part 3); until then lighting/index.ts CASTERS'],
};
// (src/core/scene and src/core/frame are the core itself)
const OUT = /^src\/core\/(scene|frame)\/|(^|\/)(vendor|playground|wasm|sculptor)(\/|$)|\.d\.ts$|\.gen\.ts$/, files = [];
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name), r = relative(ROOT, p); if (OUT.test(r)) continue; if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p); } };
walk(join(ROOT, 'src'));
const now = {}, at = {};
for (const f of files) { const r = relative(ROOT, f); readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/^\s*(\/\/|\*)/.test(l) || /\/\/ core: \S/.test(l)) return; for (const [k, [re]] of Object.entries(KINDS)) { const n = [...l.matchAll(new RegExp(re, 'g'))].length; if (n) { (now[k] ??= {})[r] = (now[k][r] ?? 0) + n; ((at[k] ??= {})[r] ??= []).push(i + 1); } } }); }
const kept = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : null, sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
if (!kept) { writeFileSync(KEPT, JSON.stringify(now, null, 1) + '\n'); console.log('first counts written'); }
let bad = 0, less = 0; const low = {};
for (const [k, [, use]] of Object.entries(KINDS)) {
  const was = kept?.[k] ?? now[k] ?? {}; low[k] = {};
  for (const [f, n] of Object.entries(now[k] ?? {})) { if (n > (was[f] ?? 0)) { bad++; console.log(`FAIL ${f}: ${k} (${n}, was ${was[f] ?? 0}; lines ${at[k][f].join(', ')})\n     use ${use}`); } low[k][f] = Math.min(n, was[f] ?? 0); if (!low[k][f]) delete low[k][f]; }
  less += Math.max(0, sum(was) - sum(low[k])); console.log(`${String(sum(now[k])).padStart(4)}  ${k}${kept ? ` (${sum(was)} allowed)` : ''}`); if (has('list')) for (const [f, n] of Object.entries(now[k] ?? {}).sort((a, b) => b[1] - a[1])) console.log(`        ${n}  ${f}`);
}
if (has('lower') && less) { writeFileSync(KEPT, JSON.stringify(low, null, 1) + '\n'); console.log(`${less} fewer: written`); } else if (less) console.log(`${less} fewer than allowed: run it with --lower`);
for (const [f, n, l] of loops()) { bad++; console.log(`FAIL ${f}:${n}: a shader loop without a fixed end: ${l}\n     write for (int i = 0; i < 32; i++) { if (done) break; ... }: without one the whole shader is slow, run or not (tools/core/loops.mjs)`); }
console.log(bad ? `FAIL: ${bad} new` : 'ok: nothing new decides for itself'); process.exit(bad ? 1 : 0);
