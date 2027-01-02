// The full-screen map (M; Quality.bigMap): the minimap's tiles over the whole window, north up, to look round the city
// and set the waypoint (src/ui/waypoint.ts). Drawn by the minimap's worker (src/workers/minimap.worker.ts) on a second
// OffscreenCanvas; this is its element and its input: drag to move, the wheel (or + and -) to zoom about the pointer,
// a click to set the waypoint (on it, to clear it; on a sign, to that place by its name, which shows
// under the pointer), a right-click to clear it, M or Escape to shut. By the waypoint stands "Take me there", which goes
// straight to it, as Enter does (Kobina, 1 Jan 2027): who goes, and how, is the page's (src/main.ts). While it is open
// the page's and the game's keys are held back and the view behind it is not drawn (src/main.ts). Shut, its canvas is
// emptied and its tiles go back to the minimap's bound: it costs nothing until it is opened again.
import { isKey, nameOf } from '../game/kit/keys';
import { memory } from '../stream/memory';
import { BIG_MPP, TILE, bigTileCap, type MinimapRequest } from './minimapWire';
import { waypoint } from './waypoint';
import { signAt } from '../services/map';
import { heard, menuSays } from '../sound/menu';

/** what a workshop is, by its trade (src/services/places.ts TRADES, which brings its wasm with it) */
const TRADES = ['Vulcanizer', 'Auto spraying', 'Car wash', 'Engine works'];
/** from this scale out (m a CSS pixel) the pumps are dots, and not picked */
const DOTS = 14;

/** the scale bar's lengths (m) */
const BARS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

export class BigMap {
  readonly el: HTMLDivElement;
  private readonly cv: HTMLCanvasElement;
  private readonly left: HTMLSpanElement;
  /** the key that shuts it, as it is now */
  private readonly key: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly barText: HTMLElement;
  private handed = false;
  private bytes = 0;
  open = false;
  /** where it looks (local m) and its scale (m a CSS pixel) */
  x = 0;
  y = 0;
  mpp: number = BIG_MPP.open;
  private readonly tip: HTMLDivElement;
  /** "Take me there", by the waypoint; and whether one is on the way */
  private readonly card: HTMLButtonElement;
  private going = false;
  /** a drag: where it started (client pixels), and whether it has moved past a click */
  private down: { x: number; y: number; id: number; moved: boolean } | null = null;

