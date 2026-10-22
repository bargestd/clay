// The landmarks' flags (Jubilee House, the Supreme Court, the UG gate): their Blender scripts write where each stood and
// its pole and design (blender/lib/accra.py write_flags -> landmarks/<id>.flags.json) and model none; here they become the
// flag asset's (flags.ts) as the landmark arrives, placed as the landmark is (its anchor, and a move or turn the editor
// gave it: landmarks.ts placeLandmark), and go when it goes. A file is fetched once a session (a kilobyte or two).
import * as THREE from 'three';
import { hash32 } from '../../core/hash';
import type { LandmarkPlacement } from '../landmarks';
import type { FlagRec, Flags } from './flags';
import { designLayer } from './designs';

/** a flag as the script wrote it: site metres from the anchor, its foot over the model's ground level or the terrain */
interface Row { x: number; y: number; z: number; on: 'model' | 'ground'; h: number; d: number; finish?: number; plinth?: boolean; fly: number; hoist: number; design?: string }

const P = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), T = new THREE.Matrix4(), v = new THREE.Vector3();

export class LandmarkFlags {
  private readonly rows = new Map<string, Promise<Row[]>>();
  /** the landmarks in the scene now: their anchor and ground level */
  private readonly live = new Map<string, { anchor: readonly [number, number]; g0: number }>();

  constructor(private readonly flags: Flags, private readonly dataRoot: string, private readonly ground: (x: number, y: number) => number,
    private readonly placement: (id: string) => LandmarkPlacement | undefined) {}

  /** a landmark came: its flags, once its file is in */
  attach(id: string, anchor: readonly [number, number], g0: number): void {
    this.live.set(id, { anchor, g0 });
    let r = this.rows.get(id);
    if (!r) this.rows.set(id, r = fetch(`${this.dataRoot}landmarks/${id}.flags.json`).then((x) => (x.ok ? x.json() as Promise<Row[]> : [])).catch(() => []));
    void r.then(() => this.refresh(id));
  }

  detach(id: string): void {
    this.live.delete(id);
    this.flags.setGroup('lm:' + id, null);
  }

  /** a landmark's flags placed again (it came, or the editor moved or turned it: `p`, its placement now) */
  refresh(id: string, p?: LandmarkPlacement): void {
    const l = this.live.get(id), r = this.rows.get(id);
    if (!l || !r) return;
    void r.then((rows) => {
      if (this.live.get(id) !== l || !rows.length) return;
      const [ax, ay] = l.anchor, e = p ?? this.placement(id), sc = e?.scale ?? [1, 1, 1];
      const dz = e ? this.ground(ax + (e.dx ?? 0), ay + (e.dy ?? 0)) - this.ground(ax, ay) : 0;
      P.makeTranslation(ax + (e?.dx ?? 0), dz, -(ay + (e?.dy ?? 0))).multiply(R.makeRotationY(e?.turn ?? 0)).multiply(S.makeScale(sc[0], sc[1], sc[2])).multiply(T.makeTranslation(-ax, 0, ay));
      const list: FlagRec[] = e?.hidden ? [] : rows.map((f, k) => {
        v.set(ax + f.x, l.g0 + f.z, -(ay + f.y)).applyMatrix4(P);
        const y = f.on === 'ground' ? this.ground(v.x, -v.z) + f.z : v.y;
        return { frame: new THREE.Matrix4().makeTranslation(v.x, y, v.z), foot: [0, 0, 0], height: f.h, diameter: f.d, finish: f.finish ?? 0, plinth: !!f.plinth,
          fly: f.fly, hoist: f.hoist, design: designLayer(f.design), seed: (hash32((k * 2654435761 + id.length * 97) >>> 0) % 1000) / 100 };
      });
      this.flags.setGroup('lm:' + id, list);
    });
  }
}
