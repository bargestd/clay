// A palm's options (Kobina, 12 Dec 2026, on the palms having no settings in the playground: "add them and add check
// other regular tree options you can add"): the preset the plant playground edits and saves
// (tools/veg/plants/palms/<kit>.json), and the flat array palm.rs reads (wasm/accra-trees palm.rs `O_*`: web.rs
// `grow_palm` in the playground, the bake's models.txt line after `palm`, tools/veg/treebake.mjs). One place, read by the
// playground (tools/veg/palms.ts), the bake and the playground's Save (tools/veg/palmserve.ts): the palm the playground
// grows is the palm the game gets. Node reads this file as it is (types stripped): keep it to erasable syntax.
//
// Two kinds of setting:
//  - its shape (everything but `wind`, `look` and `bark.tint`): grown by palm.rs, into the game by the palms' bake
//    (SCRATCH=... node tools/veg/kits/palmsplice.mjs, then the impostors);
//  - its look in the game's shaders (`wind`, `look`, `bark.tint`): written on Save to src/veg/palms.gen.ts, which the
//    game's model table reads (src/render/vegetation.ts rows 4, 9, 10 and 11), no bake needed. The stem's neck is both:
//    palm.rs grows the palm's own stem with it, the game's shader curves a placement's lean with it.

/** the kits a palm is dressed in, by its id in the game (tools/veg/kits/kits.mjs PALM_KITS) */
export const PALM_KIT: Record<string, string> = { palm: 'coconut', royal: 'royal' };

export interface PalmPreset {
  kind: 'coconut' | 'royal';
  seed: number;
  /** the stem: its height (m, to the crown's foot), girth (radius at the foot, m), how much narrower at its top (a share of
   *  the girth), the royal's swelling in its middle (a share), how far its top stands out from its foot (m), the share of
   *  it at the top that curves back up to upright under the crown (12 Dec 2026), how far it wanders side to side (m) */
  stem: { height: number; girth: number; taper: number; swell: number; bow: number; neck: number; gnarl: number };
  /** the foot: how much wider at the ground (a share), over what height (m), its lobes round and how far they stand out */
  foot: { flare: number; flareHeight: number; lobes: number; lobeStrength: number };
  /** the roots: the fringe lying on the soil (how many, the longest's reach in m, their girth x), the mound (how many, its
   *  reach x) */
  roots: { fringe: number; reach: number; thickness: number; mound: number; moundReach: number };
  /** the crown: fronds, of them dead (the coconut's), their length (m), how far they arch over, the youngest's and the
   *  oldest's angle from level (deg), the leaflets' reach x, the bare stalk's share of a frond, its girth at the foot
   *  (m), how far the leaflets hang x, how far each frond strays from the golden angle (rad) */
  crown: { fronds: number; dead: number; length: number; arch: number; rise: number; fall: number; leaflets: number;
    stalk: number; stalkGirth: number; hang: number; scatter: number;
    /** the royal's yellowing fronds, the next oldest after its dead ones (12 Dec 2026: from its 11 m model) */
    semi: number };
  /** the crown's foot: the coconut's knob (its height x and width x) or the royal's crownshaft (its length a share of the
   *  stem, its width x) and spear (its length a share of the stem, its girth a share of the stem's top) */
  crownFoot: { length: number; width: number; spear: number; spearGirth: number };
  /** the coconuts: bunches, nuts in a bunch (fewest, most), their size x, how many of the bunches are green */
  nuts: { bunches: number; fewest: number; most: number; size: number; green: number };
  /** the bark: its tint (the game's shader, sRGB), the length up the stem a picture covers (m; 0: the kit's own) */
  bark: { tint: number; rings: number };
  /** the wind in the game's shader (vegetation.ts palmSwing), each x of what it was tuned to (12 Dec 2026): the fronds'
   *  steady turn with the wind, their beat about it, how fast they beat, and how much the gusts come and go (0..1) */
  wind: { swing: number; flutter: number; beat: number; gusts: number };
  /** its look in the game's shader (12 Dec 2026): the share of its trees that wear its second bark (the coconut's: the
   *  Coconut Palm Pack's), its leaves' roughness (lower is glossier) */
  look: { bark2: number; gloss: number };
  /** detail: rows along a frond (near, middle, far), every how many fronds far off, sides of a stalk, of the crown's foot
   *  and of a nut near, and of the stem (middle, far) */
  detail: { rows: [number, number, number]; farEvery: number; stalkSides: number; footSides: number; nutSides: number; stemSides: [number, number] };
  /** saved from the playground */
  edited?: boolean;
}

