// J6: the street's dressed people, made at pack time (PROMPT §11 "The street crowd"; ADR-0026).
//   node tools/human/wardrobe/street_pack.mjs [--variant <id>] [--kind <name>]
// For each archetype variant (archetypes.json, Adam §11.2) and each of Clay's outfit kinds (clothing.ts
// OUTFIT_KINDS, read in place) the library can dress, the outfit is fitted to the variant's body at each street level
// and made into the variant's mesh there, as the people program draws a variant: one mesh a level, one draw.
//   - near: the garments' near level (HGLD) fitted on the variant (J1's fit, `measure` off), in its street rest with the
//     street rig's weights (Fitter.skinned(2): the street's 18 bones, cut to the level's 4), merged into the body's
//     level mesh (with the base layer made into it under 18, street.ts); the body's triangles the outfit covers taken
//     out (the coverage made on the variant's body at the editor level by the street's hide, Fitter.hide with
//     STREET_HIDE: a triangle goes when its three corners are covered). Over §11.1's budget, the garments are cut down
//     for the street (wardrobe_reduce without UVs, the heaviest first); one the reducer can't cut to its share is
//     painted instead (below), then a hat left off;
//   - middle and far, "paint": the body's own level mesh, each vertex the class of the outermost garment over it,
//     pushed out to that garment's surface as fitted at the near level (within 6 cm): no triangle more, the garments'
//     silhouette and the shoes' soles kept (their own middle and far levels, 40–200 triangles, are too coarse to cover
//     the body: the look, phase-j/street-*.png); a hat is left off there;
//   - each vertex has a colour class (0 skin, 1 the base layer's knit, then the tint slots' classes TOP, BOTTOM, SHOES,
//     OUTER, ACC, DARK, WHITE, SOLE, GOLD: the people program's), an optional part (1 a hat, shown per person by a bit;
//     the skin under it is kept), and where it takes the identity row from: a body vertex its own level vertex, a
//     garment vertex the three level vertices of the body triangle under it, with the point's barycentrics, so the row
//     moves the cloth with the skin under it (the garment's delta, linearised through what it is bound to); `build`
//     (Clay's bodyShape) is a function of the rest position, so the shader moves the cloth with the body by it;
//   - the shoes' stance (Fitter.stance, §7.10: each foot's pitch, the hips' lift) into the record (J5), for the clip.
// Writes public/data/v1/npc/human/dressed/index.json and one .bin a (variant, kind), and
// docs/adam/wardrobe/phase-j/street.json (the budgets per level, the shares packed and not).
import { Worker } from 'node:worker_threads';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { here } from '../../clay.mjs';
import { OUT_DOCS, PACK } from './lib.mjs';
import { fitterOf, dataOf, library, tsModule, read, C, contract, js } from './runtime_node.mjs';

const argv = process.argv.slice(2), flag = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
// (--rail: the railway's kinds alone, on RAIL_BODIES; --police: the police's kinds alone, on POLICE_BODIES; --joints: each variant's street skeleton alone, no kind packed.
// Either, or --variant / --kind, merges into the index as it is: the combos packed replace theirs, the rest are kept)
// (--wardrobe: the whole Wardrobe's kinds alone, `w.*`, every body; with --variant, that body's)
const flags = { variant: flag('variant'), kind: flag('kind'), police: argv.includes('--police'), rail: argv.includes('--rail'), joints: argv.includes('--joints'), wardrobe: argv.includes('--wardrobe') };
const PARTIAL = !!(flags.variant || flags.kind || flags.police || flags.rail || flags.joints || flags.wardrobe);
const OUT = here('public/data/v1/npc/human/dressed');
mkdirSync(OUT, { recursive: true });
mkdirSync(`${OUT_DOCS}/phase-j`, { recursive: true });
const { streetMesh, variantLayer, farLayer } = await tsModule('src/human/street.ts');
const { isMinorVariant } = await tsModule('src/human/archetypes.ts');
const { OUTFIT_KINDS } = await import('@clay/npc/clothing');
const { STREET_HIDE } = await tsModule('src/human/wardrobe/runtime/fitter.ts');

/** the people program's colour classes (W15; TintClass), after the skin and the knit (the reader's, dressed.ts) */
const { DRESSED_CLASSES: CLASSES } = await tsModule('src/human/wardrobe/runtime/dressed.ts');
/** Adam §11.1's street budgets (triangles, body and outfit, after the covered skin is out) and the levels' bones */
const BUDGET = { near: 7000, middle: 1600, far: 450 };
const LEVELS = [['near', 2, 4], ['middle', 3, 2], ['far', 4, 1]];

// ---- what each kind is made of (Bespoke P7.1): the tops, bottoms and dresses drawn from Bespoke's recipes, the rest
// (shoes, the cap, the suit's jacket: no Bespoke block makes them) the library's garments. (A child's polo was the
// library's long shirt until ADR-0040 made the unisex polo; the jeans and the polos are Bespoke's since)
// (the leather shoes the fixture's until the MH oxford fits: its forefoot and instep stand out of its upper on every
// adult, 24–31 % of it inside the foot, seen in Phase K's look-check, and the street's office and suit men wore it)
// (the grown people's trainers are the Airmax model: the MakeHuman sneakers' levels are loose panels, 945 open edges at the
// near level and 1,217 at the close, and on the street they tore open where the foot bent; the Airmax's are closed, 300
// triangles at the near level. Clay, 6 Dec 2026)
const ADULT = { jacket: 'fixture/adult/jacket', trainers: 'artist/airmax-model-0', leather: 'fixture/adult/shoes', flats: 'fixture/adult/shoes', cap: 'artist/cap-5' };
const MINOR = (b) => ({ shirt: `fixture/${b}/shirt`, jacket: `fixture/${b}/jacket`, trainers: `fixture/${b}/shoes`, leather: `fixture/${b}/shoes`, flats: `fixture/${b}/shoes`, cap: `fixture/${b}/cap` });
/** a slot: one of its recipes (made for the person's band: bespoke/<band>/<recipe>), or a library garment by its role */
const r = (...recipes) => ({ recipes }), lib = (role) => ({ role });
/** the recipes' groups: the men's and women's lines on the teen and the adult, the unisex line on the child */
const T = {
  menTee: ['men-tee-crew', 'men-tee-v'], menTop: ['men-tee-crew', 'men-tee-v', 'men-tank'], childTee: ['unisex-tee-crew', 'unisex-tee-v'],
  // (the knee and shorter lengths: the midi and the full lengths fail the game's walks, Phase 5: their hems are not round
  // both legs in a stride, and the street's rig has no correctives to hold them. The denim skirt too, a knee length:
  // 2.42 % inside the heavy woman in a fast run, against 2 %)
  skirt: ['women-skirt-aline', 'women-skirt-mini', 'women-skirt-straight', 'women-skirt-flared'],
  // (the tight dresses last, which no variant reaches: their hang strides past the strain gate in the game's walks,
  // check 5)
  dress: ['women-dress-knee', 'women-dress-sun', 'women-dress-oneshoulder', 'women-dress-bodycon', 'women-dress-sheath'],
  menShorts: ['men-shorts-chino', 'men-shorts-jersey', 'men-shorts-baggy', 'men-shorts-threequarter'],
};
/** each kind's slots by who wears it (m and f: the men's and women's lines, teen and adult; mc and fc: a child), each
 *  slot [what, tucked?, optional?] (a slot's recipes in the order the band's variants take them, the shortest shapes
 *  to the youngest adult); a kind not here has nothing of it in the library (the print and traditional kinds:
 *  never a default, D10, and no Bespoke block makes them) */
