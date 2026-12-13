// The Wardrobe's uniforms (Kobina, 28 Nov 2026: "maybe make this a new class of outfits in a new c tab in our
// wardrobe, so that we can later add other professional apparel"): each uniform's file here (<id>.json) read, its
// accessories imported from the drive as made (the importer's, import.mjs: a police beret) and marked as the uniform's,
// its prints copied beside the list, each outfit's prints placed on its shirt where the uniform's model has them, and
// the Uniforms tab's list written (public/data/v1/npc/uniforms/index.json; src/editor/human/wardrobe/UniformsPanel.tsx).
// Its shirts and trousers are Bespoke recipes (tools/human/bespoke/recipes, their `uniform`: packed by pack.mjs), its
// shoes the placed shoes (shoes/import.mjs): packed before this, and checked here.
//   node tools/human/wardrobe/uniforms/import.mjs [uniform id …] [--no-accessories]
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { here } from '../../../clay.mjs';
import { DRIVE } from '../samples.mjs';
import { GARMENTS } from '../library_files.mjs';
import { SHOES } from '../shoes/import.mjs';
import { importFile } from '../import.mjs';
import { MAKE, R, copyOf, referenceOf, sexOf } from '../../bespoke/lib.mjs';

const UNIFORMS = here('tools/human/wardrobe/uniforms');
const RECIPES = here('tools/human/bespoke/recipes');
export const OUT = here('public/data/v1/npc/uniforms');
/** what the editor fetches them by (library.ts GARMENTS_URL's sibling) */
const URL_OF = '/data/v1/npc/uniforms';

const args = process.argv.slice(2);
const skipAccessories = args.includes('--no-accessories');
const only = args.filter((a) => !a.startsWith('--'));
const files = readdirSync(UNIFORMS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => !only.length || only.includes(id));

const indexOf = () => JSON.parse(readFileSync(`${GARMENTS}/index.json`, 'utf8'));
/** a packed garment's entry marked as a uniform's (the pickers' heading, the tab's) */
function mark(id, uniform) {
  const file = `${GARMENTS}/index.json`, ix = JSON.parse(readFileSync(file, 'utf8')), g = ix.garments.find((x) => x.id === id);
  if (!g) throw new Error(`${id} is not in the garments' index`);
  g.uniform = uniform;
  writeFileSync(file, `${JSON.stringify(ix, null, 1)}\n`);
}

/** a shirt's front print placed as the uniform's model has it: its middle `aboveArmpit` over the reference's armpit
 *  and `x` across, as the model's chest is to this one's (the armpits' spread, as the uniform's pockets are: parts.ts
 *  uniformPocket), from the shirt's print frame (paint.ts sideFrame: across from its middle, up from 0.62 of the way
 *  from its hem to its neck), made at the editor's level on the adult reference */
const ARMPIT_X = 0.176;
function frontPrint(recipeId, p, image) {
  const r = R.checkRecipe(JSON.parse(readFileSync(`${RECIPES}/${recipeId}.json`, 'utf8')));
  const { body } = referenceOf('adult', sexOf(r.line));
  // (a shirt copied from its model is measured as it is packed: its copy's editor level)
  const copy = copyOf(r);
  const b = copy ? MAKE.makeLevels(r, body, [Infinity, Infinity, Infinity, Infinity, Infinity], copy).built[0] : MAKE.makeLevel(r, body, 0);
  const centre = (name) => {
    const o = b.openings.find((x) => x.name === name);
    if (!o) throw new Error(`${recipeId} has no ${name} opening`);
    const c = [0, 0, 0];
    for (const v of o.loop) for (let k = 0; k < 3; k++) c[k] += b.pos[3 * v + k] / o.loop.length;
    return c;
  };
  let x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < b.pos.length; i += 3) { x0 = Math.min(x0, b.pos[i]); x1 = Math.max(x1, b.pos[i]); }
  const neck = centre('neck'), hem = centre('hem'), y0 = hem[1] + 0.62 * (neck[1] - hem[1]);
  const aL = body.lm('armpit.L'), aR = body.lm('armpit.R'), kx = Math.abs(aL[0] - aR[0]) / 2 / ARMPIT_X, s = body.scale;
  const r3 = (x) => Math.round(x * 1e4) / 1e4;
  return { image, side: p.side, x: r3(p.x * kx - (x0 + x1) / 2), y: r3(Math.min(aL[1], aR[1]) + p.aboveArmpit * s - y0), size: r3(p.width * kx), turn: 0, opacity: 1 };
}

