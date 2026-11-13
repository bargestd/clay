// Three fountains to show the system with. Each is a spec (spec.ts); none copies a real one, though the round one's
// proportions follow the kind of plaza fountain Accra has (a 5 m pool, three tiers, a geyser on top, arcs from the rim).
import type { Channel, FountainSpec, Nozzle } from './spec';

const TAU = Math.PI * 2;
const ring = (n: number, r: number, f: (i: number, a: number, x: number, z: number) => Nozzle): Nozzle[] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return f(i, a, Math.cos(a) * r, Math.sin(a) * r); });
const deg = (a: number) => (a * 180) / Math.PI;
const sq = (t: number, period: number, duty: number) => ((t / period) % 1 < duty ? 1 : 0);
const smooth = (x: number) => x * x * (3 - 2 * x);

const WHITE: [number, number, number] = [1, 0.97, 0.92];
const VIOLET: [number, number, number] = [0.62, 0.42, 1];
const BLUE: [number, number, number] = [0.35, 0.6, 1];
const CYAN: [number, number, number] = [0.3, 0.95, 1];
const AMBER: [number, number, number] = [1, 0.62, 0.25];

/** the round plaza fountain: a 5.2 m pool, three tier bowls overflowing in curtains, a white geyser on the top bowl,
 *  sixteen glass arcs from the rim in a turning wave, eight bubblers in a chase */
export function tiered(at: [number, number] = [0, 0]): FountainSpec {
  const waterY = 0.42;
  const bowls = [{ radius: 2.0, y: 1.35, depth: 0.22 }, { radius: 1.25, y: 2.25, depth: 0.18 }, { radius: 0.7, y: 3.0, depth: 0.14 }];
  const L = 48;
  const channels: Channel[] = [
    // 0: the geyser: full most of the time, falling back to half and climbing again twice a loop; at night its light
    // turns through white, violet and blue
    {
      speed: (t) => 0.62 + 0.38 * smooth(Math.min(1, Math.abs(((t / 24) % 1) * 2 - 1) * 1.6)),
      light: () => 1, hue: (t) => 0.62 + 0.14 * Math.sin((t / L) * TAU), lag: 1.4,
    },
    // 1: the bowls' overflow: steady
    { speed: () => 1, light: () => 1, lag: 2 },
    // 2: the bubblers: on and off in turn round the ring (each nozzle lags the last by half a second)
    { speed: (t) => 0.35 + 0.65 * sq(t, 4, 0.5), light: (t) => 0.4 + 0.6 * sq(t, 4, 0.5), lag: 0.35 },
    // 3: the arcs: a wave of height round the ring, every so often all of them at full
    { speed: (t) => (t % 24 > 18 ? 1 : 0.72 + 0.28 * Math.sin((t / 6) * TAU)), light: () => 1, lag: 0.5 },
  ];
  return {
    name: 'Tiered plaza', at, pedestal: 0.42, bowls,
    basin: { shape: 'round', radius: 5.2, rimHeight: 0.55, rimWidth: 0.42, waterY, floorY: 0 },
    ring: { radius: 7.8, colour: '#a0503c' },
    nozzles: [
      { kind: 'foam', pos: [0, 3.06, 0], height: 5.2, radius: 0.045, channel: 0, aeration: 0.82, spread: 0.13, light: WHITE, lightPower: 2.2 },
      ...bowls.map((b): Nozzle => ({ kind: 'curtain', pos: [0, b.y + 0.035, 0], height: 0.5, radius: b.radius + 0.085, channel: 1, light: BLUE, lightPower: 0.9 })),
      ...ring(8, 3.45, (i, _a, x, z): Nozzle => ({ kind: 'foam', pos: [x, waterY + 0.02, z], height: 1.0, radius: 0.035, channel: 2, phase: i * 0.5, aeration: 0.9, spread: 0.18, light: VIOLET, lightPower: 1.2 })),
      ...ring(16, 4.78, (i, a, x, z): Nozzle => ({
        kind: 'laminar', pos: [x, waterY + 0.04, z], tilt: 21, azimuth: deg(a) + 180, height: 1.9, radius: 0.012, channel: 3, phase: (i / 16) * 6, light: WHITE, lightPower: 0.8,
      })),
    ],
    program: { length: L, channels },
  };
}

