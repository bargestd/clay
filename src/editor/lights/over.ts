// The lights over a view (view.ts draws them): an SVG laid on it, whose badges and grips take the mouse themselves, so the view under it
// keeps every press that is not on one. The world editor's (src/editor/modules/lights.tsx) and the model editor's
// (src/editor/model/lights.tsx). Nothing is there until somebody edits, and the picture is written again only when it changed.
import * as THREE from 'three';
import type { LightDoc } from '../../render/lights/doc';
import { draw, type Handle, type LightView } from './view';
import './lights.css';

export interface OverOf {
  view: LightView;
  /** where the view is on the page */
  rect(): { x: number; y: number; w: number; h: number };
  lights(): readonly LightDoc[];
  picked(): readonly string[];
  off(l: LightDoc): boolean;
  /** a badge clicked (Ctrl or ⌘: added or taken out) */
  pick(id: string, add: boolean): void;
  /** the arrows that move one (the world editor has its own gizmo for that) */
  move: boolean;
  /** badges and grips take the mouse now */
  live(): boolean;
  /** a grip taken, and let go */
  hold?(on: boolean): void;
}

export class LightOver {
  readonly el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  /** the mouse in the view (CSS pixels of it) */
  x = 0;
  y = 0;
  private grips: Handle[] = [];
  private was = '';
  private at = '';
  private readonly rc = new THREE.Raycaster();
  private grip: string | null = null;

  constructor(parent: HTMLElement, private readonly o: OverOf) {
    this.el.classList.add('li-over');
    parent.appendChild(this.el);
    this.el.addEventListener('pointerdown', this.down);
  }
  dispose(): void { this.up(); this.el.remove(); }

  /** once a frame while somebody edits */
  frame(show = true): void {
    const r = this.o.rect(), at = show ? `${r.x}px|${r.y}px|${r.w}px|${r.h}px|${this.o.live()}` : '';
    if (at !== this.at) {
      this.at = at;
      this.el.style.display = show ? '' : 'none';
      if (show) { const [left, top, width, height] = at.split('|'); Object.assign(this.el.style, { left, top, width, height }); this.el.classList.toggle('live', this.o.live()); }
    }
    if (!show) { if (this.was) this.el.innerHTML = this.was = ''; this.grips = []; return; }
    const d = draw(this.o.lights(), this.o.picked(), (l) => this.o.off(l), this.o.view, this.o.move);
    this.grips = d.grips;
    if (d.svg !== this.was) this.el.innerHTML = this.was = d.svg;
  }

  private readonly down = (e: PointerEvent): void => {
    if (e.button) return;
    const t = (e.target as Element).closest('[data-light],[data-grip]');
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    const id = t.getAttribute('data-light');
    if (id !== null) { this.o.pick(id, e.ctrlKey || e.metaKey); return; }
    this.grip = t.getAttribute('data-grip');
    this.o.hold?.(true);
    addEventListener('pointermove', this.drag, true);
    addEventListener('pointerup', this.up, true);
    addEventListener('pointercancel', this.up, true);
  };
  private readonly drag = (e: PointerEvent): void => {
    e.stopPropagation();
    const r = this.o.rect(), { view } = this.o;
    this.x = e.clientX - r.x; this.y = e.clientY - r.y;
    this.rc.setFromCamera(new THREE.Vector2((this.x / view.width) * 2 - 1, 1 - (this.y / view.height) * 2), view.camera);
    this.grips.find((g) => g.id === this.grip)?.drag(this.rc.ray.clone());
  };
  private readonly up = (): void => {
    if (!this.grip) return;
    this.grip = null;
    removeEventListener('pointermove', this.drag, true);
    removeEventListener('pointerup', this.up, true);
    removeEventListener('pointercancel', this.up, true);
    this.o.hold?.(false);
  };
}
