import * as THREE from 'three';
import { cloneScalpConfig, earClearance, hairlineModifiers, moveSideburnCorner, scalpPoint, setScalpConfig, sideburnCorners, type HairlineKnot, type ScalpConfig, type SideburnCorner } from '../head/scalp';
import { headPointAt, headNormal, raycastMeshes, traceHead } from './picking';

export type HeadMode = 'none' | 'hairline' | 'ears' | 'sideburns';

/** Metres per radian of azimuth, for measuring distances between control points. */
const AZ_SCALE = 0.085;

/**
 * Direct manipulation of the scalp configuration on the head:
 *  - hairline: a handle per control point. Drag a handle anywhere over the head (points
 *    are free: they can pass each other, so edges can be vertical or overhang). Shift-click
 *    the line to add a point, Alt-click a point to remove it, double-click it to make it a
 *    sharp corner (white square) or smooth again. With symmetry on, both sides move together;
 *    with it off, each side has its own points. Three more handles (blue) shape the
 *    sideburn: where its front edge meets the temple, and the two ends of its bottom edge.
 *  - ears: drag the ear handle (or click the side of the head) to move the cleared zone.
 * Changes go through onChange: `final` is false while dragging, true on release.
 */
export class HeadEditor {
  readonly group = new THREE.Group();
  mode: HeadMode = 'none';
  onChange: (config: ScalpConfig, final: boolean) => void = () => {};
  private handles: THREE.Mesh[] = [];
  private earHandles: THREE.Mesh[] = [];
  private drag: { kind: 'knot'; knot: number; side: 1 | -1 } | { kind: 'ear' } | { kind: 'sideburn'; corner: SideburnCorner; z: number } | null = null;
  private hovered: THREE.Mesh | null = null;
  private lastClick = { time: 0, knot: -1, side: 0 };
  private readonly handleGeo = new THREE.SphereGeometry(0.0021, 16, 12);
  private readonly cornerGeo = new THREE.BoxGeometry(0.0036, 0.0036, 0.0036);
  private readonly pickGeo = new THREE.SphereGeometry(0.005, 8, 6);
  private readonly matKnot = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  private readonly matEnd = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
  private readonly matCorner = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly matEar = new THREE.MeshBasicMaterial({ color: 0x5aa2ff });
  private readonly matSideburn = new THREE.MeshBasicMaterial({ color: 0x2f7fe0 });
  private readonly matHot = new THREE.MeshBasicMaterial({ color: 0x7fe3ff });
  private readonly matPick = new THREE.MeshBasicMaterial({ visible: false });

  constructor(private config: () => ScalpConfig) {
    this.group.name = 'head-editor';
    this.group.renderOrder = 10;
  }

  setMode(mode: HeadMode) {
    this.mode = mode;
    this.drag = null;
    this.rebuild();
  }

  /** The points of one side (+1 = the character's left, +x). */
  private knots(cfg: ScalpConfig, side: 1 | -1): HairlineKnot[] {
    return side < 0 && cfg.hairline.left ? cfg.hairline.left : cfg.hairline.knots;
  }

  /** Re-place the handles for the current configuration. */
  rebuild() {
    for (const h of [...this.handles, ...this.earHandles]) this.group.remove(h);
    this.handles = [];
    this.earHandles = [];
    const cfg = this.config();
    if (this.mode === 'hairline' || this.mode === 'sideburns') {
      for (const side of [1, -1] as const) {
        const knots = this.mode === 'hairline' ? this.knots(cfg, side) : [];
        knots.forEach(([az, y, corner], i) => {
          const end = i === 0 || i === knots.length - 1;
          if (end && side < 0) return;
          const a = i === 0 ? 0 : i === knots.length - 1 ? Math.PI : az;
          const p = headPointAt(a, y + hairlineModifiers(cfg.hairline, a), side);
          if (!p) return;
          const h = this.makeHandle(p, end ? this.matEnd : corner ? this.matCorner : this.matKnot, { knot: i, side }, 1, corner === 1);
          this.handles.push(h);
        });
        // The sideburn's corners (one shape, mirrored: either side's handles move both).
        if (cfg.sideburns.length > 0.001 && cfg.sideburns.width > 0.001) {
          for (const [name, p, z] of this.sideburnPoints(cfg, side)) {
            const h = this.makeHandle(p, this.matSideburn, { side, z }, 1.05);
            h.userData.corner = name;
            this.handles.push(h);
          }
        }
      }
    } else if (this.mode === 'ears') {
      const e = cfg.ears;
      for (const side of [1, -1]) {
        const p = traceHead(new THREE.Vector3(side * 0.25, e.y, e.z), new THREE.Vector3(-side, 0, 0), 0.3);
        if (!p) continue;
        this.earHandles.push(this.makeHandle(p, this.matEar, { ear: side }, 1.6));
      }
    }
  }

