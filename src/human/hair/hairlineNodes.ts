// The scalp's points on the head (his viewer/headEditor.ts, ported: his Head tab's "Edit points on the head" and its
// ears' editing, his Sideburns pane's "Edit points on the head"), on the character (skinNodes.ts puts them on its skin):
//
// - hairline: a node on each of his control points, both sides'. Drag one anywhere over the head; Shift-click the head
//   to add one (in the nearest stretch of the points), Alt-click one to take it out, double-click one for a sharp
//   corner (a square) or a smooth point again. Symmetric (the shape has no `left`) a node on either side moves both;
//   apart, each side has its own; the two ends (the middle of the forehead, the nape) are both sides', held on the
//   mid-line. The line through them is drawn on the skin. His three sideburn corners (diamonds) are here too.
// - sideburns: his three sideburn corners alone: where its front edge meets the temple (it slides forward and back),
//   the front corner of its foot (anywhere), the foot's end at the ear (up and down: the foot turns about its front
//   corner). One shape, mirrored: either side's corners move both.
// - ears: a handle on each ear's cleared zone; drag it, or click the side of the head, to move the zone (both ears).
//
// A drag is live (the hair regrown as it goes, the latest wins) and its release one undo step (onChange's `final`).
import * as THREE from 'three';
import {
  cloneScalpConfig, earClearance, hairlineCurve, hairlineModifiers, moveSideburnCorner, scalpPoint, setScalpConfig, sideburnCorners,
  type HairlineKnot, type ScalpConfig, type SideburnCorner,
} from '../../hair/vendor/head/scalp';
import { DOUBLE_MS, K_CORNER, K_EAR, K_END, K_KNOT, K_SIDEBURN, SkinNodes, hit, type NodesStage } from './skinNodes';

export type ScalpMode = 'hairline' | 'sideburns' | 'ears';
/** what a change was to: the hairline's points, the sideburns' shape, the ears' zone's place */
export type ScalpPart = 'hairline' | 'sideburns' | 'ears';

/** metres per radian of azimuth, for the distance between points (his AZ_SCALE) */
const AZ_SCALE = 0.085;
/** the nodes' lines: the hairline's points, the sideburn's corners, the ears' handles */
const L_KNOT = 0, L_SIDEBURN = 1, L_EAR = 2;
const CORNERS: SideburnCorner[] = ['top', 'front', 'back'];

type Drag =
  | { kind: 'knot'; knot: number; side: 1 | -1; what: string; moved: boolean }
  | { kind: 'sideburn'; corner: SideburnCorner; z: number; moved: boolean }
  | { kind: 'ear'; moved: boolean };

export class HairlineNodes extends SkinNodes {
  /** a change: live while dragged, `final` on a release or a click (one undo step), `what` its label */
  onChange: (cfg: ScalpConfig, part: ScalpPart, final: boolean, what: string) => void = () => {};
  private cfg: ScalpConfig;
  private key = '';
  private drag: Drag | null = null;
  private lastClick = { time: 0, knot: -1, side: 0 };

  constructor(st: NodesStage, cfg: ScalpConfig, readonly mode: ScalpMode) {
    // (his head editor's beads: 2.1 mm, no line of their own: the zone's edge on the skin is the outline)
    super(st, `scalp_${mode}`, { radius: 0.0021, face: false, lines: false });
    this.cfg = cloneScalpConfig(cfg);
    this.key = JSON.stringify(cfg);
    setScalpConfig(this.cfg);
    this.build();
  }

  protected get dragging(): boolean { return this.drag !== null; }

  /** the scalp as the DNA has it (a pick, an undo, a slider): the nodes put on it; not while one is dragged */
  set(cfg: ScalpConfig): void {
    if (this.drag) return;
    const key = JSON.stringify(cfg);
    if (key === this.key) return;
    this.key = key;
    this.cfg = cloneScalpConfig(cfg);
    setScalpConfig(this.cfg);
    this.build();
  }

  /** a side's points (+1 the character's left; the other side's own when the sides are apart) */
  private knots(side: number): HairlineKnot[] {
    const h = this.cfg.hairline;
    return side < 0 && h.left ? h.left : h.knots;
  }

  protected layout(): void {
    const cfg = this.cfg, h = cfg.hairline;
    if (this.mode === 'hairline') {
      for (const side of [1, -1] as const) {
        const ks = this.knots(side);
        for (let i = 0; i < ks.length; i++) {
          const end = i === 0 || i === ks.length - 1;
          if (end && side < 0) continue;
          const a = i === 0 ? 0 : i === ks.length - 1 ? Math.PI : ks[i][0];
          if (this.placeRound(a, ks[i][1] + hairlineModifiers(h, a), side)) this.addNode(end ? K_END : ks[i][2] === 1 ? K_CORNER : K_KNOT, i, side, L_KNOT);
        }
        // (the line through them, his curve with the sliders')
        const c = hairlineCurve(h, side);
        this.lineBreak();
        for (let i = 0; i < c.length; i += 2) this.lineTo(this.placeRound(c[i], c[i + 1], side));
      }
    }
    if (this.mode !== 'ears' && cfg.sideburns.length > 0.001 && cfg.sideburns.width > 0.001) {
      for (const side of [1, -1] as const) this.sideburnPoints(side);
    }
    if (this.mode === 'ears') {
      for (const side of [1, -1] as const) if (this.placeSide(cfg.ears.z, cfg.ears.y, side)) this.addNode(K_EAR, 0, side, L_EAR);
    }
  }