/** the long reflecting pool: a row of nine geysers in a travelling wave down its axis, and glass arcs from both sides
 *  crossing over it, fired in slugs (leapers: their valves snap) that run along the pool */
export function reflecting(at: [number, number] = [0, -30]): FountainSpec {
  const waterY = 0.33, L = 40;
  const geysers: Nozzle[] = Array.from({ length: 9 }, (_, i) => ({
    kind: 'foam', pos: [-10.4 + i * 2.6, waterY + 0.02, 0], height: i % 2 ? 1.9 : 3.2, radius: 0.04, channel: 0, phase: i * 0.7, aeration: 0.8, spread: 0.12,
    light: i % 2 ? CYAN : WHITE, lightPower: 1.6,
  }));
  const arcs: Nozzle[] = [];
  for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 11; i++) {
    arcs.push({
      kind: 'laminar', pos: [-11 + i * 2.2 + (side > 0 ? 1.1 : 0), waterY + 0.03, side * 2.38], tilt: 27, azimuth: side > 0 ? 270 : 90, height: 1.55, radius: 0.011,
      channel: 1, phase: i * 0.32 + (side > 0 ? 0.16 : 0), light: BLUE, lightPower: 0.9,
    });
  }
  return {
    name: 'Reflecting pool', at, bowls: [],
    basin: { shape: 'rect', halfX: 13, halfZ: 2.6, rimHeight: 0.45, rimWidth: 0.45, waterY, floorY: 0 },
    nozzles: [...geysers, ...arcs],
    program: {
      length: L,
      channels: [
        { speed: (t) => 0.55 + 0.45 * Math.sin((t / 8) * TAU) ** 2, light: () => 1, lag: 0.9 },
        // slugs: on for 0.45 s of every 0.9 for twenty seconds, then a steady arch for twenty
        { speed: (t) => (t < 20 ? sq(t, 0.9, 0.5) : 1), light: (t) => (t < 20 ? 0.3 + 0.7 * sq(t, 0.9, 0.5) : 1), lag: 0 },
      ],
    },
  };
}

/** a single big geyser that surges, six bells round it, and twelve arcs from the rim */
export function geyser(at: [number, number] = [32, 4]): FountainSpec {
  const waterY = 0.38, L = 36;
  return {
    name: 'Geyser and bells', at, bowls: [],
    basin: { shape: 'round', radius: 4.6, rimHeight: 0.5, rimWidth: 0.45, waterY, floorY: 0 },
    ring: { radius: 6.6, colour: '#8f8a80' },
    nozzles: [
      { kind: 'foam', pos: [0, waterY + 0.03, 0], height: 7.5, radius: 0.085, channel: 0, aeration: 1, spread: 0.19, light: WHITE, lightPower: 2.5 },
      ...ring(6, 2.5, (i, _a, x, z): Nozzle => ({ kind: 'bell', pos: [x, waterY + 0.22, z], height: 0.11, radius: 0.09, sheetAngle: 38, channel: 1, phase: i * 0.25, light: AMBER, lightPower: 1.2 })),
      ...ring(12, 4.32, (i, a, x, z): Nozzle => ({
        kind: 'laminar', pos: [x, waterY + 0.03, z], tilt: 31, azimuth: deg(a) + 180, height: 1.3, radius: 0.011, channel: 2, phase: (i / 12) * 3, light: CYAN, lightPower: 0.8,
      })),
    ],
    program: {
      length: L,
      channels: [
        // the geyser builds over twelve seconds, holds, falls to a bubble and builds again
        { speed: (t) => (t < 12 ? 0.35 + 0.65 * smooth(t / 12) : t < 28 ? 1 : 0.35 + 0.65 * (1 - smooth(Math.min(1, (t - 28) / 4)))), light: () => 1, lag: 1.6 },
        { speed: (t) => 0.8 + 0.2 * Math.sin((t / 9) * TAU), light: () => 1, lag: 1 },
        { speed: (t) => 0.5 + 0.5 * sq(t, 3, 0.66), light: () => 1, lag: 0.25 },
      ],
    },
  };
}

