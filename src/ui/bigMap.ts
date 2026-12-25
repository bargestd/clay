// The full-screen map (M; Quality.bigMap): the minimap's tiles over the whole window, north up, to look round the city
// and set the waypoint (src/ui/waypoint.ts). Drawn by the minimap's worker (src/workers/minimap.worker.ts) on a second
// OffscreenCanvas; this is its element and its input: drag to move, the wheel (or + and -) to zoom about the pointer,
// a click to set the waypoint (on it, to clear it), a right-click to clear it, M or Escape to shut. While it is open
// the page's and the game's keys are held back and the view behind it is not drawn (src/main.ts). Shut, its canvas is
// emptied and its tiles go back to the minimap's bound: it costs nothing until it is opened again.
import { memory } from '../stream/memory';
import { BIG_MPP, TILE, bigTileCap, type MinimapRequest } from './minimapWire';
import { waypoint } from './waypoint';

/** the scale bar's lengths (m) */
const BARS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

export class BigMap {
  readonly el: HTMLDivElement;
  private readonly cv: HTMLCanvasElement;
  private readonly left: HTMLSpanElement;
  private readonly bar: HTMLElement;
  private readonly barText: HTMLElement;
  private handed = false;
  private bytes = 0;
  open = false;
  /** where it looks (local m) and its scale (m a CSS pixel) */
  x = 0;
  y = 0;
  mpp: number = BIG_MPP.open;
  /** a drag: where it started (client pixels), and whether it has moved past a click */
  private down: { x: number; y: number; id: number; moved: boolean } | null = null;

  constructor(private readonly ratioCap: number, private readonly send: (m: MinimapRequest, t?: Transferable[]) => void,
    private readonly where: () => { x: number; y: number }) {
    const el = document.createElement('div');
    el.id = 'bigmap';
    el.hidden = true;
    el.innerHTML = `<canvas aria-label="Map: click to set the waypoint"></canvas><div class="bm-bar"><span class="bm-left"></span>`
      + `<span class="bm-scale"><i></i><b></b></span><span class="bm-keys">Click: set the waypoint · Right-click: clear it · `
      + `Drag: move · Wheel: zoom · M or Esc: close</span>`
      + `<a class="bm-credits" href="${import.meta.env.BASE_URL}credits.html" target="_blank" rel="noreferrer">© OpenStreetMap contributors, and all credits</a></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.cv = el.querySelector('canvas')!;
    this.left = el.querySelector('.bm-left')!;
    this.bar = el.querySelector('.bm-scale i')!;
    this.barText = el.querySelector('.bm-scale b')!;
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      cv.setPointerCapture(e.pointerId);
      this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const d = this.down;
      if (!d || d.id !== e.pointerId) return;
      const mx = e.clientX - d.x, my = e.clientY - d.y;
      if (!d.moved && Math.hypot(mx, my) < 4) return;
      d.moved = true;
      this.x -= mx * this.mpp;
      this.y += my * this.mpp;
      d.x = e.clientX; d.y = e.clientY;
      this.view();
    });
    cv.addEventListener('pointerup', (e) => {
      const d = this.down;
      this.down = null;
      if (!d || d.id !== e.pointerId || d.moved) return;
      // a click: the waypoint there, or cleared when it is on the waypoint
      const [wx, wy] = this.at(e.clientX, e.clientY), w = waypoint.get();
      if (w && Math.hypot(w.x - wx, w.y - wy) < 12 * this.mpp) waypoint.clear();
      else waypoint.set(wx, wy);
    });
    cv.addEventListener('pointercancel', () => (this.down = null));
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); waypoint.clear(); });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY);
    }, { passive: false });
    addEventListener('resize', () => { if (this.open) this.size(); });
    waypoint.subscribe(() => this.tell());
  }

  toggle(): void { if (this.open) this.hide(); else this.show(); }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.el.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
    const p = this.where();
    this.x = p.x; this.y = p.y; this.mpp = BIG_MPP.open;
    if (!this.handed) {
      const off = this.cv.transferControlToOffscreen();
      this.send({ type: 'bigCanvas', canvas: off }, [off]);
      this.handed = true;
    }
    this.size();
    this.view();
    this.tell();
    addEventListener('keydown', this.onKey, true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.el.hidden = true;
    this.down = null;
    this.send({ type: 'big', w: 0, h: 0, ratio: 1 });
    memory.remove('bigmap', this.bytes);
    this.bytes = 0;
    removeEventListener('keydown', this.onKey, true);
  }

  /** the local point (m) under client pixel (cx, cy) */
  at(cx: number, cy: number): [number, number] {
    const r = this.cv.getBoundingClientRect();
    return [this.x + (cx - r.left - r.width / 2) * this.mpp, this.y - (cy - r.top - r.height / 2) * this.mpp];
  }

  private size(): void {
    const r = this.cv.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, this.ratioCap);
    const w = Math.round(r.width * ratio), h = Math.round(r.height * ratio);
    this.send({ type: 'big', w, h, ratio });
    memory.remove('bigmap', this.bytes);
    this.bytes = bigTileCap(w, h) * TILE * TILE * 4 + w * h * 4 * 2;
    memory.add('bigmap', this.bytes);
  }

  /** zoomed by f (more than 1: out) about client pixel (cx, cy) */
  private zoom(f: number, cx: number, cy: number): void {
    const [wx, wy] = this.at(cx, cy);
    const mpp = Math.min(BIG_MPP.max, Math.max(BIG_MPP.min, this.mpp * f));
    const r = this.cv.getBoundingClientRect();
    this.mpp = mpp;
    this.x = wx - (cx - r.left - r.width / 2) * mpp;
    this.y = wy + (cy - r.top - r.height / 2) * mpp;
    this.view();
  }

  private view(): void {
    this.send({ type: 'bigView', x: this.x, y: this.y, mpp: this.mpp });
    // the scale bar: the longest of BARS that fits 140 pixels
    let m = BARS[0];
    for (const b of BARS) if (b / this.mpp <= 140) m = b;
    this.bar.style.width = `${Math.round(m / this.mpp)}px`;
    this.barText.textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  }

  /** what is left to the waypoint, or how to set one */
  private tell(): void {
    if (!this.open) return;
    const w = waypoint.get(), r = waypoint.route;
    const far = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
    this.left.textContent = !w ? 'No waypoint' : !r ? `${w.name ?? 'Waypoint'}: finding the way…`
      : r.ok ? `${w.name ?? 'Waypoint'}: ${far(r.left)} by road` : `${w.name ?? 'Waypoint'}: no road leads there`;
  }

  /** while open: M and Escape shut it, + and - zoom, the arrows move it; no other key reaches the page or the game */
  private readonly onKey = (e: KeyboardEvent): void => {
    const r = this.cv.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, step = 120 * this.mpp;
    if (e.code === 'KeyM' || e.code === 'Escape') { if (!e.repeat) this.hide(); }
    else if (e.key === '+' || e.key === '=') this.zoom(1 / 1.5, cx, cy);
    else if (e.key === '-' || e.key === '_') this.zoom(1.5, cx, cy);
    else if (e.code === 'ArrowLeft') { this.x -= step; this.view(); }
    else if (e.code === 'ArrowRight') { this.x += step; this.view(); }
    else if (e.code === 'ArrowUp') { this.y += step; this.view(); }
    else if (e.code === 'ArrowDown') { this.y -= step; this.view(); }
    else { e.stopPropagation(); return; }
    e.preventDefault();
    e.stopPropagation();
  };
}
