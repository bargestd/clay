// The garments the Wardrobe is tried with (Phase H8, Phase I's library): the procedural fixtures as model files, and the
// artist garments by where they are (Clay's models/, the drive, MakeHuman's community assets), each with its category,
// template and licence. tools/human/wardrobe/checks/h.mjs imports them all; library.mjs packs them for the editor.
// The drive's files and the downloads are parsed only, never run (CLAUDE.md: downloads are data).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { here, clay } from '../../clay.mjs';
import { writeGlb, vertexNormals } from './lib.mjs';

export const DRIVE = '/Volumes/Arx 1T/clothing';
const MH = (p) => here(`.cache/sources/${p}`);
const BOUGHT_MODELS = { licence: 'as bought (Clay\'s models/, catalogue.md)', author: 'the seller (catalogue.md)', source: 'Clay models/' };
const BOUGHT_DRIVE = { licence: 'as bought (Kobina\'s drive); de-brand before release', author: 'the seller', source: 'Kobina\'s drive' };
const mh = (licence, author) => ({ licence, author, source: 'MakeHuman community assets' });

/** each artist garment: where it is, its category and template, what to pick of a pack, its licence, and the share of
 *  its editor level it is remeshed to before it is imported (Kobina, 28 Nov 2026: "remeshing as tris in 40-70%
 *  threshold is usually great for keeping detail yet reducing poly count"; lighten.ts). None where its QA came back clearly
 *  worse for it: the zip-up hoodie's strain 24 → 33 % at 0.7, the oxford's penetration 31 → 39 %, the classic jeans
 *  past the penetration gate; 0.7 bought the others back a few tenths at most */
