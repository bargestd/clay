// The game's tree impostors (Kobina, 11 Dec 2026: "do the 5 things you listed ... and add the imposters and
// billboards"; 12 Dec: "the impostors should look like LOD 0 ... nearly indistinguishable from the original, while
// being cheap"): every model of Eden Tree's, drawn whole (every card, as close to) by the game's own leaf and bark
// materials in the plant playground (tools/veg/plants.ts bakeGameImpostor, src/render/treeImpostor.ts), from 8 x 8
// directions over the upper half of the sky, 4 x 4 samples a texel, with mips that keep each crown's cover, into
//   public/veg/timp_col.ktx2   colour (square roots of linear) and cover, a layer a model (UASTC, its own mips)
//   public/veg/timp_nrm.ktx2   at half the size: normals (octahedron), depth through the sphere, what each texel is (0 wood, from a
//                              quarter up leaves: the rest the card's place in its tree's flowering order)
//   public/veg/timp_vis.ktx2   at a quarter of the size: how far the sun reaches into the crown, for any sun (the crown's
//                              own shadow: treeImpostor.ts sunReach)
//   src/veg/treeimp.gen.ts     the model each layer was baked from and its sphere, the grid and cell
// Run it after tools/veg/treebake.mjs (the models must be the ones in eden.bin):
//   node tools/veg/impbake.mjs [--n=8] [--cell=64] [--levels=6] [--only=0,5] [--out=DIR] (only: a few models; out:
//   everything written to DIR, the generated table too, the game's files untouched) [--plain] (the coconut without its
//   second bark: the Plants pack's, tools/veg/ownpack.py)
import { writeFile, rm, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const n = Number(args.n ?? 8), cell = Number(args.cell ?? 64), levels = Number(args.levels ?? 6), size = n * cell;
const only = args.only ? args.only.split(',').map(Number) : null;
// (--out: everything written there, src/veg/treeimp.gen.ts too, the game's files untouched: a trial, or a staged bake)
const outDir = args.out ?? (only ? join(tmpdir(), 'impbake-trial') : join(ROOT, 'public/veg'));
const BASISU = join(ROOT, 'pipeline/cache/tools/basis_universal/bin/basisu');

/** an uncompressed RGBA8 .dds with its own mip chain (basisu takes those as they are) */
function dds(levelsData, w) {
  const h = Buffer.alloc(128);
  h.write('DDS ', 0, 'ascii');
  h.writeUInt32LE(124, 4);
  h.writeUInt32LE(0x1 | 0x2 | 0x4 | 0x8 | 0x1000 | 0x20000, 8);     // caps, height, width, pitch, pixel format, mips
  h.writeUInt32LE(w, 12); h.writeUInt32LE(w, 16); h.writeUInt32LE(w * 4, 20);
  h.writeUInt32LE(levelsData.length, 28);
  h.writeUInt32LE(32, 76); h.writeUInt32LE(0x40 | 0x1, 80);            // the pixel format: RGB with alpha
  h.writeUInt32LE(32, 88);
  h.writeUInt32LE(0x000000ff, 92); h.writeUInt32LE(0x0000ff00, 96); h.writeUInt32LE(0x00ff0000, 100); h.writeUInt32LE(0xff000000, 104);
  h.writeUInt32LE(0x1000 | 0x400000 | 0x8, 108);                       // a texture, mipmapped, complex
  return Buffer.concat([h, ...levelsData]);
}

const server = args.base ? null : await startVegServer(Number(process.env.VEG_PORT ?? 5209));
const base = args.base ?? server.url;
const browser = await launchGpuBrowser();
const tmp = join(tmpdir(), `impbake-${process.pid}`);
try {
  await mkdir(tmp, { recursive: true });
  await mkdir(outDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}tools/veg/plants.html?subject=game:0`);
  await page.waitForFunction(() => window.__plantsReady === true, null, { timeout: 180000 });
  if (args.plain) await page.evaluate(() => window.__plainBark());
  const models = only ?? await page.evaluate(() => window.__impModels());
  const N = models.length, info = [], colFiles = [], nrmFiles = [], visFiles = [];
  const t0 = Date.now();
  for (let l = 0; l < N; l++) {
    const a = models[l];
    const r = await page.evaluate(([a, n, cell, levels]) => window.__bakeGameImpostor(a, n, cell, levels), [a, n, cell, levels]);
    if (!r) throw new Error(`model ${a}: nothing baked`);
    const col = r.col.map((s) => Buffer.from(s, 'base64')), nrm = r.nrm.map((s) => Buffer.from(s, 'base64')), vis = r.vis.map((s) => Buffer.from(s, 'base64'));
    const cf = join(tmp, `col_${String(l).padStart(3, '0')}.dds`), nf = join(tmp, `nrm_${String(l).padStart(3, '0')}.dds`), vf = join(tmp, `vis_${String(l).padStart(3, '0')}.dds`);
    await writeFile(cf, dds(col, size));
    await writeFile(nf, dds(nrm, size >> 1));
    await writeFile(vf, dds(vis, size >> 2));
    colFiles.push(cf); nrmFiles.push(nf); visFiles.push(vf);
    if (only) for (const [k, b] of [['col', col[0]], ['nrm', nrm[0]]]) await writeFile(join(outDir, `${k}_${a}.rgba`), b);
    let cover = 0;
    for (let i = 3; i < col[0].length; i += 4) if (col[0][i] > 127) cover++;
    info.push({ model: a, centre: r.centre.map((v) => +v.toFixed(3)), radius: +r.radius.toFixed(3), rc: +r.rc.toFixed(3), hh: +r.hh.toFixed(3) });
    console.log(`layer ${l}: model ${a}, sphere r ${r.radius.toFixed(2)} m (cylinder r ${r.rc.toFixed(2)}, half height ${r.hh.toFixed(2)}), cover ${(100 * cover / (size * size)).toFixed(1)}% of the atlas (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  // UASTC (ASTC 4x4 or BC7 on the GPU: a byte a texel), zstd on disk; the colour with a little rate-distortion work,
  // the normals and depth without (their errors show as light and parallax)
  const enc = (files, out, rdo) => execFileSync(BASISU, ['-ktx2', '-uastc', '-uastc_level', '2', ...(rdo ? ['-uastc_rdo_l', String(rdo)] : []), '-linear',
    '-tex_array', '-output_file', out, ...files], { stdio: ['ignore', 'ignore', 'inherit'] });
  enc(colFiles, join(outDir, 'timp_col.ktx2'), 2);
  enc(nrmFiles, join(outDir, 'timp_nrm.ktx2'), 1);
  enc(visFiles, join(outDir, 'timp_vis.ktx2'), 1);
  const kb = async (f) => ((await stat(join(outDir, f))).size / 1024).toFixed(0);
  console.log(`timp_col.ktx2 ${await kb('timp_col.ktx2')} KB, timp_nrm.ktx2 ${await kb('timp_nrm.ktx2')} KB, timp_vis.ktx2 ${await kb('timp_vis.ktx2')} KB: ${N} layers of ${size} px, ${levels} levels`);
  {
    const ts = `// Generated by tools/veg/impbake.mjs: the far trees' impostors (public/veg/timp_col.ktx2, timp_nrm.ktx2, timp_vis.ktx2, a layer a
// model), each baked whole from \`model\` round a sphere (\`centre\`, \`radius\`, metres at scale 1; \`rc\` and \`hh\` the
// upright cylinder through its middle that holds the tree, its radius and half height: the quad is drawn that large),
// \`VEG_IMP_GRID\` x \`VEG_IMP_GRID\` cells of \`VEG_IMP_CELL\` px (src/render/treeImpostor.ts). Do not edit by hand.
export const VEG_IMP_GRID = ${n};
export const VEG_IMP_CELL = ${cell};
export const VEG_IMP: readonly { model: number; centre: readonly [number, number, number]; radius: number; rc: number; hh: number }[] = [
${info.map((m) => `  { model: ${m.model}, centre: [${m.centre.join(', ')}], radius: ${m.radius}, rc: ${m.rc}, hh: ${m.hh} },`).join('\n')}
];
`;
    if (args.out) { await writeFile(join(outDir, 'treeimp.gen.ts'), ts); console.log(`written to ${outDir}`); }
    else {
      await writeFile(join(ROOT, 'src/veg/treeimp.gen.ts'), ts);
      for (const f of ['timp_col.webp', 'timp_nrm.webp']) await rm(join(ROOT, 'public/veg', f), { force: true });
      console.log('src/veg/treeimp.gen.ts written; the old WebP atlases removed');
    }
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
  await browser.close();
  server?.stop();
}
