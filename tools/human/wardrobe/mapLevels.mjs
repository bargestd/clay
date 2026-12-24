// The maps people draw at a distance, made small once here (Adam at scale, 13 Dec 2026: the plan's "texture levels by
// distance"). A person 35 to 200 px tall draws its shoes and its fabrics through the smallest mips of their maps, but
// the GPU keeps every map whole: 19 people at L4 held 157 MB of shoe maps (1024 px each) and 28 MB of fabric maps for
// a few pixels of each. A level draws a copy made small enough to change nothing on the screen there (lodcheck,
// 13 Dec 2026: the crowd held still at each level's tallest, a shot with the maps whole and one with them cut, the
// pixels counted in each person's box; more than 8 of 255 off counts as changed):
//   shoes, level 1 (L2, L3 over 60 px)    256 px: 7 of 19 people with a pixel or more changed, 7 at most, 20 at most off
//   shoes, level 2 (L3 under 60 px, L4)    128 px: 2 of 19, 2 pixels each, 10 off
//   fabrics, L2                            256 px
//   fabrics, L3 and on                     128 px: at L3 and L4 not a pixel changed
// (at L2 the shoes at 128 changed 16 of 19 people, up to 95 pixels. The fabrics at 128 changed 32 pixels a person at
// L2, by 13 at most: L2 has 256 for a margin. A corduroy drawn from its full map at L2 shows 5 or 6 stripes across a
// leg that both copies draw smooth: moiré, not its wales (114 a 0.27 m tile, about 4 to a pixel at 185 px).) The
// copies by sips, the Mac's own (Lanczos), from the map as made:
//   shoes     public/data/v1/npc/shoes/<model>/<px>/<file>, listed in shoe.json `levelMaps` (placed.ts draws them)
//   fabrics   public/data/v1/npc/fabrics/<name>/<px>/<kind>.jpg (view.ts draws them from level 2; fabric.mjs makes
//             them with a new fabric)
//   jewellery public/data/v1/npc/jewellery/maps/<pack>/256/<file> (jewellery/placed.ts draws them from L1 on: an
//             earring is a few pixels there; 9 maps of 1024 px, two packs every piece shares)
// Checked again with the copies themselves against the maps as made (13 Dec 2026, every copy drawn swapped for its full
// map, the pixels of each person's box counted): L1 (the jewellery's copies) 0 of 19 people; L2 10 to 14 of 19, 14
// pixels at most, 16 of 255 off at most; L3 2 to 6 of 19, 3 pixels at most; L4 0.
// A map no larger than the copy's size is not copied: the level draws the one above it.
//   node tools/human/wardrobe/mapLevels.mjs [--shoes] [--fabrics] [--jewels] [--force]   (all with none named)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { here } from '../../clay.mjs';

export const SHOES = here('public/data/v1/npc/shoes');
export const FABRICS = here('public/data/v1/npc/fabrics');
export const JEWEL_MAPS = here('public/data/v1/npc/jewellery/maps');
/** the shoes' copies: the shoe level that draws each, and its size (longest side, px) */
export const SHOE_LEVELS = [{ level: 1, px: 256 }, { level: 3, px: 128 }];
/** the fabrics' copies: the GarmentView level from which each is drawn, and its size (longest side, px) */
export const FABRIC_LEVELS = [{ from: 2, px: 256 }, { from: 3, px: 128 }];
/** the jewellery packs' maps' copy (longest side, px), drawn from ladder level 1 on (jewellery/placed.ts) */
export const JEWEL_SMALL = 256;

