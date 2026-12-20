// What a power line is made of (Kobina, 6 Nov 2026: "the power lines you made seem basic and not true to life in accra.
// there are a variety of power lines and power line styles ... let's make the power lines customisable": pole types
// green treated wood, concrete, the kind made before, mast style pylons; the cable count; the cables' arrangement:
// vertical, horizontal, both "in rare places", tower pylon style). One table for the pole models (src/render/
// powerPoles.ts) and the wires the place worker strings between them (src/gen/place/lines.ts), so a wire always ends
// on its insulator.
//
// What Accra has, as found: ECG's distribution poles are timber most of all (cheap; pressure-treated, the green-grey of
// CCA), concrete (heavier, proof against termites and fire; 9 m for low voltage, 11 m for 11 kV) and galvanised steel
// tubes on newer 33 and 11 kV lines. 11 and 33 kV run on a cross-arm (three phases side by side, pin insulators: the
// horizontal arrangement); the low-voltage street mains (three phases and a neutral) on shackle insulators one above
// another down the pole (vertical); a medium-voltage arm over a low-voltage rack shares a pole now and then (both).
// GRIDCo's 161 kV lines through the city (Volta-Achimota, Achimota-Mallam, Tema-Achimota) are double circuits on
// steel lattice towers: three arms a side, each conductor on a hanging insulator string, an earth wire over the peak
// (tower). Spans: about 40 m for the street lines, 50 to 80 m for 11 and 33 kV, 300 to 400 m between towers.

import { hash32 } from '../core/hash';

/** the poles: the city's own (since 7 Nov 2026 what cityLook says where it stands, of the kinds here; before, the round
 *  one of src/render/props.ts utilityPole), a green treated timber pole, a tapered concrete pole, a steel lattice tower */
export type PoleKind = 'city' | 'wood' | 'concrete' | 'pylon';
export const POLE_KINDS: readonly PoleKind[] = ['wood', 'concrete', 'city', 'pylon'];
/** the wires: side by side on cross-arms, one above another down the pole, an arm over a rack, arms either side */
export type WireArrange = 'horizontal' | 'vertical' | 'both' | 'tower';
export const ARRANGES: readonly WireArrange[] = ['horizontal', 'vertical', 'both', 'tower'];

/** the city's own poles' height (m) */
export const CITY_POLE_H = 9.2;
/** the city's own poles' looks: green treated timber with the street mains one above another down it, the same with an
 *  11 kV arm, concrete with an 11 kV arm */
export const CITY_LOOKS = [
  { kind: 'wood', arrange: 'vertical', wires: 4 },
  { kind: 'wood', arrange: 'horizontal', wires: 3 },
  { kind: 'concrete', arrange: 'horizontal', wires: 3 },
] as const satisfies readonly { kind: PoleKind; arrange: WireArrange; wires: number }[];
/**
 * The city's own pole where it stands, as a number in CITY_LOOKS (Kobina, 7 Nov 2026: "change 95% of all the power lines
 * poles in the city to the green wooden one. and 5% to the concrete one ... note that 90% of the powerlines have
 * vertical cables, the 10 are horzontal"): by the 400 m square it stands in, so a street's poles are alike as ECG puts a
 * line up; one square in twenty concrete, its wires on arms (ECG's concrete lines carry 11 kV), one in twenty timber
 * with arms, the rest timber with the mains down the pole. The same wherever it is asked: the drawing (src/render/
 * powerLines.ts), the city's cables (src/gen/roads.ts), the game's collision (src/gen/collide.ts: timber gives sooner)
 * and the editor's rows (lookOf).
 */
export function cityLookNo(x: number, y: number): 0 | 1 | 2 {
  const h = hash32((Math.imul(Math.floor(x / 400) + 4096, 8191) ^ (Math.floor(y / 400) + 4096) ^ 0x51ed27) >>> 0) % 100;
  return h < 5 ? 2 : h < 10 ? 1 : 0;
}
export const cityLook = (x: number, y: number) => CITY_LOOKS[cityLookNo(x, y)];
/** the wires of the city's pole of a look (a number in CITY_LOOKS): across its arm (m: + along its arm's +x), over its foot
 *  (m, where each rests), how far each sags a metre of span; highest first, then left to right (the roads' kernel, wasm/
 *  accra-gen/src/roads/furn.rs, strings each to the one in the same place on the next pole) */
export function cityWiresOf(no: 0 | 1 | 2): readonly { off: number; z: number; sag: number }[] {
  const l = CITY_LOOKS[no], k = CITY_POLE_H / POLE_SPECS[l.kind].ref;
  return (cityWires[no] ??= layoutOf(l.kind, l.arrange, l.wires).wires.map((c) => ({ off: c.off, z: c.h * k + (c.up ?? 0), sag: c.sag }))
    .sort((a, b) => b.z - a.z || a.off - b.off));
}
/** ... and of the one that stands at (x, y) */
export const cityWiresAt = (x: number, y: number) => cityWiresOf(cityLookNo(x, y));
const cityWires: { off: number; z: number; sag: number }[][] = [];

