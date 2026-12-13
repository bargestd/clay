// A beard's, a moustache's or the brows' outline shaped on the face (his viewer/faceEditor.ts, ported: his panes'
// "Edit outline on the face"), on the character (skinNodes.ts puts the points on its skin). Each line of the outline
// (a beard's cheek line and neckline, a moustache's upper and lower edges, a brow's upper and lower edges) carries
// points: drag one to move the line there (it slides along its line between its neighbours, its two ends stay at the
// line's ends), Shift-click the face to add one to the line that runs nearest, Alt-click one to take it out,
// double-click one for a sharp corner (a square) or a smooth point again. Both sides move together unless the outline
// has been given a side of its own (Symmetric off); a point on the middle of the face (a neckline's, a moustache's) is
// both sides'. The lines are drawn on the skin; his colours: the first line's points amber, the second's blue.
//
// His points are kept where he keeps them, on the part's numbers (`outline`: FaceOutline, his face.ts editFaceLine), so
// the sliders go on working under them. A drag is live (the hair regrown as it goes, the latest wins) and its release
// one undo step (onChange's `final`).
import * as THREE from 'three';
import {
  FACE_LINES, browInnerIn, cloneFaceConfig, editFaceLine, faceLineAt, faceLineBase, faceLineKnots, faceLineX, faceLineY,
  type FaceConfig, type FaceKnot, type FaceLine, type FaceOutline, type FacePart,
} from '../../hair/vendor/head/face';
import { setScalpConfig, type ScalpConfig } from '../../hair/vendor/head/scalp';
import { AMBER, DOUBLE_MS, K_CORNER, K_END, K_KNOT, SkinNodes, hit, type NodesStage } from './skinNodes';

/** the closest two points of a line may come, in the line's own measure (his GAP) */
const GAP: Record<FacePart, number> = { beard: 0.03, moustache: 0.03, brows: 0.04 };
/** steps a line is drawn in across its range */
const LINE_STEPS = 64;
const NAMES: Record<FacePart, string> = { beard: 'Beard', moustache: 'Moustache', brows: 'Brows' };
/** steps the brow's inner edge is drawn in */
const EDGE_STEPS = 16;

export class FaceNodes extends SkinNodes {
  /** a change of the part's outline (undefined: none): live while dragged, `final` on a release or a click (one undo
   *  step), `what` its label */
  onChange: (outline: FaceOutline | undefined, final: boolean, what: string) => void = () => {};
  private face: FaceConfig;
  private key = '';
  private drag: { line: FaceLine; li: number; knot: number; side: 1 | -1; what: string; moved: boolean } | null = null;
  private lastClick = { time: 0, line: '', knot: -1, side: 0 };

  constructor(st: NodesStage, readonly part: FacePart, face: FaceConfig, scalp: ScalpConfig) {
    // (his face editor's beads: 1.6 mm a beard's, 0.6 of that a moustache's and a brow's, small as they are)
    super(st, `face_${part}`, { radius: part === 'beard' ? 0.0016 : 0.00096, face: true, lines: true });
    this.face = cloneFaceConfig(face);
    this.key = JSON.stringify(face[part]) + JSON.stringify(scalp);
    // (a beard's cheek line runs to the sideburns and the ears: his scalp's, the character's)
    setScalpConfig(scalp);
    this.build();
  }

  protected get dragging(): boolean { return this.drag !== null; }

  /** the face (and the scalp) as the DNA has it (a pick, an undo, a slider): the points put on it; not while one is
   *  dragged */
  set(face: FaceConfig, scalp: ScalpConfig): void {
    if (this.drag) return;
    const key = JSON.stringify(face[this.part]) + JSON.stringify(scalp);
    if (key === this.key) return;
    this.key = key;
    this.face = cloneFaceConfig(face);
    setScalpConfig(scalp);
    this.build();
  }

  /** where a line's point sits on the face: p along the line, height y, on one side (his FaceEditor.point) */
  private point(p: number, y: number, side: number): boolean {
    if (this.part === 'beard') return this.placeRound(p, y, side);
    return this.placeFront(side * faceLineX(this.face, this.part, p), y);
  }

  /** the lines that have something to shape: a beard without cheeks has no cheek line */
  private lines(): FaceLine[] {
    return FACE_LINES[this.part].filter((l) => !(this.part === 'beard' && l.id === 'cheek' && this.face.beard.cheeks <= 0));
  }

