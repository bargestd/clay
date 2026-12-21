// The plant playground's palms (Kobina, 12 Dec 2026: "add them and add check other regular tree options you can add.
// also why aren't we showing palm trees grown on the playground?"). Until then the playground grew only Eden Tree's
// trees in the page; a palm was grown by palm.rs in the bake alone and shown here as the game had it baked, to look at.
// Now a palm is grown here too, by the same code the bake runs (wasm/accra-trees web.rs `grow_palm`: palm.rs's
// `grow_with`, `crowns` and `trunks`, packed as the bake packs it), from its preset (tools/veg/palmopts.ts,
// tools/veg/plants/palms/<kit>.json), and drawn by the game's own materials (src/render/vegetation.ts `debris` with the
// grown parts) in the game's atlas, so what the page shows is what the game will draw: its kit's pictures, its fronds
// swinging whole in the wind, its bark in rings. Its wind and bark tint are the game shader's (the model table's rows,
// set live here with `setModelRow`); everything else is its shape, grown again on each change.
import * as THREE from 'three';
import { grow_palm, palm_defaults } from '../../src/wasm/trees/accra_trees.js';
import { Container } from '../../src/data/container';
import { VEG_TREE_GEO, VEG_TREE_MODELS, VEG_TREE_PALMS } from '../../src/veg/eden.gen';
import { setWind, wind } from '../../src/core/wind';
import { VEG_BEND_STEP } from '../../src/veg/species';
import type { Vegetation } from '../../src/render/vegetation';
import { button, buttons, color, group, note, row, select, slider, sub, type Items } from '../../src/editor/ui/panel/items';
import { lin, LOOK, palmFlat, palmPreset, WIND, type PalmPreset } from './palmopts';

type Veg = Vegetation;

/** the presets as saved (tools/veg/plants/palms/<kit>.json), by kit */
const SAVED = Object.fromEntries(Object.entries(import.meta.glob('./plants/palms/*.json', { eager: true, import: 'default' }))
  .map(([k, v]) => [k.split('/').pop()!.replace('.json', ''), v as PalmPreset])) as Record<string, PalmPreset>;
/** each kit's numbers and regions (tools/veg/kits/<kit>/kit.txt, palmkit.py) */
const KITS = Object.fromEntries(Object.entries(import.meta.glob('./kits/*/kit.txt', { eager: true, query: '?raw', import: 'default' }))
  .map(([k, v]) => [k.split('/')[2], v as string])) as Record<string, string>;
const kitNum = (kit: string, key: string) => Number(new RegExp(`^${key} (\\S+)`, 'm').exec(KITS[kit] ?? '')?.[1] ?? 0);

/** the palms: their kit, label, the game's model they are drawn as (its table's column: bark layer, leaf tone) and the
 *  twig atlas block their kit is in (as the live atlas holds them: tools/veg/kits/palmsplice.mjs PALMS) */
export const PALM_KINDS = [
  { kind: 'coconut' as const, label: 'Coconut palm', model: VEG_TREE_PALMS[6], block: 25 },
  { kind: 'royal' as const, label: 'Royal palm', model: VEG_TREE_PALMS[7], block: 27 },
];
type Kind = typeof PALM_KINDS[number];
export const isPalm = (subject: string) => subject.startsWith('palm:');
const kindOf = (subject: string): Kind => PALM_KINDS.find((k) => k.kind === subject.slice(5)) ?? PALM_KINDS[0];

export const palmSt = {
  kind: PALM_KINDS[0] as Kind,
  p: null as unknown as PalmPreset,
  savedJson: '', saveNote: '',
  grownMs: 0, height: 0, reach: 0,
  tris: {} as Record<string, number>,
  /** the wind it is looked at in (src/core/wind.ts; not saved: the game's comes from the weather) */
  windSpeed: wind.speed, windFrom: wind.from,
  /** which bark the one palm here wears where its kind has two (not saved: the game deals them by the share) */
  barkShown: 'second' as 'first' | 'second',
  /** how far it is leaned as a placement in the game leans it (steps of src/veg/species.ts VEG_BEND_STEP; not saved: the
   *  game's comes from where each palm stands) */
  lean: 0,
};

