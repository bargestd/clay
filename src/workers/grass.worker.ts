// The grass's own worker (Kobina, 9 Nov 2026: "this grass thing can be demanding. i think it deserves its own thread"):
// what the grass is made of, made here and handed over as buffers, so the page only puts them on the GPU (the blades'
// tiles, src/grass/blades.ts, when the settings change; the plants' models, src/grass/plants.ts, once), and a frame's
// culling (wasm/accra-grass, Rust): for each ring of blade tiles round the camera the tiles worth drawing (in view,
// within reach, grass under them), and where the plants stand. The page sends the camera; the answer comes back as
// lists the next frame draws. The grass under the city: the pipeline's ground classes, and the lawns and roads' grass
// found here in the meshes that bring them (a copy of their positions and their grass marks, sent once a mesh).
import init, { Grass } from '../wasm/grass/accra_grass.js';
import { bladeTile } from '../grass/blades';
import { makePlant } from '../grass/plants';
import { grassNoiseTexture } from '../grass/noise';
import { PLANT_KINDS } from '../grass/settings';
import type { GrassReply, GrassRequest } from '../grass/client';

const ready = init().then(() => new Grass());
const post = (r: GrassReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

/** the ground classes as last sent (kept: another "grows on" marks them again) */
let classes: { classes: Uint8Array; w: number; h: number; x0: number; y1: number; grows: number; full: number } | null = null;
/** the lists' buffers, grown as asked */
let tiles = new Uint16Array(0), info = new Float32Array(0), plants = new Float32Array(0), counts = new Uint32Array(0);

self.onmessage = (ev: MessageEvent<GrassRequest>) => {
  const m = ev.data;
  // (in order: a frame waits for the classes and meshes sent before it)
  void ready.then((g) => {
    try {
      switch (m.type) {
        case 'tiles': {
          const t = m.specs.map((s) => bladeTile(s.n, s.size, s.shape, s.seed));
          post({ id: m.id, type: 'tiles', tiles: t }, t.flatMap((x) => [x.pos.buffer, x.blade.buffer, x.index.buffer]));
          break;
        }
        case 'plants': {
          const p = PLANT_KINDS.map((k, i) => { const h = (k.h[0] + k.h[1]) / 2; return [makePlant(i, 0, h, 17 + i), makePlant(i, 1, h, 17 + i)]; });
          post({ id: m.id, type: 'plants', plants: p }, p.flat().flatMap((x) => [x.pos.buffer, x.nrm.buffer, x.col.buffer, x.sway.buffer, x.index.buffer]));
          break;
        }
        case 'noise': {
          const n = grassNoiseTexture();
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
          // its grass, a byte a vertex: a road's grass layer (11), a landmark's lawn or made ground's grass (finishes 14, 13)
          const n = m.pos.length / 3, mark = new Uint8Array(n);
          if (m.layer) for (let v = 0; v < n; v++) mark[v] = m.layer[v] === 11 ? 1 : 0;
          else if (m.col) for (let v = 0; v < n; v++) { let f = m.col[v * 4 + 3]; if (f >= 128) f -= 128; mark[v] = f === 14 || f === 13 ? 1 : 0; }
          g.add_mesh(m.mesh, m.pos, m.index ?? new Uint32Array(0), mark, m.m);
          break;
        }
        case 'unmesh':
          g.remove_mesh(m.mesh);
          break;
        case 'frame': {
          const nr = m.rings.length / 5, nk = m.kinds.length / 4;
          if (tiles.length < nr * 6 * m.cap * 2) tiles = new Uint16Array(nr * 6 * m.cap * 2);
          if (info.length < nr * 8) info = new Float32Array(nr * 8);
          if (plants.length < nk * 2 * m.pcap * 4) plants = new Float32Array(nk * 2 * m.pcap * 4);
          if (counts.length < nk * 2) counts = new Uint32Array(nk * 2);
          g.cull(m.cam, m.vp, m.rings, m.cap, tiles, info);
          if (nk) g.plants(m.cam, m.pvp, m.kinds, m.pcap, plants, counts);
          // (copies the size of this frame's lists, a ring's three parts on full and thin ground each, handed over; the
          // worker's own stay for the next)
          const out: Uint16Array[] = [];
          for (let r = 0; r < nr; r++) for (let p = 0; p < 6; p++) { const o = (r * 6 + p) * m.cap * 2; out.push(tiles.slice(o, o + info[r * 8 + p] * 2)); }
          const pl: Float32Array[] = [];
          for (let s = 0; s < nk * 2; s++) pl.push(plants.slice(s * m.pcap * 4, s * m.pcap * 4 + counts[s] * 4));
          post({ id: m.id, type: 'frame', tiles: out, info: info.slice(0, nr * 8), plants: pl, origin: [Math.floor(m.cam[0] / 4) * 4, Math.floor(m.cam[2] / 4) * 4] },
            [...out.map((a) => a.buffer), ...pl.map((a) => a.buffer)]);
          break;
        }
      }
    } catch (e) {
      post({ id: m.id, type: 'error', message: String((e as Error)?.message ?? e) });
    }
  });
};
