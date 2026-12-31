// The lamps a placed light may be, and what holds them (Kobina, 27 Dec 2026: "as part of the light types, let's build lamp and lamp types"):
// their names, how far behind the light each one's back ends, and where one goes on the surface it is put on. Their shapes are made in Rust
// (wasm/accra-lights fittings.rs, in this order) and drawn by fittings.ts.
import type { LightDoc, LightType, Vec3 } from './doc';

export const MOUNTS = ['none', 'fixed', 'cord', 'stem', 'arm', 'pole', 'tripod'] as const;
export type Mount = (typeof MOUNTS)[number];
interface Lamp {
  label: string;
  /** the light's shape it is made for: its size follows the light's own */
  type: LightType;
  /** how far behind the light its back ends (m) */
  back: number | ((l: Pick<LightDoc, 'bulb_radius_m'>) => number);
  /** a bulb: it needs a holder, 45 mm deep on a surface */
  bulb?: true;
}
/** in the order of fittings.rs */
export const LAMPS = {
  none: { label: 'None: its lit face alone', type: 'point', back: 0 },
  spiral_bulb: { label: 'Spiral fluorescent bulb', type: 'point', back: 0.101, bulb: true },
  onion_bulb: { label: 'Onion LED bulb', type: 'point', back: 0.0955, bulb: true },
  bare_tube: { label: 'Tube on its clips', type: 'tube', back: 0.03 },
  batten: { label: 'Tube on a batten', type: 'tube', back: 0.06 },
  double_batten: { label: 'Two tubes on a batten', type: 'tube', back: 0.06 },
  flat_round: { label: 'Flat LED, round', type: 'disc', back: 0.032 },
  flat_square: { label: 'Flat LED, square', type: 'panel', back: 0.032 },
  recessed_round: { label: 'Recessed, round', type: 'disc', back: 0.0045 },
  recessed_square: { label: 'Recessed, square', type: 'panel', back: 0.0045 },
  glass_dome: { label: 'Glass dome on a brass ring', type: 'disc', back: 0.085 },
  bulkhead: { label: 'Bulkhead with a guard', type: 'disc', back: 0.055 },
  globe: { label: 'Glass globe', type: 'point', back: (l) => l.bulb_radius_m + 0.05 },
  woven_shade: { label: 'Woven basket shade', type: 'spot', back: 0.19 },
  enamel_shade: { label: 'Enamel shade', type: 'spot', back: 0.178 },
  chandelier: { label: 'Chandelier, six candles', type: 'point', back: 0.23 },
  flood: { label: 'LED flood', type: 'panel', back: 0.075 },
  twin_flood: { label: 'Two LED floods', type: 'panel', back: 0.13 },
  quad_flood: { label: 'Four LED floods', type: 'panel', back: 0.13 },
  stadium_flood: { label: 'Large LED flood', type: 'panel', back: 0.14 },
  work_light: { label: 'Halogen work light', type: 'panel', back: 0.095 },
  slim_torch: { label: 'Torch, slim black', type: 'spot', back: 0 },
  metal_torch: { label: 'Torch, worn metal', type: 'spot', back: 0 },
} satisfies Record<string, Lamp>;
export type LampName = keyof typeof LAMPS;
export const LAMP_NAMES = Object.keys(LAMPS) as LampName[];
const of = (n: string): Lamp => (LAMPS as Record<string, Lamp>)[n] ?? LAMPS.none;
export const lampBack = (l: LightDoc): number => { const b = of(l.lamp).back; return typeof b === 'number' ? b : b(l); };
export const isTorch = (n: string): boolean => n === 'slim_torch' || n === 'metal_torch';
export const stands = (l: LightDoc): boolean => l.lamp !== 'none' && (l.mount === 'pole' || l.mount === 'tripod');
const SIN = (d: number): number => Math.sin((d * Math.PI) / 180), COS = (d: number): number => Math.cos((d * Math.PI) / 180);
/** how tall its pole is, so its foot is on the ground at this height */
export const poleTo = (l: LightDoc, ground: number): number => +Math.max(l.mount === 'tripod' ? 0.85 : 0.2, l.at_m[2] + lampBack(l) * SIN(l.down_deg) - ground).toFixed(3);

/** what a pole stands on as its lamp goes from `was` to a place whose ground is `now`: the ground, or the roof or the deck it was put on (`ground`:
 *  the ground where it was) */
export function footing(was: LightDoc, ground: number, now: number): number {
  const foot = was.at_m[2] + lampBack(was) * SIN(was.down_deg) - was.mount_m;
  return stands(was) && foot > ground + 0.3 ? foot : now;
}

/** where a new lamp goes on a surface (`n` its way out, east north up), and what holds it there: a pendant hangs from a ceiling, comes out from a
 *  wall on an arm, and stands on a pole over the ground; what lies flat sits on whatever it is put on */
export function mountOn(l: LightDoc, p: Vec3, n: Vec3, up_m: number): Partial<LightDoc> {
  const back = lampBack(l), bulb = !!of(l.lamp).bulb, face = ((Math.atan2(n[0], n[1]) * 180) / Math.PI + 360) % 360, off = (d: number): Vec3 => p.map((v, i) => +(v + n[i] * d).toFixed(4)) as Vec3;
  const flat = (): number => back + (bulb ? 0.045 : 0);
  if (n[2] > 0.7) {
    if (isTorch(l.lamp)) return { at_m: off(l.lamp === 'slim_torch' ? 0.0178 : 0.0305), down_deg: 0 };
    if (l.mount === 'fixed' && !bulb) return { at_m: off(flat()), down_deg: -90 };
    const at = { ...l, mount: l.mount === 'tripod' ? 'tripod' : 'pole', at_m: [p[0], p[1], p[2] + up_m] as Vec3 } as LightDoc;
    return { at_m: at.at_m, mount: at.mount, mount_m: poleTo(at, p[2]) };
  }
  if (n[2] < -0.7) {
    const mount: Mount = l.mount === 'arm' || l.mount === 'pole' || l.mount === 'tripod' ? 'stem' : l.mount, len = mount === l.mount ? l.mount_m : 0.3;
    const down = mount === 'fixed' ? 90 : l.down_deg;
    return { at_m: off(mount === 'fixed' ? flat() : mount === 'none' ? 0.07 : len + back * SIN(down)), mount, mount_m: len, down_deg: down };
  }
  if (l.mount === 'fixed') return { at_m: off(flat()), bearing_deg: face, down_deg: 0 };
  if (l.mount === 'none') return { at_m: off(0.07), bearing_deg: face };
  const len = l.mount === 'arm' ? l.mount_m : 0.25;
  return { at_m: off(len + back * COS(l.down_deg)), bearing_deg: face, mount: 'arm', mount_m: len };
}
