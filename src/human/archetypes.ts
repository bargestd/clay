// The crowd's archetype variants and the identity row (PROMPT §11.2, ADR-0002, ADR-0014; tools/human/archetypes.mjs
// makes them): the pack's archetypes.json (each variant's DNA, its share of the population, its people's scale and
// build, and the row's distribution) and identity.bin (each variant's basis at the near and middle levels).
//
// A street person is a variant baked to every level (one draw a variant a level), varied per person in the vertex
// stage by what Clay's people shader already does (`scale`, `build`, the face row, the hair) and by the identity row:
// the first k of the person's coefficients times the variant's basis, added to the rest before skinning and before
// `build`. Near applies k; middle the body's alone (the first two, ORDER); far none. k is Quality's identityRowK.
import type { HumanDNA } from './dna.gen';

export const ORDER = ['body1', 'body2', 'face1', 'face2', 'body3', 'body4', 'face3', 'face4'] as const;

export interface Variant {
  id: string;
  sex: 'f' | 'm';
  band: 'child' | 'teen' | 'adult' | 'older';
  ages: [number, number];
  /** its share of the population it was made from */
  weight: number;
  members: number;
  dna: HumanDNA;
  scale: { mean: number; sd: number };
  build: { mean: number; sd: number; min: number; max: number };
  /** the row's coefficients over its members (metres along each unit basis vector): mean, sd, covariance */
  row: { mean: number[]; sd: number[]; cov: number[][] };
}

export interface Archetypes {
  version: number;
  kmax: number;
  order: string[];
  levels: { near: { vertices: number }; middle: { vertices: number } };
  variants: Variant[];
}

export interface IdentityBasis {
  kmax: number;
  /** [variant][level 0 near, 1 middle]: kmax planes of 3 per vertex (half floats as stored: a half-float texture's data) */
  planes: Uint16Array[][];
  vertices: [number, number];
}

const BANDS = ['child', 'teen', 'adult', 'older'] as const;

/** identity.bin: "HIDR", u16 version, variants, levels, kmax; u32 vertices a level; then the planes */
export function parseIdentity(buf: ArrayBuffer): IdentityBasis {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'HIDR') throw new Error('identity.bin: not HIDR');
  const version = dv.getUint16(4, true), variants = dv.getUint16(6, true), levels = dv.getUint16(8, true), kmax = dv.getUint16(10, true);
  if (version !== 1 || levels !== 2) throw new Error(`identity.bin: version ${version}, ${levels} levels`);
  const vertices: [number, number] = [dv.getUint32(12, true), dv.getUint32(16, true)];
  let off = 20;
  const planes: Uint16Array[][] = [];
  for (let v = 0; v < variants; v++) {
    const row: Uint16Array[] = [];
    for (let l = 0; l < 2; l++) {
      const n = kmax * vertices[l] * 3;
      row.push(new Uint16Array(buf.slice(off, off + 2 * n)));
      off += 2 * n;
    }
    planes.push(row);
  }
  if (off !== buf.byteLength) throw new Error(`identity.bin: ${buf.byteLength - off} bytes left over`);
  return { kmax, planes, vertices };
}

export async function loadArchetypes(packUrl: string): Promise<{ archetypes: Archetypes; basis: IdentityBasis } | null> {
  const at = new URL(packUrl || '/', location.href);
  const [j, b] = await Promise.all([fetch(new URL('archetypes.json', at)), fetch(new URL('identity.bin', at))]);
  if (!j.ok || !b.ok) return null;
  const archetypes = (await j.json()) as Archetypes, basis = parseIdentity(await b.arrayBuffer());
  if (basis.planes.length !== archetypes.variants.length || basis.kmax !== archetypes.kmax) throw new Error('archetypes.json and identity.bin disagree');
  return { archetypes, basis };
}

/** a child's or a teen's variant: its meshes carry the base layer at every level (src/human/street.ts; PROMPT §2) */
export function isMinorVariant(v: Variant): boolean {
  return v.band === 'child' || v.band === 'teen' || v.ages[0] < 18;
}

/** the variants a preset draws, when it allows fewer than the pack has: first the largest adult's and the largest
 *  child's or teen's of each sex (so a person under 18 always has a variant with the base layer, variantOf, and no one
 *  is drawn on the other sex's while an age band can give), then by share, so a dropped variant's people go to the
 *  nearest kept one */
export function pickVariants(vs: readonly Variant[], count: number): Variant[] {
  if (count >= vs.length) return [...vs];
  const bySize = [...vs].sort((a, b) => b.weight - a.weight);
  const firstOf = (minor: boolean) => (['f', 'm'] as const).map((s) => bySize.find((v) => v.sex === s && isMinorVariant(v) === minor));
  const first = [...firstOf(false), ...firstOf(true)].filter((v): v is Variant => !!v);
  const kept = [...first.slice(0, count)];
  for (const v of bySize) if (kept.length < count && !kept.includes(v)) kept.push(v);
  return vs.filter((v) => kept.includes(v));
}

/** a person's variant among those drawn: their sex's in their age's band, else the nearest band's, else the other
 *  sex's nearest; within a band, the one whose ages hold them (then the largest). A person under 18 only ever on a
 *  child's or teen's variant (the base layer is in its meshes, PROMPT §2), an adult only on an adult's: with none
 *  drawn for them, an error, never the other kind */
export function variantOf(vs: readonly Variant[], sex: number, age: number): Variant {
  const s = sex >= 0.5 ? 'm' : 'f', band = age < 13 ? 0 : age < 18 ? 1 : age < 45 ? 2 : 3;
  const pool = vs.filter((v) => isMinorVariant(v) === age < 18);
  if (!pool.length) throw new Error(`no ${age < 18 ? "child's or teen's" : "adult's"} variant drawn for a person of ${age}`);
  let best: Variant = pool[0], score = Infinity;
  for (const v of pool) {
    const d = Math.abs(BANDS.indexOf(v.band) - band) * 2 + (v.sex === s ? 0 : 5) + (age >= v.ages[0] && age <= v.ages[1] ? 0 : 0.5) - v.weight;
    if (d < score) { score = d; best = v; }
  }
  return best;
}

/** a seeded row from a variant's distribution (the coefficients' covariance, by its Cholesky factor), the first k */
export function sampleRow(v: Variant, k: number, rnd: () => number): Float32Array {
  const n = v.row.mean.length, L = cholesky(v.row.cov), z = new Float64Array(n), out = new Float32Array(k);
  for (let i = 0; i < n; i++) z[i] = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  for (let i = 0; i < k; i++) {
    let x = v.row.mean[i];
    for (let j = 0; j <= i; j++) x += L[i][j] * z[j];
    out[i] = x;
  }
  return out;
}

function cholesky(a: number[][]): number[][] {
  const n = a.length, L = a.map(() => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = a[i][j];
    for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
  }
  return L;
}