const KINDS = {
  // (the tee's jeans slim, as Phase 7 drew them: the men's and the unisex jeans are cut straight (ADR-0040), and go with
  // the polo, whose trousers may be any full length; check 7)
  tee_jeans: { m: [[r(...T.menTee)], [r('men-trousers-tight')], [lib('trainers')], [lib('cap'), false, true]],
    mc: [[r(...T.childTee)], [r('unisex-trousers-tight')], [lib('trainers')], [lib('cap'), false, true]] },
  tee_chinos: { m: [[r('men-tee-v', 'men-tee-crew')], [r('men-trousers-loose', 'unisex-trousers-loose')], [lib('trainers')]] },
  polo: { m: [[r('men-polo', 'unisex-polo', 'men-shirt-short'), false], [r('men-jeans', 'men-trousers-loose', 'unisex-trousers-loose')], [lib('trainers')]],
    mc: [[r('unisex-polo'), false], [r('unisex-jeans', 'unisex-trousers-loose')], [lib('trainers')]] },
  tee_shorts: { m: [[r(...T.menTop)], [r(...T.menShorts)], [lib('trainers')], [lib('cap'), false, true]],
    f: [[r('women-tee', 'women-tank')], [r('unisex-shorts')], [lib('trainers')], [lib('cap'), false, true]],
    mc: [[r(...T.childTee)], [r('unisex-shorts')], [lib('trainers')], [lib('cap'), false, true]],
    fc: [[r(...T.childTee, 'unisex-vest')], [r('unisex-shorts')], [lib('trainers')], [lib('cap'), false, true]] },
  office: { m: [[r('men-shirt-long'), true], [r('men-trousers-loose')], [lib('leather')]] },
  suit: { m: [[r('men-shirt-long'), true], [r('men-trousers-loose')], [lib('jacket')], [lib('leather')]] },
  // (the beach's own: its shorts the only swimwear the street wears, P7.1)
  beach_shirt: { m: [[r('men-beach-shirt'), false], [r('men-shorts-beach')], [lib('trainers')], [lib('cap'), false, true]] },
  top_jeans: { f: [[r('women-tee', 'women-polo', 'women-tank', 'women-blouse-long', 'women-blouse')], [r('women-jeans', 'women-trousers-tight')], [lib('flats')]] },
  top_trousers: { f: [[r('women-blouse-long', 'women-blouse', 'women-tee', 'women-tank')], [r('women-trousers-loose')], [lib('flats')]],
    fc: [[r(...T.childTee, 'unisex-vest')], [r('unisex-trousers-loose', 'unisex-trousers-tight')], [lib('flats')]] },
  // (a top past the waist over a skirt: the tuck-in blouse was cut to the waist, and a skirt's top 2 cm under it left a
  // band of skin between them; it is cut to the hip since, and not tried over a skirt)
  top_skirt: { f: [[r('women-blouse-long', 'women-tee', 'women-tank')], [r(...T.skirt)], [lib('flats')]] },
  dress: { f: [[r(...T.dress)], [lib('flats')]] },
};
// ---- the police (Phase 12; Kobina, 6 Dec 2026: "police should wear any police attire (police only)"): each style of
// the Ghana Police Service's uniform (public/data/v1/npc/uniforms, the Wardrobe's Uniforms tab) a kind of its own,
// `police_<style>`, packed only on POLICE_BODIES (adults: the uniform is made for the adult man and woman) and never
// one of Clay's outfit kinds, so the street's civilians cannot be dressed in one. Its colours (navy, black, camo) are
// the person's palette, as every kind's are. The shoes are the library's leather shoes (the combat and derby boots are
// placed shoes, the editor's, not the street's); the undershirt is under the shirt and left out; the beret is the
// kind's optional part (a hat: shown by the person's bit)
const UNIFORMS = JSON.parse(readFileSync(here('public/data/v1/npc/uniforms/index.json'), 'utf8')).uniforms;
const POLICE_BODIES = ['man-1', 'man-2', 'woman'];
const ids = (...x) => ({ ids: x });
const POLICE_KINDS = {};
for (const u of UNIFORMS.filter((x) => x.kind === 'Police')) {
  for (const st of u.styles) {
    const set = u.sets.find((s) => s.style === st.id);
    if (!set) continue;
    const slots = (items) => items.flatMap((it) => it.slot === 'feet' ? [[lib('leather')]]
      : it.slot === 'head' ? [[ids(it.garment), false, true]]
        : [[ids(it.garment), it.tucked ?? false]]);
    POLICE_KINDS[`police_${st.id.replace(/-/g, '_')}`] = { label: `${u.name}: ${st.name}`, m: slots(set.items), f: slots(set.women?.items ?? set.items) };
  }
}
// ---- the railway's staff (Kobina, 11 Dec 2026: "start the flagman in Adam"; the railways research D5: a person in a
// reflective vest with a red flag at each open level crossing): each style of the Ghana Railway uniform (the Uniforms
// tab's, uniforms/ghana-railway.json) a kind of its own, `rail_<style>`, packed only on RAIL_BODIES (the adults, as the
// police's) and never one of the street's civilian kinds. Its garments in the set's own colours (each item's tint, in
// the combo's `tints`: the shirt's blue is the set's, not the shirt's default), the vest's tape and bindings in their own
// street classes (ACC, DARK: the vest's recipe). Its shoes the library's leather shoes, as the police's
const RAIL_BODIES = POLICE_BODIES;
const RAIL_KINDS = {};
/** each uniform kind's garments' colours as its set has them (garment id -> its tint slots' colours) */
const UNIFORM_TINTS = {};
for (const u of UNIFORMS.filter((x) => x.kind === 'Railway')) {
  for (const st of u.styles) {
    const set = u.sets.find((s) => s.style === st.id);
    if (!set) continue;
    const slots = (items) => items.flatMap((it) => it.slot === 'feet' ? [[lib('leather')]] : it.slot === 'head' ? [[ids(it.garment), false, true]] : [[ids(it.garment), it.tucked ?? false]]);
    const kind = `rail_${st.id.replace(/-/g, '_')}`;
    RAIL_KINDS[kind] = { label: `${u.name}: ${st.name}`, m: slots(set.items), f: slots(set.women?.items ?? set.items) };
    UNIFORM_TINTS[kind] = Object.fromEntries([...set.items, ...(set.women?.items ?? [])].filter((it) => it.tint).map((it) => [it.garment, it.tint]));
  }
}

/** a minor's kinds: Clay dresses children as the grown people; a teen in the lines' teen garments, a child in the
 *  unisex line's */
const MINOR_KINDS = { teen: { m: ['tee_jeans', 'tee_shorts', 'polo', 'beach_shirt'], f: ['top_trousers', 'tee_shorts', 'top_skirt', 'dress'] },
  child: { m: ['tee_jeans', 'tee_shorts', 'polo'], f: ['top_trousers', 'tee_shorts'] } };
/** what the street never wears: swimwear outside the beach's outfit, underwear as clothes (P7.1) */
const SWIM = ['women-bikini-top', 'women-bikini-bottom', 'men-shorts-beach'], UNDER = ['women-bra', 'women-brief'];

// ---- the whole Wardrobe on the street (Phase 12; Kobina, 6 Dec 2026: "clothing MUST be [Adam] clothing ... We're
// making a AAA game"): every Bespoke garment the street can wear, each in at least one outfit on every body it is made
// for (its band's folder, its line: the men's and unisex on a man, the women's and unisex on a woman, the unisex on a
// child), a kind of its own, `w.<garments>`. The game streams them (Clay's src/npc/outfits.ts: a window of them in
// memory at a time), so their number costs no draw and no memory a frame. Paired by style: a top with a bottom of its
// own group (the shirts and blouses with the plain trousers and the knee skirts, the rest with the jeans, the cargo,
// the cord, the joggers, the shorts and the short skirts), the pairs turned by the body's place in its band and the
// top's in its list, so the bodies of a band wear different pairs; every bottom not reached that way with a top of its
// group; every dress alone; every jacket over a tee. Left out, by name:
//   - underwear, undershirts and swimwear (P7.1; the beach's shorts only in the beach's own outfit);
//   - the hangs the game's walks pull through: the full and three-quarter lengths and the tight knee dresses (their
//     hems strain past the gate in a stride, check 5; the street's rig has no correctives), the denim skirt (2.42 %
//     inside the heavy woman in a fast run);
//   - the police's garments (POLICE_KINDS: on the police alone).
const W_NEVER = new Set(['unisex-undershirt-crew', 'unisex-undershirt-v', 'women-bikini-top', 'women-bikini-bottom', 'women-bra', 'women-brief']);
const W_WALK = new Set(['women-skirt-maxi', 'women-skirt-maxi-slit', 'women-skirt-midi', 'women-skirt-corduroy', 'women-skirt-velvet', 'women-skirt-denim',
  'women-dress-maxi', 'women-dress-midi', 'women-dress-bodycon', 'women-dress-bodycon-full', 'women-dress-bodycon-knee', 'women-dress-sheath']);
/** the dressy tops and the bottoms they go with (the rest are the casual group) */
const W_DRESSY_TOP = new Set(['men-shirt-long', 'men-shirt-short', 'men-shirt-linen', 'men-polo-long', 'women-blouse', 'women-blouse-long', 'women-blouse-satin']);
const W_DRESSY_BOTTOM = new Set(['men-trousers-loose', 'unisex-trousers-loose', 'women-trousers-loose', 'women-skirt-straight', 'women-skirt-aline', 'women-skirt-highwaist']);
/** the sports' tops and bottoms: trainers on a woman too */
const W_SPORT = new Set(['men-tank-sporty', 'women-tank-sporty-aqua', 'women-tank-sporty-pink', 'women-tank-yoga', 'women-sweatshirt-crop', 'unisex-joggers', 'men-shorts-jersey']);
/** what an older body does not wear (the street's people of 60 and over): the shortest hems, the crop tops, the gym's */
const W_YOUNG = new Set(['women-shorts-booty', 'women-skirt-mini', 'women-skirt-bodycon-leather', 'women-skirt-bodycon-white', 'women-skirt-polka', 'women-dress-bodycon-hip',
  'women-dress-mini', 'women-blouse-crop', 'women-sweatshirt-crop', 'women-tank-thin', 'women-blouse-oneshoulder', 'women-tank-yoga', 'women-tank-sporty-aqua',
  'women-tank-sporty-pink', 'men-tank-sporty']);
/** a garment's style: dressy, sport or casual (a top goes with the bottoms of its style; a sport top with the casual
 *  shorts too, a casual top with the sport bottoms too) */
const styleOf = (rid) => W_DRESSY_TOP.has(rid) || W_DRESSY_BOTTOM.has(rid) ? 'dressy' : W_SPORT.has(rid) ? 'sport' : 'casual';
const goesWith = (t, b) => { const st = styleOf(t), sb = styleOf(b); return st === sb || (st === 'casual' && sb === 'sport') || (st === 'sport' && sb === 'casual' && /shorts/.test(b)); };
/** how common each group is on Accra's street, against the tee's 10 (hot all year: the jackets and the knits rare) */
const W_WEIGHT = { tee: 10, polo: 6, shirt: 5, blouse: 6, tank: 4, sport: 3, knit: 1.5, jacket: 0.8, dress: 6, beach: 4 };
const recipeOf = (id) => id.split('/').pop();
const groupOf = (rid, cat) => /dress/.test(cat) ? 'dress' : /jacket/.test(rid) ? 'jacket' : /hoodie|sweatshirt/.test(rid) ? 'knit' : W_SPORT.has(rid) ? 'sport'
  : /beach-shirt/.test(rid) ? 'beach' : /polo/.test(rid) ? 'polo' : /shirt/.test(rid) ? 'shirt' : /blouse/.test(rid) ? 'blouse' : /tank|vest/.test(rid) ? 'tank' : 'tee';