/** the slots of the flat array, in palm.rs's order (`O_*`) */
type Get = (p: PalmPreset) => number;
const SLOTS: [string, Get][] = [
  ['kind', (p) => (p.kind === 'royal' ? 1 : 0)], ['seed', (p) => p.seed],
  ['height', (p) => p.stem.height], ['girth', (p) => p.stem.girth], ['taper', (p) => p.stem.taper], ['swell', (p) => p.stem.swell], ['bow', (p) => p.stem.bow],
  ['flare', (p) => p.foot.flare], ['flareH', (p) => p.foot.flareHeight], ['lobes', (p) => p.foot.lobes], ['lobeAmp', (p) => p.foot.lobeStrength],
  ['roots', (p) => p.roots.fringe], ['rootReach', (p) => p.roots.reach], ['rootThick', (p) => p.roots.thickness], ['mound', (p) => p.roots.mound], ['moundReach', (p) => p.roots.moundReach],
  ['fronds', (p) => p.crown.fronds], ['dead', (p) => p.crown.dead], ['frondLen', (p) => p.crown.length], ['droop', (p) => p.crown.arch],
  ['rise', (p) => p.crown.rise], ['fall', (p) => p.crown.fall], ['leaflet', (p) => p.crown.leaflets], ['stalk', (p) => p.crown.stalk],
  ['stalkR', (p) => p.crown.stalkGirth], ['hang', (p) => p.crown.hang], ['scatter', (p) => p.crown.scatter],
  ['footLen', (p) => p.crownFoot.length], ['footW', (p) => p.crownFoot.width], ['spearLen', (p) => p.crownFoot.spear], ['spearW', (p) => p.crownFoot.spearGirth],
  ['bunches', (p) => p.nuts.bunches], ['nutsLo', (p) => p.nuts.fewest], ['nutsHi', (p) => p.nuts.most], ['nutSize', (p) => p.nuts.size], ['green', (p) => p.nuts.green],
  ['tile', (p) => p.bark.rings],
  ['rowsNear', (p) => p.detail.rows[0]], ['rowsMid', (p) => p.detail.rows[1]], ['rowsFar', (p) => p.detail.rows[2]], ['farEvery', (p) => p.detail.farEvery],
  ['stalkSides', (p) => p.detail.stalkSides], ['footSides', (p) => p.detail.footSides], ['nutSides', (p) => p.detail.nutSides],
  ['stemSidesMid', (p) => p.detail.stemSides[0]], ['stemSidesFar', (p) => p.detail.stemSides[1]],
  ['neck', (p) => p.stem.neck], ['gnarl', (p) => p.stem.gnarl], ['semi', (p) => p.crown.semi],
];
/** palm.rs O_N */
export const PALM_N = SLOTS.length;

/** the flat array palm.rs reads */
export function palmFlat(p: PalmPreset): Float32Array {
  const a = new Float32Array(PALM_N);
  SLOTS.forEach(([, g], i) => { a[i] = g(p); });
  return a;
}

/** a preset from palm.rs's defaults (web.rs `palm_defaults`: the palm as grown before it had options), its shader
 *  settings at what they were tuned to */