/** the preset as it would be saved, the playground's own marker left out */
const json = () => { const { edited: _e, ...p } = palmSt.p; return JSON.stringify(p, null, 2); };
export const palmDirty = () => json() !== palmSt.savedJson;

/** the palm's preset as saved, else as palm.rs grows it with no options (web.rs `palm_defaults`) */
export function loadPalm(subject: string): void {
  palmSt.kind = kindOf(subject);
  const k = palmSt.kind.kind, saved = SAVED[k];
  const p = saved ? structuredClone(saved) : palmPreset(palm_defaults(k === 'royal' ? 1 : 0));
  // (a preset saved before a setting existed gets it at its default)
  const d = palmPreset(palm_defaults(k === 'royal' ? 1 : 0));
  palmSt.p = { ...d, ...p, wind: { ...WIND, ...p.wind }, look: { ...LOOK, ...p.look }, bark: { ...d.bark, ...p.bark }, detail: { ...d.detail, ...p.detail },
    stem: { ...d.stem, ...p.stem }, crown: { ...d.crown, ...p.crown } };
  palmSt.savedJson = json(); palmSt.saveNote = '';
}

/** the palm's second bark in the game (its layer, the scale up the stem: src/veg/eden.gen.ts), none on the royal */
const bark2Of = (k: Kind) => VEG_TREE_MODELS[k.model].bark2;

/** the palm's look in the game's shaders, live: its swing (the model table's row 9), its bark tint (row 4), its second
 *  bark, which this one palm wears, and its leaves' roughness (row 10), its neck (row 11) */
export function applyLook(veg: Veg | null): void {
  if (!veg) return;
  const p = palmSt.p, w = p.wind, m = palmSt.kind.model, b2 = bark2Of(palmSt.kind);
  veg.setModelRow(m, 9, [w.swing, w.flutter, w.beat, w.gusts]);
  veg.setModelRow(m, 4, lin(p.bark.tint));
  veg.setModelRow(m, 10, [b2 ? b2[0] : -1, b2 && palmSt.barkShown === 'second' ? 1 : 0, b2 ? b2[1] : 1, p.look.gloss]);
  veg.setModelRow(m, 11, [p.stem.neck, 0, 0, 0]);
}

let grown: THREE.Object3D | null = null;
/** the palm grown from its preset and drawn by the game's materials as its model, at the origin; the last one's GPU
 *  buffers let go */
export function growPalm(veg: Veg): { obj: THREE.Object3D; height: number; reach: number } | null {
  if (grown) { grown.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); grown = null; }
  const k = palmSt.kind, t0 = performance.now();
  const bytes = grow_palm(palmFlat(palmSt.p), KITS[k.kind], k.block);
  const c = new Container(bytes.buffer as ArrayBuffer);
  palmSt.grownMs = performance.now() - t0;
  palmSt.tris = (c.meta.tris ?? {}) as Record<string, number>;
  palmSt.height = Number(c.meta.height ?? 0);
  // (its reach: its crown's, as the game's model has it, scaled by the fronds' length)
  const base = VEG_TREE_GEO[VEG_TREE_MODELS[k.model].geo];
  palmSt.reach = Math.max(base.radii[0], base.radii[2]) * (palmSt.p.crown.length / (k.kind === 'royal' ? 4.4 : 4.9));
  const obj = veg.debris(k.model, 1, c);
  if (!obj) return null;
  // (one, upright, at scale 1: as the playground places the game's own trees)
  const rec = new Float32Array(12);
  // (its lean as the game leans a placement: the bend's steps in its third byte, src/render/vegetation.ts vgBend)
  rec[8] = 1; rec[11] = 3 + (palmSt.lean << 3);
  (obj.userData.place as (k: number, at: THREE.Vector3, q: THREE.Quaternion, rec: Float32Array, o: number) => void)(0, new THREE.Vector3(), new THREE.Quaternion(), rec, 0);
  (obj.userData.count as (n: number) => void)(1);
  applyLook(veg);
  grown = obj;
  return { obj, height: palmSt.height, reach: palmSt.reach };
}