/** a water wall: a ledgestone wall 3.2 m high behind a long trough. In its middle a steel lip lets a glass sheet fall
 *  clear of the stone (a sheer descent); either side water runs down the face of the stone itself. At night the
 *  sheet is lit from its lip and the stone washed from its top */
export function waterWall(at: [number, number] = [40, -40]): FountainSpec {
  const waterY = 0.35, hz = 0.8, L = 30;
  return {
    name: 'Water wall', at, bowls: [],
    basin: { shape: 'rect', halfX: 4.6, halfZ: hz, rimHeight: 0.5, rimWidth: 0.42, waterY, floorY: 0, wallBack: true },
    walls: [{
      x: 0, z: -hz, width: 10.1, height: 3.2, thickness: 0.7, films: [[-4.45, -1.85], [1.85, 4.45]], filmTop: 3.05, filmChannel: 1,
      lip: { x0: -1.7, x1: 1.7, y: 2.35, out: 0.2 },
    }],
    nozzles: [
      { kind: 'weir', pos: [0, 2.35, -hz + 0.2], azimuth: 90, height: 0.6, radius: 1.68, channel: 0, light: [0.75, 0.88, 1], lightPower: 1.6, splash: 0.75 },
    ],
    program: {
      length: L,
      channels: [
        // the sheet: steady, thinning for a few seconds once a loop (it tears into strands, then fills again)
        { speed: (t) => (t > 20 && t < 25 ? 0.42 : 1), light: () => 1, lag: 1.2 },
        // the face: steady
        { speed: () => 1, light: () => 1, lag: 2 },
      ],
    },
  };
}

/** a river falling 15.5 m off a rock lip into a plunge pool (the waterfall page, src/env/gorge.ts for its ground):
 *  white water from a ragged lip 10 m wide, tearing into tongues as it falls, a burst of spray and a cloud of mist at
 *  its foot; and a thin second fall from a spring in the cliff to its right */
export function waterfall(at: [number, number] = [0, -2]): FountainSpec {
  const L = 48;
  return {
    name: 'Waterfall', at, bowls: [],
    basin: {
      shape: 'round', radius: 10.6, rimHeight: 0, rimWidth: 0, waterY: 0.5, floorY: -2.7, style: 'natural',
      water: { absorb: [0.55, 0.17, 0.14], scatter: [0.03, 0.085, 0.07] },
    },
    nozzles: [
      { kind: 'weir', pos: [0, 16.05, -6.02], azimuth: 90, height: 2.0, radius: 5.0, channel: 0, aeration: 0.88, rough: 1, sheetAngle: -10, spread: 0.12, splash: 0.3, dropScale: 1.5, mistScale: 2.8 },
      { kind: 'weir', pos: [6.4, 12.6, -4.85], azimuth: 97, height: 0.8, radius: 0.55, channel: 1, aeration: 0.8, rough: 0.7, sheetAngle: -20, spread: 0.1, splash: 0.4, mistScale: 1.2 },
    ],
    program: {
      length: L,
      channels: [
        // the river: a slow swell in its flow
        { speed: (t) => 0.9 + 0.1 * Math.sin((t / L) * TAU * 3), light: () => 0, lag: 4 },
        { speed: () => 1, light: () => 0, lag: 3 },
      ],
    },
  };
}

export const DESIGNS = { tiered, reflecting, geyser, waterWall, waterfall };
