// The grass's own worker (Kobina, 9 Nov 2026: "this grass thing can be demanding. i think it deserves its own thread"):
// what the grass is made of, made here and handed over as buffers, so the page only puts them on the GPU (the blades'
// tiles when the settings change; the plants' models and the noise once; the turf map when the camera has moved on or a
// patch changed), and a frame's culling, all in Rust (wasm/accra-grass: make.rs, plants.rs, turf.rs, lib.rs): for each ring of blade tiles round the camera the tiles worth drawing (in view,
// within reach, grass under them), and where the plants stand. The page sends the camera; the answer comes back as
// lists the next frame draws. The grass under the city: the pipeline's ground classes, and the lawns and roads' grass
// found here in the meshes that bring them (a copy of their positions and their grass marks, sent once a mesh).
import init, { Grass, Plant, Tile, TurfMap, noise_texture } from '../wasm/grass/accra_grass.js';
import type { BladeTile } from '../grass/blades';
import type { PlantMesh } from '../grass/plants';
import { PLANT_MODELS } from '../grass/settings';
import type { GrassReply, GrassRequest } from '../grass/client';

/** the crate's memory: a frame's lists are read where they lie */
let memory: WebAssembly.Memory;
const ready = init().then((w) => { memory = w.memory; return new Grass(); });
let turf: TurfMap | null = null;
const SHAPE = { fine: 0, tri: 1, tuft: 2, cut: 3, cutfine: 4 } as const;
const NONE32 = new Uint32Array(0), NONE8 = new Uint8Array(0);
function tileOf(n: number, size: number, shape: keyof typeof SHAPE, seed: number): BladeTile {
  const t = new Tile(n, size, SHAPE[shape], seed), o = { pos: t.pos(), blade: t.blade(), index: t.index(), per: t.per, count: n * n };
  t.free();
  return o;
}
function plantOf(kind: number, lod: number, h: number, seed: number): PlantMesh {
  const p = new Plant(kind, lod, h, seed), o = { pos: p.pos(), nrm: p.nrm(), col: p.col(), sway: p.sway(), index: p.index() };
  p.free();
  return o;
}
const post = (r: GrassReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

/** the ground classes as last sent (kept: another "grows on" marks them again) */
let classes: { classes: Uint8Array; w: number; h: number; x0: number; y1: number; grows: number; full: number } | null = null;
/** the lists' counts, as many as the rings and kinds asked */
let info = new Float32Array(0), counts = new Uint32Array(0);

self.onmessage = (ev: MessageEvent<GrassRequest>) => {
  const m = ev.data;
  // (in order: a frame waits for the classes and meshes sent before it)
  void ready.then((g) => {
    try {
      switch (m.type) {
        case 'tiles': {
          const t = m.specs.map((s) => tileOf(s.n, s.size, s.shape, s.seed));
          post({ id: m.id, type: 'tiles', tiles: t }, t.flatMap((x) => [x.pos.buffer, x.blade.buffer, x.index.buffer]));
          break;
        }
        case 'plants': {
          const p = PLANT_MODELS.map((k, i) => { const h = (k.h[0] + k.h[1]) / 2; return [plantOf(i, 0, h, 17 + i), plantOf(i, 1, h, 17 + i)]; });
          post({ id: m.id, type: 'plants', plants: p }, p.flat().flatMap((x) => [x.pos.buffer, x.nrm.buffer, x.col.buffer, x.sway.buffer, x.index.buffer]));
          break;
        }
        case 'noise': {
          const n = noise_texture();
          post({ id: m.id, type: 'noise', noise: n }, [n.buffer]);
          break;
        }
        case 'classes':
          classes = m;
          g.set_classes(m.classes, m.w, m.h, m.x0, m.y1, m.grows, m.full);
          break;
        case 'grows':
          // (other classes grow grass: the classes kept, marked again)
          if (classes && (classes.grows !== m.grows || classes.full !== m.full)) {
            classes.grows = m.grows; classes.full = m.full;
            g.set_classes(classes.classes, classes.w, classes.h, classes.x0, classes.y1, m.grows, m.full);
          }
          break;
        case 'mesh': {
          // (its grass told apart in there: a road's grass layer, a landmark's lawn or made ground's grass)
          g.add_mesh(m.mesh, m.pos, m.index ?? NONE32, m.layer ?? NONE8, m.layer ? NONE8 : m.col ?? NONE8, m.m);
          break;
        }
        case 'mownset':
          g.set_mown(m.pts, m.start);
          break;
        case 'fieldset':
          g.set_fields(m.pts, m.start, m.grass);
          break;
        case 'turfset':
          (turf ??= new TurfMap()).set(m.pts, m.start, m.sharp, m.slots);
          break;
        case 'turf': {
          const d = (turf ??= new TurfMap()).draw(m.x0, m.z0, m.s, m.n, m.band);
          post({ id: m.id, type: 'turf', data: d }, [d.buffer]);
          break;
        }
        case 'unmesh':
          g.remove_mesh(m.mesh);
          break;
        case 'frame': {
          const nr = m.rings.length / 6, nk = m.kinds.length / 4;
          if (info.length !== nr * 8) info = new Float32Array(nr * 8);
          if (counts.length !== nk * 2) counts = new Uint32Array(nk * 2);
          g.cull(m.cam, m.vp, m.rings, info);
          if (nk) g.plants(m.cam, m.pvp, m.kinds, m.pcap, counts);
          // (one copy of each list as long as what is in view, handed over; the page finds its parts by their counts)
          const tiles = new Uint16Array(memory.buffer, g.tiles_ptr(), g.tiles_len()).slice();
          const plants = nk ? new Float32Array(memory.buffer, g.plants_ptr(), g.plants_len()).slice() : new Float32Array(0);
          post({ id: m.id, type: 'frame', tiles, info, plants, counts, origin: [Math.floor(m.cam[0] / 4) * 4, Math.floor(m.cam[2] / 4) * 4] }, [tiles.buffer, plants.buffer]);
          break;
        }
      }
    } catch (e) {
      post({ id: m.id, type: 'error', message: String((e as Error)?.message ?? e) });
    }
  });
};
