/** Prints per-style card/triangle counts for every LOD (used for the README table).   npx tsx scripts/stats.ts */
import { readFileSync } from 'node:fs';
import { decodeHeadAsset } from '../src/head/headAsset';
import { setHeadField } from '../src/head/headSdf';
import { decodeSdfGrid } from '../src/head/sdfGrid';
import { generateHair, scalpCandidates } from '../src/hair/generate';
import { resolveStyle } from '../src/hair/settings';
import { STYLES } from '../src/hair/styles';

const buf = readFileSync(new URL('../public/assets/head.bin', import.meta.url));
const head = decodeHeadAsset(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const sdf = readFileSync(new URL('../public/assets/head_sdf.bin', import.meta.url));
setHeadField(decodeSdfGrid(sdf.buffer.slice(sdf.byteOffset, sdf.byteOffset + sdf.byteLength)));
const scalp = scalpCandidates(head.positions);
const GROUPS = { men: 'Men', women: 'Women', 'afro-men': 'Afro-textured, men', 'afro-women': 'Afro-textured, women' } as const;
console.log('| Style | Set | Reference | LOD0 | LOD1 | LOD2 | LOD3 | Generation |');
console.log('|---|---|---|---:|---:|---:|---:|---:|');
for (const s of STYLES) {
  // As the viewer generates them: with the style's own fade, texture and part folded in.
  const a = generateHair(resolveStyle(s), scalp);
  const tri = a.lods.map((l) => (l.triangles >= 1000 ? `${(l.triangles / 1000).toFixed(1)}k` : l.triangles ? `${l.triangles}` : 'shells'));
  console.log(`| ${s.name} | ${GROUPS[s.category ?? 'men']} | ${s.reference ?? '—'} | ${tri.join(' | ')} | ${a.millis.toFixed(0)} ms |`);
}
