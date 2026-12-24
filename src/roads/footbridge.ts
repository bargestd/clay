// The footbridges: the city's six designs with their settings, and what each site has of them. Built in the structures
// worker (./footbridgeBuild.ts, wasm/accra-structs footbridge.rs). What is really there, with pictures and sizes:
// docs/research/footbridges/README.md. In a bridge's own axes u runs along the main span and v to its left.
import type { FootbridgeMeshes } from '../gen/structs';
import { concreteOf, defaultConcrete, type ConcreteLook, type ConcKind } from '../surface/look';
import type { FootbridgeSet, FootbridgeSite, FootbridgeStyle, FootbridgeWay, StructureEdit } from './types';

export type StructureMeshes = FootbridgeMeshes;

type Rail = NonNullable<FootbridgeSet['rail']>;
type Pier = NonNullable<FootbridgeSet['pier']>;

interface Design {
  label: string;
  /** where it stands in the city */
  where: string;
  steel: boolean;
  /** the walking surface over the road (m), and the deck's, stairs' and ramps' widths */
  deckH: number; width: number; stairW: number; rampW: number;
  rail: Rail;
  pier: Pier;
  paint: string;
  /** has a ramp at each end where the map shows none */
  ramps: boolean;
}

export const DESIGNS: Readonly<Record<FootbridgeStyle, Design>> = {
  arch: { label: 'Steel arch', where: 'Mallam, Tetteh Quarshie, Shiashie', steel: true, deckH: 6.2, width: 3.4, stairW: 2.8, rampW: 2.8, rail: 'bars', pier: 'tower', paint: '#bdbeb9', ramps: true },
  truss: { label: 'Steel truss', where: 'Abeka-Lapaz, Tetegu', steel: true, deckH: 6.2, width: 3.4, stairW: 4, rampW: 2.6, rail: 'bars', pier: 'vase', paint: '#908d89', ramps: true },
  steel: { label: 'Steel beams', where: 'Kaneshie', steel: true, deckH: 5.9, width: 3.4, stairW: 2.2, rampW: 2.2, rail: 'bars', pier: 'legs', paint: '#b3afa3', ramps: false },
  girder: { label: 'Concrete girders', where: 'N1, Madina to Adenta', steel: false, deckH: 6.4, width: 3.2, stairW: 2.5, rampW: 2.9, rail: 'bars', pier: 'hammer', paint: '#949390', ramps: false },
  slim: { label: 'Slim concrete, curved ramps', where: 'Achimota to Ofankor', steel: false, deckH: 6.9, width: 3, stairW: 2.2, rampW: 2.6, rail: 'lines', pier: 'round', paint: '#878683', ramps: true },
  box: { label: 'Concrete box girder', where: 'Tema interchange', steel: false, deckH: 6.8, width: 3, stairW: 4, rampW: 3, rail: 'bars', pier: 'round', paint: '#9b9997', ramps: true },
};
/** the numbers the builder knows them by (wasm/accra-structs footbridge.rs) */
export const STYLES: FootbridgeStyle[] = ['arch', 'truss', 'steel', 'girder', 'slim', 'box'];
export const WAYS: FootbridgeWay[] = ['none', 'left', 'right', 'both', 'out', 'map'];
export const RAILS: Rail[] = ['bars', 'lines', 'mesh'];
export const PIERS: (Pier | null)[] = [null, 'hammer', 'round', 'vase', 'tower', 'legs', 'box'];

/** a footbridge's settings, all of them */
export interface FootbridgeParams extends Required<Omit<FootbridgeSet, 'stairs' | 'ramp'>> {
  style: FootbridgeStyle;
  deckH: number;
  scale: [number, number, number];
  stairs: [FootbridgeWay, FootbridgeWay];
  ramp: [FootbridgeWay, FootbridgeWay];
  look: ConcreteLook;
}

/** the concretes a footbridge with no look of its own may be of */
const KINDS: readonly ConcKind[] = ['formwork', 'fence', 'formwork', 'precast'];
/** a footbridge's concrete with nothing set: drawn from its id, as a bridge's is */
export const footbridgeConcrete = (id: string): ConcreteLook => defaultConcrete(id, KINDS);

/** does the map have this kind of way up at this end */
export const onMap = (site: FootbridgeSite, end: 0 | 1, kind: 'stairs' | 'ramp'): boolean => site.ways.some((w) => w.end === end && w.kind === kind);

export function footbridgeParams(site: FootbridgeSite, id: string, e?: StructureEdit): FootbridgeParams {
  const style = e?.style ?? site.style, d = DESIGNS[style], f = e?.footbridge ?? {};
  // an end that is not set: what the map has there, else stairs to the left and, on a design that has them, a ramp to the right
  const ramp = ([0, 1] as const).map((k) => f.ramp?.[k] ?? (onMap(site, k, 'ramp') ? 'map' : d.ramps ? 'right' : 'none')) as [FootbridgeWay, FootbridgeWay];
  const stairs = ([0, 1] as const).map((k) => f.stairs?.[k] ?? (onMap(site, k, 'stairs') ? 'map' : onMap(site, k, 'ramp') ? 'none' : 'left')) as [FootbridgeWay, FootbridgeWay];
  return {
    style, deckH: e?.deckH ?? d.deckH, scale: e?.scale ?? [1, 1, 1], stairs, ramp, legs: f.legs ?? 2, slope: f.slope ?? 8,
    width: f.width ?? d.width, stairW: f.stairW ?? d.stairW, rampW: f.rampW ?? d.rampW, rail: f.rail ?? d.rail, pier: f.pier ?? d.pier, paint: f.paint ?? d.paint,
    look: concreteOf(e?.surfaceLook, footbridgeConcrete(id)),
  };
}

/** the box a footbridge can reach in its own axes: its map's lines, and the ramps and stairs laid beside the road */
export function footbridgeBox(site: FootbridgeSite, p: FootbridgeParams): [number, number, number, number] {
  const su = p.scale[0];
  let u0 = site.main[0] * su, u1 = site.main[1] * su, v0 = 0, v1 = 0;
  const add = (u: number, v: number) => { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); };
  for (const [u, v] of site.path) add(u * su, v);
  for (const w of site.ways) for (const [u, v] of w.line) add(w.line[0][0] * su + u - w.line[0][0], v);
  for (const [way, l] of [...p.ramp.map((w) => [w, 130 / p.legs] as const), ...p.stairs.map((w) => [w, 26] as const)]) {
    if (way === 'left' || way === 'both') v1 = Math.max(v1, l);
    if (way === 'right' || way === 'both') v0 = Math.min(v0, -l);
  }
  return [u0 - 22, u1 + 22, v0 - 14, v1 + 14];
}

/** how far it reaches from its placement point (m) */
export function footbridgeReach(site: FootbridgeSite, id: string, e?: StructureEdit): number {
  const [u0, u1, v0, v1] = footbridgeBox(site, footbridgeParams(site, id, e));
  return Math.hypot(Math.max(-u0, u1), Math.max(-v0, v1));
}