export function palmPreset(a: ArrayLike<number>): PalmPreset {
  const v = (k: string) => a[SLOTS.findIndex((s) => s[0] === k)];
  return {
    kind: v('kind') >= 0.5 ? 'royal' : 'coconut', seed: v('seed'),
    stem: { height: v('height'), girth: v('girth'), taper: v('taper'), swell: v('swell'), bow: v('bow'), neck: v('neck'), gnarl: v('gnarl') },
    foot: { flare: v('flare'), flareHeight: v('flareH'), lobes: v('lobes'), lobeStrength: v('lobeAmp') },
    roots: { fringe: v('roots'), reach: v('rootReach'), thickness: v('rootThick'), mound: v('mound'), moundReach: v('moundReach') },
    crown: { fronds: v('fronds'), dead: v('dead'), length: v('frondLen'), arch: v('droop'), rise: v('rise'), fall: v('fall'), leaflets: v('leaflet'),
      stalk: v('stalk'), stalkGirth: v('stalkR'), hang: v('hang'), scatter: v('scatter'), semi: v('semi') },
    crownFoot: { length: v('footLen'), width: v('footW'), spear: v('spearLen'), spearGirth: v('spearW') },
    nuts: { bunches: v('bunches'), fewest: v('nutsLo'), most: v('nutsHi'), size: v('nutSize'), green: v('green') },
    bark: { tint: 0xffffff, rings: v('tile') },
    wind: { ...WIND },
    look: { ...LOOK },
    detail: { rows: [v('rowsNear'), v('rowsMid'), v('rowsFar')], farEvery: v('farEvery'), stalkSides: v('stalkSides'), footSides: v('footSides'),
      nutSides: v('nutSides'), stemSides: [v('stemSidesMid'), v('stemSidesFar')] },
  };
}

/** the wind as tuned (12 Dec 2026): the game's palmSwing at these is the palmSwing it was */
export const WIND = { swing: 1, flutter: 1, beat: 1, gusts: 0.4 };
/** the look as set (12 Dec 2026; src/render/vegetation.ts PALM_BARK2, PALM_GLOSS): half the coconuts in the pack's bark,
 *  the leaves as glossy as the evolveduk coconut's (its fronds' roughness map: 0.555) */
export const LOOK = { bark2: 0.5, gloss: 0.55 };

/** an sRGB colour as the game's linear (tools/veg/treebake.mjs `lin`, the same rounding) */
export const lin = (hex: number) => [16, 8, 0].map((s) => +((((hex >> s) & 255) / 255) ** 2.2).toFixed(4));

/** the shader settings of the palms (src/veg/palms.gen.ts), by the game's model name (palm, royal) */
export function palmLookSource(presets: Record<string, PalmPreset | undefined>): string {
  const rows = Object.entries(PALM_KIT).map(([id, kit]) => {
    const p = presets[kit];
    const w = { ...WIND, ...(p?.wind ?? {}) }, l = { ...LOOK, ...(p?.look ?? {}) }, f = (x: number) => +x.toFixed(4);
    const neck = p?.stem.neck ?? (kit === 'royal' ? 0.3 : 0.45);
    return `  ${id}: { swing: [${[w.swing, w.flutter, w.beat, w.gusts].map(f).join(', ')}], barkTint: [${lin(p?.bark.tint ?? 0xffffff).join(', ')}], ` +
      `bark2: ${f(l.bark2)}, gloss: ${f(l.gloss)}, neck: ${f(neck)} },`;
  });
  return `// Written by the plant playground's Save (tools/veg/palmserve.ts) from the palms' presets (tools/veg/plants/palms/*.json):
// the palms' settings that are the game shader's, not their shape (src/render/vegetation.ts reads them into its model
// table). Do not edit: change them in the playground (tools/veg/plants.html?subject=palm:coconut).
/** by the game's model name: the fronds' swing in the wind (x the steady turn, x the beat, x how fast it beats, how much
 *  the gusts come and go: tools/veg/palmopts.ts WIND as tuned), the bark's tint (linear), the share of its trees in its
 *  second bark, its leaves' roughness, its neck (the share of its stem at the top a placement's lean curves back up) */
export const PALM_LOOK: Record<string, { swing: readonly [number, number, number, number]; barkTint: readonly [number, number, number];
  bark2?: number; gloss?: number; neck?: number }> = {
${rows.join('\n')}
};
`;
}
