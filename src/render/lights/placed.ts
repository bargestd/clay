// Lights placed in the editor (Kobina, 10 Dec 2026: "I want to be able to place lights of all kinds and edit their
// settings to control them"): a point light (a bulb, a lantern, a fire) or a spot (a flood, a down light, a lamp in
// a fitting), its colour by temperature or picked, its strength in candela, its reach, its beam and aim, by night only
// or always, with or without its glow. Saved in world.json `lights` (src/editor/modules/lights.tsx); fed to the local
// lights as one owner (src/render/lights): the same capped pool as the street lamps, so a placed light costs what a
// lamp costs, and nothing on a preset without local lights (Quality.lights 0: Low).
import { F_NIGHT, F_NO_GLOW, REC, kelvin, writeLight } from './records';

export interface PlacedLight {
  id: string;
  /** where it is: east, north and height (world y, m) */
  x: number; y: number; z: number;
  type: 'point' | 'spot';
  /** its colour: a temperature (K), or, when set, a colour of its own ('#rrggbb') */
  kelvin: number;
  colour?: string;
  /** its strength (candela; along the beam for a spot) */
  cd: number;
  /** its reach (m): its light is gone there */
  range: number;
  /** a spot's beam: full within `inner`, gone at `outer` (degrees from its axis); its aim: the bearing it faces
   *  (degrees from north) and how far it looks down (degrees below the horizontal) */
  inner?: number; outer?: number; bearing?: number; tilt?: number;
  /** the size of its bulb (m) */
  size?: number;
  /** lit only at night (a street lamp's habit), or always (a lamp indoors, a fire) */
  night?: boolean;
  /** no glow drawn at the lamp */
  noGlow?: boolean;
  hidden?: boolean;
  /** the kind it was made as (the editor's list: a warm bulb, a floodlight…); its name in Layers */
  kind?: string;
}

/** a placed light's defaults: a warm bulb three metres up, lit at night */
export const PLACED_DEFAULT: Omit<PlacedLight, 'id' | 'x' | 'y' | 'z'> = {
  type: 'point', kelvin: 2700, cd: 150, range: 12, inner: 25, outer: 45, bearing: 0, tilt: 90, size: 0.06, night: true,
};

const RGB = [0, 0, 0];
function rgbOf(l: PlacedLight): number[] {
  const c = l.colour && /^#[0-9a-f]{6}$/i.test(l.colour) ? l.colour : null;
  if (!c) return kelvin(l.kelvin || 2700, RGB);
  const lin = (h: string) => { const v = parseInt(h, 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  RGB[0] = lin(c.slice(1, 3)); RGB[1] = lin(c.slice(3, 5)); RGB[2] = lin(c.slice(5, 7));
  const y = Math.max(1e-4, 0.2126 * RGB[0] + 0.7152 * RGB[1] + 0.0722 * RGB[2]);
  RGB[0] /= y; RGB[1] /= y; RGB[2] /= y;
  return RGB;
}

/** the records of the lights shown (null: none) */
export function placedRecords(list: readonly PlacedLight[]): Float32Array | null {
  const on = list.filter((l) => !l.hidden && l.cd > 0 && l.range > 0);
  if (!on.length) return null;
  const out = new Float32Array(on.length * REC), rad = Math.PI / 180;
  on.forEach((l, i) => {
    let dir: [number, number, number] | undefined;
    if (l.type === 'spot') {
      const b = (l.bearing ?? 0) * rad, t = (l.tilt ?? 90) * rad;
      // (three's axes: north is -z)
      dir = [Math.sin(b) * Math.cos(t), -Math.sin(t), -Math.cos(b) * Math.cos(t)];
    }
    writeLight(out, i * REC, {
      x: l.x, y: l.z, z: -l.y, range: l.range, dir, inner: l.inner ?? 25, outer: l.outer ?? 45,
      rgb: rgbOf(l), cd: l.cd, radius: Math.max(0.02, l.size ?? 0.06),
      flags: (l.night !== false ? F_NIGHT : 0) | (l.noGlow ? F_NO_GLOW : 0),
    });
  });
  return out;
}

/** the owner the placed lights are fed as */
export const PLACED_OWNER = 'placed';