export const SAMPLES = [
  // Clay's models/ (PROMPT §1.7): the test garments named there
  { name: 'T-Shirt (zip)', file: clay('models/T-Shirt.zip'), category: 'top.shortSleeve', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.5 },
  { name: 'Color Block Tee', file: clay('models/clothing/Men Color Block Fashion Tee/model_0.obj'), category: 'top.shortSleeve', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.5 },
  { name: 'Tie-Dye T-Shirt', file: clay('models/clothing/Men Tie-Dye T-Shirt/model_0.obj'), category: 'top.shortSleeve', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.5 },
  { name: 'V-Neck Long Sleeve', file: clay('models/clothing/Men V-Neck Chest Printed Long Sleeve Tee/model_0.obj'), category: 'top.longSleeve', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.5 },
  { name: 'cargo pants', file: clay('models/clothing/cargo pants.obj'), category: 'bottom.trousers', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.7 },
  { name: 'Bucket Hat', file: clay('models/clothing/Bucket Hat/model_0.obj'), category: 'headwear.hat', template: 'regular', from: 'models/', ...BOUGHT_MODELS, remesh: 0.6 },
  { name: 'Hats Pack 4: model_4', file: clay('models/Hats and Helmet Pack 4/model_4.obj'), category: 'headwear.hat', template: 'fitted', from: 'models/', ...BOUGHT_MODELS },
  { name: 'Airmax: model_0', file: clay('models/clothing/Airmax - Nike Low Poly - Pack of 10/model_0.obj'), category: 'footwear', template: 'fitted', from: 'models/', ...BOUGHT_MODELS },
  // the drive's
  { name: 'sporty tee', file: `${DRIVE}/Apparel/men_regular_apparel_fit_sporty_t-shirt.glb`, category: 'top.shortSleeve', template: 'regular', from: 'drive', ...BOUGHT_DRIVE, remesh: 0.5 },
  { name: 'tank top', file: `${DRIVE}/Apparel/tank_top.glb`, category: 'top.sleeveless', template: 'fitted', from: 'drive', ...BOUGHT_DRIVE, remesh: 0.5 },
  { name: 'zip-up hoodie', file: `${DRIVE}/Apparel/Zip-up Hoodie Unzipped.zip`, category: 'top.longSleeve', template: 'loose', from: 'drive', ...BOUGHT_DRIVE },
  { name: 'cargo shorts', file: `${DRIVE}/Apparel/Men's Cargo Shorts/model_0.obj`, category: 'bottom.shorts', template: 'regular', from: 'drive', ...BOUGHT_DRIVE, remesh: 0.6 },
  { name: 'woven pant', file: `${DRIVE}/Apparel/women_fashionable_woven_pant.glb`, category: 'bottom.trousers', template: 'regular', from: 'drive', ...BOUGHT_DRIVE, remesh: 0.55 },
  { name: 'Cap 5', file: `${DRIVE}/Apparel/Cap_5_MB/model_0.obj`, category: 'headwear.hat', template: 'fitted', pick: 0, from: 'drive', ...BOUGHT_DRIVE },
  { name: 'sunglasses pack: 0', file: `${DRIVE}/Accesories/sunglasses_pack.glb`, category: 'eyewear', template: 'fitted', pick: 1, from: 'drive', ...BOUGHT_DRIVE, remesh: 0.6 },
  // (the pack's other five pairs: its pieces lie closer than clusters()'s 2 %, so cut at 1 %; left to right, front to back)
  ...[['blue', 0], ['green round', 2], ['pink round', 3], ['gold aviator', 4], ['black', 5]].map(([n, pick]) => (
    { name: `sunglasses pack: ${n}`, file: `${DRIVE}/Accesories/sunglasses_pack.glb`, category: 'eyewear', template: 'fitted', pick, gap: 0.01, from: 'drive', ...BOUGHT_DRIVE, remesh: 0.6 })),
  { name: 'High Heel Shoes', file: `${DRIVE}/Shoes/High Heel Shoes/model_0.obj`, category: 'footwear', template: 'fitted', from: 'drive', ...BOUGHT_DRIVE, remesh: 0.6 },
  // MakeHuman's community assets (CC0 and CC-BY), each with its .mhclo
  { name: 'MH basic tee', dir: MH('makehuman-clothes-cc0/x/shirts01/clothes/toigo_basic_tucked_t-shirt'), category: 'top.shortSleeve', template: 'regular', from: 'makehuman', ...mh('CC0-1.0', 'toigo') },
  { name: 'MH shirt and tie', dir: MH('makehuman-clothes-ccby/x/shirts02/clothes/elvs_male_shirt_tie_tucked1'), category: 'top.longSleeve', template: 'regular', from: 'makehuman', tucked: true, ...mh('CC-BY-4.0', 'elvs'), remesh: 0.7 },
  { name: 'MH keyhole tank', dir: MH('makehuman-clothes-cc0/x/shirts01/clothes/toigo_keyhole_tank_top'), category: 'top.sleeveless', template: 'fitted', from: 'makehuman', ...mh('CC0-1.0', 'toigo') },
  { name: 'MH jean shorts', dir: MH('makehuman-clothes-cc0/x/pants01/clothes/cortu_jeans_shorts'), category: 'bottom.shorts', template: 'regular', from: 'makehuman', ...mh('CC0-1.0', 'cortu') },
  { name: 'MH classic jeans', dir: MH('makehuman-clothes-ccby/x/pants02/clothes/punkduck_male_classic_jeans'), category: 'bottom.trousers', template: 'regular', from: 'makehuman', ...mh('CC-BY-4.0', 'punkduck') },
  { name: 'MH fishing hat', dir: MH('makehuman-clothes-ccby/x/hats03/clothes/mindfront_fishing_hat_01'), category: 'headwear.hat', template: 'regular', from: 'makehuman', ...mh('CC-BY-4.0', 'mindfront') },
  { name: 'MH Sagerfrog glasses', dir: MH('makehuman-clothes-cc0/x/glasses01/clothes/spamrakuen_sagerfrogs_glasses_01'), category: 'eyewear', template: 'fitted', from: 'makehuman', ...mh('CC0-1.0', 'spamrakuen') },
  // (the packs' other glasses. doc_ock_glasses never (catalogue.md); punkduck's swim goggles not: a strap round the
  // head, not a front and two temples, its sides placed as temples stood out behind the head)
  ...[
    ['MH Sagerfrog glasses 02', 'cc0/x/glasses01/clothes/spamrakuen_sagerfrogs_glasses_02', 'CC0-1.0', 'spamrakuen'],
    ['MH Sagerfrog glasses 03', 'cc0/x/glasses01/clothes/spamrakuen_sagerfrogs_glasses_03', 'CC0-1.0', 'spamrakuen', 0.85],
    ['MH Sagerfrog glasses 04', 'cc0/x/glasses01/clothes/spamrakuen_sagerfrogs_glasses_04', 'CC0-1.0', 'spamrakuen'],
    ['MH TBM frames', 'cc0/x/glasses01/clothes/spamrakuen_tbm_glasses_frames_01', 'CC0-1.0', 'spamrakuen'],
    ['MH round leopard glasses', 'cc0/x/glasses01/clothes/toigo_round_glasses_leopard', 'CC0-1.0', 'MargaretToigo'],
    ['MH opticals', 'cc0/x/glasses01/clothes/kwnet_at_optical_glasses', 'CC0-1.0', 'kwnet_at'],
    ['MH library glasses', 'cc0/x/glasses01/clothes/frankyaye_glasses_library_male', 'CC0-1.0', 'frankyaye'],
    ['MH 3D glasses', 'cc0/x/glasses01/clothes/ews_3d_glasses', 'CC0-1.0', 'EWS'],
    ['MH ladies sunglasses', 'ccby/x/glasses02/clothes/elvs_ladies_sunglass1', 'CC-BY-4.0', 'Elvaerwyn', 0.6],
    ['MH covid goggles', 'ccby/x/glasses02/clothes/elvs_covid_goggles1', 'CC-BY-4.0', 'Elvaerwyn'],
    ['MH sport sunglasses', 'ccby/x/glasses02/clothes/punkduck_sport-sunglasses', 'CC-BY-4.0', 'punkduck'],
    ['MH modern glasses', 'ccby/x/glasses02/clothes/punkduck_glasses_modern_form', 'CC-BY-4.0', 'punkduck'],
  ].map(([name, at, licence, author, remesh]) => (
    { name, dir: MH(`makehuman-clothes-${at}`), category: 'eyewear', template: 'fitted', from: 'makehuman', ...mh(licence, author), ...(remesh ? { remesh } : {}) })),
  { name: 'MH oxford', dir: MH('makehuman-clothes-ccby/x/shoes02/clothes/mindfront_shoes_oxford_male'), category: 'footwear', template: 'fitted', from: 'makehuman', ...mh('CC-BY-4.0', 'mindfront') },
  { name: 'MH sneakers', dir: MH('makehuman-clothes-ccby/x/shoes02/clothes/culturalibre_sneakers'), category: 'footwear', template: 'fitted', from: 'makehuman', ...mh('CC-BY-4.0', 'culturalibre'), remesh: 0.6 },
];

