// Puts the leaf playground in one file: playground/leaves.html, from page.html, view.js and the built crate
// (src/wasm/leaves). Run after `npm run wasm -- leaves`:  node tools/leaves/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const at = (p) => new URL(p, import.meta.url);
const g = JSON.parse(readFileSync(at('gusts.json'), 'utf8'));
let h = readFileSync(at('page.html'), 'utf8');
const put = (k, v) => { if (!h.includes(k)) throw new Error('page.html has no ' + k); h = h.split(k).join(v); };
put('/*VIEW*/', ['../../src/render/leafGlsl.ts', 'view.js'].map((f) => readFileSync(at(f), 'utf8')).join('').replace(/^export \{.*$/m, '').replace(/^export /gm, ''));
put('/*WASM*/', readFileSync(at('../../src/wasm/leaves/accra_leaves.wasm')).toString('base64'));
for (const [k, n] of [['/*TAXI*/', 'taxi'], ['/*TROTRO*/', 'trotro'], ['/*TRUCK*/', 'truck'], ['/*OKADA*/', 'okada']]) put(k, JSON.stringify(g[n]));
put('/*WETT*/', g.trotro_wet.join(', '));
// leaves' triangles down the street at eye level, 1080 lines (examples/lod.rs)
put('/*TRI*/', JSON.stringify(JSON.parse(readFileSync(at('lod.json'), 'utf8')).map(([n, v]) => [n, v, v < 1e6 ? Math.round(v / 1e3) + 'k' : (v / 1e6).toFixed(1) + 'M'])));
writeFileSync(at('../../playground/leaves.html'), h);
console.log(`playground/leaves.html: ${(h.length / 1024).toFixed(0)} KB`);