  /**
   * His sideburn's handles on one side of the head, each on the outline itself: where its front edge leaves the
   * temple's hairline, the front corner of its foot, and the end of its foot at the ear (the shape's own top and back
   * corners lie hidden under the hair above and the ear's zone). His headEditor.ts sideburnPoints.
   */
  private sideburnPoints(side: 1 | -1): void {
    const cfg = this.cfg, c = sideburnCorners(cfg), sb = cfg.sideburns;
    const ear = cfg.ears.y + cfg.ears.height;
    const [zT, yT] = c.top, [zF, yF] = c.front, [zB, yB] = c.back;
    // (down the front edge until the sideburn, not the scalp's own outline, is what covers it)
    const frontAt = (y: number) => zT - sb.taper * sb.width * Math.min(1, Math.max(0, (ear - y) / sb.length));
    let top = false;
    for (let y = yT; y > yF + 0.002 && !top; y -= 0.0015) {
      const z = frontAt(y);
      if (!this.placeSide(z - 0.002, y, side) || scalpPoint(hit.x, hit.y, hit.z).sideburn < 0.5) continue;
      if (this.placeSide(z, y, side)) { this.addNode(K_SIDEBURN, 0, side, L_SIDEBURN, z); top = true; }
    }
    if (!top && this.placeSide(zT, yT, side)) this.addNode(K_SIDEBURN, 0, side, L_SIDEBURN, zT);
    if (this.placeSide(zF, yF, side)) this.addNode(K_SIDEBURN, 1, side, L_SIDEBURN, zF);
    // (along the foot from the ear forwards until it is clear of the ear's zone)
    for (let k = 0; k <= 30; k++) {
      const z = zB + ((zF - zB) * k) / 30, y = yB + ((yF - yB) * k) / 30;
      const above = this.placeSide(z, y + 0.002, side);
      if (k < 28 && (!above || earClearance(hit.x, hit.y, hit.z) < 0.5)) continue;
      if (this.placeSide(z, y, side)) this.addNode(K_SIDEBURN, 2, side, L_SIDEBURN, z);
      break;
    }
  }

  /** a change made: the scalp installed (his functions read it), the nodes put on it, the DNA told */
  private commit(part: ScalpPart, final: boolean, what: string): void {
    this.key = '';
    setScalpConfig(this.cfg);
    this.build();
    this.onChange(cloneScalpConfig(this.cfg), part, final, what);
  }

  /** a change to a side's points, and to the other side's too when it has its own and `both` (the ends are both's) */
  private eachSide(side: number, f: (list: HairlineKnot[], own: boolean) => void, both = false): void {
    f(this.knots(side), true);
    if (both && this.cfg.hairline.left) f(this.knots(-side), false);
  }

