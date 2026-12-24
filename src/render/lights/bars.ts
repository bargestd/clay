// The beach bars' bulbs as real lights (Kobina, 22 Dec 2026: the bars built up to be used, night too): a landmark's list
// (public/data/v1/landmarks/<id>.lights.json, a few kB, written by pipeline/accra_pipeline/beach.py write_lamps from where
// blender/lib/beach.py hung them) given to the local lights as the landmark comes, taken back as it goes. The bulbs' glass
// and its glow are the building's own. Lit at night; which of them light the picture, and how many, is the light system's
// (Quality.lights). Nothing where there are none. A landmark the editor moved or hid takes its lights along (`refresh`).
import { FLOOD, LAMPED, lampList, type LampRow } from '../../gen/landmarkLamps';
import type { LandmarkPlacement } from '../landmarks';
import type { LocalLights } from './index';
import { F_NIGHT, F_NO_GLOW, REC, kelvin, writeLight } from './records';

const RAD = Math.PI / 180;

export class BarLights {
  private readonly rows = new Map<string, Promise<LampRow[]>>();
  private readonly live = new Map<string, readonly [number, number]>();
  constructor(private readonly lights: LocalLights, private readonly dataRoot: string, private readonly ground: (x: number, y: number) => number,
    private readonly placement: (id: string) => LandmarkPlacement | undefined) {}

  attach(id: string, anchor: readonly [number, number]): void {
    if (!LAMPED.test(id)) return;
    this.live.set(id, anchor);
    if (!this.rows.has(id)) this.rows.set(id, lampList(this.dataRoot, id));
    this.refresh(id);
  }

  detach(id: string): void { if (this.live.delete(id)) this.lights.set(`bars:${id}`, null); }

  refresh(id: string, p?: LandmarkPlacement): void {
    const at = this.live.get(id);
    if (!at) return;
    void this.rows.get(id)!.then((rows) => {
      if (this.live.get(id) !== at) return;
      const e = p ?? this.placement(id);
      if (e?.hidden || !rows.length) { this.lights.set(`bars:${id}`, null); return; }
      const [ax, ay] = at, dx = e?.dx ?? 0, dy = e?.dy ?? 0, c = Math.cos(e?.turn ?? 0), s = Math.sin(e?.turn ?? 0), sc = e?.scale ?? [1, 1, 1];
      const dz = e ? this.ground(ax + dx, ay + dy) - this.ground(ax, ay) : 0, rgb = kelvin(3300), out = new Float32Array(rows.length * REC);
      rows.forEach(([x, y, z, range, cd, radius = 0.05, heading, down = 0, colour, under = 0], i) => {
        const u = (x - ax) * sc[0], v = (y - ay) * sc[2], h = (heading ?? 0) * RAD - (e?.turn ?? 0), q = Math.cos(down * RAD);
        writeLight(out, i * REC, { x: ax + dx + u * c - v * s, y: z * sc[1] + dz, z: -(ay + dy + u * s + v * c), range, rgb: colour ? kelvin(colour) : rgb, cd, radius, under: under * sc[1], flags: F_NIGHT | F_NO_GLOW,
          dir: heading == null ? undefined : [Math.sin(h) * q, -Math.sin(down * RAD), -Math.cos(h) * q], ...FLOOD });
      });
      this.lights.set(`bars:${id}`, out);
    });
  }
}