const listed = [];
for (const id of files) {
  const u = JSON.parse(readFileSync(`${UNIFORMS}/${id}.json`, 'utf8'));
  const dir = `${DRIVE}/${u.drive}`;
  // its accessories, as made
  const roles = {};
  for (const a of u.accessories ?? []) {
    roles[a.role] = a.id;
    if (skipAccessories) continue;
    const t0 = performance.now();
    const { report } = importFile(`${dir}/${a.file}`, {
      category: a.category, bands: u.bands, layer: a.layer, template: a.template, id: a.id, name: a.name, licence: a.licence, author: a.author,
      // (its frame as given, `up` and `yaw`: the search turned a beret on its side; then fitted to the head as any hat)
      source: a.source, align: 'auto', unit: a.unit, up: a.up, yawDeg: a.yaw, pushOut: a.pushOut,
      // (packed with its report, as the library packs the drive's (library.mjs): a hat's felt strains on the heads)
      force: true,
    });
    mark(a.id, u.id);
    console.log(`${a.id}: ${report.status}${report.issues.filter((i) => i.level === 'error').map((i) => `; ${i.message}`).join('')} (${Math.round(performance.now() - t0)} ms)`);
  }
  // its prints, beside the list
  mkdirSync(`${OUT}/${u.id}`, { recursive: true });
  const image = {};
  for (const [k, p] of Object.entries(u.prints ?? {})) {
    const name = `${k}.png`;
    // (a print made here, `local`, beside the uniform's file: the railway's lettering, lettering.py; else the drive's)
    copyFileSync(p.local ? `${UNIFORMS}/${p.local}` : `${dir}/${p.file}`, `${OUT}/${u.id}/${name}`);
    image[k] = `${URL_OF}/${u.id}/${name}`;
  }
  // what the outfits wear, checked in the library
  const ix = indexOf(), shoes = existsSync(`${SHOES}/index.json`) ? JSON.parse(readFileSync(`${SHOES}/index.json`, 'utf8')).shoes : [];
  const entry = (gid) => ix.garments.find((g) => g.id === gid) ?? shoes.find((g) => g.id === gid);
  const missing = new Set();
  const need = (gid) => { const g = entry(gid); if (!g) missing.add(gid); return g; };
  const placed = new Map();
  const sets = [];
  for (const st of u.styles) {
    const shirt = `bespoke/${u.bands[0]}/${st.shirt}`, trousers = `bespoke/${u.bands[0]}/${st.trousers}`;
    const gS = need(shirt), gT = need(trousers), gF = need(st.shoes), gB = roles.beret ? need(roles.beret) : null;
    // (a garment worn over the shirt, the railway's hi-vis vest: in its own colours unless the colour names one)
    const outer = st.outer ? `bespoke/${u.bands[0]}/${st.outer}` : null, gO = outer ? need(outer) : null;
    // (the round neck under it, when the uniform has one: the tab's switch wears it with the set)
    const under = u.undershirt ? `bespoke/${u.bands[0]}/${u.undershirt.recipe}` : null, gU = under ? need(under) : null;
    // (the women's cut, where the uniform's garments have one: the style's own (`shirtWomen`, `trousersWomen`,
    // `outerWomen`: the railway's blouse under the vest), else each recipe's `-women`, copied onto the women's reference)
    const womens = (rid, given) => given ?? (rid && existsSync(`${RECIPES}/${rid}-women.json`) ? `${rid}-women` : null);
    const shirtW = womens(st.shirt, st.shirtWomen), trousersW = womens(st.trousers, st.trousersWomen), outerW = st.outer ? womens(st.outer, st.outerWomen) : null;
    const gSW = shirtW ? need(`bespoke/${u.bands[0]}/${shirtW}`) : null, gTW = trousersW ? need(`bespoke/${u.bands[0]}/${trousersW}`) : null;
    const gOW = outerW ? need(`bespoke/${u.bands[0]}/${outerW}`) : null;
    // (the prints, each on the shirt or, `on` 'outer', on the garment over it: the railway's lettering on the vest's back)
    for (const [rid, on] of [[st.shirt, 'shirt'], [shirtW, 'shirt'], [st.outer, 'outer'], [outerW, 'outer']]) {
      if (!rid || placed.has(rid)) continue;
      const arts = [];
      for (const [k, p] of Object.entries(u.prints ?? {})) {
        if ((p.on ?? 'shirt') !== on) continue;
        if (k === 'flag') arts.push({ image: image.flag, side: p.side, x: p.x ?? 0, y: p.y ?? 0, size: p.size, turn: 0, opacity: 1 });
        else arts.push(frontPrint(rid, p, image[k]));
      }
      placed.set(rid, arts);
    }
    for (const c of u.colours) {
      if (c.only && !c.only.includes(st.id)) continue;
      // (a fabric in its own colours drawn untinted: the camo's; else the cloth's colour on the main, or the shirt's and
      // the trousers' each their own where the colour names them: the railway's blue shirt and dark trousers)
      const cloth = (g, own) => (c.fabric ? { fabric: c.fabric } : { tint: { [g?.tintSlots?.[0]?.name ?? 'main']: own ?? c.cloth } });
      const itemsOf = (w) => {
        const sid = w && shirtW ? shirtW : st.shirt, tid = w && trousersW ? trousersW : st.trousers, oid = w && outerW ? outerW : st.outer;
        const gs = w && shirtW ? gSW : gS, gt = w && trousersW ? gTW : gT, go = w && outerW ? gOW : gO;
        return [
          { slot: gs?.layer ?? 'inner', garment: `bespoke/${u.bands[0]}/${sid}`, tucked: w ? (st.tuckedWomen ?? st.tucked) : st.tucked, ...cloth(gs, c.shirt), art: placed.get(sid) },
          { slot: gt?.layer ?? 'inner', garment: `bespoke/${u.bands[0]}/${tid}`, ...cloth(gt, c.trousers) },
          ...(oid ? [{ slot: go?.layer ?? 'outer', garment: `bespoke/${u.bands[0]}/${oid}`, ...(c.outer ? { tint: { [go?.tintSlots?.[0]?.name ?? 'main']: c.outer } } : {}), ...(placed.get(oid)?.length ? { art: placed.get(oid) } : {}) }] : []),
          { slot: gF?.layer ?? 'feet', garment: st.shoes },
          ...(gB ? [{ slot: gB.layer, garment: roles.beret, tint: { [gB.tintSlots?.[0]?.name ?? 'main']: c.beret } }] : []),
        ];
      };
      const items = itemsOf(false);
      const tintU = { [gU?.tintSlots?.[0]?.name ?? 'main']: c.under ?? c.cloth };
      const underSet = under ? { under: { slot: gU?.layer ?? 'base', garment: under, tint: tintU } } : {};
      // (a woman's: her shirt, trousers and outer in their place, the rest as the set's)
      const women = shirtW || trousersW || outerW ? { items: itemsOf(true), ...underSet } : null;
      sets.push({ style: st.id, colour: c.id, items, ...underSet, ...(women ? { women } : {}) });
    }
  }
  if (missing.size) console.log(`${u.id}: not in the library yet (pack.mjs, shoes/import.mjs): ${[...missing].join(', ')}`);
  listed.push({
    id: u.id, name: u.name, kind: u.kind, bands: u.bands,
    colours: u.colours.map((c) => ({ id: c.id, name: c.name, swatch: c.swatch ?? c.cloth })),
    styles: u.styles.map((st) => ({ id: st.id, name: st.name, hint: st.hint })),
    ...(u.undershirt ? { undershirt: u.undershirt.name } : {}),
    sets,
  });
  console.log(`${u.id}: ${sets.length} outfits (${u.styles.length} styles in ${u.colours.length} colours), prints ${Object.keys(image).join(', ')}`);
}
// (the list made again from every uniform's file: one asked for alone keeps the others as listed)
const file = `${OUT}/index.json`;
let prev = [];
try { prev = JSON.parse(readFileSync(file, 'utf8')).uniforms ?? []; } catch { /* (none yet) */ }
const all = [...prev.filter((x) => !listed.some((y) => y.id === x.id)), ...listed].sort((a, b) => (a.kind + a.name < b.kind + b.name ? -1 : 1));
writeFileSync(file, `${JSON.stringify({ version: 1, uniforms: all }, null, 1)}\n`);
console.log(`${all.length} uniform${all.length === 1 ? '' : 's'} listed in ${file}`);