export interface PoleSpec {
  label: string;
  /** the model's height (m): an instance is stretched to the line's height */
  ref: number;
  /** a new line's: height (m), poles at most so far apart (m), arrangement, wires */
  height: number; interval: number; arrange: WireArrange; wires: number;
  /** the line's height and interval may go between these (m) */
  hRange: [number, number]; iRange: [number, number];
  /** how many wires it can carry */
  maxWires: number;
}
export const POLE_SPECS: Record<PoleKind, PoleSpec> = {
  wood: { label: 'Green treated timber', ref: 9, height: 9, interval: 40, arrange: 'vertical', wires: 4, hRange: [6, 13], iRange: [15, 90], maxWires: 8 },
  concrete: { label: 'Concrete', ref: 10, height: 11, interval: 55, arrange: 'horizontal', wires: 3, hRange: [7, 15], iRange: [15, 120], maxWires: 8 },
  city: { label: 'As the city\'s here (green timber; concrete in places)', ref: 9.2, height: 9.2, interval: 38, arrange: 'both', wires: 3, hRange: [6, 18], iRange: [10, 90], maxWires: 8 },
  pylon: { label: 'Steel lattice pylon', ref: 36, height: 36, interval: 330, arrange: 'tower', wires: 6, hRange: [22, 60], iRange: [120, 480], maxWires: 12 },
};

export const ARRANGE_LABELS: Record<WireArrange, string> = {
  horizontal: 'Horizontal: side by side on cross-arms',
  vertical: 'Vertical: one above another down the pole',
  both: 'Both: a cross-arm over a vertical rack',
  tower: 'Tower: arms either side, stacked',
};

/** a wire: across the line from the pole (m, + to the line's left as drawn), its height on a pole of the model's height
 *  (m; stretched with the pole) and `up` more (m, not stretched: what it rests on, an insulator on an arm), how far it
 *  sags a metre of span, its radius (m); the earth wire over a tower is not one of the line's wires */
export interface Conductor { off: number; h: number; sag: number; r: number; up?: number; earth?: boolean }

/** the conductors' radii (m): the street mains and 11 kV lines are bare aluminium of 50 to 120 mm2 (AAC, seven strands:
 *  9 to 14 mm across), a 161 kV line's 400 mm2 (28 mm), the earth wire over a tower 12 mm */
export const WIRE_R = { low: 0.0055, medium: 0.007, tower: 0.014, earth: 0.006 } as const;
/** how far over an arm's middle a wire rests (m): on a pin insulator (timber and the city's poles: 11 kV pins), on a
 *  line post (concrete: the taller brown post insulators of ECG's concrete lines) */
export const INSULATOR_UP = { pin: 0.19, post: 0.33 } as const;
/** an arm the model draws (across the line, at a height, from one offset to another) and what holds each wire */
export interface PoleLayout {
  wires: Conductor[];
  arms: { h: number; from: number; to: number }[];
  /** a pin on an arm (the wire on top), a shackle on a rack (the wire at its side), a hanging string (the wire under) */
  holds: { off: number; h: number; kind: 'pin' | 'shackle' | 'string' }[];
  /** the rack's strap down the pole (top, bottom), if there is one */
  rack: [number, number] | null;
}

/** the city's pole as made before (src/render/props.ts utilityPole and src/gen/roads.ts): two wires on its arm, the
 *  low-voltage line under it */
export const CITY_WIRES: readonly Conductor[] = [{ off: 0.62, h: 8.62, sag: 0.022, r: WIRE_R.medium }, { off: -0.62, h: 8.62, sag: 0.025, r: WIRE_R.medium }, { off: 0, h: 7.4, sag: 0.032, r: WIRE_R.low }];

/** whether a line looks as the city's lines were made: its pole drawn by the city's own model */
export const roundCityLook = (kind: PoleKind, arrange: WireArrange, wires: number): boolean => kind === 'city' && arrange === 'both' && wires === 3;

const spread = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

/**
 * Where a pole's wires are and what holds them. Poles: arms 0.65 m under the top (a second 1 m under the first past
 * four wires), the wires 0.7 m apart on them (1.1 m for two); a rack's wires 0.4 m apart from 0.9 m under the top, beside
 * the pole; a tower pole's arms 1.1 m out either side, 1.1 m apart. Towers: the same at the scale of a 161 kV tower
 * (arms 4 to 6 m out, 5.5 m apart, the wires 2.4 m under the arms on their strings), an earth wire over the peak.
 */