  /**
   * Where the sideburn's handles sit on one side of the head, each on the outline itself:
   * where its front edge leaves the temple's hairline, the front corner of its foot, and
   * the end of its foot at the ear. (The shape's own top and back corners lie hidden
   * under the hair above and the ear's zone.)
   */
  private sideburnPoints(cfg: ScalpConfig, side: 1 | -1): Array<[SideburnCorner, THREE.Vector3, number]> {
    const c = sideburnCorners(cfg), sb = cfg.sideburns;
    const ear = cfg.ears.y + cfg.ears.height;
    const at = (z: number, y: number) => traceHead(new THREE.Vector3(side * 0.25, y, z), new THREE.Vector3(-side, 0, 0), 0.3);
    const out: Array<[SideburnCorner, THREE.Vector3, number]> = [];
    const [zT, yT] = c.top, [zF, yF] = c.front, [zB, yB] = c.back;
    // Down the front edge until the sideburn, not the scalp's own outline, is what covers it.
    const frontAt = (y: number) => zT - sb.taper * sb.width * Math.min(1, Math.max(0, (ear - y) / sb.length));
    let top: [THREE.Vector3, number] | null = null;
    for (let y = yT; y > yF + 0.002 && !top; y -= 0.0015) {
      const z = frontAt(y), inside = at(z - 0.002, y);
      if (!inside || scalpPoint(inside.x, inside.y, inside.z).sideburn < 0.5) continue;
      const p = at(z, y);
      if (p) top = [p, z];
    }
    if (!top) {
      const p = at(zT, yT);
      if (p) top = [p, zT];
    }
    if (top) out.push(['top', top[0], top[1]]);
    const front = at(zF, yF);
    if (front) out.push(['front', front, zF]);
    // Along the foot from the ear forwards until it is clear of the ear's zone.
    for (let k = 0; k <= 30; k++) {
      const z = zB + ((zF - zB) * k) / 30, y = yB + ((yF - yB) * k) / 30;
      const above = at(z, y + 0.002);
      if (k < 28 && (!above || earClearance(above.x, above.y, above.z) < 0.5)) continue;
      const p = at(z, y);
      if (p) out.push(['back', p, z]);
      break;
    }
    return out;
  }

  private makeHandle(p: THREE.Vector3, mat: THREE.Material, data: Record<string, number>, scale = 1, square = false): THREE.Mesh {
    const m = new THREE.Mesh(square ? this.cornerGeo : this.handleGeo, mat);
    m.position.copy(p).addScaledVector(headNormal(p), 0.0015);
    m.scale.setScalar(scale);
    m.userData = { ...data, material: mat };
    // A larger invisible sphere makes small handles easy to grab.
    const pick = new THREE.Mesh(this.pickGeo, this.matPick);
    m.add(pick);
    this.group.add(m);
    return m;
  }

  private hitHandle(ray: THREE.Ray): THREE.Mesh | null {
    const list = this.mode === 'ears' ? this.earHandles : this.handles;
    const picks = list.map((h) => h.children[0]);
    const p = raycastMeshes(ray, picks);
    if (!p) return null;
    let best: THREE.Mesh | null = null, bestD = Infinity;
    for (const h of list) {
      const d = h.position.distanceTo(p);
      if (d < bestD) [best, bestD] = [h, d];
    }
    return best;
  }

  hover(ray: THREE.Ray | null) {
    const h = ray && this.mode !== 'none' ? this.hitHandle(ray) : null;
    if (h === this.hovered) return;
    if (this.hovered) this.hovered.material = this.hovered.userData.material;
    this.hovered = h;
    if (h) h.material = this.matHot;
  }

