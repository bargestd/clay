// A model's materials as the model editor shows and changes them. A hand-built model's look is in each material's NAME
// (blender/lib/accra.py; read by src/gen/landmark.ts parseLook): op_<finish>_<rrggbb>[_r..][_m..][_w..] a solid finish,
// gl_<rrggbb>_<refl>[_rooms] mirror glass, cg_<rrggbb>_<opacity> clear glass, mu_<tile> a mural's tile. Here a name is
// taken apart into what the panel edits and put together again, and turned into the bytes the game's materials read
// (parseLook itself, so the editor draws what the game will).
import { FIN, ROUGH, parseLook, type Look } from '../../gen/landmark';

import { GLASSES, isGlass, type MaterialSpec } from '../../render/surfaceMaterial';
export type LookKind = 'solid' | 'glass' | 'clear' | 'mural';

export interface LookSpec {
  kind: LookKind;
  /** solid: the finish (FINISHES) */
  finish: string;
  /** #rrggbb */
  colour: string;
  /** solid: 0..1, null: the finish's own */
  rough: number | null;
  metal: number | null;
  /** solid: how weathered, 0..1 (null: 0.3, the reader's) */
  wear: number | null;
  /** glass: how much it mirrors, 0..1; and whether lit rooms show behind it at night */
  refl: number;
  rooms: boolean;
  /** clear glass: how solid it is face on, 0..1 */
  opacity: number;
  /** mural: its tile in the atlas (0..15) */
  tile: number;
}

/** the finishes a solid material can have, as the panel lists them (the game's ids: src/gen/landmark.ts FIN) */
export const FINISHES: readonly { id: string; name: string; hint: string }[] = [
  { id: 'render', name: 'Render', hint: 'Painted plaster: most walls' },
  { id: 'concrete', name: 'Concrete', hint: 'Cast concrete, weathered' },
  { id: 'precast', name: 'Precast', hint: 'Precast panels and kerbs' },
  { id: 'stone', name: 'Stone', hint: 'Dressed stone, cladding' },
  { id: 'tile', name: 'Tile', hint: 'Glazed or roof tiles' },
  { id: 'brick', name: 'Brick', hint: 'Brickwork' },
  { id: 'panel', name: 'Panel', hint: 'Flat cladding boards' },
  { id: 'acp', name: 'Aluminium panel', hint: 'Composite panels, glossy' },
  { id: 'metal', name: 'Metal', hint: 'Steel, rails, frames' },
  { id: 'ribbed', name: 'Ribbed sheet', hint: 'Corrugated roofing' },
  { id: 'zinc', name: 'Zinc', hint: 'Corrugated zinc roofing: its ridges run up the slope it lies on' },
  { id: 'thatch', name: 'Thatch', hint: 'Straw thatch in courses, on a sloping face (La-Palm\'s roofs). Seen as straw in the game, plain in the studio; it draws the surface only, not a fringe or a cut edge' },
  { id: 'bamboo', name: 'Bamboo', hint: 'Bamboo canes side by side, up the face' },
  { id: 'louvre', name: 'Louvres', hint: 'Slatted screens' },
  { id: 'glassy', name: 'Glazing (solid)', hint: 'Windows drawn solid: curtains, frosted glass' },
  { id: 'wood', name: 'Timber', hint: 'Planks and boards' },
  { id: 'pitch', name: 'Stone pitching', hint: 'Rubble set in a bank' },
  { id: 'gravel', name: 'Crushed rock', hint: 'Loose stones on a bank' },
  { id: 'soil', name: 'Bare earth', hint: 'Ground with its grass taken off, in its colour' },
  { id: 'turf', name: 'Turf', hint: 'Rough grass' },
  { id: 'lawn', name: 'Lawn', hint: 'Mown grass' },
  { id: 'lamp', name: 'Lamp', hint: 'Lit at night' },
  { id: 'lit', name: 'Floodlit', hint: 'A monument lit by floodlights at night' },
];

const hex6 = (h: string | undefined, d: string) => (h && /^[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : d);
const pct = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100);

/** a material's name taken apart (a name that says nothing: plain grey render) */
export function specOf(name: string): LookSpec {
  const p = name.split('_');
  const base: LookSpec = { kind: 'solid', finish: 'render', colour: '#cccccc', rough: null, metal: null, wear: null, refl: 0.45, rooms: false, opacity: 0.14, tile: 0 };
  if (p[0] === 'gl') return { ...base, kind: 'glass', colour: `#${hex6(p[1], '445566')}`, refl: Number(p[2] ?? 45) / 100, rooms: p.includes('rooms') };
  if (p[0] === 'cg') return { ...base, kind: 'clear', colour: `#${hex6(p[1], 'd3e8dc')}`, opacity: Number(p[2] ?? 14) / 100 };
  if (p[0] === 'mu') return { ...base, kind: 'mural', colour: '#ffffff', tile: Math.min(15, Math.max(0, Number(p[1]) | 0)) };
  const s: LookSpec = { ...base, finish: p[1] in FIN ? p[1] : 'render', colour: `#${hex6(p[2], 'cccccc')}` };
  for (const t of p.slice(3)) {
    const v = Number(t.slice(1)) / 100;
    if (!Number.isFinite(v)) continue;
    if (t[0] === 'r') s.rough = v; else if (t[0] === 'm') s.metal = v; else if (t[0] === 'w') s.wear = v;
  }
  return s;
}

