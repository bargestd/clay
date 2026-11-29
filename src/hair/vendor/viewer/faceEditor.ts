import * as THREE from 'three';
import {
  cloneFaceConfig, editFaceLine, FACE_LINES, faceLineAt, faceLineBase, faceLineKnots, faceLineX, faceLineY,
  type FaceConfig, type FaceKnot, type FaceLine, type FacePart,
} from '../head/face';
import { headNormal, headPointAt, raycastMeshes, traceHead } from './picking';

export type FaceEditMode = 'none' | FacePart;

/** Closest two points of a line may come, in the line's own measure. */
const GAP: Record<FacePart, number> = { beard: 0.03, moustache: 0.03, brows: 0.04 };

/**
 * Direct manipulation of a beard's or a moustache's outline on the face, as the hairline
 * is shaped on the head. Each line of the outline (a beard's cheek line and neckline, a
 * moustache's upper and lower edges) carries points: drag one to move the line there,
 * Shift-click the face to add one, Alt-click one to remove it, double-click it to make it
 * a sharp corner (a square) or smooth again. Both sides move together unless the outline
 * has been given a side of its own. Changes go through onChange: `final` is false while
 * dragging, true on release.
 */
export class FaceEditor {
  readonly group = new THREE.Group();
  mode: FaceEditMode = 'none';
  onChange: (face: FaceConfig, final: boolean) => void = () => {};
  private handles: THREE.Mesh[] = [];
  private drag: { line: FaceLine; knot: number; side: 1 | -1 } | null = null;
  private hovered: THREE.Mesh | null = null;
  private lastClick = { time: 0, line: '', knot: -1, side: 0 };
  private readonly handleGeo = new THREE.SphereGeometry(0.0016, 16, 12);
  private readonly cornerGeo = new THREE.BoxGeometry(0.0028, 0.0028, 0.0028);
  private readonly pickGeo = new THREE.SphereGeometry(0.0034, 8, 6);
  /** One colour per line of a part: the first amber, the second blue. */
  private readonly matLine = [new THREE.MeshBasicMaterial({ color: 0xffd27a }), new THREE.MeshBasicMaterial({ color: 0x5aa2ff })];
  private readonly matHot = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly matPick = new THREE.MeshBasicMaterial({ visible: false });

  constructor(private config: () => FaceConfig) {
    this.group.name = 'face-editor';
    this.group.renderOrder = 10;
  }

  setMode(mode: FaceEditMode) {
    this.mode = mode;
    this.drag = null;
    this.rebuild();
  }

  /** Where a line's point sits on the face: p along the line, height y, on one side. */
  private point(cfg: FaceConfig, part: FacePart, p: number, y: number, side: 1 | -1): THREE.Vector3 | null {
    if (part === 'beard') return headPointAt(p, y, side);
    return traceHead(new THREE.Vector3(side * faceLineX(cfg, part, p), y, 0.3), new THREE.Vector3(0, 0, -1), 0.4);
  }

  /** The lines that have something to shape: a beard without cheeks has no cheek line. */
  private lines(cfg: FaceConfig, part: FacePart): FaceLine[] {
    return FACE_LINES[part].filter((l) => !(part === 'beard' && l.id === 'cheek' && cfg.beard.cheeks <= 0));
  }

  /** Re-place the handles for the current configuration. */
  rebuild() {
    for (const h of this.handles) this.group.remove(h);
    this.handles = [];
    this.hovered = null;
    if (this.mode === 'none') return;
    const cfg = this.config(), part = this.mode;
    for (const line of this.lines(cfg, part)) {
      const mat = this.matLine[FACE_LINES[part].indexOf(line) % 2];
      for (const side of [1, -1] as const) {
        faceLineKnots(cfg, part, line.id, side).forEach(([p, , corner], i) => {
          // A point on the middle of the face is one point, not one per side.
          if (line.mid && i === 0 && side < 0) return;
          const at = this.point(cfg, part, p, faceLineY(cfg, part, line.id, p, side), side);
          if (!at) return;
          const m = new THREE.Mesh(corner === 1 ? this.cornerGeo : this.handleGeo, mat);
          m.position.copy(at).addScaledVector(headNormal(at), 0.0012);
          // A moustache and a brow are small: so are their points.
          m.scale.setScalar(part === 'beard' ? 1 : 0.6);
          m.userData = { line, knot: i, side, material: mat };
          // A larger invisible sphere makes small handles easy to grab.
          m.add(new THREE.Mesh(this.pickGeo, this.matPick));
          this.group.add(m);
          this.handles.push(m);
        });
      }
    }
  }

