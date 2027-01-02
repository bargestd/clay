// The minimap (Quality.minimap): a map over the view, bottom left, turned with the camera, the player an arrow on it and north a badge on its rim; closer on foot, further
// out with speed and height. Round on foot; in a vehicle seen from behind a wide sheet, a little taller; from the driver's own eyes none at all: the vehicle's own screen has
// it (Kobina, 1 Jan 2027: "I want to limit it to on foot movement"). Its colours are a
// scheme for the day and one for the night (src/ui/minimapColours.json, src/ui/minimapSchemes.ts), swapped when the
// sky turns. The route to the waypoint (src/ui/waypoint.ts) is drawn on it in yellow-green, and the full-screen map
// (M: src/ui/bigMap.ts) is drawn from its tiles. It is drawn entirely by its own worker
// (src/workers/minimap.worker.ts) on an OffscreenCanvas, from the ground and the overview the game has already
// downloaded, and the roads in traffic.bin once a waypoint is first set. The page's part is a frame's few numbers into
// shared memory: no canvas call, no message, no allocation.
import type * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { GameMode } from '../game/game';
import { S, V, VEH_OFF, VEH_REC } from '../game/shared';
import { memory } from '../stream/memory';
import { MM, MM_LEN, TILE, tileCap, type MinimapAnswer, type MinimapRequest, type MinimapStats } from './minimapWire';
import { DAY, DAY_SCHEME, NIGHT, NIGHT_SCHEME, toScheme, withColours, type PartialColours, type SchemeColours } from './minimapSchemes';
import { BigMap } from './bigMap';
import type { WaypointRoute } from './waypoint';
import { signsOf, whenPlaces } from '../services/map';

export class Minimap {
  readonly el: HTMLCanvasElement;
  /** (the instruments write what the player drives into it: src/ui/instruments.ts) */
  readonly pose = new Float32Array(new SharedArrayBuffer(MM_LEN * 4));
  private worker: Worker | null = null;
  /** the player's heading, held while they stand still */
  private heading = 0;
  /** the night's scheme in use (the sky is dark) */
  private dark = false;
  /** what is registered with the GPU memory estimate: the tiles kept at most and the canvas */
  private bytes = 0;
  private asked: ((s: MinimapStats) => void)[] = [];
  /** once the worker has its data: how long it took (ms), bytes fetched, bytes it holds and its wasm memory, lines, the
   *  ground's cells (m) */
  info: { ms: number; bytes: number; held: number; wasm: number; lines: number; res: number } | null = null;
  /** once the roads are in (the first waypoint): how long they took (ms), bytes they hold, the worker's wasm memory */
  roads: { ms: number; held: number; wasm: number } | null = null;
  /** the last route found: how long it took (ms) and the junctions it looked at */
  lastRoute: { ms: number; visited: number; length: number } | null = null;
  /** told of the route to the waypoint (found, or what is left of it) and of arriving */
  onRoute: (r: WaypointRoute) => void = () => {};
  onArrive: () => void = () => {};
  /** a picture of the vehicle's own screens (src/ui/instruments.ts) */
  onGlass: (b: ImageBitmap) => void = (b) => b.close();
  /** how far is left to the waypoint (m; 0: none) */
  toGo = 0;
  /** what was asked of the worker before it was started */
  private readonly waiting: [MinimapRequest, Transferable[]][] = [];
  /** the full-screen map (M), once the worker is running */
  big: BigMap | null = null;
  /** the waypoint sent before the worker started */
  private to: { x: number; y: number } | null = null;

  /** null where the browser cannot hand a canvas to a worker or share memory with one (no minimap there). The
   *  schemes are the ones `?mmday=` and `?mmnight=` name, else the chosen ones */
  static create(q: Quality, files: { dataRoot: string; ground: string; overview: string }, params: URLSearchParams): Minimap | null {
    if (q.minimap <= 0 || !globalThis.crossOriginIsolated || !('transferControlToOffscreen' in HTMLCanvasElement.prototype)) return null;
    const day = DAY[params.get('mmday') ?? ''] ?? DAY[DAY_SCHEME], night = NIGHT[params.get('mmnight') ?? ''] ?? NIGHT[NIGHT_SCHEME];
    return new Minimap(q, files, day, night);
  }

  private constructor(private readonly q: Quality, private readonly files: { dataRoot: string; ground: string; overview: string },
    private day: SchemeColours, private night: SchemeColours) {
    // (in the page from the start, so the editor moves it into its view with the others: src/editor/GameViewport.tsx)
    const el = document.createElement('canvas');
    el.id = 'minimap';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    this.el = el;
  }