/** the name that says `s` */
export function nameOf(s: LookSpec): string {
  const c = s.colour.replace('#', '').toLowerCase();
  if (s.kind === 'glass') return `gl_${c}_${pct(s.refl)}${s.rooms ? '_rooms' : ''}`;
  if (s.kind === 'clear') return `cg_${c}_${pct(s.opacity)}`;
  if (s.kind === 'mural') return `mu_${s.tile}`;
  return `op_${s.finish}_${c}${s.rough !== null ? `_r${pct(s.rough)}` : ''}${s.metal !== null ? `_m${pct(s.metal)}` : ''}${s.wear !== null ? `_w${pct(s.wear)}` : ''}`;
}

/** how rough and how metallic a solid material is (its own numbers, else its finish's) */
export function roughMetal(s: LookSpec): [number, number] {
  const [r, m] = ROUGH[s.finish] ?? [0.8, 0];
  return [s.rough ?? r, s.metal ?? m];
}

/** what a material is called in the panel: "Render, cream" is not attempted; its finish and its colour's hex */
export function labelOf(name: string): string {
  const s = specOf(name);
  if (s.kind === 'glass') return `Glass${s.rooms ? ', rooms' : ''}`;
  if (s.kind === 'clear') return 'Clear glass';
  if (s.kind === 'mural') return `Mural ${s.tile + 1}`;
  return FINISHES.find((f) => f.id === s.finish)?.name ?? s.finish;
}

/** which of the game's three draws a material is in: 0 solid, 1 mirror glass, 2 clear glass */
export const classOf = (look: Look): 0 | 1 | 2 => (look.glass ? 1 : look.clear ? 2 : 0);

const cache = new Map<string, Look>();
/** the game's own reading of a material's name (cached: a model has a few dozen) */
export function lookOf(name: string): Look {
  let l = cache.get(name);
  if (!l) { l = parseLook(name); cache.set(name, l); if (cache.size > 4096) cache.clear(); }
  return l;
}

/** new materials the panel offers, by what they are for */
export const STARTERS: readonly { name: string; look: string }[] = [
  { name: 'White render', look: 'op_render_f0ede4_r75_w25' },
  { name: 'Cream render', look: 'op_render_e3d6b4_r75_w30' },
  { name: 'Grey concrete', look: 'op_concrete_a9a49a_r92_w45' },
  { name: 'Dark concrete', look: 'op_concrete_5e5a54_r95_w60' },
  { name: 'Red brick', look: 'op_brick_9a4b36_r85_w35' },
  { name: 'Sandstone', look: 'op_stone_cbbf9f_r85_w35' },
  { name: 'Roof tile', look: 'op_tile_b5704f_r85_w35' },
  { name: 'Roofing sheet', look: 'op_ribbed_7d868c_r50_m40_w30' },
  { name: 'Zinc roof', look: 'op_zinc_a5bfcb_r55_m20_w22' },
  { name: 'Thatch roof', look: 'op_thatch_b59a6a_r95_m0_w40' },
  { name: 'Bamboo', look: 'op_bamboo_cda062_w25' },
  { name: 'Steel', look: 'op_metal_9aa0a4_r45_m70' },
  { name: 'Black metal', look: 'op_metal_1c1d1f_r40_m30' },
  { name: 'Timber', look: 'op_wood_8a6a45_r70_w30' },
  { name: 'Lawn', look: 'op_lawn_4d7a35_r95_w10' },
  { name: 'Blue glass', look: 'gl_3b5a78_45' },
  { name: 'Green glass', look: 'gl_3f5a52_45' },
  { name: 'Dark glass', look: 'gl_22282e_55' },
  { name: 'Clear glass', look: 'cg_d3e8dc_14' },
  { name: 'Lamp', look: 'op_lamp_eef3ff' },
];

// ---- the look panel's form (src/editor/ui/look/LookPanel.tsx, the vehicles window's): a hand-built model's material
// seen as a surface material, and a surface material chosen there said in a hand-built model's terms (its finish kept)
const SOLID: Omit<MaterialSpec, 'name' | 'colour'> = { preset: '', rough: 0.8, metal: 0, coat: 0, reflect: 0, clear: 1, glow: 0, pattern: 0, scale: 0.01, rotate: 0, relief: 1, contrast: 1 };
export function toMaterial(name: string): MaterialSpec {
  const s = specOf(name), [r, m] = roughMetal(s);
  if (s.kind === 'glass') return { ...SOLID, name: labelOf(name), preset: GLASSES[0].id, colour: s.colour, rough: 0.05, reflect: s.refl, clear: 0.35 };
  if (s.kind === 'clear') return { ...SOLID, name: labelOf(name), preset: GLASSES[0].id, colour: s.colour, rough: 0.05, reflect: 0.5, clear: 1 - s.opacity };
  return { ...SOLID, name: labelOf(name), colour: s.kind === 'mural' ? '#b8a48c' : s.colour, rough: r, metal: m };
}
/** `m` as the panel has it now, in the terms of the material `was` it was made from */
export function fromMaterial(m: MaterialSpec, was: LookSpec): LookSpec {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (isGlass(m)) return was.kind === 'glass' ? { ...was, colour: m.colour, refl: clamp(m.reflect, 0, 1) } : { ...was, kind: 'clear', colour: m.colour, opacity: clamp(1 - m.clear, 0.02, 0.9) };
  return { ...was, kind: 'solid', colour: m.colour, rough: clamp(m.rough, 0, 1), metal: clamp(m.metal, 0, 1) };
}