  /** Returns true if the editor takes this pointer press (so the camera doesn't orbit). */
  pointerDown(ray: THREE.Ray, e: PointerEvent): boolean {
    if (this.mode === 'none') return false;
    const handle = this.hitHandle(ray);
    const cfg = this.config();
    if (this.mode === 'ears') {
      const hit = handle ? handle.position : traceHead(ray.origin, ray.direction);
      if (!hit || Math.abs(hit.x) < cfg.ears.inner * 0.8) return false;
      this.drag = { kind: 'ear' };
      this.moveEar(hit);
      return true;
    }
    if (handle && handle.userData.corner) {
      this.drag = { kind: 'sideburn', corner: handle.userData.corner as SideburnCorner, z: handle.userData.z as number };
      return true;
    }
    if (handle) {
      const k = handle.userData.knot as number, side = handle.userData.side as 1 | -1;
      const knots = this.knots(cfg, side);
      const inner = k > 0 && k < knots.length - 1;
      if (e.altKey) {
        if (inner) {
          this.eachSide(cfg, side, (list) => list.splice(k, 1));
          this.commit(cfg, true);
        }
        return true;
      }
      // Double-click: sharp corner ↔ smooth point.
      const now = performance.now();
      if (inner && now - this.lastClick.time < 350 && this.lastClick.knot === k && this.lastClick.side === side) {
        this.eachSide(cfg, side, (list) => {
          const p = list[k];
          list[k] = p[2] === 1 ? [p[0], p[1]] : [p[0], p[1], 1];
        });
        this.lastClick.time = 0;
        this.commit(cfg, true);
        return true;
      }
      this.lastClick = { time: now, knot: k, side };
      this.drag = { kind: 'knot', knot: k, side };
      return true;
    }
    if (e.shiftKey && this.mode === 'hairline') {
      const hit = traceHead(ray.origin, ray.direction);
      if (!hit) return false;
      const side: 1 | -1 = hit.x >= 0 ? 1 : -1;
      const az = Math.abs(Math.atan2(hit.x, hit.z));
      const y = hit.y - hairlineModifiers(cfg.hairline, az);
      // Insert into the nearest stretch of the control polygon.
      const knots = this.knots(cfg, side);
      let best = 0, bestD = Infinity;
      for (let i = 0; i < knots.length - 1; i++) {
        const ax = knots[i][0] * AZ_SCALE, ay = knots[i][1], bx = knots[i + 1][0] * AZ_SCALE - ax, by = knots[i + 1][1] - ay;
        const t = Math.max(0, Math.min(1, ((az * AZ_SCALE - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1e-9)));
        const d = Math.hypot(az * AZ_SCALE - ax - bx * t, y - ay - by * t);
        if (d < bestD) [best, bestD] = [i, d];
      }
      this.eachSide(cfg, side, (list) => list.splice(best + 1, 0, [az, y]));
      this.commit(cfg, false);
      this.drag = { kind: 'knot', knot: best + 1, side };
      return true;
    }
    return false;
  }

  /** Apply a change to the dragged side's points — and to the other side's when it has its own. */
  private eachSide(cfg: ScalpConfig, side: 1 | -1, f: (list: HairlineKnot[], own: boolean) => void, both = false) {
    f(this.knots(cfg, side), true);
    if (both && cfg.hairline.left) f(this.knots(cfg, side < 0 ? 1 : -1), false);
  }

  pointerMove(ray: THREE.Ray) {
    if (!this.drag) return;
    const hit = traceHead(ray.origin, ray.direction);
    if (!hit) return;
    if (this.drag.kind === 'ear') {
      this.moveEar(hit);
      return;
    }
    const cfg = this.config();
    if (this.drag.kind === 'sideburn') {
      const c = sideburnCorners(cfg);
      if (this.drag.corner === 'front') moveSideburnCorner(cfg, 'front', hit.z, hit.y);
      // The front edge slides forwards and back; where it meets the temple is the hairline's to say.
      else if (this.drag.corner === 'top') moveSideburnCorner(cfg, 'top', hit.z, c.top[1]);
      else {
        // The ear end of the foot moves up and down: the foot turns about its front corner.
        const [zF, yF] = c.front, [zB] = c.back;
        const reach = this.drag.z - zF;
        if (Math.abs(reach) > 0.003) moveSideburnCorner(cfg, 'back', zB, yF + ((hit.y - yF) * (zB - zF)) / reach);
      }
      this.commit(cfg, false);
      return;
    }
    const { knot: k, side } = this.drag;
    const knots = this.knots(cfg, side);
    const end = k === 0 || k === knots.length - 1;
    // Points are free to go anywhere on their own side of the head; the two ends stay on the mid-line.
    const az = k === 0 ? 0 : k === knots.length - 1 ? Math.PI : Math.min(Math.PI - 0.02, Math.max(0.02, Math.abs(Math.atan2(hit.x * side, hit.z))));
    const y = hit.y - hairlineModifiers(cfg.hairline, az);
    const corner = knots[k][2];
    const next: HairlineKnot = corner ? [az, y, 1] : [az, y];
    // The ends belong to both sides.
    this.eachSide(cfg, side, (list, own) => {
      if (own) list[k] = next;
      else list[k === 0 ? 0 : list.length - 1] = [az, y];
    }, end);
    this.commit(cfg, false);
  }

  pointerUp() {
    if (!this.drag) return;
    this.drag = null;
    this.commit(this.config(), true);
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  private moveEar(hit: THREE.Vector3) {
    const cfg = this.config();
    cfg.ears.y = hit.y;
    cfg.ears.z = hit.z;
    this.commit(cfg, false);
  }

  private commit(cfg: ScalpConfig, final: boolean) {
    setScalpConfig(cfg);
    this.onChange(cloneScalpConfig(cfg), final);
    this.rebuild();
  }
}