/** the Clay palettes a kind's classes take (src/human/wardrobe/runtime/streetPalette.ts KIND_PALETTES' keys) */
function wardrobeLook(top, bottom, outer, shoes, dressy) {
  const t = top && recipeOf(top), b = bottom && recipeOf(bottom);
  const look = { SHOES: shoes === 'leather' ? 'leather' : shoes === 'trainers' ? 'trainers' : 'flats', ACC: 'tops' };
  if (t) look.TOP = /dress/.test(t) ? 'dresses' : /shirt-(long|short|linen)|blouse/.test(t) ? 'shirts' : 'tops';
  if (b) look.BOTTOM = /jeans|denim|trousers-tight/.test(b) ? 'jeans' : /skirt|shorts-booty/.test(b) ? 'dresses' : dressy ? 'suits' : /cargo|cord|joggers|shorts/.test(b) ? 'bottoms' : 'chinos';
  // (a knit or a jacket: its own class is OUTER, the top's palette for a knit worn alone, the suits' for a jacket)
  look.OUTER = outer && /jacket/.test(recipeOf(outer)) ? 'suits' : 'tops';
  return look;
}
/** a body's Wardrobe kinds: name → { outfit (outfitOf's), look, weight, beach } */
function wardrobeOf(v) {
  const band = bandOf(v), child = band === 'child', pick = band === 'adult' ? ADULT : MINOR(band), n = ordinalOf(v);
  const lines = child ? ['unisex-'] : v.sex === 'f' ? ['women-', 'unisex-'] : ['men-', 'unisex-'];
  const ok = (g) => {
    const p = g.id.split('/'), rid = p[2];
    return p[0] === 'bespoke' && p[1] === band && p.length === 3 && lines.some((l) => rid.startsWith(l)) && !rid.startsWith('police')
      && !W_NEVER.has(rid) && !W_WALK.has(rid) && !(v.band === 'older' && W_YOUNG.has(rid)) && !refusedBy(v, dataOf(g.id).manifest);
  };
  const mine = library.filter(ok).map((g) => ({ id: g.id, rid: recipeOf(g.id), m: dataOf(g.id).manifest }));
  const tops = mine.filter((g) => g.m.category.startsWith('top') && g.m.layer !== 'outer' && !/beach-shirt/.test(g.rid));
  const beachTops = mine.filter((g) => /beach-shirt/.test(g.rid));
  const outers = mine.filter((g) => g.m.layer === 'outer');
  const bottoms = mine.filter((g) => g.m.category.startsWith('bottom') && g.rid !== 'men-shorts-beach');
  const beachShorts = mine.find((g) => g.rid === 'men-shorts-beach');
  const dresses = mine.filter((g) => g.m.category === 'dress');
  const casualB = bottoms.filter((g) => styleOf(g.rid) !== 'dressy');
  const plainTee = tops.find((g) => /^(men-tee-crew|women-tee|unisex-tee-crew)$/.test(g.rid)) ?? tops[0];
  const out = new Map();
  const add = (parts, { tucked = false, dressy = false, beach = false, group } = {}) => {
    const [top, bottom, outer] = parts;
    const sport = parts.some((g) => g && W_SPORT.has(g.rid));
    const shoes = dressy && v.sex === 'm' ? 'leather' : v.sex === 'm' || sport || /shorts/.test(bottom?.rid ?? '') ? 'trainers' : 'flats';
    const casualTee = !dressy && !outer && /tee|tank|vest|beach/.test(top?.rid ?? '') && v.sex === 'm';
    const items = [...parts.filter(Boolean).map((g) => ({ id: g.id, tucked: g === top && (tucked || g.m.recipe?.params?.worn === 'in') ? true : undefined, optional: false })),
      { id: pick[shoes], tucked: undefined, optional: false }, ...(casualTee ? [{ id: pick.cap, tucked: undefined, optional: true }] : [])];
    const name = `w.${parts.filter(Boolean).map((g) => g.rid).join('.')}`;
    if (out.has(name) || items.some((o) => !byId.has(o.id))) return;
    const g = group ?? groupOf(top.rid, top.m.category);
    out.set(name, { outfit: items, look: wardrobeLook(top?.id, bottom?.id, outer?.id ?? (g === 'knit' ? top.id : null), shoes, dressy), weight: W_WEIGHT[g] ?? 5, beach });
  };
  const used = new Set();
  // every top with a bottom of its group (the pair turned by the body's place and the top's)
  tops.forEach((t, i) => {
    const from = bottoms.filter((b) => goesWith(t.rid, b.rid));
    if (!from.length) return;
    const b = from[(n + i) % from.length], dressy = styleOf(t.rid) === 'dressy';
    used.add(b.id);
    add([t, b], { dressy, tucked: dressy && /shirt-long/.test(t.rid) });
  });
  // every bottom not reached, with a top of its style
  bottoms.filter((b) => !used.has(b.id)).forEach((b, i) => {
    const from = tops.filter((t) => goesWith(t.rid, b.rid));
    const t = from[(n + i) % Math.max(1, from.length)];
    if (t) add([t, b], { dressy: styleOf(b.rid) === 'dressy' });
  });
  // every dress; every jacket over the plain tee and a casual bottom; the beach shirts with the beach's shorts and the street's
  for (const d of dresses) add([d], { group: 'dress' });
  outers.forEach((o, i) => { const b = casualB[(n + i) % Math.max(1, casualB.length)]; if (plainTee && b) add([plainTee, b, o], { group: 'jacket' }); });
  beachTops.forEach((t, i) => {
    if (beachShorts) add([t, beachShorts], { beach: true, group: 'beach' });
    const b = casualB.filter((x) => /shorts/.test(x.rid))[(n + i) % Math.max(1, casualB.filter((x) => /shorts/.test(x.rid)).length)];
    if (b) add([t, b], { group: 'beach' });
  });
  return out;
}
const WARDROBE = new Map();
const wardrobeFor = (v) => { if (!WARDROBE.has(v.id)) WARDROBE.set(v.id, wardrobeOf(v)); return WARDROBE.get(v.id); };

const byId = new Map(library.map((g) => [g.id, g]));
const bandOf = (v) => (v.band === 'older' ? 'adult' : v.band);
const { unwearable, adultShape } = await tsModule('src/human/wardrobe/format/registry.ts');
/** wearable() for a variant's people: on the body the outfit is fitted to and drawn as (the variant's own age and sex:
 *  W11's band, D3's line), and no adult-only shape when any of its ages is under 18 (D4). (The street's child
 *  variants run to 12 and the wardrobe's child band to 10: a person of 10 to 12 is drawn as the child's body, in its
 *  clothes) */
const refusedBy = (v, m) => unwearable(m, { age: v.dna.body.age, sex: v.dna.body.sex }) ?? (v.ages[0] < 18 && adultShape(m) ? `${adultShape(m)} is adult-only, and ${v.id} is from ${v.ages[0]} (D4)` : null);
/** a variant's place among the variants of its band and sex (archetypes.json's order): a slot's recipe is taken by
 *  it, so the band's people differ in shape kind by kind */
const ordinalOf = (v) => { const vs = archetypes.variants, k = (u) => `${bandOf(u)}.${u.sex}`; return vs.slice(0, vs.indexOf(v)).filter((u) => k(u) === k(v)).length; };
function outfitOf(v, kind) {
  if (kind.startsWith('w.')) return wardrobeFor(v).get(kind)?.outfit ?? [];
  const band = bandOf(v), child = band === 'child', who = `${v.sex}${child ? 'c' : ''}`, slots = (KINDS[kind] ?? POLICE_KINDS[kind] ?? RAIL_KINDS[kind])?.[who];
  if (!slots) return [];
  const pick = band === 'adult' ? ADULT : MINOR(band), n = ordinalOf(v);
  const out = [];
  slots.forEach(([slot, tucked, optional], si) => {
    const ids = slot.role ? [pick[slot.role]] : slot.ids ? slot.ids : slot.recipes.map((x) => `bespoke/${band}/${x}`);
    // (the slot's recipes this person can wear: made for the band, on its line's sex, no adult-only shape under 18)
    const can = ids.filter((id) => byId.has(id) && !refusedBy(v, dataOf(id).manifest));
    if (!can.length) { if (!optional) throw new Error(`${v.id}/${kind}: nothing in its slot ${si} is wearable (${ids.join(', ')})`); return; }
    const id = can[(n + si) % can.length];
    // (a blouse made to be worn in is tucked, P4.3)
    out.push({ id, tucked: tucked ?? (dataOf(id).manifest.recipe?.params?.worn === 'in' ? true : undefined), optional: !!optional });
  });
  for (const o of out) {
    const rid = o.id.split('/').pop();
    if (UNDER.includes(rid) || (SWIM.includes(rid) && kind !== 'beach_shirt')) throw new Error(`${v.id}/${kind}: ${o.id} is swimwear or underwear outside the beach's outfit`);
  }
  return out;
}

// ---- the human worker, as the crowd bench runs it (its topology, the variants' street bakes with their levels)
const worker = new Worker(here('tools/human/node_worker.mjs'));
let nextId = 1;
const wait = new Map();
worker.on('message', (m) => { wait.get(m.id)?.(m); wait.delete(m.id); });
const ask = (req) => new Promise((ok) => { const id = nextId++; wait.set(id, ok); worker.postMessage({ ...req, id }); });
const load = await ask({ type: 'load', url: pathToFileURL(here('public/data/v1/npc/human/')).href });
if (load.type !== 'load') throw new Error(`load: ${JSON.stringify(load).slice(0, 200)}`);
const topo = load.topology, levels = topo.levels;
const archetypes = JSON.parse(readFileSync(`${PACK}/archetypes.json`, 'utf8'));
const baseBuf = read('base.bin');
const cbin = read('contract.bin');
const baseData = { contract: C.readContractBin(cbin.buffer.slice(cbin.byteOffset, cbin.byteOffset + cbin.byteLength), contract), src: C.renderTopology(baseBuf.buffer.slice(baseBuf.byteOffset, baseBuf.byteOffset + baseBuf.byteLength)).src };
const lashes = topo.parts.findIndex((p) => p.id === 'lashes-01');
function drawnIndex(l) {
  const keep = [];
  for (const g of l.groups) {
    const p = g.part < 0 ? null : topo.parts[g.part];
    if (p && (p.kind === 'teeth' || p.kind === 'tongue' || (p.kind === 'lashes' && g.part !== lashes))) continue;
    keep.push(l.index.subarray(g.first, g.first + g.count));
  }
  const out = new Uint32Array(keep.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of keep) { out.set(a, o); o += a.length; }
  return out;
}

const { f } = fitterOf();
const REGISTRY = JSON.parse(readFileSync(here('src/human/wardrobe/format/registry.json'), 'utf8'));
const { labels: LABELS } = baseData.contract, REGIONS = contract.regions;
/** a garment's hidden regions as a set of region indices (registry categories' hide.regions) */
const hidesOf = (id) => new Set((REGISTRY.categories[dataOf(id).manifest.category]?.hide?.regions ?? []).map((r) => REGIONS.indexOf(r)));

/** the painted levels' "what is over the skin": for each point (with its normal) and each garment, whether a ray out
 *  along the normal meets the garment, facing the same way, within `reach` (Möller–Trumbore over its triangles) */