  /** the worker and its data, once the city is flyable; its size whenever the canvas's changes (0 while hidden: the
   *  worker's frames stop) */
  start(): void {
    if (this.worker) return;
    const off = this.el.transferControlToOffscreen();
    const w = new Worker(new URL('../workers/minimap.worker.ts', import.meta.url), { type: 'module', name: 'minimap' });
    w.onmessage = (e: MessageEvent<MinimapAnswer>) => {
      const m = e.data;
      if (m.type === 'ready') {
        this.info = { ms: m.ms, bytes: m.bytes, held: m.held, wasm: m.wasm, lines: m.lines, res: m.res };
        console.info(`minimap: ${m.lines} lines, ground at ${m.res} m, ${(m.held / 1048576).toFixed(1)} MB held, in ${m.ms.toFixed(0)} ms`);
      } else if (m.type === 'stats') {
        for (const f of this.asked.splice(0)) f(m.stats);
      } else if (m.type === 'route') {
        if (m.visited) this.lastRoute = { ms: m.ms, visited: m.visited, length: m.length };
        this.toGo = m.ok ? m.left : 0;
        this.onRoute({ ok: m.ok, length: m.length, left: m.left });
      } else if (m.type === 'glass') {
        this.onGlass(m.picture);
      } else if (m.type === 'arrived') {
        this.to = null;
        this.toGo = 0;
        this.onArrive();
      } else if (m.type === 'roads') {
        this.roads = { ms: m.ms, held: m.held, wasm: m.wasm };
        console.info(`minimap: roads for routes, ${(m.held / 1048576).toFixed(1)} MB held, in ${m.ms.toFixed(0)} ms`);
      } else console.error('minimap', m.message);
    };
    this.worker = w;
    const { q, files } = this;
    this.send({ type: 'init', canvas: off, pose: this.pose.buffer as SharedArrayBuffer, dataRoot: files.dataRoot, ground: files.ground,
      overview: files.overview, groundRes: q.minimap > 1 ? 10 : 20, hz: q.minimapHz, scheme: toScheme(this.dark ? this.night : this.day) }, [off]);
    if (this.to) this.send({ type: 'route', to: this.to });
    for (const [a, t] of this.waiting.splice(0)) this.send(a, t);
    if (q.bigMap > 0) this.big = new BigMap(q.bigMap, (m, t) => this.send(m, t), () => ({ x: this.pose[MM.x], y: this.pose[MM.y] }),
      (x, y, named) => this.onGo?.(x, y, named) ?? Promise.resolve(), (on) => this.onCover?.(on));
    // (the pumps, workshops, train stations and the rest, once they are in: the worker has them all from then on, and picks a view's itself)
    whenPlaces(() => { const at = signsOf(); this.send({ type: 'signs', at }, [at.buffer]); });
    new ResizeObserver(([e]) => {
      const ratio = Math.min(devicePixelRatio || 1, q.minimap);
      const W = Math.round(e.contentRect.width * ratio), H = Math.round(e.contentRect.height * ratio);
      this.send({ type: 'size', w: W, h: H, ratio });
      if (W > 0) {
        memory.remove('minimap', this.bytes);
        this.bytes = tileCap(W, H) * TILE * TILE * 4 + W * H * 4 * 2;
        memory.add('minimap', this.bytes);
      }
    }).observe(this.el);
  }