/** an image's size (px) */
function sizeOf(file) {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  return [+out.match(/pixelWidth: (\d+)/)[1], +out.match(/pixelHeight: (\d+)/)[1]];
}
/** `file` made `px` on its longest side at `out`, in its own format (a JPEG at 90) */
function shrink(file, px, out) {
  const jpeg = /\.jpe?g$/i.test(file);
  execFileSync('sips', ['-Z', String(px), ...(jpeg ? ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90'] : []), file, '--out', out], { stdio: 'ignore' });
}

/** a fabric's small copies (its `dir`: the library entry's folder); what was written */
export function fabricSmall(dir, force = false) {
  const made = [];
  for (const { px } of FABRIC_LEVELS) for (const kind of ['diff', 'nor', 'rough']) {
    const from = `${dir}/${kind}.jpg`, out = `${dir}/${px}/${kind}.jpg`;
    if (!existsSync(from) || (!force && existsSync(out))) continue;
    mkdirSync(`${dir}/${px}`, { recursive: true });
    // (one no larger is copied as it is: the view asks for every map's copy at its level)
    if (Math.max(...sizeOf(from)) <= px) writeFileSync(out, readFileSync(from));
    else shrink(from, px, out);
    made.push(`${px}/${kind}`);
  }
  return made;
}

/** a shoe's copies a level (its `dir`: the model's folder), listed in its shoe.json; the files written */
export function shoeLevels(dir, force = false) {
  const m = JSON.parse(readFileSync(`${dir}/shoe.json`, 'utf8'));
  const files = new Set();
  for (const mt of m.materials ?? []) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (mt[k]) files.add(mt[k]);
  for (const l of m.looks ?? []) for (const f of Object.values(l.maps ?? {})) if (f) files.add(f);
  let written = 0;
  const levelMaps = [];
  for (const { level, px } of SHOE_LEVELS) {
    const listed = [];
    for (const f of [...files].sort()) {
      const from = `${dir}/${f}`;
      if (!existsSync(from) || Math.max(...sizeOf(from)) <= px) continue;
      const out = `${dir}/${px}/${f}`;
      if (force || !existsSync(out)) { mkdirSync(`${dir}/${px}`, { recursive: true }); shrink(from, px, out); written++; }
      listed.push(f);
    }
    if (listed.length) levelMaps.push({ level, px, files: listed });
  }
  m.levelMaps = levelMaps.length ? levelMaps : undefined;
  writeFileSync(`${dir}/shoe.json`, JSON.stringify(m, null, 1) + '\n');
  return { written, levels: levelMaps.map((l) => `${l.px}: ${l.files.length}`) };
}

/** a jewellery pack's maps' copies (its `dir`: maps/<pack>, shared by its pieces); how many were written */
export function jewelSmall(dir, force = false) {
  let written = 0;
  for (const f of readdirSync(dir).filter((x) => /\.(png|jpe?g)$/i.test(x))) {
    const from = `${dir}/${f}`, out = `${dir}/${JEWEL_SMALL}/${f}`;
    if (!force && existsSync(out)) continue;
    mkdirSync(`${dir}/${JEWEL_SMALL}`, { recursive: true });
    // (one no larger copied as it is: the pieces ask for every map's copy from level 1)
    if (Math.max(...sizeOf(from)) <= JEWEL_SMALL) writeFileSync(out, readFileSync(from));
    else shrink(from, JEWEL_SMALL, out);
    written++;
  }
  return written;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), force = a.includes('--force');
  const both = !a.includes('--shoes') && !a.includes('--fabrics') && !a.includes('--jewels');
  if (both || a.includes('--shoes')) {
    for (const model of readdirSync(SHOES).filter((n) => existsSync(`${SHOES}/${n}/shoe.json`)).sort()) {
      const r = shoeLevels(`${SHOES}/${model}`, force);
      console.log(`shoe ${model}: ${r.written} written; ${r.levels.join(', ') || 'no copies (its maps are small)'}`);
    }
  }
  if (both || a.includes('--fabrics')) {
    let n = 0, entries = 0;
    for (const name of readdirSync(FABRICS).filter((x) => existsSync(`${FABRICS}/${x}/diff.jpg`)).sort()) { n += fabricSmall(`${FABRICS}/${name}`, force).length; entries++; }
    console.log(`fabrics: ${entries} entries, ${n} copies written (${FABRIC_LEVELS.map((l) => `${l.px} px`).join(', ')})`);
  }
  if (both || a.includes('--jewels')) {
    for (const pack of readdirSync(JEWEL_MAPS).filter((x) => !x.startsWith('.')).sort()) console.log(`jewellery maps ${pack}: ${jewelSmall(`${JEWEL_MAPS}/${pack}`, force)} copies at ${JEWEL_SMALL} px`);
  }
}