function rayOver(P, N, ks, g, reach) {
  const T = g.index, G = g.position, nt = T.length / 3;
  // (the triangles' normals and bounding spheres, once)
  const tn = new Float32Array(3 * nt), ctr = new Float32Array(3 * nt), rad = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
    const e1 = [G[b] - G[a], G[b + 1] - G[a + 1], G[b + 2] - G[a + 2]], e2 = [G[c] - G[a], G[c + 1] - G[a + 1], G[c + 2] - G[a + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1;
    for (let q = 0; q < 3; q++) { tn[3 * t + q] = n[q] / l; ctr[3 * t + q] = (G[a + q] + G[b + q] + G[c + q]) / 3; }
    rad[t] = Math.sqrt(Math.max(...[a, b, c].map((v) => (G[v] - ctr[3 * t]) ** 2 + (G[v + 1] - ctr[3 * t + 1]) ** 2 + (G[v + 2] - ctr[3 * t + 2]) ** 2)));
  }
  return ks.map((k) => {
    const o = [P[3 * k], P[3 * k + 1], P[3 * k + 2]], d = [N[3 * k], N[3 * k + 1], N[3 * k + 2]], dl = Math.hypot(...d) || 1;
    for (let q = 0; q < 3; q++) d[q] /= dl;
    for (let t = 0; t < nt; t++) {
      const cx = ctr[3 * t] - o[0], cy = ctr[3 * t + 1] - o[1], cz = ctr[3 * t + 2] - o[2];
      if (cx * cx + cy * cy + cz * cz > (reach + rad[t]) ** 2) continue;
      if (tn[3 * t] * d[0] + tn[3 * t + 1] * d[1] + tn[3 * t + 2] * d[2] < 0.2) continue;
      const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2];
      const e1 = [G[b] - G[a], G[b + 1] - G[a + 1], G[b + 2] - G[a + 2]], e2 = [G[c] - G[a], G[c + 1] - G[a + 1], G[c + 2] - G[a + 2]];
      const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - G[a], o[1] - G[a + 1], o[2] - G[a + 2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
      if (u < 0 || u > 1) continue;
      const qv = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const tt = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
      if (tt > -0.005 && tt < reach) return true;
    }
    return false;
  });
}
/** a shoe's near level for the street: its close level cut to SHOE_NEAR triangles a pair when the importer's near is
 *  coarser than that (the children's fixtures' are 88: the soles' boxes and a few shards of the upper) */
const SHOE_NEAR = 400;
function levelOf(id, gl) {
  const m = dataOf(id).manifest;
  if (gl !== 2 || m.category !== 'footwear') return gl;
  const near = m.lods.find((l) => l.level === 'near');
  return near && near.triangleCount < SHOE_NEAR / 2 ? 1 : gl;
}
const SLOT_RANK = { base: 0, inner: 1, mid: 2, outer: 3, feet: 4, head: 5, face: 6 };
/** Bespoke P7: the hangs' categories, the leg regions under them, and how far over its hem a leg takes its class when
 *  painted (m) */
const HANG = new Set(['dress', 'bottom.skirt']), LEG = new Set(['thigh.L', 'thigh.R', 'shin.L', 'shin.R'].map((r) => REGIONS.indexOf(r))), HANG_HEM = 0.01;
/** a hang's seat: the torso within this of its lowest point (the crotch), inside the hang however long */
const TORSO = REGIONS.indexOf('torso'), HANG_SEAT = 0.1;
const bit = (m, v) => (m[v >> 5] >>> (v & 31)) & 1;

/** a garment level's colour class a render vertex (by its triangles' materials and the tint slots) */
function classesOf(id, gl, nr) {
  const d = dataOf(id, gl), m = d.manifest, groups = m.lods.find((x) => x.level === ['editor', 'close', 'near', 'middle', 'far'][gl]).groups ?? [{ material: 0, first: 0, count: d.lod.indices.length / 3 }];
  const slotClass = (mat) => {
    const t = m.materials[mat]?.tint, s = m.tintSlots.find((x) => x.name === t) ?? m.tintSlots.find((x) => x.materialIndex === mat) ?? m.tintSlots[0];
    return Math.max(2, CLASSES.indexOf(s?.class ?? 'TOP'));
  };
  const cls = new Uint8Array(nr);
  for (const g of groups) { const c = slotClass(g.material); for (let t = g.first; t < g.first + g.count; t++) for (let k = 0; k < 3; k++) { const r = d.lod.indices[3 * t + k]; if (!cls[r]) cls[r] = c; } }
  for (let r = 0; r < nr; r++) if (!cls[r]) cls[r] = slotClass(0);
  return cls;
}
const mainClass = (id) => Math.max(2, CLASSES.indexOf(dataOf(id).manifest.tintSlots[0]?.class ?? 'TOP'));

/** the closest point on a mesh's triangles to each of `pts`: the triangle's corners and the point's barycentrics */
function closestOn(P, index, pts) {
  const cell = 0.04, grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (let t = 0; t < index.length / 3; t++) {
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { const x = P[3 * index[3 * t + k] + a]; lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); }
    lo = lo.map((x) => Math.floor(x / cell)); hi = hi.map((x) => Math.floor(x / cell));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(t); }
  }
  const n = pts.length / 3, tri = new Uint32Array(3 * n), bary = new Float32Array(2 * n);
  const get = (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  for (let i = 0; i < n; i++) {
    const p = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]], c = p.map((x) => Math.floor(x / cell));
    let best = Infinity, bt = -1, bu = 0, bv = 0;
    for (let ring = 0; ring < 12 && (bt < 0 || Math.sqrt(best) > (ring - 1) * cell); ring++) {
      const seen = new Set();
      for (let x = c[0] - ring; x <= c[0] + ring; x++) for (let y = c[1] - ring; y <= c[1] + ring; y++) for (let z = c[2] - ring; z <= c[2] + ring; z++) {
        if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== ring) continue;
        for (const t of grid.get(key(x, y, z)) ?? []) {
          if (seen.has(t)) continue;
          seen.add(t);
          const [d2, u, v] = pointTri(p, get(index[3 * t]), get(index[3 * t + 1]), get(index[3 * t + 2]));
          if (d2 < best) { best = d2; bt = t; bu = u; bv = v; }
        }
      }
    }
    tri.set([index[3 * bt], index[3 * bt + 1], index[3 * bt + 2]], 3 * i);
    bary[2 * i] = bu; bary[2 * i + 1] = bv;
  }
  return { tri, bary };
}
/** squared distance from p to triangle abc, and the closest point's barycentrics on b and c (Ericson 5.1.5) */
function pointTri(p, a, b, c) {
  const sub = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  let v, w;
  if (d1 <= 0 && d2 <= 0) { v = 0; w = 0; }
  else {
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { v = 1; w = 0; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); w = 0; }
    else if (d6 >= 0 && d5 <= d6) { v = 0; w = 1; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { v = 0; w = d2 / (d2 - d6); }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + (d5 - d6)); v = 1 - w; }
    else { const den = 1 / (va + vb + vc); v = vb * den; w = vc * den; }
  }
  const q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w], d = sub(p, q);
  return [dot(d, d), v, w];
}

/** a street skin cut to `k` bones (the heaviest kept, the weights summed to 1) */
function cutSkin(idx, w, from, k, n) {
  const I = new Uint8Array(4 * n), Wt = new Float32Array(4 * n);
  for (let v = 0; v < n; v++) {
    const ord = Array.from({ length: from }, (_, j) => j).sort((a, b) => w[v * from + b] - w[v * from + a]).slice(0, k);
    let s = 0;
    for (const j of ord) s += w[v * from + j];
    ord.forEach((j, q) => { I[4 * v + q] = idx[v * from + j]; Wt[4 * v + q] = s > 0 ? w[v * from + j] / s : q === 0 ? 1 : 0; });
  }
  return { I, Wt };
}

/** for the points `ks` of P, whether a garment's surface is within `dmax` of them away from its edges (its openings and
 *  hems: the closest triangle has no corner on an open edge of the cloth welded by position), so what lies just under a
 *  garment, or pokes just through it, counts as under it, and what hangs beyond its hem doesn't */