  /** (the brows) a brow's edge at p, short of its inner end too: the edges carry on level there, slanted by the
   *  brow's tilt (his faceHair), the points' moves the inner end's */
  private browY(id: string, p: number, side: 1 | -1): number {
    const b = this.face.brows;
    return faceLineY(this.face, 'brows', id, Math.max(0, p), side) + Math.tan(b.tilt) * Math.min(0, p) * b.length;
  }

  /** (the brows) how far in from the brow's inner edge (its slant, its roundness: face.ts browInnerIn) a point at p
   *  and height y is, in the brow's own frame there */
  private browIn(p: number, y: number, side: 1 | -1): number {
    const b = this.face.brows, bottom = this.browY('browBottom', p, side);
    const h0 = this.browY('browTop', 0, side) - this.browY('browBottom', 0, side);
    return browInnerIn(b, faceLineX(this.face, 'brows', p), y - bottom, this.browY('browTop', p, side) - bottom, h0);
  }

  /** (the brows) a height `f` of the way from the brow's lower edge to its upper one at p */
  private browAcross(p: number, f: number, side: 1 | -1): number {
    const bottom = this.browY('browBottom', p, side);
    return bottom + (this.browY('browTop', p, side) - bottom) * f;
  }

  /** (the brows) where an edge meets the inner edge, in p (from half the brow's length short of its inner end to
   *  past its middle) */
  private browStart(id: string, side: 1 | -1): number {
    let lo = -0.5, hi = 0.6;
    if (this.browIn(lo, this.browY(id, lo, side), side) >= 0) return lo;
    if (this.browIn(hi, this.browY(id, hi, side), side) <= 0) return 0;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) * 0.5;
      if (this.browIn(m, this.browY(id, m, side), side) < 0) lo = m; else hi = m;
    }
    return hi;
  }

  /** (the brows) the p where the inner edge is, `f` of the way across the brow (0 its lower edge .. 1 its upper) */
  private browEdgeAt(f: number, side: 1 | -1): number {
    let lo = -0.6, hi = 0.6;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) * 0.5;
      if (this.browIn(m, this.browAcross(m, f, side), side) < 0) lo = m; else hi = m;
    }
    return hi;
  }

  protected layout(): void {
    const f = this.face, part = this.part, brows = part === 'brows';
    // (the brows: each edge drawn from where it meets the inner edge, slanted or round (Kobina, 21 Nov 2026), and the
    // inner edge itself between them; the edges' end points sit where the edges now start)
    const starts = new Map<string, number>();
    if (brows) for (const side of [1, -1] as const) for (const id of ['browTop', 'browBottom']) starts.set(`${id}${side}`, this.browStart(id, side));
    for (const line of this.lines()) {
      const li = FACE_LINES[part].indexOf(line), tone = li % 2 ? 0 : AMBER;
      for (const side of [1, -1] as const) {
        const ks = faceLineKnots(f, part, line.id, side);
        const p0 = starts.get(`${line.id}${side}`);
        ks.forEach(([p, , corner], i) => {
          // (a point on the middle of the face is one point, not one per side)
          if (line.mid && i === 0 && side < 0) return;
          // (a brow's knot the inner edge has cut away is off the line: not shown)
          if (p0 !== undefined && i > 0 && i < ks.length - 1 && p <= p0) return;
          const end = i === 0 || i === ks.length - 1;
          const at = i === 0 && p0 !== undefined ? p0 : p;
          if (this.point(at, brows ? this.browY(line.id, at, side) : faceLineY(f, part, line.id, p, side), side)) this.addNode((end ? K_END : corner === 1 ? K_CORNER : K_KNOT) + tone, i, side, li);
        });
        this.lineBreak();
        const [r0, r1] = line.range, a = p0 ?? r0;
        for (let s = 0; s <= LINE_STEPS; s++) {
          const p = a + ((r1 - a) * s) / LINE_STEPS;
          this.lineTo(this.point(p, brows ? this.browY(line.id, p, side) : faceLineY(f, part, line.id, p, side), side));
        }
      }
    }
    if (!brows) return;
    for (const side of [1, -1] as const) {
      const pb = starts.get(`browBottom${side}`)!, pt = starts.get(`browTop${side}`)!;
      const yb = this.browY('browBottom', pb, side), yt = this.browY('browTop', pt, side);
      this.lineBreak();
      this.lineTo(this.point(pb, yb, side));
      for (let s = 1; s < EDGE_STEPS; s++) {
        const p = this.browEdgeAt(s / EDGE_STEPS, side);
        this.lineTo(this.point(p, this.browAcross(p, s / EDGE_STEPS, side), side));
      }
      this.lineTo(this.point(pt, yt, side));
    }
  }

  /** a change made: the points put on it now, the DNA told */
  private commit(final: boolean, what: string): void {
    this.key = '';
    this.build();
    const o = this.face[this.part].outline;
    this.onChange(o ? (JSON.parse(JSON.stringify(o)) as FaceOutline) : undefined, final, what);
  }

  // ---- the pointer (the stage's: stage.ts panelTool)

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    this.surface();
    const f = this.face, part = this.part, name = NAMES[part];
    const i = this.nodeAt(e);
    if (i >= 0) {
      const li = this.nodeLine[i], line = FACE_LINES[part][li], k = this.nodeTag[i], side = this.nodeSide[i] as 1 | -1;
      const count = faceLineKnots(f, part, line.id, side).length;
      const inner = k > 0 && k < count - 1;
      if (e.altKey) {
        if (inner) {
          editFaceLine(f, part, line.id, side, (list) => list.splice(k, 1));
          this.hot = -1;
          this.commit(true, `${name}: a point taken out`);
        }
        return true;
      }
      // (a double-click: a sharp corner, or a smooth point again)
      const now = performance.now();
      if (inner && now - this.lastClick.time < DOUBLE_MS && this.lastClick.line === line.id && this.lastClick.knot === k && this.lastClick.side === side) {
        const corner = faceLineKnots(f, part, line.id, side)[k][2] === 1;
        editFaceLine(f, part, line.id, side, (list) => { const q = list[k]; list[k] = corner ? [q[0], q[1]] : [q[0], q[1], 1]; });
        this.lastClick.time = 0;
        this.commit(true, corner ? `${name}: a smooth point` : `${name}: a sharp corner`);
        return true;
      }
      this.lastClick = { time: now, line: line.id, knot: k, side };
      this.drag = { line, li, knot: k, side, what: `${name}: a point moved`, moved: false };
      this.setHot(i);
      this.cursor(true);
      return true;
    }
    if (e.shiftKey && this.pick(ray)) {
      const side: 1 | -1 = hit.x >= 0 ? 1 : -1;
      const p = faceLineAt(f, part, hit.x, hit.z);
      // (the new point joins the line that runs nearest)
      let line: FaceLine | null = null, bestD = Infinity;
      for (const l of this.lines()) {
        if (p < l.range[0] + GAP[part] * 0.5 || p > l.range[1] - GAP[part] * 0.5) continue;
        const d = Math.abs(hit.y - faceLineY(f, part, l.id, p, side));
        if (d < bestD) { line = l; bestD = d; }
      }
      if (!line || bestD > 0.03) return false;
      const ks = faceLineKnots(f, part, line.id, side);
      if (ks.some((q) => Math.abs(q[0] - p) < GAP[part] * 0.5)) return false;
      const knot: FaceKnot = [p, hit.y - faceLineBase(f, part, line.id, p)];
      editFaceLine(f, part, line.id, side, (list) => list.push(knot.slice() as FaceKnot));
      const li = FACE_LINES[part].indexOf(line), k = ks.filter((q) => q[0] < p).length;
      this.drag = { line, li, knot: k, side, what: `${name}: a point added`, moved: true };
      this.commit(false, this.drag.what);
      this.setHot(this.indexOf(k, side, li));
      this.cursor(true);
      return true;
    }
    return false;
  }

  move(_e: PointerEvent, ray: THREE.Ray): void {
    const d = this.drag;
    if (!d || !this.pick(ray)) return;
    const f = this.face, part = this.part;
    const { line, knot: k, side } = d;
    const ks = faceLineKnots(f, part, line.id, side);
    if (k >= ks.length) return;
    const first = k === 0, last = k === ks.length - 1;
    // (a point slides along its line between its neighbours; the two ends stay at the line's ends)
    const p = first || last ? ks[k][0] : Math.min(ks[k + 1][0] - GAP[part], Math.max(ks[k - 1][0] + GAP[part], faceLineAt(f, part, hit.x * side, hit.z)));
    const dy = hit.y - faceLineBase(f, part, line.id, p);
    // (a point on the middle of the face belongs to both sides)
    editFaceLine(f, part, line.id, side, (list, own) => {
      const i = own ? k : 0;
      list[i] = list[i][2] === 1 ? [own ? p : list[i][0], dy, 1] : [own ? p : list[i][0], dy];
    }, line.mid && first);
    d.moved = true;
    this.commit(false, d.what);
    this.setHot(this.indexOf(k, side, d.li));
  }

  up(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.moved) this.commit(true, d.what);
  }
}
