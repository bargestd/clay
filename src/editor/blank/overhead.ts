// A project's ground seen from above, for the Blocks window's map: the page's own scene through a camera that looks straight down, in the
// light of a plain day whatever the hour is, drawn on the page's own canvas and copied off it before anybody sees it (the page draws its
// view again before the screen is next shown; no target of its own, nothing read back). Asked for when the window opens, when something
// changed and when the map has come closer, never each frame. (The city's map and the round one, src/gen/mapPainter.ts and
// wasm/accra-map, are made from the city's data packs, which a project does not have.) The plants stand only about the camera, and a car or
// somebody is a few pixels wide: those are marked from the world's lists.
import * as THREE from 'three';
import { VEG_MASK_N } from '../../data/worldEdits';
import type { Floor } from '../../render/floor';
import type { PlacedAssets } from '../../render/placedAssets';
import type { GroundPicture, Rect4 } from '../blockSource';
import { host } from '../host';

const MOST = 2048, TOP = 3000;
/** the drawer of the things placed, once there is one (./open.ts) */
let things: PlacedAssets | null = null;
export const thingsBy = (d: PlacedAssets): void => { things = d; };
const inked = (w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c.getContext('2d')!; };

export class Overhead {
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, TOP + 200);
  /** the world as it was before blocks were isolated, and those: what stands outside them is not drawn meanwhile */
  private kept: GroundPicture | null = null;
  private only: string[] | null = null;
  constructor(private readonly floor: Floor) { this.cam.rotation.x = -Math.PI / 2; }

  keep(keys: string[] | null, all: Rect4): void {
    if (keys && !this.only) this.kept = this.shoot(all, MOST);
    if (!keys) this.kept = null;
    this.only = keys;
  }
  whole(all: Rect4): Promise<GroundPicture | null> { return Promise.resolve(this.within(all, MOST)); }
  near(all: Rect4, r: Rect4, w: number): Promise<GroundPicture | null> {
    const c: Rect4 = [Math.max(all[0], r[0]), Math.max(all[1], r[1]), Math.min(all[2], r[2]), Math.min(all[3], r[3])];
    return Promise.resolve(c[2] - c[0] > 1 && c[3] - c[1] > 1 ? this.within(c, Math.min(MOST, (w * (c[2] - c[0])) / (r[2] - r[0]))) : null);
  }
  /** as it is, or with blocks isolated: as it was, and they as they are */
  private within(r: Rect4, w: number): GroundPicture | null {
    const now = this.shoot(r, w), { kept, only } = this;
    if (!kept || !only) return now;
    const W = (now.image as HTMLCanvasElement).width, H = (now.image as HTMLCanvasElement).height, g = inked(W, H), k = W / (r[2] - r[0]);
    const put = (p: GroundPicture): void => { const q = p.rect; g.drawImage(p.image, (q[0] - r[0]) * k, (r[3] - q[3]) * k, (q[2] - q[0]) * k, (q[3] - q[1]) * k); };
    put(kept);
    g.beginPath();
    for (const key of only) { const [i, j] = key.split(',').map(Number), b = host().frame.chunkBounds(i, j); g.rect((b[0] - r[0]) * k, (r[3] - b[3]) * k, (b[2] - b[0]) * k, (b[3] - b[1]) * k); }
    g.clip();
    put(now);
    return { image: g.canvas, rect: r };
  }

  private shoot(r: Rect4, most: number): GroundPicture {
    const { renderer: gl, scene, sky } = host(), { cam, floor } = this, rw = r[2] - r[0], rh = r[3] - r[1], room = gl.getDrawingBufferSize(new THREE.Vector2());
    const k = Math.min(most / rw, MOST / rh, room.x / rw, room.y / rh), w = Math.max(1, Math.floor(rw * k)), h = Math.max(1, Math.floor(rh * k));
    cam.left = -rw / 2; cam.right = rw / 2; cam.top = rh / 2; cam.bottom = -rh / 2;
    cam.position.set((r[0] + r[2]) / 2, TOP, -(r[1] + r[3]) / 2);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const back: (() => void)[] = [], put = <T, K extends keyof T>(o: T, key: K, v: T[K]): void => { const was = o[key]; back.push(() => { o[key] = was; }); o[key] = v; };
    // (a plain day: the same lights, so that no program is made again; only how strong they are. The sky in the things is left out, or the
    // hour would show in them. With the Sky pack's own lighting the page's tone is laid on in a pass of its own, which this has not: less light)
    const isSun = (o: THREE.Object3D): boolean => (o as THREE.DirectionalLight).isDirectionalLight || (o as unknown as { isSunLight?: boolean }).isSunLight === true;
    const dim = gl.toneMapping === THREE.NoToneMapping ? 0.55 : 1, sunny = scene.children.some((o) => o.visible && isSun(o) && o !== sky.sun);
    // (placed things are on a layer of their own there: what the page's camera sees, this does)
    cam.layers.mask = host().camera.layers.mask;
    put(sky.mesh, 'visible', false);
    put(floor.mesh, 'visible', true);
    for (const o of scene.children) {
      if (o.name.startsWith('editor_')) put(o, 'visible', false);
      const l = o as THREE.Light;
      if ((l as unknown as THREE.HemisphereLight).isHemisphereLight) { put(l, 'intensity', (sunny ? 1.8 : 3.4) * dim); const c = l.color.clone(), g = (l as THREE.HemisphereLight).groundColor, was = g.clone(); l.color.set(0xffffff); g.set(0xa8a49c); back.push(() => { l.color.copy(c); g.copy(was); }); }
      const d = o as THREE.DirectionalLight;
      if (!isSun(d) || !d.visible || d === sky.sun) continue;
      put(d, 'intensity', 2.2 * dim); put(d.shadow, 'intensity', 0);
      const at = d.position.clone(), c = d.color.clone();
      d.position.set(-200, 420, -160); if (d.target) d.position.add(d.target.position); d.color.set(0xfff6e8); d.updateMatrixWorld();
      back.push(() => { d.position.copy(at); d.color.copy(c); d.updateMatrixWorld(); });
    }
    const fog = scene.fog as THREE.Fog | null;
    if (fog && 'near' in fog) { put(fog, 'near', 1e6); put(fog, 'far', 2e6); }
    put(scene, 'environmentIntensity', 0);
    put(gl, 'toneMappingExposure', 1); put(gl.shadowMap, 'autoUpdate', false);
    const port = gl.getViewport(new THREE.Vector4()), ratio = gl.getPixelRatio(), target = gl.getRenderTarget();
    gl.setRenderTarget(null);
    gl.setViewport(0, 0, w / ratio, h / ratio);
    gl.clear();
    const draw = (): void => gl.render(scene, cam);
    try { if (things) things.fromAbove(cam.position, draw); else draw(); } finally {
      gl.setViewport(port); gl.setRenderTarget(target); // core: nothing off-screen is made: the page's own canvas for one picture when a window asks, and the target that was set put back
      for (const f of back.reverse()) f();
    }
    const g = inked(w, h);
    g.drawImage(gl.domElement, 0, room.y - h, w, h, 0, 0, w, h);
    this.mark(g, r, k);
    return { image: g.canvas, rect: r };
  }

  /** the plants, the cars and the people, from the lists */
  private mark(g: CanvasRenderingContext2D, r: Rect4, k: number): void {
    const d = host().worldEdits.data, f = host().frame, X = (x: number): number => (x - r[0]) * k, Y = (y: number): number => (r[3] - y) * k;
    const seen = (x: number, y: number): boolean => x > r[0] - 9 && x < r[2] + 9 && y > r[1] - 9 && y < r[3] + 9;
    const disc = (x: number, y: number, m: number, least: number): void => { g.moveTo(X(x), Y(y)); g.arc(X(x), Y(y), Math.max(least, m * k), 0, 7); };
    for (const [key, b] of Object.entries(d.blocks)) {
      const p = b.plants, [i, j] = key.split(',').map(Number), [x0, y0, , y1] = f.chunkBounds(i, j);
      if (p?.areas?.length) {
        const c = inked(VEG_MASK_N, VEG_MASK_N), px = c.createImageData(VEG_MASK_N, VEG_MASK_N);
        for (const a of p.areas) {
          if (a.clear) continue;
          const bits = atob(a.mask);
          for (let o = 0; o < VEG_MASK_N * VEG_MASK_N; o++) if ((bits.charCodeAt(o >> 3) >> (o & 7)) & 1) { const q = ((VEG_MASK_N - 1 - Math.floor(o / VEG_MASK_N)) * VEG_MASK_N + (o % VEG_MASK_N)) * 4; px.data[q] = 70; px.data[q + 1] = 112; px.data[q + 2] = 52; px.data[q + 3] = 190; }
        }
        c.putImageData(px, 0, 0);
        g.drawImage(c.canvas, X(x0), Y(y1), f.chunk * k, (y1 - y0) * k);
      }
      g.beginPath();
      for (const t of p?.added ?? []) if (seen(t.x, t.y)) disc(t.x, t.y, 2.4, 1.6);
      g.fillStyle = '#4b7a38'; g.fill();
      g.strokeStyle = 'rgba(24,44,18,0.7)'; g.lineWidth = 0.75; g.stroke();
    }
    for (const c of d.cars ?? []) {
      if (c.hidden || !seen(c.x, c.y)) continue;
      const w = Math.max(3, 1.8 * k), l = Math.max(5, 4.4 * k);
      g.save(); g.translate(X(c.x), Y(c.y)); g.rotate(((c.rot ?? 0) * Math.PI) / 180);
      g.fillStyle = c.colour ?? '#d8dce0'; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 1;
      g.beginPath(); g.rect(-w / 2, -l / 2, w, l); g.fill(); g.stroke(); g.restore();
    }
    g.beginPath();
    for (const p of (d as { people?: { x: number; y: number; hidden?: boolean }[] }).people ?? []) if (!p.hidden && seen(p.x, p.y)) disc(p.x, p.y, 0.4, 2);
    g.fillStyle = '#ffe2b8'; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 1; g.stroke();
  }
}