function nearInterior(P, ks, g, dmax, above = 0) {
  if (!g.edge) {
    const at = new Map(), wid = new Uint32Array(g.position.length / 3), count = new Map();
    for (let v = 0; v < wid.length; v++) {
      const k = `${Math.round(g.position[3 * v] * 1e4)},${Math.round(g.position[3 * v + 1] * 1e4)},${Math.round(g.position[3 * v + 2] * 1e4)}`;
      if (!at.has(k)) at.set(k, at.size);
      wid[v] = at.get(k);
    }
    for (let t = 0; t < g.index.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = wid[g.index[t + e]], b = wid[g.index[t + (e + 1) % 3]], key = a < b ? `${a},${b}` : `${b},${a}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    const open = new Set();
    for (const [key, c] of count) if (c === 1) for (const x of key.split(',')) open.add(+x);
    g.edge = Uint8Array.from(wid, (w) => (open.has(w) ? 1 : 0));
  }
  const pts = Float32Array.from(ks.flatMap((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]));
  const { tri, bary } = closestOn(g.position, g.index, pts), G = g.position;
  return ks.map((k, j) => {
    const a = tri[3 * j], b = tri[3 * j + 1], c = tri[3 * j + 2];
    if (g.edge[a] || g.edge[b] || g.edge[c]) return false;
    const v = bary[2 * j], w = bary[2 * j + 1], u = 1 - v - w;
    const d = Math.hypot(...[0, 1, 2].map((q) => u * G[3 * a + q] + v * G[3 * b + q] + w * G[3 * c + q] - P[3 * k + q]));
    // (with `above`, only a point that far over its closest cloth: a corner stood up through a shoulder)
    return d < dmax && (!above || P[3 * k + 1] - (u * G[3 * a + 1] + v * G[3 * b + 1] + w * G[3 * c + 1]) > above);
  });
}

/** a garment's triangles cut to `target` for the street (wardrobe_reduce, H5's half-edge collapses, ADR-0024): on the
 *  cloth welded by position, without UVs (the street draws classes, not textures), the colour classes' borders held
 *  as the materials' are; each kept corner its own render vertex */
function reduceTo(P, index, cls, target) {
  const at = new Map(), wid = new Uint32Array(P.length / 3), wpos = [];
  for (let v = 0; v < wid.length; v++) {
    const k = `${Math.round(P[3 * v] * 1e5)},${Math.round(P[3 * v + 1] * 1e5)},${Math.round(P[3 * v + 2] * 1e5)}`;
    let w = at.get(k);
    if (w === undefined) { w = wpos.length / 3; at.set(k, w); wpos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); }
    wid[v] = w;
  }
  const tris = [], src = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = wid[index[t]], b = wid[index[t + 1]], c = wid[index[t + 2]];
    if (a === b || b === c || a === c) continue;
    tris.push(a, b, c); src.push(t);
  }
  const key = Uint32Array.from(src, (t) => cls[index[t]]);
  const out = js.wardrobe_reduce(Float32Array.from(wpos), Uint32Array.from(tris), new Float32Array(0), key, target);
  const T = (out.length - 3) / 6, idx = new Uint32Array(3 * T);
  // (a kept triangle's source corners, 3 × its welded triangle + corner: each the render vertex there)
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const c = out[6 * t + 3 + k], st = src[Math.floor(c / 3)]; idx[3 * t + k] = index[st + (c % 3)]; }
  return idx;
}

/** a part with only the vertices its triangles use (the body's covered skin gone, a garment cut down) */
/** the top of a shoe as fitted (m) */
function shoeTop(g) { let hi = -Infinity; for (let v = 1; v < g.position.length; v += 3) hi = Math.max(hi, g.position[v]); return hi; }

/** a painted level's triangles that read as a shoe (two corners of three, as the sheet and the people program take a
 *  triangle's class) and whose middle is over the shoe's top: on the far level the shin is one triangle from the
 *  ankle to the knee, and with two corners at the ankle, the shoe's, it was a white sliver up the leg (Phase J's).
 *  Each takes the class of its corner that is not the shoe's (the trousers', or skin), on corners of its own: the
 *  shoe's triangles keep theirs, and the vertices stay where they are */
function overShoe(p, over, tops, cls, mainClass, outfit, P) {
  const extra = [], index = Uint32Array.from(p.index);
  for (let t = 0; t < index.length; t += 3) {
    const c = [index[t], index[t + 1], index[t + 2]], cs = c.map((k) => cls[k]);
    const cl = cs[0] === cs[1] || cs[0] === cs[2] ? cs[0] : cs[1];
    const shoe = c.map((k) => over[k]).find((i) => i >= 0 && tops[i] !== null && mainClass(outfit[i].id) === cl);
    if (shoe === undefined) continue;
    const y = (P[3 * c[0] + 1] + P[3 * c[1] + 1] + P[3 * c[2] + 1]) / 3;
    if (y <= tops[shoe]) continue;
    const other = c.find((k) => cls[k] !== cl);
    if (other === undefined) continue;
    for (let j = 0; j < 3; j++) if (cls[c[j]] === cl) { extra.push([c[j], cls[other]]); index[t + j] = p.n + extra.length - 1; }
  }
  if (!extra.length) return p;
  const n = p.n + extra.length, grow = (a, k) => { const o = new a.constructor(k * n); o.set(a); extra.forEach(([v], e) => { for (let j = 0; j < k; j++) o[k * (p.n + e) + j] = a[k * v + j]; }); return o; };
  const out = { n, position: grow(p.position, 3), normal: grow(p.normal, 3), I: grow(p.I, 4), Wt: grow(p.Wt, 4), cls: grow(p.cls, 1), opt: grow(p.opt, 1), rowTri: grow(p.rowTri, 3), rowBary: grow(p.rowBary, 2), index };
  extra.forEach(([, c], e) => { out.cls[p.n + e] = c; });
  return out;
}

function compact(p) {
  const map = new Int32Array(p.n).fill(-1), used = [];
  for (const v of p.index) if (map[v] < 0) { map[v] = used.length; used.push(v); }
  const take = (a, k) => { const o = new a.constructor(k * used.length); used.forEach((v, i) => { for (let j = 0; j < k; j++) o[k * i + j] = a[k * v + j]; }); return o; };
  return { n: used.length, position: take(p.position, 3), normal: take(p.normal, 3), I: take(p.I, 4), Wt: take(p.Wt, 4), cls: take(p.cls, 1), opt: take(p.opt, 1),
    rowTri: take(p.rowTri, 3), rowBary: take(p.rowBary, 2), index: Uint32Array.from(p.index, (v) => map[v]) };
}

/** the mesh a level writes: interleaved into the .bin as typed arrays */
function levelMesh(parts) {
  const nv = parts.reduce((s, p) => s + p.n, 0), ni = parts.reduce((s, p) => s + p.index.length, 0);
  const o = { position: new Float32Array(3 * nv), normal: new Int8Array(4 * nv), skinIndex: new Uint8Array(4 * nv), skinWeight: new Uint8Array(4 * nv), cls: new Uint8Array(nv), opt: new Uint8Array(nv),
    rowTri: new Uint16Array(3 * nv), rowBary: new Uint16Array(2 * nv), index: new Uint32Array(ni) };
  let v0 = 0, i0 = 0;
  for (const p of parts) {
    o.position.set(p.position, 3 * v0);
    for (let v = 0; v < p.n; v++) {
      for (let a = 0; a < 3; a++) o.normal[4 * (v0 + v) + a] = Math.round(Math.max(-1, Math.min(1, p.normal[3 * v + a])) * 127);
      for (let q = 0; q < 4; q++) { o.skinIndex[4 * (v0 + v) + q] = p.I[4 * v + q]; o.skinWeight[4 * (v0 + v) + q] = Math.round(p.Wt[4 * v + q] * 255); }
      // (the weights' rounding put back on the heaviest, so they sum to 255)
      let s = 0; for (let q = 0; q < 4; q++) s += o.skinWeight[4 * (v0 + v) + q];
      o.skinWeight[4 * (v0 + v)] += 255 - s;
    }
    o.cls.set(p.cls, v0); o.opt.set(p.opt, v0); o.rowTri.set(p.rowTri, 3 * v0);
    for (let k = 0; k < 2 * p.n; k++) o.rowBary[2 * v0 + k] = Math.round(Math.max(0, Math.min(1, p.rowBary[k])) * 65535);
    for (let k = 0; k < p.index.length; k++) o.index[i0 + k] = p.index[k] + v0;
    v0 += p.n; i0 += p.index.length;
  }
  return { nv, ni, ...cacheOrder(o, nv) };
}

/** the level's triangles ordered for the GPU's post-transform vertex cache (Forsyth's linear-speed order, a 32-entry
 *  cache), then its vertices in the order they are first used: the people program's vertex stage, the identity row and
 *  the skin from textures, runs once a cache miss (the parts as written were ~1.3 misses a triangle, ~0.7 after) */
function cacheOrder(o, nv, size = 32) {
  const I = o.index, nt = I.length / 3;
  const live = new Uint32Array(nv);
  for (const v of I) live[v]++;
  const off = new Uint32Array(nv + 1);
  for (let v = 0; v < nv; v++) off[v + 1] = off[v] + live[v];
  const tris = new Uint32Array(I.length), fill = off.slice(0, nv);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) tris[fill[I[3 * t + k]]++] = t;
  const at = new Int32Array(nv).fill(-1), vs = new Float32Array(nv), ts = new Float32Array(nt), done = new Uint8Array(nt);
  const vScore = (v) => {
    if (!live[v]) return -1;
    const p = at[v];
    return (p < 0 ? 0 : p < 3 ? 0.75 : (1 - (p - 3) / (size - 3)) ** 1.5) + 2 / Math.sqrt(live[v]);
  };
  for (let v = 0; v < nv; v++) vs[v] = vScore(v);
  for (let t = 0; t < nt; t++) ts[t] = vs[I[3 * t]] + vs[I[3 * t + 1]] + vs[I[3 * t + 2]];
  let cache = [], best = -1, scan = 0;
  const out = new Uint32Array(I.length);
  for (let i = 0; i < nt; i++) {
    if (best < 0) {
      // (nothing in the cache has a triangle left: the best of the rest)
      let bs = -Infinity;
      for (let t = scan; t < nt; t++) if (!done[t] && ts[t] > bs) { bs = ts[t]; best = t; }
      while (scan < nt && done[scan]) scan++;
    }
    const t = best;
    done[t] = 1;
    out[3 * i] = I[3 * t]; out[3 * i + 1] = I[3 * t + 1]; out[3 * i + 2] = I[3 * t + 2];
    for (let k = 0; k < 3; k++) {
      const v = I[3 * t + k];
      for (let j = off[v]; j < off[v] + live[v]; j++) if (tris[j] === t) { tris[j] = tris[off[v] + live[v] - 1]; break; }
      live[v]--;
    }
    const tv = [I[3 * t], I[3 * t + 1], I[3 * t + 2]];
    const next = [...tv, ...cache.filter((v) => v !== tv[0] && v !== tv[1] && v !== tv[2])];
    next.forEach((v, j) => { at[v] = j < size ? j : -1; });
    cache = next.slice(0, size);
    for (const v of next) vs[v] = vScore(v);
    best = -1;
    let bs = -Infinity;
    for (const v of cache) for (let j = off[v]; j < off[v] + live[v]; j++) {
      const u = tris[j];
      ts[u] = vs[I[3 * u]] + vs[I[3 * u + 1]] + vs[I[3 * u + 2]];
      if (ts[u] > bs) { bs = ts[u]; best = u; }
    }
  }
  // the vertices in the order the triangles first use them
  const map = new Int32Array(nv).fill(-1);
  let n = 0;
  for (const v of out) if (map[v] < 0) map[v] = n++;
  const re = (a, k) => { const r = new a.constructor(a.length); for (let v = 0; v < nv; v++) if (map[v] >= 0) for (let j = 0; j < k; j++) r[k * map[v] + j] = a[k * v + j]; return r; };
  return { position: re(o.position, 3), normal: re(o.normal, 4), skinIndex: re(o.skinIndex, 4), skinWeight: re(o.skinWeight, 4), cls: re(o.cls, 1), opt: re(o.opt, 1),
    rowTri: re(o.rowTri, 3), rowBary: re(o.rowBary, 2), index: Uint32Array.from(out, (v) => map[v]) };
}

const index = { version: 1, classes: CLASSES, budget: BUDGET, kinds: {}, unpacked: {}, police: {}, rail: {}, variants: {}, combos: [] };
// (a partial run keeps what the index has of the rest)
const before = PARTIAL ? (() => { try { return JSON.parse(readFileSync(`${OUT}/index.json`, 'utf8')); } catch { return null; } })() : null;
if (before) { index.combos = before.combos ?? []; Object.assign(index.variants, before.variants ?? {}); Object.assign(index.police, before.police ?? {}); Object.assign(index.rail, before.rail ?? {}); }
for (const [k, p] of Object.entries(POLICE_KINDS)) index.police[k] = { label: p.label };
for (const [k, p] of Object.entries(RAIL_KINDS)) index.rail[k] = { label: p.label };
const report = { date: new Date().toISOString().slice(0, 10), combos: [], shares: {} };
// the share of each sex's outfits the library dresses (Clay's shares as built), and what it can't yet
for (const sex of ['m', 'f']) {
  const all = OUTFIT_KINDS.filter((o) => o.female === (sex === 'f')), packed = all.filter((o) => KINDS[o.name]);
  report.shares[sex] = { packed: packed.map((o) => o.name), packedShare: packed.reduce((s, o) => s + o.share, 0), notPacked: all.filter((o) => !KINDS[o.name]).map((o) => `${o.name} (${o.share} %)`) };
}
for (const o of OUTFIT_KINDS) { if (KINDS[o.name]) index.kinds[o.name] = { label: o.label, female: o.female, share: o.share }; else index.unpacked[o.name] = { label: o.label, female: o.female, share: o.share, why: 'traditional and print wear: never a default (Bespoke D10), and no Bespoke block makes it' }; }

// (--list: each body's Wardrobe kinds and their garments, nothing packed)
if (argv.includes('--list')) {
  for (const v of archetypes.variants) {
    const w = wardrobeFor(v);
    console.log(`${v.id} (${v.sex}, ${v.band}): ${w.size}`);
    for (const [k, o] of w) console.log(`  ${k.padEnd(64)} ${o.outfit.map((x) => x.id.split('/').slice(-2).join('/') + (x.optional ? '?' : '') + (x.tucked ? ' in' : '')).join(' + ')}  ${JSON.stringify(o.look)} w${o.weight}${o.beach ? ' beach' : ''}`);
  }
  await worker.terminate();
  process.exit(0);
}
const t0 = performance.now();
for (const v of archetypes.variants) {
  if (flags.variant && flags.variant !== v.id) continue;
  const dnaText = JSON.stringify(v.dna), minor = isMinorVariant(v);
  const b = await ask({ type: 'bake', dna: dnaText, pose: 'street', levels: true });
  if (b.type !== 'bake') throw new Error(`bake ${v.id}: ${b.type}`);
  const bake = b.bake, layer = minor ? variantLayer(topo, bake, baseData) : null;
  // its street skeleton (the street rig's 18 joints in the street rest, as the meshes are): Clay's clips are retargeted
  // to it (tools/npc/pack_models.py, the Adam people)
  // (a partial run keeps what else a body's entry has: its face table, which is written beside it)
  index.variants[v.id] = { ...(index.variants[v.id] ?? {}), sex: v.sex, band: v.band, minor, ages: v.ages, joints: Array.from(bake.street.slice(0, 3 * 18), (x) => +x.toFixed(5)) };
  if (flags.joints) continue;
  const wardrobe = [...wardrobeFor(v).keys()];
  const kinds = flags.police ? (POLICE_BODIES.includes(v.id) ? Object.keys(POLICE_KINDS) : [])
    : flags.rail ? (RAIL_BODIES.includes(v.id) ? Object.keys(RAIL_KINDS) : [])
      : flags.wardrobe ? wardrobe
        : [...(minor ? MINOR_KINDS[bandOf(v)][v.sex] : [...Object.keys(KINDS).filter((k) => index.kinds[k].female === (v.sex === 'f')),
          ...(POLICE_BODIES.includes(v.id) ? Object.keys(POLICE_KINDS) : []), ...(RAIL_BODIES.includes(v.id) ? Object.keys(RAIL_KINDS) : [])]), ...wardrobe];
  console.log(`${v.id}: ${wardrobe.length} of the Wardrobe's kinds`);
  for (const kind of kinds) {
    if (flags.kind && flags.kind !== kind) continue;
    const outfit = outfitOf(v, kind);
    if (!outfit.length) continue;
    const tk = performance.now();
    const items = (gl) => outfit.map((o) => { const d = dataOf(o.id, levelOf(o.id, gl)); return { garment: d, slot: d.manifest.layer, ...(o.tucked !== undefined ? { tucked: o.tucked } : {}) }; });
    // the editor level: the coverage (F1's rays on this body) and the shoes' stance
    f.fit(dnaText, items(0), { measure: false });
    const stance = f.stance();
    const cover = f.hide(0, STREET_HIDE).covered;
    // the outermost garment over a base vertex (paint): by slot, a top over its bottom unless tucked
    const anyTucked = outfit.some((o) => o.tucked);
    const rank = outfit.map((o) => { const m = dataOf(o.id).manifest, bottom = m.category.startsWith('bottom'); return SLOT_RANK[m.layer] * 4 + (bottom ? (anyTucked ? 3 : 0) : o.tucked ? 1 : 2); });
    const feet = outfit.map((o) => dataOf(o.id).manifest.layer === 'feet');
    const rec = { variant: v.id, kind, sex: v.sex, band: v.band, minor, garments: outfit.map((o) => ({ id: o.id, tucked: o.tucked ?? null, optional: o.optional })),
      heel: stance ? { pitch: stance.pitch.map((x) => +x.toFixed(4)), lift: +stance.lift.toFixed(4), shoe: stance.shoe } : null, levels: {} };
    const out = [];
    let nearSk = null;
    const innerRemoved = [];
    for (const [lname, gl, infl] of LEVELS) {
      const li = levels.findIndex((l) => l.name === lname), lt = levels[li], lb = bake.levels[li];
      const sm = streetMesh(lt, lb, drawnIndex(lt), lt.groups[0].count, layer), nv = sm.rowVertex.length;
      const baseOf = (k) => { const r = lt.render[sm.rowVertex[k]]; return r < baseData.src.length ? baseData.src[r] : -1; };
      const bodySkin = cutSkin(sm.skinIndex, sm.skinWeight, sm.skinWeight.length / nv, infl, nv);
      const onFar = layer && !lt.uv ? farLayer(lt, layer) : null;
      const skinCls = Uint8Array.from(sm.layer, (x, k) => (x || onFar?.[k] ? 1 : 0));
      // (Phase 12: the eyes and the lashes in their own classes, not the skin's: the street draws classes, not the
      // eyes' texture. An eye's front, within 32° of straight ahead from its ball's centre, the iris (DARK); the rest
      // of the ball the white (WHITE); the lashes DARK)
      {
        const part = new Int8Array(lt.vertices);
        for (const g of lt.groups) {
          const kind = g.part < 0 ? '' : topo.parts[g.part].kind, c = kind === 'eyes' ? 1 : kind === 'lashes' ? 2 : 0;
          if (c) for (let t = g.first; t < g.first + g.count; t++) part[lt.index[t]] = c;
        }
        const P = sm.position, centre = [[0, 0, 0, 0], [0, 0, 0, 0]];
        for (let k = 0; k < nv; k++) if (part[sm.rowVertex[k]] === 1) { const c = centre[P[3 * k] < 0 ? 0 : 1]; c[0] += P[3 * k]; c[1] += P[3 * k + 1]; c[2] += P[3 * k + 2]; c[3]++; }
        for (const c of centre) if (c[3]) { c[0] /= c[3]; c[1] /= c[3]; c[2] /= c[3]; }
        const cos = Math.cos((32 * Math.PI) / 180), DARK = CLASSES.indexOf('DARK'), WHITE = CLASSES.indexOf('WHITE');
        for (let k = 0; k < nv; k++) {
          const p = part[sm.rowVertex[k]];
          if (p === 2) skinCls[k] = DARK;
          else if (p === 1) {
            const c = centre[P[3 * k] < 0 ? 0 : 1], dx = P[3 * k] - c[0], dy = P[3 * k + 1] - c[1], dz = P[3 * k + 2] - c[2];
            skinCls[k] = dz > cos * Math.hypot(dx, dy, dz) ? DARK : WHITE;
          }
        }
      }
      // the outermost garment (of those worn always) over each body vertex, -1 none: what the street's hide covers, and
      // on the painted levels what a ray out of the skin meets (in a region the garment's category hides: the hide
      // keeps a margin at each opening, and the rays miss cloth that hangs off the skin, a crotch or a hem; neither
      // is drawn on these levels)
      const hangLeg = new Uint8Array(nv);
      const rays = lname === 'near' ? null : outfit.map((o, i) => {
        if (o.optional) return null;
        const hides = hidesOf(o.id), ks = [];
        for (let k = 0; k < nv; k++) { const bv = baseOf(k); if (bv >= 0 && hides.has(LABELS[bv])) ks.push(k); }
        const hit = rayOver(sm.position, sm.normal, ks, nearSk[i], 0.06), close = nearInterior(sm.position, ks, nearSk[i], 0.02), on = new Uint8Array(nv);
        ks.forEach((k, j) => { if (hit[j] || close[j]) on[k] = 1; });
        // (Bespoke P7: a skirt or a dress hides the torso alone, the legs moving inside it; painted, the legs to its hem
        // take its class, or it reads as a tunic: the hang is the hull of both legs, so at the street's rest each leg
        // is inside it down to the hem)
        if (HANG.has(dataOf(o.id).manifest.category)) {
          const P = nearSk[i].position;
          let hem = Infinity;
          for (let v = 1; v < P.length; v += 3) hem = Math.min(hem, P[v]);
          // (and the seat: the crotch is far from the hull, and the street saw skin, or the base layer, between the legs)
          let crotch = Infinity;
          for (let k = 0; k < nv; k++) { const bv = baseOf(k); if (bv >= 0 && LABELS[bv] === TORSO) crotch = Math.min(crotch, sm.position[3 * k + 1]); }
          for (let k = 0; k < nv; k++) {
            const bv = baseOf(k), y = sm.position[3 * k + 1];
            if (bv >= 0 && y >= hem + HANG_HEM && (LEG.has(LABELS[bv]) || (LABELS[bv] === TORSO && y < crotch + HANG_SEAT))) { on[k] = 1; hangLeg[k] = 1; }
          }
        }
        // (a trouser leg is round the leg to its hem: painted, the legs over its hem take its class. A ray out of the
        // inner shin missed a wide leg's cloth, and the far level's shin showed skin in long slivers under it; a
        // short's ran down the shin in points)
        if (dataOf(o.id).manifest.category === 'bottom.trousers' || dataOf(o.id).manifest.category === 'bottom.shorts') {
          const P = nearSk[i].position;
          let hem = Infinity;
          for (let v = 1; v < P.length; v += 3) hem = Math.min(hem, P[v]);
          for (let k = 0; k < nv; k++) { const bv = baseOf(k); if (bv >= 0 && LEG.has(LABELS[bv]) && sm.position[3 * k + 1] >= hem + HANG_HEM) on[k] = 1; }
        }
        return on;
      });
      const over = Int8Array.from({ length: nv }, (_, k) => {
        const bv = baseOf(k);
        let best = -1, at = -1;
        if (bv >= 0) outfit.forEach((o, i) => { if (!o.optional && (bit(cover[i], bv) || rays?.[i]?.[k]) && rank[i] > best) { best = rank[i]; at = i; } });
        return at;
      });
      // (only the near level draws garments; the painted levels push the body out to them as fitted there)
      let sk = [], own = [], clsOf = [];
      if (lname === 'near') {
        f.fit(dnaText, items(gl), { measure: false });
        sk = f.skinned(2);
        const lv = outfit.map((o) => levelOf(o.id, gl));
        // (a shoe fitted at its close level is cut to the street's share of it straight away)
        nearSk = sk.map((g, i) => {
          const d = dataOf(outfit[i].id, lv[i]), cls = classesOf(outfit[i].id, lv[i], g.position.length / 3);
          const index = lv[i] === gl ? d.lod.indices : reduceTo(g.position, d.lod.indices, cls, SHOE_NEAR);
          return { position: g.position, index, cls };
        });
        // (a garment under another, the trousers under a tee's hem, a tucked shirt in the trousers, a shirt under a
        // jacket: its triangles the one over it hides or that poke just through it taken out, as the body's are)
        // (Bespoke P7: only between the edges of the one over it, round the body: its lowest and highest cloth in each
        // of 32 sectors about the body's axis, less a margin. The rays found cloth past an edge, so the trousers'
        // band under a long blouse's hem and a tucked blouse's rows over a skirt's waistband went, and the street
        // saw through the gap, or skin)
        const sectorOf = (x, z, zc) => Math.min(31, Math.floor(((Math.atan2(x, z - zc) + Math.PI) / (2 * Math.PI)) * 32));
        // (the cloth sampled across each drawn triangle, not at its corners: a coarse level's corners are sparse, and a
        // sector with none at the hem had its lowest cloth at the bust, so a high waist under a tank stood through it)
        const SPAN_STEPS = 6;
        const spanOf = (g) => {
          const P = g.position, T = g.index, lo = new Float32Array(32).fill(Infinity), hi = new Float32Array(32).fill(-Infinity);
          let zc = 0;
          for (let t = 0; t < T.length; t++) zc += P[3 * T[t] + 2] / T.length;
          for (let t = 0; t < T.length; t += 3) {
            const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
            for (let i = 0; i <= SPAN_STEPS; i++) for (let j = 0; i + j <= SPAN_STEPS; j++) {
              const u = i / SPAN_STEPS, w = j / SPAN_STEPS, at = (q) => P[a + q] + (P[b + q] - P[a + q]) * u + (P[c + q] - P[a + q]) * w;
              const s = sectorOf(at(0), at(2), zc), y = at(1);
              lo[s] = Math.min(lo[s], y); hi[s] = Math.max(hi[s], y);
            }
          }
          return { lo, hi, zc };
        };
        // (and within 3 cm of it, 1.5 before: the near levels are coarse, and a high waist or a skirt's waistband stood
        // through a fitted top by up to 3 cm; between its edges the one over it covers that place either way)
        const EDGE_LO = 0.02, EDGE_HI = 0.01, CLOSE = 0.03, INSET = 0.02, SKIN_GAP = 0.003;
        outfit.forEach((o, i) => {
          if (o.optional || dataOf(o.id).manifest.category === 'footwear') return;
          const gi = { ...nearSk[i], position: Float32Array.from(nearSk[i].position), normal: sk[i].normal }, n = gi.position.length / 3, all = Array.from({ length: n }, (_, k) => k), under = new Uint8Array(n), shallow = new Uint8Array(n), outerOf = new Int8Array(n).fill(-1);
          // (and where the skin it lies on is hidden by the one over it, as the body's own is: a shirt's shoulder, stood
          // up 3-10 cm by the arms' rest, came through a suit's jacket at the shoulder seam)
          const onBody = closestOn(sm.position, sm.index, gi.position), baseAt = Int32Array.from(all, (k) => {
            const q = [1 - onBody.bary[2 * k] - onBody.bary[2 * k + 1], onBody.bary[2 * k], onBody.bary[2 * k + 1]];
            return baseOf(onBody.tri[3 * k + q.indexOf(Math.max(...q))]);
          });
          outfit.forEach((p, j) => {
            if (j === i || p.optional || rank[j] <= rank[i] || dataOf(p.id).manifest.category === 'footwear') return;
            const hit = rayOver(gi.position, gi.normal, all, nearSk[j], 0.04), close = nearInterior(gi.position, all, nearSk[j], CLOSE), span = spanOf(nearSk[j]);
            // (a corner stood up over it within 10 cm, its closest cloth not at an opening: the square shoulder of a
            // coarse shirt over a jacket's; a collar's closest is the neck's opening, a cuff is below)
            const up = nearInterior(gi.position, all, nearSk[j], 0.1, 0.01);
            const within = (k, lo, hi) => { const P = gi.position, b = sectorOf(P[3 * k], P[3 * k + 2], span.zc), y = P[3 * k + 1]; return y >= span.lo[b] + lo && y <= span.hi[b] - hi; };
            all.forEach((k) => {
              if (hit[k] || close[k] || up[k]) { if (!up[k] && within(k, EDGE_LO, EDGE_HI)) under[k] = 1; if (within(k, 0, -EDGE_HI)) { shallow[k] = 1; if (outerOf[k] < 0) outerOf[k] = j; } }
              if (baseAt[k] >= 0 && bit(cover[j], baseAt[k])) under[k] = 1;
            });
          });
          const keep = [];
          for (let t = 0; t < gi.index.length; t += 3) if (!(under[gi.index[t]] && under[gi.index[t + 1]] && under[gi.index[t + 2]])) keep.push(gi.index[t], gi.index[t + 1], gi.index[t + 2]);
          // (a kept corner between the edges of the one over it: put INSET under its surface, along the normal of its
          // closest face. The near levels' triangles are large, and one from a high waist to below a top's hem, or a
          // skirt's waistband 1.5 cm over a tank's hem, stood through the top's coarse faces; along the corner's own
          // normal a waistband's top face went down, not in)
          const sink = new Map();
          for (const k of new Set(keep)) if (shallow[k]) { const j = outerOf[k]; if (!sink.has(j)) sink.set(j, []); sink.get(j).push(k); }
          for (const [j, ks] of sink) {
            const G = nearSk[j].position, T = nearSk[j].index, P = gi.position;
            const pts = Float32Array.from(ks.flatMap((k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]));
            const { tri, bary } = closestOn(G, T, pts), body = closestOn(sm.position, sm.index, pts), B = sm.position;
            ks.forEach((k, q) => {
              const a = 3 * tri[3 * q], b = 3 * tri[3 * q + 1], c = 3 * tri[3 * q + 2], v = bary[2 * q], w = bary[2 * q + 1], u = 1 - v - w;
              const e1 = [0, 1, 2].map((x) => G[b + x] - G[a + x]), e2 = [0, 1, 2].map((x) => G[c + x] - G[a + x]);
              const nf = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
              // (the face's normal turned away from the body: a slab's inner face, a hem band's, faces it)
              const ba = 3 * body.tri[3 * q], bb = 3 * body.tri[3 * q + 1], bc = 3 * body.tri[3 * q + 2], bv = body.bary[2 * q], bw = body.bary[2 * q + 1], bu = 1 - bv - bw;
              const out = [0, 1, 2].map((x) => P[3 * k + x] - (bu * B[ba + x] + bv * B[bb + x] + bw * B[bc + x]));
              const l = (nf[0] * out[0] + nf[1] * out[1] + nf[2] * out[2] < 0 ? -1 : 1) * (Math.hypot(...nf) || 1);
              const s = [0, 1, 2].reduce((acc, x) => acc + (P[3 * k + x] - (u * G[a + x] + v * G[b + x] + w * G[c + x])) * nf[x], 0) / l;
              if (s <= -INSET) return;
              for (let x = 0; x < 3; x++) P[3 * k + x] -= ((s + INSET) * nf[x]) / l;
              // (no nearer the skin than SKIN_GAP, along its normal: the skin at the openings' margins is kept, and a
              // waistband sunk into it showed the skin, or a minor's base layer, through)
              const N = sm.normal, nb = [0, 1, 2].map((x) => bu * N[ba + x] + bv * N[bb + x] + bw * N[bc + x]), nl = Math.hypot(...nb) || 1;
              const h = [0, 1, 2].reduce((acc, x) => acc + (P[3 * k + x] - (bu * B[ba + x] + bv * B[bb + x] + bw * B[bc + x])) * nb[x], 0) / nl;
              if (h < SKIN_GAP) for (let x = 0; x < 3; x++) P[3 * k + x] += ((SKIN_GAP - h) * nb[x]) / nl;
            });
          }
          if (keep.length < gi.index.length) innerRemoved.push(`${o.id} −${(gi.index.length - keep.length) / 3}`);
          nearSk[i] = { ...nearSk[i], position: gi.position, index: Uint32Array.from(keep) };
        });
        own = nearSk.map((g) => g.index.length / 3);
        clsOf = nearSk.map((g) => g.cls);
      }
      /** the level with `drawn` garments as meshes and the others painted on the body (pushed out to them); a hat not
       *  drawn is left off at this level */
      const build = (drawn, slack) => {
        const covers = Uint8Array.from({ length: nv }, (_, k) => { const bv = baseOf(k); return bv >= 0 && outfit.some((o, i) => drawn[i] && !o.optional && bit(cover[i], bv)) ? 1 : 0; });
        const keep = [];
        let removed = 0;
        for (let t = 0; t < sm.index.length; t += 3) {
          const a = sm.index[t], b = sm.index[t + 1], c = sm.index[t + 2];
          if (covers[a] && covers[b] && covers[c]) removed++;
          else keep.push(a, b, c);
        }
        // (over the budget, the drawn garments cut down, the heaviest first, to what the body leaves: water-filled)
        const room = BUDGET[lname] - slack - keep.length / 3, ds = outfit.map((_, i) => i).filter((i) => drawn[i]);
        let cap = Infinity;
        if (ds.reduce((a, i) => a + own[i], 0) > room) {
          const o = ds.map((i) => own[i]).sort((a, b) => a - b);
          let left = Math.max(0, room);
          for (let k = 0; k < o.length; k++) { const c = left / (o.length - k); if (o[k] > c) { cap = Math.floor(c); break; } left -= o[k]; }
        }
        // the body: each vertex the class of what is over it; pushed out to it where that is painted
        const cls = Uint8Array.from(skinCls, (c, k) => (over[k] >= 0 ? mainClass(outfit[over[k]].id) : c));
        const position = Float32Array.from(sm.position);
        let pushed = 0;
        outfit.forEach((o, i) => {
          if (drawn[i] || o.optional) return;
          const ks = [];
          for (let k = 0; k < nv; k++) if (over[k] === i) ks.push(k);
          if (!ks.length) return;
          const pts = Float32Array.from(ks.flatMap((k) => [sm.position[3 * k], sm.position[3 * k + 1], sm.position[3 * k + 2]]));
          const g = nearSk[i], { tri, bary } = closestOn(g.position, g.index, pts);
          ks.forEach((k, j) => {
            const v = bary[2 * j], w = bary[2 * j + 1], u = 1 - v - w, q = [0, 1, 2].map((a) => u * g.position[3 * tri[3 * j] + a] + v * g.position[3 * tri[3 * j + 1] + a] + w * g.position[3 * tri[3 * j + 2] + a]);
            const d = [0, 1, 2].map((a) => q[a] - sm.position[3 * k + a]), dist = Math.hypot(...d);
            if (dist > 0.06) return;
            // (a leg under a hang pushed only outward, along its normal: the inner thigh's nearest cloth is between the
            // legs, and pulled to it the legs were webbed)
            if (hangLeg[k]) { const nl = Math.hypot(sm.normal[3 * k], sm.normal[3 * k + 1], sm.normal[3 * k + 2]) || 1; if ((d[0] * sm.normal[3 * k] + d[1] * sm.normal[3 * k + 1] + d[2] * sm.normal[3 * k + 2]) / nl < 0.7 * dist) return; }
            for (let a = 0; a < 3; a++) position[3 * k + a] = q[a];
            pushed++;
          });
        });
        const parts = [{ n: nv, position, normal: sm.normal, I: bodySkin.I, Wt: bodySkin.Wt, cls, opt: new Uint8Array(nv),
          rowTri: Uint16Array.from({ length: 3 * nv }, (_, k) => sm.rowVertex[Math.floor(k / 3)]), rowBary: Float32Array.from({ length: 2 * nv }, (_, k) => (k % 2 === 0 ? 1 : 0)), index: Uint32Array.from(keep) }];
        if (lname !== 'near') parts[0] = overShoe(parts[0], over, outfit.map((o, i) => (feet[i] ? shoeTop(nearSk[i]) : null)), cls, mainClass, outfit, sm.position);
        const reduced = [], stalled = [];
        let garmentTris = 0;
        sk.forEach((g, i) => {
          if (!drawn[i]) return;
          // (the positions as the inner removal left them: a corner under the one over it sunk)
          const P = nearSk[i].position, n = P.length / 3;
          let index = nearSk[i].index;
          if (own[i] > cap) {
            index = reduceTo(P, nearSk[i].index, clsOf[i], Math.max(12, Math.floor(cap * 0.97)));
            reduced.push(`${outfit[i].id} ${own[i]} → ${index.length / 3}`);
            if (index.length / 3 > 1.25 * cap) stalled.push(i);
          }
          const { tri, bary } = closestOn(sm.position, sm.index, P);
          const { I, Wt } = cutSkin(g.skinIndex, g.skinWeight, g.influences, infl, n);
          garmentTris += index.length / 3;
          parts.push({ n, position: P, normal: g.normal, I, Wt, cls: clsOf[i], opt: new Uint8Array(n).fill(outfit[i].optional ? 1 : 0),
            rowTri: Uint16Array.from(tri, (x) => sm.rowVertex[x]), rowBary: bary, index });
        });
        const mesh = levelMesh(parts.map(compact));
        return { mesh, removed, garmentTris, reduced, stalled, pushed, cap, within: mesh.ni / 3 <= BUDGET[lname] };
      };
      // the near level draws what it can, painting what the reducer can't cut to its share; the middle and far levels
      // paint everything (the garments' own middle and far levels, 40–200 triangles, are too coarse to cover the body
      // they are drawn over: the look, phase-j/street-*.png)
      let drawn = outfit.map(() => lname === 'near'), slack = 0, r = build(drawn, slack);
      for (let pass = 0; pass < 6 && !r.within; pass++) {
        // what the reducer can't cut to its share painted; else a hat left off; else the shares cut by the overshoot
        if (r.stalled.length) drawn = drawn.map((x, i) => x && !r.stalled.includes(i));
        else if (outfit.some((o, i) => o.optional && drawn[i])) drawn = drawn.map((x, i) => x && !outfit[i].optional);
        else slack += r.mesh.ni / 3 - BUDGET[lname] + 8;
        r = build(drawn, slack);
      }
      if (!r.within) { drawn = outfit.map(() => false); r = build(drawn); }
      if (process.env.DEBUG) console.log(lname, { body: sm.index.length / 3, removed: r.removed, garmentTris: r.garmentTris, total: r.mesh.ni / 3, cap: r.cap, pushed: r.pushed, reduced: r.reduced });
      const tris = r.mesh.ni / 3, painted = outfit.filter((o, i) => !drawn[i] && !o.optional).map((o) => o.id), left = outfit.filter((o, i) => !drawn[i] && o.optional).map((o) => o.id);
      rec.levels[lname] = { mode: painted.length === 0 ? 'mesh' : painted.length === outfit.filter((o) => !o.optional).length ? 'paint' : 'mixed', triangles: tris, vertices: r.mesh.nv, budget: BUDGET[lname], within: r.within,
        bodyTriangles: sm.index.length / 3, bodyRemoved: r.removed, garmentTriangles: r.garmentTris, painted, ...(lname === 'near' && innerRemoved.length ? { innerRemoved } : {}), ...(left.length ? { leftOff: left } : {}), ...(r.reduced.length ? { reduced: r.reduced } : {}), pushed: r.pushed };
      out.push(r.mesh);
    }
    // the .bin: "HDRS", u32 version, u32 the header's bytes, the header (JSON: each level's counts), then each level's
    // arrays in the header's order, each 4-aligned
    const ARR = ['position', 'normal', 'skinIndex', 'skinWeight', 'cls', 'opt', 'rowTri', 'rowBary', 'index'];
    const header = JSON.stringify({ levels: LEVELS.map(([n]) => n), arrays: ARR, counts: out.map((m) => ({ vertices: m.nv, indices: m.ni })) });
    const pad = (x) => (x + 3) & ~3;
    const hb = Buffer.from(header), chunks = [];
    let size = pad(12 + hb.length);
    for (const m of out) for (const a of ARR) { chunks.push(m[a]); size += pad(m[a].byteLength); }
    const buf = Buffer.alloc(size);
    buf.write('HDRS', 0, 'latin1'); buf.writeUInt32LE(1, 4); buf.writeUInt32LE(hb.length, 8); hb.copy(buf, 12);
    let off = pad(12 + hb.length);
    for (const c of chunks) { Buffer.from(c.buffer, c.byteOffset, c.byteLength).copy(buf, off); off += pad(c.byteLength); }
    const file = `${v.id}.${kind}.bin`;
    writeFileSync(`${OUT}/${file}`, buf);
    rec.file = file; rec.bytes = size; rec.ms = Math.round(performance.now() - tk);
    if (POLICE_KINDS[kind]) rec.police = true;
    // (the railway's: its colours by class, sRGB as Clay's tints are (look/view.ts), for the street's bench and the
    // game's packer (adam.py): each class's first garment that has it, that slot's colour as the uniform's set tints
    // it, else the slot's own default; only the classes a person's palette gives (the rest are the street's fixed
    // trims), and the shoes the leather shoes' palette, as the police's)
    if (RAIL_KINDS[kind]) {
      const classColours = {};
      for (const o of outfit) for (const t of dataOf(o.id).manifest.tintSlots ?? []) if (['TOP', 'BOTTOM', 'OUTER', 'ACC'].includes(t.class) && !(t.class in classColours)) classColours[t.class] = UNIFORM_TINTS[kind][o.id]?.[t.name] ?? t.default;
      Object.assign(rec, { rail: true, classColours, look: { SHOES: 'leather' } });
    }
    // (a Wardrobe kind: its classes' palettes, how common it is, whether it is the beach's)
    const wk = kind.startsWith('w.') ? wardrobeFor(v).get(kind) : null;
    if (wk) Object.assign(rec, { wardrobe: true, look: wk.look, weight: wk.weight, ...(wk.beach ? { beach: true } : {}) });
    index.combos = index.combos.filter((c) => c.variant !== v.id || c.kind !== kind);
    index.combos.push(rec);
    report.combos.push(rec);
    const L = rec.levels;
    console.log(`${v.id.padEnd(14)} ${kind.padEnd(12)} near ${L.near.mode} ${L.near.triangles} (−${L.near.bodyRemoved} +${L.near.garmentTriangles}) · middle ${L.middle.mode} ${L.middle.triangles}${L.middle.painted.length && L.middle.mode !== 'paint' ? ` (${L.middle.painted.map((x) => x.split('/').pop()).join(', ')} painted)` : ''} · far ${L.far.triangles}${rec.heel ? ` · heel ${(rec.heel.pitch[0] * 57.3).toFixed(1)}° ${(rec.heel.lift * 1000).toFixed(0)} mm` : ''} · ${(size / 1024).toFixed(0)} KB ${rec.ms} ms`);
  }
}
writeFileSync(`${OUT}/index.json`, JSON.stringify(index));
report.ms = Math.round(performance.now() - t0);
report.overBudget = report.combos.flatMap((c) => Object.entries(c.levels).filter(([, l]) => !l.within).map(([n]) => `${c.variant}/${c.kind}/${n}`));
report.middlePainted = report.combos.filter((c) => c.levels.middle.mode !== 'mesh').map((c) => `${c.variant}/${c.kind}: ${c.levels.middle.painted.join(', ')}`);
// (a partial run's report beside the whole one's: the police's, or the variant's and kind's asked for; --joints none)
if (!flags.joints) writeFileSync(`${OUT_DOCS}/phase-j/street${flags.police ? '-police' : flags.rail ? '-rail' : flags.wardrobe ? '-wardrobe' : PARTIAL ? '-partial' : ''}.json`, JSON.stringify(report, null, 1));
console.log(`${index.combos.length} dressed variants in ${(report.ms / 1000).toFixed(1)} s; over budget: ${report.overBudget.length ? report.overBudget.join(', ') : 'none'}; the middle painted: ${report.middlePainted.length}`);
await worker.terminate();