  /** once a frame: where the view is and which way it faces, how high and fast (the player's place while the game's
   *  camera follows them, else the camera's), and whether it is night (the scheme sent when that changes) */
  update(camera: THREE.Camera, agl: number, vel: THREE.Vector3, game: GameMode | null, night: boolean, onGlass = false): void {
    if (night !== this.dark) {
      this.dark = night;
      this.send({ type: 'scheme', scheme: toScheme(night ? this.night : this.day) });
    }
    const p = this.pose, q = camera.quaternion;
    // the way the camera looks, flat (looking straight down or up: the way its top points)
    let fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
    if (fx * fx + fz * fz < 0.04) {
      const s = -2 * (q.y * q.z - q.w * q.x) < 0 ? 1 : -1;
      fx = 2 * (q.x * q.y - q.w * q.z) * s;
      fz = 2 * (q.y * q.z + q.w * q.x) * s;
    }
    const cam = Math.atan2(fx, -fz);
    const snap = game && game.running && game.view === 'game' ? game.snapshot : null;
    if (snap && snap[S.mode] > 0) {
      const vx = snap[S.focusVx], vz = snap[S.focusVz], speed = Math.hypot(vx, vz), mode = snap[S.mode];
      if (mode === 2 || mode === 3 || mode === 5) {
        // driving, riding or at a craft's helm: the way her nose points (its +x)
        for (let v = 0, n = snap[S.nVeh]; v < n; v++) {
          const o = VEH_OFF + v * VEH_REC;
          if ((snap[o + V.flags] & 4) === 0) continue;
          const x = snap[o + 3], y = snap[o + 4], z = snap[o + 5], w = snap[o + 6];
          this.heading = Math.atan2(1 - 2 * (y * y + z * z), -2 * (x * z - w * y));
          break;
        }
      } else if (speed > 0.6) this.heading = Math.atan2(vx, -vz);
      p[MM.x] = snap[S.focusX];
      p[MM.y] = -snap[S.focusZ];
      p[MM.heading] = this.heading;
      p[MM.agl] = 0;
      p[MM.speed] = speed;
      p[MM.drive] = mode === 2 || mode === 3 ? 1 : 0;
    } else {
      this.heading = cam;
      p[MM.x] = camera.position.x;
      p[MM.y] = -camera.position.z;
      p[MM.heading] = cam;
      p[MM.agl] = agl;
      p[MM.speed] = Math.hypot(vel.x, vel.z);
      p[MM.drive] = 2;
    }
    p[MM.camHeading] = cam;
    this.as(snap && (snap[S.mode] === 2 || snap[S.mode] === 3 || snap[S.mode] === 5) ? (onGlass ? 2 : 1) : 0);
  }

  /** its form: 0 round, 1 a vehicle's sheet, 2 none. It goes out, changes while it cannot be seen, and comes back */
  private as(form: number): void {
    if (form === this.form) return;
    this.form = form;
    const el = this.el, now = ++this.turns;
    el.style.opacity = '0';
    setTimeout(() => {
      if (now !== this.turns) return;
      el.classList.toggle('wide', form === 1); el.classList.toggle('none', form === 2);
      // (its worker draws it at its new size first)
      if (form !== 2) setTimeout(() => { if (now === this.turns) el.style.opacity = ''; }, 90);
    }, 140);
  }
  private form = 0;
  private turns = 0;

  /** shown or not (the worker's frames stop while it is hidden) */
  set shown(on: boolean) { this.el.style.display = on ? '' : 'none'; }
  get shown(): boolean { return this.el.style.display !== 'none'; }

  /** another scheme by name (the day's or the night's), until the sky next turns: tools/minimapschemes.mjs */
  preview(name: string): boolean {
    const s = DAY[name] ?? NIGHT[name];
    if (s) this.send({ type: 'scheme', scheme: toScheme(s) });
    return !!s;
  }

  /** some parts of the scheme in use (the day's or the night's, whichever is shown) changed, as the colours' JSON
   *  names them: `__accra.minimap.colours({ route: { line: '#9acd32' } })`; the scheme now in use */
  colours(d: PartialColours): SchemeColours {
    const s = withColours(this.dark ? this.night : this.day, d);
    toScheme(s);                                  // (throws on a ground colour that is not #rrggbb, before anything changes)
    if (this.dark) this.night = s; else this.day = s;
    this.send({ type: 'scheme', scheme: toScheme(s) });
    return s;
  }

  /** taken straight to a place picked on the full-screen map (src/main.ts) */
  onGo: ((x: number, y: number, named: boolean) => Promise<void>) | null = null;
  /** the full-screen map opened or shut: the game stands still behind it */
  onCover: ((on: boolean) => void) | null = null;

  /** the waypoint (local m) the route is drawn to, or none */
  route(to: { x: number; y: number } | null): void {
    this.to = to ? { x: to.x, y: to.y } : null;
    this.toGo = 0;
    this.send({ type: 'route', to: this.to });
  }

  /** the full-screen map open: the view behind it need not be drawn */
  get covering(): boolean { return this.big?.open === true; }

  /** redrawn every frame whether or not the view moved: the measuring tools' worst case */
  force(on: boolean): void { this.pose[MM.force] = on ? 1 : 0; }

  /** the worker's counters (tools/minimapprof.mjs) */
  stats(): Promise<MinimapStats> {
    return new Promise((resolve) => { this.asked.push(resolve); this.send({ type: 'stats' }); });
  }

  /** something for the worker from the instruments, now or as soon as it runs */
  ask(m: MinimapRequest, t: Transferable[] = []): void { if (this.worker) this.send(m, t); else this.waiting.push([m, t]); }
  private send(m: MinimapRequest, t: Transferable[] = []): void { this.worker?.postMessage(m, t); }
}