export function layoutOf(kind: PoleKind, arrange: WireArrange, n: number): PoleLayout {
  const H = POLE_SPECS[kind].ref, tower = kind === 'pylon';
  n = Math.max(1, Math.min(POLE_SPECS[kind].maxWires, Math.round(n)));
  const out: PoleLayout = { wires: [], arms: [], holds: [], rack: null };
  if (roundCityLook(kind, arrange, n)) {
    out.wires = CITY_WIRES.map((w) => ({ ...w }));
    return out;
  }
  const armGap = tower ? 7 : 0.7, levelGap = tower ? 5.5 : 1, hang = tower ? 2.4 : 0, sagArm = tower ? 0.028 : 0.022;
  const up = kind === 'concrete' ? INSULATOR_UP.post : INSULATOR_UP.pin, armR = tower ? WIRE_R.tower : WIRE_R.medium;
  const top = tower ? H - 4.5 : H - 0.65;
  /** k levels one above another from h0, as far apart as `gap` or closer, so the lowest keeps over the ground (a tower's
   *  wires stay 9.6 m up under their strings, a pole's 4.5 m) */
  const fit = (h0: number, k: number, gap: number) => (k > 1 ? Math.min(gap, (h0 - (tower ? 12 : 4.5)) / (k - 1)) : gap);
  /** wires side by side on an arm at height h */
  const onArm = (h: number, offs: number[]) => {
    const lo = Math.min(...offs, 0), hi = Math.max(...offs, 0), pad = tower ? 0.6 : 0.18;
    out.arms.push({ h, from: lo - pad, to: hi + pad });
    offs.forEach((off, i) => {
      out.holds.push({ off, h, kind: tower ? 'string' : 'pin' });
      out.wires.push(tower ? { off, h: h - hang, sag: sagArm + 0.003 * (i % 2), r: armR } : { off, h, up, sag: sagArm + 0.003 * (i % 2), r: armR });
    });
  };
  /** wires one above another beside the pole (or on short arms down one side of a tower), from height h0 */
  const rack = (h0: number, k: number) => {
    if (!k) return;
    if (tower) {
      const g = fit(h0, k, levelGap);
      for (let i = 0; i < k; i++) onArm(h0 - i * g, [5]);
      return;
    }
    const gap = fit(h0, k, 0.4);
    out.rack = [h0 + 0.15, h0 - (k - 1) * gap - 0.15];
    for (let i = 0; i < k; i++) {
      out.holds.push({ off: 0.2, h: h0 - i * gap, kind: 'shackle' });
      out.wires.push({ off: 0.24, h: h0 - i * gap, sag: 0.032, r: WIRE_R.low });
    }
  };
  const armsFor = (k: number, h: number) => {
    // (one wire alone sits on the pole's top on a pole; two or more on the arm, a second arm past four)
    if (k === 1 && !tower) { out.holds.push({ off: 0, h: H, kind: 'pin' }); out.wires.push({ off: 0, h: H, up: up - 0.03, sag: sagArm, r: armR }); return; }
    const per = k > 4 ? Math.ceil(k / 2) : k;
    onArm(h, spread(per, per === 2 && !tower ? 1.1 : armGap));
    if (k > per) onArm(h - levelGap, spread(k - per, armGap));
  };
  if (arrange === 'horizontal') armsFor(n, top);
  else if (arrange === 'vertical') rack(tower ? top : H - 0.9, n);
  else if (arrange === 'both') {
    const a = n < 2 ? n : Math.min(3, n - 1);
    armsFor(a, top);
    rack(tower ? top - levelGap * (a > 4 ? 2 : 1) - 1 : top - 1.25, n - a);
  } else {
    // arms either side, a level for each pair (an odd one out on the left)
    const reach = tower ? [4.4, 5.8, 4.9, 5.2] : [1.1], g = fit(top, Math.ceil(n / 2), tower ? levelGap : 1.1);
    for (let i = 0; i * 2 < n; i++) {
      const h = top - i * g, r = reach[i % reach.length];
      onArm(h, i * 2 + 1 < n ? [-r, r] : [r]);
    }
    // (an arm either side is two arms, not one through the pole: a tower's body stands between them)
    if (tower) out.arms = out.arms.flatMap((a) => (a.from < 0 && a.to > 0 ? [{ h: a.h, from: a.from, to: 0 }, { h: a.h, from: 0, to: a.to }] : [a]));
  }
  if (tower) out.wires.push({ off: 0, h: H + 0.3, sag: 0.022, r: WIRE_R.earth, earth: true });
  return out;
}

/** a line's look from its record (a record made before 6 Nov 2026 is the city's pole as made) */
export function lookOf(l: { pole?: PoleKind; arrange?: WireArrange; wires?: number; timber?: boolean; x?: number; y?: number }): { kind: PoleKind; arrange: WireArrange; wires: number; timber: boolean } {
  const asked = l.pole ?? 'city';
  // (the city's: the pole it has where the line is, its wires as there unless the line says otherwise: cityLook)
  if (asked === 'city') {
    const c = cityLook(l.x ?? 0, l.y ?? 0);
    return { kind: c.kind, arrange: l.arrange ?? c.arrange, wires: l.wires ?? (l.arrange && l.arrange !== c.arrange ? POLE_SPECS[c.kind].wires : c.wires), timber: false };
  }
  const s = POLE_SPECS[asked];
  return { kind: asked, arrange: l.arrange ?? s.arrange, wires: l.wires ?? s.wires, timber: false };
}

/** the key of a pole's model: one is made for each that stands anywhere */
export const poleKey = (kind: PoleKind, arrange: WireArrange, wires: number, timber: boolean): string => `${kind}|${timber ? 1 : 0}|${arrange}|${wires}`;