  constructor(private readonly ratioCap: number, private readonly send: (m: MinimapRequest, t?: Transferable[]) => void,
    private readonly where: () => { x: number; y: number },
    /** the player, or the view, taken to a place; `named`: a sign's. Done once they are there */
    private readonly go: (x: number, y: number, named: boolean) => Promise<void>,
    /** it is open, or shut again: the game stands still behind it (Kit.cover) */
    private readonly cover: (on: boolean) => void) {
    const el = document.createElement('div');
    el.id = 'bigmap';
    el.hidden = true;
    el.innerHTML = `<canvas aria-label="Map: click to set the waypoint"></canvas><div class="bm-bar"><span class="bm-left"></span>`
      + `<span class="bm-scale"><i></i><b></b></span><span class="bm-keys">Click: set the waypoint · Enter: go straight there · Right-click: clear it · `
      + `Drag: move · Wheel: zoom · <span></span> or Esc: close</span></div>`;   // (the map's credit is behind the pause menu's Credits: Kobina, 2 Jan 2027, "it's noisy")
    document.body.appendChild(el);
    this.el = el;
    this.cv = el.querySelector('canvas')!;
    this.left = el.querySelector('.bm-left')!;
    this.key = el.querySelector('.bm-keys span')!;
    this.bar = el.querySelector('.bm-scale i')!;
    this.barText = el.querySelector('.bm-scale b')!;
    const tip = this.tip = document.createElement('div'); tip.hidden = true; tip.setAttribute('role', 'tooltip');
    tip.style.cssText = 'position:absolute;transform:translate(-50%,calc(-100% - 15px));padding:6px 10px;border-radius:8px;background:rgba(16,20,24,.92);color:#eef2f4;font:600 13px/1.3 system-ui,sans-serif;pointer-events:none;white-space:nowrap;text-align:center';
    const card = this.card = document.createElement('button'); card.type = 'button'; card.className = 'bm-go'; card.hidden = true;
    el.append(tip, card); heard(el);
    card.addEventListener('click', () => void this.take());
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      cv.setPointerCapture(e.pointerId);
      this.down = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const d = this.down;
      if (!d) { this.point(e.clientX, e.clientY); return; }
      if (d.id !== e.pointerId) return;
      const mx = e.clientX - d.x, my = e.clientY - d.y;
      if (!d.moved && Math.hypot(mx, my) < 4) return;
      d.moved = true; this.point(NaN, NaN);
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
      if (w && Math.hypot(w.x - wx, w.y - wy) < 12 * this.mpp) { waypoint.clear(); menuSays('off'); }
      else { menuSays('choose'); const s = this.sign(wx, wy); if (s) waypoint.set(s.x, s.y, s.name); else waypoint.set(wx, wy); }
    });
    cv.addEventListener('pointerleave', () => this.point(NaN, NaN));
    cv.addEventListener('pointercancel', () => (this.down = null));
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (waypoint.get()) menuSays('off'); waypoint.clear(); });
    for (const on of [cv, card] as HTMLElement[]) on.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY);
    }, { passive: false });
    addEventListener('resize', () => { if (this.open) { this.size(); this.stand(); } });
    waypoint.subscribe(() => this.tell());
    // (there from the start, so before the train's desk and the jet, who take keys for themselves: what is pressed on the map is the map's)
    addEventListener('keydown', (e) => { if (this.open) this.onKey(e); }, true);
  }

  toggle(): void { if (this.open) this.hide(); else this.show(); }

  show(): void {
    if (this.open) return;
    this.open = true; menuSays('open');
    this.el.hidden = false;
    this.cover(true); if (document.pointerLockElement) document.exitPointerLock();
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
  }

  hide(): void {
    if (!this.open) return;
    this.open = false; menuSays('shut'); this.cover(false);
    this.el.hidden = true;
    this.down = null;
    this.send({ type: 'big', w: 0, h: 0, ratio: 1 });
    memory.remove('bigmap', this.bytes);
    this.bytes = 0;
  }

  /** the local point (m) under client pixel (cx, cy) */
  at(cx: number, cy: number): [number, number] {
    const r = this.cv.getBoundingClientRect();
    return [this.x + (cx - r.left - r.width / 2) * this.mpp, this.y - (cy - r.top - r.height / 2) * this.mpp];
  }

  /** the sign at a place of the city, as far off as its picture reaches */
  private sign(x: number, y: number): ReturnType<typeof signAt> { return signAt(x, y, 12 * this.mpp, TRADES, this.mpp >= DOTS); }
  /** the name of the sign under the pointer */
  private point(cx: number, cy: number): void {
    const s = Number.isFinite(cx) ? this.sign(...this.at(cx, cy)) : null, t = this.tip; t.hidden = !s; this.cv.style.cursor = s ? 'pointer' : ''; if (!s) return;
    const r = this.cv.getBoundingClientRect(); t.style.left = `${r.width / 2 + (s.x - this.x) / this.mpp}px`; t.style.top = `${r.height / 2 - (s.y - this.y) / this.mpp}px`;
    t.replaceChildren(s.name); const k = document.createElement('div'); k.textContent = s.what; k.style.cssText = 'font-weight:450;font-size:12px;color:#a9b3ba'; t.append(k);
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
    this.tip.hidden = true;
    this.stand();
    // the scale bar: the longest of BARS that fits 140 pixels
    let m = BARS[0];
    for (const b of BARS) if (b / this.mpp <= 140) m = b;
    this.bar.style.width = `${Math.round(m / this.mpp)}px`;
    this.barText.textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
  }

  /** the button where the waypoint is: under it, or over it at the foot of the map; none with no waypoint, or with it out of the view */
  private stand(): void {
    const w = waypoint.get(), b = this.card, r = this.cv.getBoundingClientRect(), x = w ? r.width / 2 + (w.x - this.x) / this.mpp : NaN, y = w ? r.height / 2 - (w.y - this.y) / this.mpp : NaN;
    b.hidden = !(x >= 0 && x <= r.width && y >= 0 && y <= r.height); if (b.hidden) return;
    const say = this.going ? 'On the way…' : 'Take me there'; if (b.firstChild?.textContent !== say) { b.replaceChildren(say); if (!this.going) { const k = document.createElement('kbd'); k.textContent = 'Enter'; b.append(k); } }
    b.disabled = this.going; b.setAttribute('aria-label', `${say}${w!.name ? `: ${w!.name}` : ''}`);
    const half = b.offsetWidth / 2 + 8, over = y + 18 + b.offsetHeight > r.height - 52;
    b.style.left = `${Math.min(r.width - half, Math.max(half, x))}px`; b.style.top = `${over ? y - 42 - b.offsetHeight : y + 18}px`;
  }
  /** straight to the waypoint: the map stays until they are there, and the waypoint is done with */
  private async take(): Promise<void> {
    const w = waypoint.get(); if (!w || this.going) return;
    this.going = true; menuSays('choose'); this.stand();
    try { await this.go(w.x, w.y, !!w.name); } catch (e) { console.error('the map', e); } finally { this.going = false; }
    if (waypoint.get() === w) waypoint.clear('arrived');
    this.hide();
  }

  /** what is left to the waypoint, or how to set one */
  private tell(): void {
    if (!this.open) return;
    this.stand();
    this.key.textContent = nameOf('map');
    const w = waypoint.get(), r = waypoint.route;
    const far = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
    this.left.textContent = !w ? 'No waypoint' : !r ? `${w.name ?? 'Waypoint'}: finding the way…`
      : r.ok ? `${w.name ?? 'Waypoint'}: ${far(r.left)} by road` : `${w.name ?? 'Waypoint'}: no road leads there`;
  }

  /** while open: M and Escape shut it, Enter goes to the waypoint, + and - zoom, the arrows move it; no other key reaches the page or the game */
  private onKey(e: KeyboardEvent): void {
    const r = this.cv.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, step = 120 * this.mpp;
    if (isKey(e.code, 'map') || e.code === 'Escape') { if (!e.repeat) this.hide(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) void this.take(); }
    else if (e.key === '+' || e.key === '=') this.zoom(1 / 1.5, cx, cy);
    else if (e.key === '-' || e.key === '_') this.zoom(1.5, cx, cy);
    else if (e.code === 'ArrowLeft') { this.x -= step; this.view(); }
    else if (e.code === 'ArrowRight') { this.x += step; this.view(); }
    else if (e.code === 'ArrowUp') { this.y += step; this.view(); }
    else if (e.code === 'ArrowDown') { this.y -= step; this.view(); }
    else { e.stopImmediatePropagation(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}