  private hitHandle(ray: THREE.Ray): THREE.Mesh | null {
    const p = raycastMeshes(ray, this.handles.map((h) => h.children[0]));
    if (!p) return null;
    let best: THREE.Mesh | null = null, bestD = Infinity;
    for (const h of this.handles) {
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
    const part = this.mode, cfg = this.config();
    const handle = this.hitHandle(ray);
    if (handle) {
      const line = handle.userData.line as FaceLine, k = handle.userData.knot as number, side = handle.userData.side as 1 | -1;
      const count = faceLineKnots(cfg, part, line.id, side).length;
      const inner = k > 0 && k < count - 1;
      if (e.altKey) {
        if (inner) {
          editFaceLine(cfg, part, line.id, side, (list) => list.splice(k, 1));
          this.commit(cfg, true);
        }
        return true;
      }
      // Double-click: sharp corner ↔ smooth point.
      const now = performance.now();
      if (inner && now - this.lastClick.time < 350 && this.lastClick.line === line.id && this.lastClick.knot === k && this.lastClick.side === side) {
        editFaceLine(cfg, part, line.id, side, (list) => {
          const q = list[k];
          list[k] = q[2] === 1 ? [q[0], q[1]] : [q[0], q[1], 1];
        });
        this.lastClick.time = 0;
        this.commit(cfg, true);
        return true;
      }
      this.lastClick = { time: now, line: line.id, knot: k, side };
      this.drag = { line, knot: k, side };
      return true;
    }
    if (e.shiftKey) {
      const hit = traceHead(ray.origin, ray.direction);
      if (!hit) return false;
      const side: 1 | -1 = hit.x >= 0 ? 1 : -1;
      const p = faceLineAt(cfg, part, hit.x, hit.z);
      // The new point joins the line that runs nearest.
      let line: FaceLine | null = null, bestD = Infinity;
      for (const l of this.lines(cfg, part)) {
        if (p < l.range[0] + GAP[part] * 0.5 || p > l.range[1] - GAP[part] * 0.5) continue;
        const d = Math.abs(hit.y - faceLineY(cfg, part, l.id, p, side));
        if (d < bestD) [line, bestD] = [l, d];
      }
      if (!line || bestD > 0.03) return false;
      const knots = faceLineKnots(cfg, part, line.id, side);
      if (knots.some((q) => Math.abs(q[0] - p) < GAP[part] * 0.5)) return false;
      const knot: FaceKnot = [p, hit.y - faceLineBase(cfg, part, line.id, p)];
      editFaceLine(cfg, part, line.id, side, (list) => list.push(knot.slice() as FaceKnot));
      this.commit(cfg, false);
      this.drag = { line, knot: knots.filter((q) => q[0] < p).length, side };
      return true;
    }
    return false;
  }

  pointerMove(ray: THREE.Ray) {
    if (!this.drag || this.mode === 'none') return;
    const hit = traceHead(ray.origin, ray.direction);
    if (!hit) return;
    const part = this.mode, cfg = this.config();
    const { line, knot: k, side } = this.drag;
    const knots = faceLineKnots(cfg, part, line.id, side);
    if (k >= knots.length) return;
    const first = k === 0, last = k === knots.length - 1;
    // A point slides along its line between its neighbours; the two ends stay at the line's ends.
    const p = first || last ? knots[k][0] : Math.min(knots[k + 1][0] - GAP[part], Math.max(knots[k - 1][0] + GAP[part], faceLineAt(cfg, part, hit.x * side, hit.z)));
    const dy = hit.y - faceLineBase(cfg, part, line.id, p);
    // A point on the middle of the face belongs to both sides.
    editFaceLine(cfg, part, line.id, side, (list, own) => {
      const i = own ? k : 0;
      list[i] = list[i][2] === 1 ? [own ? p : list[i][0], dy, 1] : [own ? p : list[i][0], dy];
    }, line.mid && first);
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

  private commit(cfg: FaceConfig, final: boolean) {
    this.onChange(cloneFaceConfig(cfg), final);
    this.rebuild();
  }
}