/** the artist clothes off the Outfit list (Kobina, 28 Nov 2026: "let's remove the garments on our outfits list not made
 *  from our recipes", the clothes for now; the hats, glasses and shoes stay): the importer's checks still import them
 *  from their files (H8, K1's matrix), the library never packs them, and library.mjs takes them out of it */
export const UNLISTED = new Set([
  'T-Shirt (zip)', 'Color Block Tee', 'Tie-Dye T-Shirt', 'V-Neck Long Sleeve', 'cargo pants', 'sporty tee', 'tank top', 'zip-up hoodie',
  'cargo shorts', 'woven pant', 'MH basic tee', 'MH shirt and tie', 'MH keyhole tank', 'MH jean shorts', 'MH classic jeans',
]);

/** shoes packed for the tools and the street's hero but kept off the editor's lists (the index entry's `listed: false`;
 *  library.ts loadLibrary leaves them out): the first three on the Feet list, imported as garments before the placed
 *  shoes (Kobina, 28 Nov 2026: "remove the first 3 shoes. they look like low pol shoes you use for testing (if so hide
 *  them for your own use; they should not end up in the app's lists)"). The hero wears the Air Max (runtime/hero.ts),
 *  checks J and Bespoke 5 the heels; the Air Max and the heels are placed shoes now (tools/human/wardrobe/shoes/). The
 *  MakeHuman sneakers after them (Kobina, 28 Nov 2026: "Yes, hide it"): the street pack's trainers, the look check's,
 *  and the flat shoe of checks J, K and Bespoke 5 and 7 */
export const OFF_LIST = new Set(['Airmax: model_0', 'High Heel Shoes', 'MH oxford', 'MH sneakers']);

/** a sample's model file (a MakeHuman folder's OBJ, never a macOS sidecar), or null when it isn't on this machine */
export function sampleFile(s) {
  const f = s.dir ? (existsSync(s.dir) ? join(s.dir, readdirSync(s.dir).find((x) => x.endsWith('.obj') && !x.startsWith('._')) ?? '') : null) : s.file;
  return f && existsSync(f) ? f : null;
}

/** a sample's garment id */
export const sampleId = (s) => `artist/${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

// ---- a fixture as files: a GLB (a mesh a part), an OBJ
/** `colour` a part's colour (the checks' plain blue unless given: library.mjs colours the editor's fixtures) */
export function meshesOf(g, map = (p) => p, colour = () => [0.3, 0.4, 0.7]) {
  return g.mesh.parts.map((p) => {
    const T = g.mesh.indices.subarray(3 * p.first, 3 * (p.first + p.count));
    const ids = [...new Set(T)], at = new Map(ids.map((v, i) => [v, i]));
    const pos = new Float32Array(3 * ids.length);
    ids.forEach((v, i) => pos.set(map([g.mesh.positions[3 * v], g.mesh.positions[3 * v + 1], g.mesh.positions[3 * v + 2]]), 3 * i));
    const tri = Uint32Array.from(T, (v) => at.get(v));
    return { name: p.name, material: p.material, positions: pos, normals: vertexNormals(pos, tri), indices: tri, color: colour(p) };
  });
}
let n = 0;
export function glbOf(g, map, dir = tmpdir(), colour = undefined) {
  const f = join(dir, `${g.name.replace(/[^A-Za-z0-9]+/g, '_')}-${process.pid}-${n++}.glb`);
  writeGlb(f, meshesOf(g, map, colour));
  return new Uint8Array(readFileSync(f));
}
