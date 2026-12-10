// The street lamps as lights (the light system, 10 Dec 2026): each lamp head of the street furniture (the city's, the
// road chunks' props, and those placed in the editor, src/traffic/placedPoles.ts, which come the same way) is a spot
// light at its lens, shining down and a little out over the road, sodium orange or LED white as its lens is.
//
// A road luminaire throws its light wide, so the road is lit evenly between poles: the cone is full out to 50 degrees
// from straight down and gone by 76, and the light on the ground falls with the cube of the angle's cosine by itself, so
// the pool is brightest under the head and fades out between poles as a real one does.
//
// Cost: on a chunk's change only (its lamps' records to the wasm, a few dozen floats a lamp); the frame's cost is the
// local lights' own (src/render/lights/index.ts).
import { broken } from '../../game/broken';
import { PROP } from '../props';
import { LAMP_ANGLED, LAMP_SOLAR, LAMP_WHITE } from '../streetLights';
import type { LocalLights } from './index';
import { F_NIGHT, F_SIDE_GLOW, REC, SODIUM, kelvin, writeLight } from './records';

/** a lamp's light: candela at the peak (a 100-150 W sodium head, an LED head of the same light), range (m: 26, a pool
 *  of 24 m round the foot of a 10 m pole; 34 m overlapped three or four lamps on every pixel of a lit road, the most
 *  of the lights' cost, for light the painted night light already carries there) */
const CD_SODIUM = 3500, CD_LED = 4000, RANGE = 26;
/** a utility pole's lamp (a smaller head, 70 W sodium, 7 m up): candela, range */
const CD_POLE = 1800, RANGE_POLE = 20;
/** the cone: full to INNER degrees from straight down, gone by OUTER; tipped out over the road by TILT */
const INNER = 50, OUTER = 76, TILT = 12;
/** how far under its lens's centre a lamp's light is (m): under the whole lens, which is tipped */
const LENS_GAP = 0.08;
const LED = kelvin(4000);

/** where a lamp's heads are, in its model's space (front -Z): [height, reach along the arm] (the lens's middle). The
 *  kit's models on High and Ultra (src/render/kit/poles.ts: the curved head's lens 0.46 m past the arm's end, the angled
 *  one's 0.43 m along its 19-degree arm); the props' own boxes on Medium (src/render/props.ts streetlight) */
function headsOf(type: number, variant: number, kit: boolean): [number, number][] {
  // a utility pole's lamp reaches a quarter turn from the pole's heading (src/render/powerLines.ts setCity), along its
  // model's +X: the kit's lens ~1.85 m out at 6.9 m (src/render/kit/powerPoles.ts poleLampNear), the far model's box
  // 1.15 m out at 6.74 m (src/render/powerPoles.ts poleLamp); as a reach along -Z, the same turn (see below)
  if (type === PROP.utilityPoleLamp) return kit ? [[6.9, -1.85]] : [[6.74, -1.15]];
  const double = type === PROP.streetlightDouble;
  if (kit) {
    // (the lens's centre, worked out with three's own maths from src/render/kit/poles.ts streetLight and luminaire: the
    // angled LED head droops 11 degrees, its lens at 9.42 m; 9.59 put the light over the head, which lit its own top, a
    // spot of glare seen from above, 10 Dec 2026)
    const angled = (variant & LAMP_ANGLED) !== 0;
    const h = angled ? 9.417 : 9.847, r = angled ? 2.205 : 2.446;
    return double ? [[h, -r], [h, r]] : [[h, -r]];
  }
  if (type === PROP.streetlightSolar) return [[6.99, -1.4]];
  return double ? [[9.99, -2.0], [9.99, 2.0]] : [[8.99, -2.0]];
}

const lit = (t: number) => t <= PROP.streetlightSolar || t === PROP.utilityPoleLamp;

/** the lights of a chunk's street furniture (type, x, y, z, heading, variant a prop), or null with none */
export function lampLights(props: Float32Array, kit: boolean): Float32Array | null {
  let n = 0;
  for (let i = 0; i + 5 < props.length; i += 6) {
    if (!lit(props[i]) || broken.near(props[i + 1], props[i + 2])) continue;
    n += props[i] === PROP.streetlightDouble ? 2 : 1;
  }
  if (!n) return null;
  const out = new Float32Array(n * REC);
  const st = Math.sin((TILT * Math.PI) / 180), ct = Math.cos((TILT * Math.PI) / 180);
  const dir: [number, number, number] = [0, 0, 0];
  let o = 0;
  for (let i = 0; i + 5 < props.length; i += 6) {
    const t = props[i];
    if (!lit(t)) continue;
    const x = props[i + 1], y = props[i + 2], z = props[i + 3], hd = props[i + 4], v = props[i + 5];
    if (broken.near(x, y)) continue;
    const s = Math.sin(hd), c = Math.cos(hd);
    const pole = t === PROP.utilityPoleLamp;
    const white = !pole && ((v & LAMP_WHITE) !== 0 || (v & LAMP_SOLAR) !== 0 || t === PROP.streetlightSolar);
    for (const [h, r] of headsOf(t, v, kit)) {
      // model (0, h, r) turned by -heading about up, at (x, z, -y) in three's axes
      const out1 = Math.sign(r) * st;
      dir[0] = -out1 * s; dir[1] = -ct; dir[2] = out1 * c;
      writeLight(out, o, {
        // (under the lens: at the lens the lens's own upper face, a few millimetres away, took the lamp's whole light
        // and glowed through the head, a ball of glare seen from above, 10 Dec 2026)
        x: x - r * s, y: z + h - LENS_GAP, z: -y + r * c, range: pole ? RANGE_POLE : RANGE, dir, inner: INNER, outer: OUTER,
        rgb: white ? LED : SODIUM, cd: pole ? CD_POLE : white ? CD_LED : CD_SODIUM, radius: 0.15, flags: F_NIGHT | F_SIDE_GLOW,
      });
      o += REC;
    }
  }
  return out;
}

/** hands each chunk's lamps to the local lights, and again for every chunk when something is knocked loose */
export class LampFeed {
  private readonly held = new Map<number, Float32Array>();

  constructor(private readonly lights: LocalLights, private readonly kit: boolean) {
    broken.onChange(() => { for (const [k, p] of this.held) this.send(k, p); });
  }

  set(chunkKey: number, props: Float32Array | null): void {
    if (!props || !props.length) {
      if (this.held.delete(chunkKey)) this.lights.set(this.key(chunkKey), null);
      return;
    }
    this.held.set(chunkKey, props);
    this.send(chunkKey, props);
  }

  private key(k: number): string { return `lamp:${k}`; }

  private send(k: number, props: Float32Array): void {
    this.lights.set(this.key(k), lampLights(props, this.kit));
  }
}
