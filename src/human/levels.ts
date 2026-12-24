// The street's levels on the main thread (ADR-0014; wasm/accra-human/src/levels.rs; tools/human/levels.mjs). A level
// vertex is one of the editor's render vertices, so:
// - the editor previews a level on the body's own buffers: the level's triangles written in render vertices
//   (renderIndex), every attribute the editor has (the drag's slopes, the expressions' lists, the base layer's field,
//   the hair's paint) carried at no cost;
// - the far level (no UVs, PROMPT §11.1: colour per vertex) takes its colours from the person's tones (farColours):
//   the skin's (the face's on the face), the hair's on the scalp when the head has hair, the brows and lips left to the
//   skin. The base layer is drawn over it under 18 as at every level (PROMPT §2): at runtime its knit's colour is
//   written into these colours where its field covers (farColours' `layer`), so it costs nothing there either.
import { hairBaseColor } from '../hair/vendor/hair/color';
import type { HairColor } from '../hair/vendor/hair/style';
import type { LevelTopology } from './protocol';
import { figureRs } from './figureWasm';

export const LEVEL_NAMES = ['close', 'near', 'middle', 'far'] as const;
export type LevelName = (typeof LEVEL_NAMES)[number];

/** a level's triangles in the editor's render vertices */
export function renderIndex(l: LevelTopology): Uint32Array {
  const out = new Uint32Array(l.index.length);
  for (let i = 0; i < out.length; i++) out[i] = l.render[l.index[i]];
  return out;
}

/** the triangles a level draws for one person: the body, the eyes, one lash set, the teeth and tongue (not a baby's) */
export function levelTriangles(l: LevelTopology, parts: { id: string; kind: string }[], lashes: string | null, teeth: boolean): number {
  let t = 0;
  for (const g of l.groups) {
    const p = g.part < 0 ? null : parts[g.part];
    if (p?.kind === 'lashes' && p.id !== lashes) continue;
    if ((p?.kind === 'teeth' || p?.kind === 'tongue') && !teeth) continue;
    t += g.count / 3;
  }
  return t;
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** the hair's albedo as his head material paints the scalp (headMaterial.ts: the base colour lifted, greyed by age) */
export function scalpRgb(c: HairColor): [number, number, number] {
  const b = hairBaseColor(c), g = Math.max(0, Math.min(1, c.grey)) * 0.75, grey = [0.46, 0.45, 0.43];
  return [0, 1, 2].map((i) => (b[i] ** 0.7 * 0.75) * (1 - g) + grey[i] * g) as [number, number, number];
}

export interface FarLook {
  /** the skin's tone, sRGB 0..1: the body's and the face's (skin.ts skinRgb) */
  body: number[];
  face: number[];
  /** the head's hair (null: none, or a shaved head) */
  hair: HairColor | null;
  /** the base layer (under 18): its field per base vertex, its iso and its knit's linear colour */
  layer?: { field: Float32Array; iso: number; rgb: number[] } | null;
}

/** each render vertex's colour (linear RGB, 3 a vertex) for the far level: `src` each render vertex's base vertex,
 *  `labels` each base vertex's region (contract.ts BODY_REGIONS: 0 the scalp, 1 the face); a part's vertices (past the
 *  labels) take the skin's */
export function farColours(src: Uint32Array, labels: Uint8Array, look: FarLook, out: Float32Array = new Float32Array(3 * src.length)): Float32Array {
  // (the loop in Rust, accra-figure misc.rs far_colours, the same to the bit: 0.070 -> 0.055 ms in Chrome; the tones
  // made here; with the base layer's colour, before the crate is in and under `?figure=ts`, the TypeScript below)
  const rs = look.layer ? null : figureRs();
  if (rs) {
    out.set(rs.far_colours(src, labels, Float64Array.from(look.body.map(lin)), Float64Array.from(look.face.map(lin)),
      look.hair ? Float64Array.from(scalpRgb(look.hair)) : new Float64Array(0), Math.min(out.length, 3 * src.length)));
    return out;
  }
  return farColoursTs(src, labels, look, out);
}
export function farColoursTs(src: Uint32Array, labels: Uint8Array, look: FarLook, out: Float32Array = new Float32Array(3 * src.length)): Float32Array {
  const body = look.body.map(lin), face = look.face.map(lin), hair = look.hair ? scalpRgb(look.hair) : null;
  for (let r = 0; r < src.length; r++) {
    const v = src[r], label = v < labels.length ? labels[v] : 255;
    let c = label === 1 ? face : label === 0 && hair ? hair : body;
    if (look.layer && v < look.layer.field.length && look.layer.field[v] >= look.layer.iso) c = look.layer.rgb;
    out[3 * r] = c[0]; out[3 * r + 1] = c[1]; out[3 * r + 2] = c[2];
  }
  return out;
}
