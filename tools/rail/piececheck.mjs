// The modelled track's pieces in Rust (wasm/accra-ground pieces.rs) against the TypeScript they replaced: every corner, normal, colour, mark and
// triangle of the six, as the GPU holds them; then the time to make them.
//   node tools/rail/piececheck.mjs <the old src/rail/track.ts>
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import init, * as G from '../../src/wasm/ground/accra_ground.js';
await init({ module_or_path: readFileSync(new URL('../../src/wasm/ground/accra_ground_bg.wasm', import.meta.url)) });
const s = readFileSync(process.argv[2], 'utf8'), cut = s.slice(s.indexOf('/** the rail\'s top over the ground'), s.indexOf('// ---', s.indexOf('function oldPiece'))), tmp = mkdtempSync(new URL('./.piececheck-', import.meta.url).pathname), f = join(tmp, 'old.ts');
writeFileSync(f, `import * as THREE from 'three';\nconst NEW = { P: 9.6, n: 16 }, OLD = { P: 18.288, n: 26 };\n${cut.replace(/private readonly/g, '')}\nexport { newPiece, oldPiece };`);
try {
  const O = await import(f), kinds = [[false, O.newPiece], [true, O.oldPiece]]; let n = 0, worst = 0, off = 0;
  for (const [old, make] of kinds) for (let lod = 0; lod < 3; lod++) {
    const a = make(lod), b = new G.TrackPiece(old, lod), is = [b.places(), b.normals(), b.colours(), b.marks(), b.index()], was = [a.p, a.n, a.c, a.s].map((x) => Float32Array.from(x)).concat([a.i]);
    was.forEach((w, k) => { if (w.length !== is[k].length) throw new Error(`${old} ${lod}: ${w.length} | ${is[k].length}`); for (let i = 0; i < w.length; i++) { n++; if (w[i] !== is[k][i]) { off++; worst = Math.max(worst, Math.abs(w[i] - is[k][i])); } } });
    console.log(old ? 'old' : 'new', lod, a.i.length / 3, 'triangles');
  }
  console.log(off ? `${off} of ${n} numbers differ, the most by ${worst}` : `the same, bit for bit: ${n.toLocaleString()} numbers`);
  const time = (g) => { const t = performance.now(); for (const [old, make] of kinds) for (let l = 0; l < 3; l++) g(old, l, make); return performance.now() - t; }, t = [[], []];
  for (let k = 0; k < 15; k++) { t[0].push(time((o, l, m) => { const a = m(l); for (const x of [a.p, a.n, a.c, a.s]) Float32Array.from(x); })); t[1].push(time((o, l) => { const b = new G.TrackPiece(o, l); b.places(); b.normals(); b.colours(); b.marks(); b.index(); b.free(); })); }
  console.log(`all six: first ${t.map((a) => a[0].toFixed(1)).join(' -> ')} ms, then ${t.map((a) => a.sort((x, y) => x - y)[7].toFixed(2)).join(' -> ')} ms`);
} finally { rmSync(tmp, { recursive: true }); }