  // ---- the pointer (the stage's: stage.ts panelTool)

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    this.surface();
    const i = this.nodeAt(e);
    if (this.mode === 'ears') {
      // (his: the handle, or a click on the side of the head, moves the zone there)
      if (i < 0 && (!this.pick(ray) || Math.abs(hit.x) < this.cfg.ears.inner * 0.8)) return false;
      this.drag = { kind: 'ear', moved: false };
      if (i < 0) { this.moveEar(); this.drag.moved = true; }
      this.setHot(i >= 0 ? i : this.indexOf(0, hit.x >= 0 ? 1 : -1, L_EAR));
      this.cursor(true);
      return true;
    }
    if (i >= 0 && this.nodeLine[i] === L_SIDEBURN) {
      this.drag = { kind: 'sideburn', corner: CORNERS[this.nodeTag[i]], z: this.nodeAux[i], moved: false };
      this.setHot(i);
      this.cursor(true);
      return true;
    }
    if (i >= 0) {
      const k = this.nodeTag[i], side = this.nodeSide[i] as 1 | -1, ks = this.knots(side);
      const inner = k > 0 && k < ks.length - 1;
      if (e.altKey) {
        if (inner) {
          this.eachSide(side, (list) => list.splice(k, 1));
          this.hot = -1;
          this.commit('hairline', true, 'Hairline: a point taken out');
        }
        return true;
      }
      // (a double-click: a sharp corner, or a smooth point again)
      const now = performance.now();
      if (inner && now - this.lastClick.time < DOUBLE_MS && this.lastClick.knot === k && this.lastClick.side === side) {
        const corner = ks[k][2] === 1;
        this.eachSide(side, (list) => { const p = list[k]; list[k] = corner ? [p[0], p[1]] : [p[0], p[1], 1]; });
        this.lastClick.time = 0;
        this.commit('hairline', true, corner ? 'Hairline: a smooth point' : 'Hairline: a sharp corner');
        return true;
      }
      this.lastClick = { time: now, knot: k, side };
      this.drag = { kind: 'knot', knot: k, side, what: 'Hairline: a point moved', moved: false };
      this.setHot(i);
      this.cursor(true);
      return true;
    }
    if (this.mode === 'hairline' && e.shiftKey && this.pick(ray)) {
      const side: 1 | -1 = hit.x >= 0 ? 1 : -1;
      const az = Math.min(Math.PI - 0.02, Math.max(0.02, Math.abs(Math.atan2(hit.x, hit.z))));
      const y = hit.y - hairlineModifiers(this.cfg.hairline, az);
      // (into the nearest stretch of the side's points, his way: azimuth as distance at his scale)
      const ks = this.knots(side);
      let at = 0, bestD = Infinity;
      for (let j = 0; j < ks.length - 1; j++) {
        const ax = ks[j][0] * AZ_SCALE, ay = ks[j][1], bx = ks[j + 1][0] * AZ_SCALE - ax, by = ks[j + 1][1] - ay;
        const t = Math.max(0, Math.min(1, ((az * AZ_SCALE - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1e-9)));
        const d = Math.hypot(az * AZ_SCALE - ax - bx * t, y - ay - by * t);
        if (d < bestD) { at = j; bestD = d; }
      }
      this.eachSide(side, (list) => list.splice(at + 1, 0, [az, y]));
      this.drag = { kind: 'knot', knot: at + 1, side, what: 'Hairline: a point added', moved: true };
      this.commit('hairline', false, this.drag.what);
      this.setHot(this.indexOf(at + 1, side, L_KNOT));
      this.cursor(true);
      return true;
    }
    return false;
  }

  /** the ears' zone to the last place found (his moveEar: both ears, mirrored) */
  private moveEar(): void {
    this.cfg.ears.y = hit.y;
    this.cfg.ears.z = hit.z;
    this.commit('ears', false, 'Ears: moved');
  }

  move(_e: PointerEvent, ray: THREE.Ray): void {
    const d = this.drag;
    if (!d || !this.pick(ray)) return;
    d.moved = true;
    if (d.kind === 'ear') {
      this.moveEar();
      this.setHot(this.indexOf(0, hit.x >= 0 ? 1 : -1, L_EAR));
      return;
    }
    const cfg = this.cfg;
    if (d.kind === 'sideburn') {
      const c = sideburnCorners(cfg);
      if (d.corner === 'front') moveSideburnCorner(cfg, 'front', hit.z, hit.y);
      // (the front edge slides forwards and back; where it meets the temple is the hairline's to say)
      else if (d.corner === 'top') moveSideburnCorner(cfg, 'top', hit.z, c.top[1]);
      else {
        // (the ear end of the foot moves up and down: the foot turns about its front corner)
        const [zF, yF] = c.front, [zB] = c.back;
        const reach = d.z - zF;
        if (Math.abs(reach) > 0.003) moveSideburnCorner(cfg, 'back', zB, yF + ((hit.y - yF) * (zB - zF)) / reach);
      }
      const side = hit.x >= 0 ? 1 : -1;
      this.commit('sideburns', false, 'Sideburns: a corner moved');
      this.setHot(this.indexOf(CORNERS.indexOf(d.corner), side, L_SIDEBURN));
      return;
    }
    const k = d.knot, side = d.side, ks = this.knots(side), last = ks.length - 1;
    const end = k === 0 || k === last;
    // (free anywhere over its own side of the head; the ends held on the mid-line)
    const az = k === 0 ? 0 : k === last ? Math.PI : Math.min(Math.PI - 0.02, Math.max(0.02, Math.abs(Math.atan2(hit.x * side, hit.z))));
    const y = hit.y - hairlineModifiers(cfg.hairline, az);
    const next: HairlineKnot = ks[k][2] === 1 ? [az, y, 1] : [az, y];
    this.eachSide(side, (list, own) => {
      if (own) list[k] = next;
      else list[k === 0 ? 0 : list.length - 1] = [az, y];
    }, end);
    this.commit('hairline', false, d.what);
    this.setHot(this.indexOf(k, side, L_KNOT));
  }

  up(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (!d.moved) return;
    if (d.kind === 'knot') this.commit('hairline', true, d.what);
    else if (d.kind === 'sideburn') this.commit('sideburns', true, 'Sideburns: a corner moved');
    else this.commit('ears', true, 'Ears: moved');
  }
}
