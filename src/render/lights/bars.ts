// The beach bars' bulbs as real lights (Kobina, 22 Dec 2026: the bars built up to be used, night too): a landmark's list
// (public/data/v1/landmarks/<id>.lights.json, a few kB, written by pipeline/accra_pipeline/beach.py write_lamps from where
// blender/lib/beach.py hung them) given to the local lights as the landmark comes, taken back as it goes. The bulbs' glass
// and its glow are the building's own. Lit at night; which of them light the picture, and how many, is the light system's
// (Quality.lights). Nothing where there are none. A landmark the editor moved or hid takes its lights along (`refresh`).
import { LAMPED, lampList, type LampRow } from '../../gen/landmarkLamps';
import type { LandmarkPlacement } from '../landmarks';
import type { LocalLights } from './index';

export class BarLights {
  private readonly rows = new Map<string, Promise<LampRow[]>>();
  private readonly live = new Map<string, readonly [number, number]>();
  /** the ones whose lamps somebody has edited: they are placed lights now (src/render/lights/gameLights.ts) */
  theirs: (id: string) => boolean = () => false;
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
      if (e?.hidden || !rows.length || this.theirs(id)) { this.lights.set(`bars:${id}`, null); return; }
      const [ax, ay] = at, dx = e?.dx ?? 0, dy = e?.dy ?? 0, dz = e ? this.ground(ax + dx, ay + dy) - this.ground(ax, ay) : 0;
      const flat = Float64Array.from(rows.flatMap(([x, y, z, range, cd, radius = 0.05, heading, down = 0, colour = 0, under = 0]) => [x, y, z, range, cd, radius, heading ?? NaN, down, colour, under]));
      this.lights.set(`bars:${id}`, (m) => m.bar_lamps(flat, Float64Array.of(ax, ay, dx, dy, dz, e?.turn ?? 0, ...(e?.scale ?? [1, 1, 1]))));
    });
  }
}
