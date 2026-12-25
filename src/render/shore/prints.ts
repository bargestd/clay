// What is pressed into the sand, by the preset (Quality.shorePrints, shoreSand): the sand's window over High and Ultra's two and
// three squares and Medium's one (sandWindow.ts), or Low's flat marks (printMarks.ts). Made once there is a ground; the
// playground and the game make it the same way.
import type * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { onWashed, printsForget, tracksLay, washTell, type DeepsAsk } from '../../shore/client';
import { loadShore } from '../../shore/kernel';
import { tracksSet, type TrackRec } from '../../shore/lines';
import type { PrintShapeRec } from '../../shore/prints';
import type { SPt } from '../../shore/settings';
import { sandSoft } from './sandGlsl';
import { COAST_FIELD_GLSL, type TerrainRenderer } from '../terrain';

export interface ShorePrints {
  /** a frame; `sea` the sea block where a sea runs (docs/research/sea-shore/CONTRACT.md), `deeps` what the ripples ask of it */
  update(camera: THREE.Vector3, origin: THREE.Vector3, sand: boolean, sea: Float32Array | null, deeps?: DeepsAsk): void;
  /** the print shapes, and the tracks laid by hand (src/shore/lines.ts), as they are now */
  shapes(list: readonly PrintShapeRec[]): void;
  tracks(list: readonly TrackRec[]): Promise<void>;
  /** all of it pressed in anew as the sand is now */
  again(): void;
  /** the prints made in play gone, or those inside an outline; the tracks stay */
  clear(ring?: readonly SPt[]): void;
  /** the dark spots drops leave (sandWindow.ts spotted); Low has none */
  spotted(a: Float32Array, ox: number, oz: number): void;
  /** sand stirred up under the water (wasm/accra-shore splash.rs stir), Quality.shoreCloud of them at once */
  stirred(a: Float32Array, ox: number, oz: number): void;
  readonly drawn: number;
}
export interface PrintsOptions { q: Quality; renderer: THREE.WebGLRenderer; scene: THREE.Scene; terrain: TerrainRenderer; pics: string; shapes: readonly PrintShapeRec[]; wet: { value: number };
  /** the ground as drawn: at a place, and at many (x, y pairs) */
  height: (x: number, y: number) => number; heights: (xy: Float64Array) => ArrayLike<number>; sun: () => THREE.Vector3 }
export async function makePrints(o: PrintsOptions): Promise<ShorePrints | null> {
  if (!(o.q.shorePrints > 0) || !(o.q.sandKinds > 0)) return null;
  const { printPics, SandWindow } = await import('./sandWindow'), pics = await printPics(o.pics), told = o.q.shorePrints;
  const flat = !(o.q.shoreSand > 0), foam = flat ? null : await (await import('./washRibbon')).foamPicture();
  const p = flat ? new (await import('./printMarks')).PrintMarks(pics, o.shapes, o.height, o.sun, o.q.shoreCloud)
    : new SandWindow(o.renderer, o.terrain.u, COAST_FIELD_GLSL, pics, o.q.shoreSand, told, o.shapes, sandSoft, o.wet, foam, o.q.shoreCloud);
  if ('mesh' in p) { o.scene.add(p.mesh, p.laid); if (p.clouds) o.scene.add(p.clouds.mesh); } else p.onBox = (b) => o.terrain.setSandWindow(b);
  // (Low has no window for the wash to be drawn into: how far it comes, and its sand is wet up to there)
  const reach = flat ? new (await import('./washRibbon')).WashReach(o.renderer, o.terrain.u.uCoast) : null;
  if (reach) void loadShore();
  let shapes = o.shapes, tracks: readonly TrackRec[] = [], turn = 0, tellAt = 0;
  // (Low's marks lie as they were made until they are asked for again)
  onWashed((n) => { if (n && 'mesh' in p) p.washed(); });
  const lay = async () => { const t = ++turn, n = await tracksLay(tracksSet(tracks, shapes, o.heights)); if (t === turn) { if ('mesh' in p) p.many = n; p.refresh(); } };
  return {
    update(c, g, sand, sea, deeps) {
      p.update(c, g, sand, sea);
      if (reach) { if (sand && sea) reach.read(sea, c.x, c.z, 40); reach.tell(!!sea, g); }
      // (the worker takes what the wash runs over out of what it keeps, eight times a second: no more than one block on its way)
      if (sand && sea && performance.now() - tellAt > 125 && washTell(sea, deeps)) tellAt = performance.now();
    },
    shapes(l) { shapes = l; p.setShapes(told, pics.squares, l); if (tracks.length) void lay(); },
    async tracks(l) { if (!l.length && !tracks.length) return; tracks = l; await lay(); },
    again() { p.refresh(); },
    clear(ring) { printsForget(ring ? Float32Array.from(ring.flatMap(([x, y]) => [x, -y])) : undefined); if (!ring) p.wipe(); p.refresh(); },
    spotted(a, ox, oz) { if (!('mesh' in p)) p.spotted(a, ox, oz); },
    stirred(a, ox, oz) { p.stirred(a, ox, oz); },
    get drawn() { return p.drawn; },
  };
}