/** written to tools/veg/plants/palms/<kit>.json and src/veg/palms.gen.ts (tools/veg/palmserve.ts) */
export async function savePalm(): Promise<void> {
  const k = palmSt.kind.kind, body = JSON.stringify({ ...JSON.parse(json()), edited: true }, null, 2) + '\n';
  const r = await fetch(`/plants-save-palm/${k}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch((e) => ({ ok: false, statusText: String(e) } as Response));
  if (r.ok) {
    SAVED[k] = JSON.parse(body) as PalmPreset; palmSt.savedJson = json();
    palmSt.saveNote = `Saved to tools/veg/plants/palms/${k}.json; its wind and bark tint are in the game now, its shape after the palms' bake`;
  } else palmSt.saveNote = `Not saved: ${r.statusText || 'the server refused it'}`;
}

/** the palm's settings for the panel (tools/veg/PlantsPanel.tsx) */
export function palmItems(h: { regrow: () => void; emit: () => void; veg: () => Veg | null; view: (v: string) => void }): Items {
  const p = palmSt.p, royal = p.kind === 'royal';
  // (a shape setting grows it again; a shader one is set in the table)
  const set = <T extends object>(o: T, k: keyof T) => (v: number) => { (o as Record<string, unknown>)[k as string] = v; h.regrow(); h.emit(); };
  const look = <T extends object>(o: T, k: keyof T) => (v: number) => { (o as Record<string, unknown>)[k as string] = v; applyLook(h.veg()); h.emit(); };
  const t = palmSt.tris;
  const out: Items = [];
  out.push(group(royal ? 'Royal palm' : 'Coconut palm', [
    row('Grown in', `${palmSt.grownMs.toFixed(1)} ms · ${palmSt.height.toFixed(1)} m tall · ${p.crown.fronds} fronds`),
    row('Near', `${((t.canopy ?? 0) + (t.trunkMid ?? 0)).toLocaleString()} tris (crown ${(t.canopy ?? 0).toLocaleString()}, stem ${(t.trunkMid ?? 0).toLocaleString()})`),
    row('Middle', `${((t.crownMid ?? 0) + (t.trunkMid ?? 0)).toLocaleString()} tris · far ${((t.crownFar ?? 0) + (t.trunkFar ?? 0)).toLocaleString()}`),
    slider('Seed', p.seed, [0, 65535, 1], set(p, 'seed'), { scrub: true, hint: 'The palm\'s own random numbers: where each frond, nut and root falls' }),
    buttons(button('Random seed', () => { p.seed = Math.floor(Math.random() * 65536); h.regrow(); h.emit(); })),
    note('Drawn by the game\'s own materials (its kit\'s pictures, the fronds swinging whole), grown by the bake\'s own code: Save, then the palms\' bake puts its shape into the game.', { inline: true }),
  ], { tone: 'create', open: true }));
  out.push(group('Stem', [
    slider('Height', p.stem.height, [3, 30, 0.1], set(p.stem, 'height'), { suffix: ' m', hint: 'The stem from the ground to the crown\'s foot' }),
    slider('Girth', p.stem.girth, [0.05, 0.6, 0.005], set(p.stem, 'girth'), { suffix: ' m', hint: 'Its radius at the foot' }),
    slider(royal ? 'Neck' : 'Taper', p.stem.taper, [0, 0.8, 0.01], set(p.stem, 'taper'), { hint: royal ? 'How much it narrows under the crownshaft, a share of its girth' : 'How much narrower it is at the top, a share of its girth' }),
    slider('Swell', p.stem.swell, [0, 0.6, 0.01], set(p.stem, 'swell'), { hint: 'Its swelling in the middle (the royal palm\'s column), a share of its girth' }),
    slider('Bow', p.stem.bow, [0, 3, 0.01], set(p.stem, 'bow'), { suffix: ' m', hint: 'How far its top stands out to one side of its foot: it leans from the foot and curves back up to upright at its neck (a placement\'s lean leans it more in the game)' }),
    slider('Neck', p.stem.neck, [0.05, 0.88, 0.01], (v) => { p.stem.neck = v; applyLook(h.veg()); h.regrow(); h.emit(); },
      { hint: 'The share of the stem at its top that curves back up to upright under the crown, however it leans: here and as the game leans a placement' }),
    slider('Gnarl', p.stem.gnarl, [0, 1.5, 0.01], set(p.stem, 'gnarl'), { suffix: ' m', hint: 'How far the stem wanders side to side along its length (its neck stays upright)' }),
    slider('Lean as placed', palmSt.lean, [0, 15, 1], (v) => { palmSt.lean = v; h.regrow(); h.emit(); },
      { hint: `A lean the game gives a palm where it stands, ${VEG_BEND_STEP}° a step (not saved: each palm's own in the game; coconuts 1 to 10 steps)` }),
    slider('Ring spacing', p.bark.rings > 0 ? p.bark.rings : kitNum(royal ? 'royal' : 'coconut', 'tile'), [0.2, 4, 0.05], set(p.bark, 'rings'),
      { suffix: ' m', hint: 'How far up the stem one picture of its bark runs, so how far apart its rings are (the kit\'s own until set)' }),
    color('Bark tint', '#' + p.bark.tint.toString(16).padStart(6, '0'), (v) => { p.bark.tint = parseInt(v.slice(1), 16); applyLook(h.veg()); h.emit(); },
      {}),
    !!bark2Of(palmSt.kind) && slider('Second bark', p.look.bark2, [0, 1, 0.01], look(p.look, 'bark2'),
      { hint: 'The share of the coconuts in the game that wear the second bark (the Coconut Palm Pack\'s: grey, its leaf scars in rings), the rest the first (evolveduk\'s)' }),
    !!bark2Of(palmSt.kind) && select('Bark here', palmSt.barkShown, [{ value: 'first', label: 'The first (evolveduk)' }, { value: 'second', label: 'The second (Coconut Palm Pack)' }],
      (v) => { palmSt.barkShown = v as 'first' | 'second'; applyLook(h.veg()); h.emit(); }, { hint: 'Which bark this one palm wears here (the game deals them by the share)' }),
    note('The tint, the second bark\'s share and the neck are the game shader\'s: in the game on Save, no bake.', { inline: true }),
    buttons(button('Look at the bark', () => h.view('bark'))),
  ], { tone: 'plain', open: true }));
  out.push(group('Foot and roots', [
    slider('Flare', p.foot.flare, [0, 3, 0.01], set(p.foot, 'flare'), { hint: 'How much wider the stem is at the ground (1: twice as wide)' }),
    slider('Flare height', p.foot.flareHeight, [0.1, 3, 0.05], set(p.foot, 'flareHeight'), { suffix: ' m', hint: 'Over how far up the swelling goes' }),
    slider('Lobes', p.foot.lobes, [0, 24, 1], set(p.foot, 'lobes'), { hint: 'Ridges round the swollen foot' }),
    slider('Lobe strength', p.foot.lobeStrength, [0, 0.6, 0.01], set(p.foot, 'lobeStrength'), { hint: 'How far each stands out' }),
    sub('Fringe (roots lying on the soil)', [
      slider('Roots', p.roots.fringe, [0, 120, 1], set(p.roots, 'fringe')),
      slider('Reach', p.roots.reach, [0.02, 1.2, 0.01], set(p.roots, 'reach'), { suffix: ' m', hint: 'How far the longest reaches out from the stem (the shortest with it)' }),
    ]),
    sub('Mound (roots heaped round the foot, the royal palm\'s)', [
      slider('Roots', p.roots.mound, [0, 300, 1], set(p.roots, 'mound')),
      slider('Reach', p.roots.moundReach, [0.2, 3, 0.05], set(p.roots, 'moundReach'), { suffix: ' x' }),
    ]),
    slider('Root thickness', p.roots.thickness, [0.2, 3, 0.05], set(p.roots, 'thickness'), { suffix: ' x' }),
    buttons(button('Look at the foot', () => h.view('foot'))),
  ], { tone: 'plain', open: false }));
  out.push(group('Crown', [
    slider('Fronds', p.crown.fronds, [4, 31, 1], set(p.crown, 'fronds')),
    slider('Dead fronds', p.crown.dead, [0, 8, 1], set(p.crown, 'dead'), { hint: royal ? 'The oldest, grey and dry, hanging against the stem (the 11 m royal palm\'s)' : 'The oldest hanging dried against the stem' }),
    royal && slider('Yellowing fronds', p.crown.semi, [0, 6, 1], set(p.crown, 'semi'), { hint: 'The next oldest, their leaflets yellowing to straw from the tips, hanging below the green ones (the 11 m royal palm\'s)' }),
    slider('Leaves\' roughness', p.look.gloss, [0.2, 1, 0.01], look(p.look, 'gloss'),
      { hint: 'Lower is glossier: the evolveduk coconut\'s own fronds are 0.555, its stalks 0.35 (the game\'s leaves were 0.75). The game shader\'s: in the game on Save' }),
    slider('Frond length', p.crown.length, [1, 10, 0.05], set(p.crown, 'length'), { suffix: ' m' }),
    slider('Arch', p.crown.arch, [0, 3, 0.01], set(p.crown, 'arch'), { hint: 'How far a frond turns down over its length (rad)' }),
    slider('Youngest angle', p.crown.rise, [-30, 90, 1], set(p.crown, 'rise'), { suffix: '°', hint: 'The youngest frond\'s angle up from level at its foot' }),
    slider('Oldest angle', p.crown.fall, [-90, 60, 1], set(p.crown, 'fall'), { suffix: '°', hint: 'The oldest live frond\'s' }),
    slider('Leaflets', p.crown.leaflets, [0.3, 2.5, 0.01], set(p.crown, 'leaflets'), { suffix: ' x', hint: 'How far the leaflets reach out from the rib' }),
    slider('Leaflets hang', p.crown.hang, [0, 3, 0.01], set(p.crown, 'hang'), { suffix: ' x', hint: 'How far they hang down from the rib' }),
    slider('Bare stalk', p.crown.stalk, [0.02, 0.6, 0.01], set(p.crown, 'stalk'), { hint: 'The stalk\'s share of a frond before its leaflets start' }),
    slider('Stalk girth', p.crown.stalkGirth, [0.01, 0.25, 0.005], set(p.crown, 'stalkGirth'), { suffix: ' m', hint: 'Its radius where it clasps the crown' }),
    slider('Scatter', p.crown.scatter, [0, 1, 0.01], set(p.crown, 'scatter'), { hint: 'How far each frond strays round from the golden angle (rad)' }),
    buttons(button('Look at the crown', () => h.view('crown')), button('From under it', () => h.view('under'))),
  ], { tone: 'plain', open: true }));
  out.push(group(royal ? 'Crownshaft and spear' : 'Knob of leaf bases', royal ? [
    slider('Crownshaft length', p.crownFoot.length, [0.05, 0.4, 0.005], set(p.crownFoot, 'length'), { hint: 'A share of the stem\'s height' }),
    slider('Crownshaft width', p.crownFoot.width, [0.5, 2, 0.01], set(p.crownFoot, 'width'), { suffix: ' x' }),
    slider('Spear length', p.crownFoot.spear, [0, 0.4, 0.005], set(p.crownFoot, 'spear'), { hint: 'The unopened leaf over the crown, a share of the stem\'s height' }),
    slider('Spear girth', p.crownFoot.spearGirth, [0.05, 1, 0.01], set(p.crownFoot, 'spearGirth'), { hint: 'A share of the stem\'s top' }),
  ] : [
    slider('Knob height', p.crownFoot.length, [0.3, 3, 0.01], set(p.crownFoot, 'length'), { suffix: ' x', hint: 'The knob the fronds leave, about a metre tall as set' }),
    slider('Knob width', p.crownFoot.width, [0.5, 2.5, 0.01], set(p.crownFoot, 'width'), { suffix: ' x' }),
  ], { tone: 'plain', open: false }));
  if (!royal) out.push(group('Nuts', [
    slider('Bunches', p.nuts.bunches, [0, 6, 1], set(p.nuts, 'bunches')),
    slider('Fewest in a bunch', p.nuts.fewest, [1, 20, 1], (v) => { p.nuts.fewest = v; p.nuts.most = Math.max(p.nuts.most, v); h.regrow(); h.emit(); }),
    slider('Most in a bunch', p.nuts.most, [1, 20, 1], (v) => { p.nuts.most = v; p.nuts.fewest = Math.min(p.nuts.fewest, v); h.regrow(); h.emit(); }),
    slider('Size', p.nuts.size, [0.4, 2, 0.01], set(p.nuts, 'size'), { suffix: ' x' }),
    slider('Green bunches', p.nuts.green, [0, 6, 1], set(p.nuts, 'green'), { hint: 'How many of the bunches are green, the rest ripe' }),
  ], { tone: 'plain', open: false }));
  out.push(group('Wind', [
    slider('Swing', p.wind.swing, [0, 3, 0.01], look(p.wind, 'swing'), { suffix: ' x', hint: 'How far the fronds turn with the wind and lift into it, each whole about where it is attached' }),
    slider('Flutter', p.wind.flutter, [0, 3, 0.01], look(p.wind, 'flutter'), { suffix: ' x', hint: 'How far each beats back and forth about that' }),
    slider('Beat speed', p.wind.beat, [0.2, 3, 0.01], look(p.wind, 'beat'), { suffix: ' x' }),
    slider('Gusts', p.wind.gusts, [0, 1, 0.01], look(p.wind, 'gusts'), { hint: 'How much the gusts come and go: 0 a steady wind, 1 from still to twice the mean' }),
    note('In the game on Save, no bake. To look at it in:', { inline: true }),
    slider('Wind speed', palmSt.windSpeed, [0, 20, 0.5], (v) => { palmSt.windSpeed = v; setWind({ speed: v }); h.emit(); }, { suffix: ' m/s', hint: 'The sea breeze is 4.5 (not saved: the game\'s comes from its weather)' }),
    slider('From', palmSt.windFrom, [0, 359, 1], (v) => { palmSt.windFrom = v; setWind({ from: v }); h.emit(); }, { suffix: '°' }),
  ], { tone: 'plain', open: true }));
  out.push(group('Detail', [
    sub('Rows along a frond', [
      slider('Near', p.detail.rows[0], [2, 24, 1], (v) => { p.detail.rows[0] = v; h.regrow(); h.emit(); }),
      slider('Middle', p.detail.rows[1], [1, 12, 1], (v) => { p.detail.rows[1] = v; h.regrow(); h.emit(); }),
      slider('Far', p.detail.rows[2], [1, 8, 1], (v) => { p.detail.rows[2] = v; h.regrow(); h.emit(); }),
    ]),
    slider('Far: every nth frond', p.detail.farEvery, [1, 4, 1], set(p.detail, 'farEvery')),
    slider('Stalk sides', p.detail.stalkSides, [3, 10, 1], set(p.detail, 'stalkSides')),
    slider(royal ? 'Crownshaft sides' : 'Knob sides', p.detail.footSides, [4, 24, 1], set(p.detail, 'footSides')),
    !royal && slider('Nut sides', p.detail.nutSides, [3, 16, 1], set(p.detail, 'nutSides')),
    sub('Stem sides', [
      slider('Near and middle', p.detail.stemSides[0], [3, 24, 1], (v) => { p.detail.stemSides[0] = v; h.regrow(); h.emit(); }),
      slider('Far', p.detail.stemSides[1], [3, 12, 1], (v) => { p.detail.stemSides[1] = v; h.regrow(); h.emit(); }),
    ]),
    note('The game draws the near crown with the middle stem close up, the middle crown out to about 110 m on High.', { inline: true }),
  ], { tone: 'plain', open: false }));
  return out;
}
