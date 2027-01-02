// Handles over a playground's view: lines, shapes to take hold of and dots, each at its place in the scene, drawn over the canvas and dragged. What a drag means is
// its owner's (carTools.ts). An SVG, so nothing of it is in the picture the page is judged by. Dev pages only; empty, it costs nothing.
import * as THREE from 'three';
import './handles.css';

export type P3 = readonly [number, number, number];
export interface Line { pts: P3[]; closed?: boolean; /** guide, path, grab */ kind: string; /** taken hold of whole */ id?: string; /** a click on a stretch of it */ edge?: boolean }
export interface Dot { id: string; at: P3; kind: string; on?: boolean; title?: string }
export interface Marks { lines: Line[]; dots: Dot[] }
export interface Owner {
  marks(): Marks;
  down?(id: string, ray: THREE.Ray, e: PointerEvent): void; drag(id: string, ray: THREE.Ray, e: PointerEvent): void; up?(id: string): void;
  /** a stretch of line `line` clicked: the corner it starts at */
  edge?(line: number, k: number, ray: THREE.Ray, e: PointerEvent): void;
  /** true: it was for the owner */
  key?(e: KeyboardEvent): boolean;
}
const NS = 'http://www.w3.org/2000/svg', el = (n: string, c: string): SVGElement => { const e = document.createElementNS(NS, n); e.setAttribute('class', c); return e; };

export class Handles {
  private svg = el('svg', 'pg-handles') as SVGSVGElement; private owner: Owner | null = null; private made = ''; private parts: { place(m: Marks): void }[] = [];
  constructor(private canvas: HTMLCanvasElement, private camera: THREE.PerspectiveCamera, private held: (on: boolean) => void) {
    document.body.append(this.svg);
    addEventListener('keydown', (e) => { const t = e.target as HTMLElement; if (!this.owner?.key || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return; if (this.owner.key(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  give(o: Owner | null): void { this.owner = o; this.made = ''; this.svg.replaceChildren(); this.parts = []; this.update(); }
  /** the pointer's way into the scene */
  ray(e: { clientX: number; clientY: number }): THREE.Ray {
    const r = this.canvas.getBoundingClientRect(), c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera); return c.ray;
  }
  private hold(n: SVGElement, id: () => string): void {
    n.addEventListener('pointerdown', (e) => {
      if (e.button || !this.owner) return;
      e.preventDefault(); e.stopPropagation(); this.canvas.focus(); n.setPointerCapture(e.pointerId); this.held(true);
      const o = this.owner, k = id(); o.down?.(k, this.ray(e), e);
      const move = (q: PointerEvent): void => o.drag(k, this.ray(q), q), end = (): void => { n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', end); n.removeEventListener('pointercancel', end); this.held(false); o.up?.(k); };
      n.addEventListener('pointermove', move); n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
    });
    // (the view still turns and nears under them)
    n.addEventListener('wheel', (e) => { e.preventDefault(); this.canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
  }
  /** once a frame: everything where the camera has it */
  update(): void {
    if (!this.owner) return;
    const m = this.owner.marks(), what = m.lines.map((l) => `${l.kind}${l.id ?? ''}${l.edge ? l.pts.length : ''}`).join() + '|' + m.dots.map((d) => d.kind + d.id).join(), r = this.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    const s = this.svg.style; s.left = `${r.left}px`; s.top = `${r.top}px`; s.width = `${r.width}px`; s.height = `${r.height}px`;
    const at = (p: P3): [number, number] => { v.set(...p).project(this.camera); return [(v.x * 0.5 + 0.5) * r.width, (0.5 - v.y * 0.5) * r.height]; };
    if (what !== this.made) {
      this.made = what; this.svg.replaceChildren(); this.parts = [];
      m.lines.forEach((l, i) => {
        const n = el(l.closed ? 'polygon' : 'polyline', `h-${l.kind}`); this.svg.append(n);
        if (l.id) this.hold(n, () => this.owner!.marks().lines[i].id!);
        this.parts.push({ place: (q) => n.setAttribute('points', q.lines[i].pts.map((p) => at(p).map((x) => x.toFixed(1)).join()).join(' ')) });
        if (l.edge) for (let k = 0; k < l.pts.length - (l.closed ? 0 : 1); k++) {
          const g = el('line', 'h-edge'); this.svg.append(g); const t = document.createElementNS(NS, 'title'); t.textContent = 'Click for a new point here'; g.append(t);
          g.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); e.stopPropagation(); this.canvas.focus(); this.owner?.edge?.(i, k, this.ray(e), e); });
          this.parts.push({ place: (q) => { const a = q.lines[i].pts, [x0, y0] = at(a[k]), [x1, y1] = at(a[(k + 1) % a.length]); for (const [n1, x] of [['x1', x0], ['y1', y0], ['x2', x1], ['y2', y1]] as const) g.setAttribute(n1, x.toFixed(1)); } });
        }
      });
      m.dots.forEach((d, i) => {
        const n = el('circle', ''); n.setAttribute('r', d.kind === 'size' ? '7' : '5.5'); this.svg.append(n);
        if (d.title) { const t = document.createElementNS(NS, 'title'); t.textContent = d.title; n.append(t); }
        this.hold(n, () => this.owner!.marks().dots[i].id);
        this.parts.push({ place: (q) => { const o = q.dots[i], [x, y] = at(o.at); n.setAttribute('cx', x.toFixed(1)); n.setAttribute('cy', y.toFixed(1)); n.setAttribute('class', `h-${o.kind}${o.on ? ' on' : ''}`); } });
      });
    }
    for (const p of this.parts) p.place(m);
  }
}
