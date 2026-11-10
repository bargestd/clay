// Is what a car drives on what is drawn? Kobina, 8 Nov 2026, of the bridges and interchanges: "invisible blockers and
// sinking parts", "you fall through while driving and you can drive through the piers", "did you visually check them
// after creation?". This lays the game's collision (built by the generation workers exactly as the game asks for it,
// src/gen/collide.ts, all three parts of each chunk) against the surfaces the page draws (roads, decks, kits, landmark
// models, sidewalks) on a grid over a box, and sorts every point on a drawn road into:
//   ok     the collision within 0.12 m of the drawn surface
//   sink   the collision under it (a car sinks into the road), by more than 0.12 m
//   bump   the collision over it (a car rides above it), by more than 0.12 m
//   hole   no collision from 1.5 m under it to 1.8 m over it (a car falls through)
//   block  collision 0.3 to 1.8 m over the drawn surface where nothing is drawn (an invisible wall or ramp)
// It runs in the page (no Playwright: the Browser pane), on any dev server, with or without ?game=1, with the camera
// low enough for the roads to be drawn (under Quality.roadMaxAgl) and over the box:
//   const D = await import('/tools/roads/drivecheck.mjs?v=' + Date.now());
//   const r = await D.run({ box: [x0, y0, x1, y1], step: 1.5 });   // r.counts, r.worst, r.ms
//   D.show(r);  /* a map over the page: grey ok, orange sink, cyan bump, magenta hole, red block */  D.hide();
// Pass `only: ['roads', 'struct', 'landmark']` to judge only some drawn layers.

const UP = 0.5;              // a triangle faces up when its normal's up part is over this
const TOL = 0.12, BLOCK = [0.3, 1.8], HOLE = 1.5;
const BIN = 4;               // metres a bin of the triangle grids

/** the drawn layers by mesh name */
const LAYER = [
  ['roads', /^roads_(up_)?\d+_\d+$/], ['detail', /^detail_\d+_\d+$/], ['struct', /^struct_(ic|fb)/], ['landmark', /^landmark_(?!train)[a-z0-9-]+$/],
  ['drawn', /^drawn_flat$/],
];

class Tris {
  constructor(box) { this.box = box; this.v = []; this.t = []; this.bins = new Map(); }
  add(ax, ay, az, bx, by, bz, cx, cy, cz, tag) {
    const [x0, y0, x1, y1] = this.box;
    const lx = Math.min(ax, bx, cx), hx = Math.max(ax, bx, cx), ly = Math.min(ay, by, cy), hy = Math.max(ay, by, cy);
    if (hx < x0 || lx > x1 || hy < y0 || ly > y1) return;
    const id = this.t.length;
    this.t.push(tag);
    this.v.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    for (let i = Math.floor((lx - x0) / BIN); i <= Math.floor((hx - x0) / BIN); i++) {
      for (let j = Math.floor((ly - y0) / BIN); j <= Math.floor((hy - y0) / BIN); j++) {
        const k = i * 65536 + j, b = this.bins.get(k);
        if (b) b.push(id); else this.bins.set(k, [id]);
      }
    }
  }
  /** every triangle over (x, y): its height there, whether it faces up, its tag */
  hits(x, y, out) {
    out.length = 0;
    const b = this.bins.get(Math.floor((x - this.box[0]) / BIN) * 65536 + Math.floor((y - this.box[1]) / BIN));
    if (!b) return out;
    const V = this.v;
    for (const id of b) {
      const o = id * 9, ax = V[o], ay = V[o + 1], bx = V[o + 3], by = V[o + 4], cx = V[o + 6], cy = V[o + 7];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-9) continue;
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const z = l1 * V[o + 2] + l2 * V[o + 5] + l3 * V[o + 8];
      // the normal's up part (of the unit normal)
      const ux = bx - ax, uy = by - ay, uz = V[o + 5] - V[o + 2], vx = cx - ax, vy = cy - ay, vz = V[o + 8] - V[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      out.push({ z, up: Math.abs(nz) / (Math.hypot(nx, ny, nz) || 1), tag: this.t[id] });
    }
    return out;
  }
}

/** the game's collision for the chunks over the box, from the generation workers (the game's own requests) */
async function collision(box, wait) {
  const g = window.__accra.game, pool = g.o.pool, fr = g.o.frame, [dx0, dy0] = fr.detail, C = fr.chunk;
  const jobs = new Map(), got = [];
  const prev = pool.onResult;
  let left = 0;
  const done = new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error(`collision: ${left} parts still out after ${wait} ms`)), wait);
    pool.onResult = (r, job) => {
      if (!jobs.has(job)) return prev(r, job);
      jobs.delete(job);
      if (r.type === 'chunk' && r.collide) got.push(r.collide);
      else if (r.type === 'error') console.error('drivecheck', r.message);
      if (--left === 0) { clearTimeout(timer); res(); }
    };
  });
  for (let ci = Math.floor((box[0] - dx0) / C); ci <= Math.floor((box[2] - dx0) / C); ci++) {
    for (let cj = Math.floor((box[1] - dy0) / C); cj <= Math.floor((box[3] - dy0) / C); cj++) {
      const per = fr.chunksPerPack, p = g.packs.get(`${Math.floor(ci / per)},${Math.floor(cj / per)}`);
      if (!p) continue;
      for (const file of [`b|${p.file}|${p.walls ?? ''}|veg/v_${ci >> 2}_${cj >> 2}.bin|${p.roads ?? ''}`, `r|${p.roads ?? ''}`, `d|${p.roads ?? ''}`]) {
        jobs.set(pool.submit({ ci, cj, file, kind: 'collide', affinity: p.j * 64 + p.i, priority: -5 }), 1);
        left++;
      }
    }
  }
  try { if (left) await done; } finally { pool.onResult = prev; }
  return got;
}

/** the collision as triangles (absolute east, north, height), the heightfields with their cut triangles left out */
function collisionTris(parts, box) {
  const T = new Tris(box);
  const cuts = new Map();                 // ground key -> Set of cut cell bits
  for (const c of parts) if (c.cut) { const k = c.key % (1 << 24), s = cuts.get(k) ?? new Set(); for (const v of c.cut) s.add(v); cuts.set(k, s); }
  for (const c of parts) {
    for (const m of c.meshes) {
      const V = m.v, I = m.i;
      for (let k = 0; k + 2 < I.length; k += 3) {
        const a = I[k] * 3, b = I[k + 1] * 3, d = I[k + 2] * 3;
        T.add(V[a] + c.cx, V[a + 1] + c.cy, V[a + 2], V[b] + c.cx, V[b + 1] + c.cy, V[b + 2], V[d] + c.cx, V[d + 1] + c.cy, V[d + 2], m.kind);
      }
    }
    for (const t of c.tiles) {
      // (cut cells: ((row << 8 | column) << 2 | 1 left, 2 right) from the street detail part)
      const cut = new Map();
      for (const v of cuts.get(c.key % (1 << 24)) ?? []) cut.set(v >> 2, (cut.get(v >> 2) ?? 0) | (v & 3));
      const H = t.h, n = t.nx;
      for (let i = 0; i + 1 < t.nz; i++) {
        for (let j = 0; j + 1 < n; j++) {
          const xw = c.cx + t.e0 + j * t.cell, xe = xw + t.cell, yn = c.cy + t.n0 - i * t.cell, ys = yn - t.cell;
          if (xe < box[0] || xw > box[2] || yn < box[1] || ys > box[3]) continue;
          const nw = H[i * n + j], ne = H[i * n + j + 1], sw = H[(i + 1) * n + j], se = H[(i + 1) * n + j + 1];
          const bits = cut.get((i << 8) | j) ?? 0;
          if (!(bits & 1)) T.add(xw, yn, nw, xw, ys, sw, xe, yn, ne, 'hf');
          if (!(bits & 2)) T.add(xw, ys, sw, xe, ys, se, xe, yn, ne, 'hf');
        }
      }
    }
  }
  return T;
}

/** what the page draws over the box, by layer (absolute east, north, height) */
function drawnTris(box, only, landmarks) {
  const A = window.__accra;
  let s = A.life?.group ?? A.game.o.scene;
  while (s.parent) s = s.parent;
  const T = new Tris(box);
  s.updateMatrixWorld(true);
  s.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
    const layer = LAYER.find(([, re]) => re.test(o.name))?.[0];
    if (!layer || (only && !only.includes(layer))) return;
    // (of the hand-built models only the ones that carry roads: a building's roof is not a road)
    if (layer === 'landmark' && !landmarks.some((id) => o.name === `landmark_${id}`)) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, e = o.matrixWorld.elements;
    if (!pos) return;
    const bb = o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox);
    // (a quick test on the box: three's x east, z south)
    const bx0 = bb.min.x + e[12], bx1 = bb.max.x + e[12], bz0 = bb.min.z + e[14], bz1 = bb.max.z + e[14];
    if (bx1 < box[0] - 50 || bx0 > box[2] + 50 || -bz0 < box[1] - 50 || -bz1 > box[3] + 50) return;
    const P = pos.array, st = pos.itemSize, n = idx ? idx.count : pos.count;
    const at = (v, q) => {
      const x = P[v * st], y = P[v * st + 1], z = P[v * st + 2];
      q[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[1] = -(e[2] * x + e[6] * y + e[10] * z + e[14]); q[2] = e[1] * x + e[5] * y + e[9] * z + e[13];
    };
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    for (let k = 0; k + 2 < n; k += 3) {
      at(idx ? idx.getX(k) : k, a); at(idx ? idx.getX(k + 1) : k + 1, b); at(idx ? idx.getX(k + 2) : k + 2, c);
      T.add(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], layer);
    }
  });
  return T;
}

const KIND = { ok: 0, sink: 1, bump: 2, hole: 3, block: 4 };

export async function run({ box, step = 1.5, wait = 90000, only = null, landmarks = null } = {}) {
  const t0 = performance.now();
  const parts = await collision(box, wait);
  // (the models that carry roads: the cuttings, and every model with a collision of its own)
  const lm = landmarks ?? (await import('/src/hero/landmarks.gen.ts')).LANDMARKS.filter((l) => l.col || l.id.startsWith('cut-')).map((l) => l.id);
  const col = collisionTris(parts, box), drawn = drawnTris(box, only, lm);
  const nx = Math.ceil((box[2] - box[0]) / step), ny = Math.ceil((box[3] - box[1]) / step);
  const grid = new Uint8Array(nx * ny).fill(255);
  const counts = { ok: 0, sink: 0, bump: 0, hole: 0, block: 0 }, worst = { sink: [], bump: [], hole: [], block: [] };
  const dh = [], ch = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x = box[0] + (i + 0.5) * step, y = box[1] + (j + 0.5) * step;
      drawn.hits(x, y, dh);
      const tops = dh.filter((h) => h.up > UP).sort((a, b) => b.z - a.z);
      if (!tops.length) continue;
      col.hits(x, y, ch);
      let kind = KIND.ok, by = 0;
      // each drawn surface (the top of a stack first): the collision nearest it
      for (const d of tops) {
        if (tops.some((o) => o !== d && o.z > d.z && o.z - d.z < 0.25)) continue;      // (a skin over it: judge the top one)
        // (something drawn less than 2 m over it, a beam or a pier's cap under a deck: no road)
        if (dh.some((o) => o.z > d.z + 0.25 && o.z < d.z + 2)) continue;
        let best = null;
        for (const c of ch) if (c.up > UP && c.z < d.z + BLOCK[1] && c.z > d.z - HOLE && (!best || Math.abs(c.z - d.z) < Math.abs(best.z - d.z))) best = c;
        const blk = ch.find((c) => c.z > d.z + BLOCK[0] && c.z < d.z + BLOCK[1] && !dh.some((o) => Math.abs(o.z - c.z) < 0.35));
        let k = KIND.ok, v = 0;
        if (!best) k = KIND.hole;
        else if (best.z < d.z - TOL) { k = KIND.sink; v = best.z - d.z; } else if (best.z > d.z + TOL) { k = KIND.bump; v = best.z - d.z; }
        if (blk && k === KIND.ok) { k = KIND.block; v = blk.z - d.z; }
        if (k > kind || (k === kind && Math.abs(v) > Math.abs(by))) { kind = k; by = v; }
        if (k !== KIND.ok) {
          const name = Object.keys(KIND)[k], w = worst[name];
          w.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(d.z * 100) / 100, Math.round(v * 100) / 100, d.tag]);
        }
      }
      grid[j * nx + i] = kind;
      counts[Object.keys(KIND)[kind]]++;
    }
  }
  for (const k of Object.keys(worst)) worst[k] = worst[k].sort((a, b) => Math.abs(b[3]) - Math.abs(a[3])).slice(0, 40);
  return { box, step, nx, ny, grid, counts, worst, parts: parts.length, colTris: col.t.length, drawnTris: drawn.t.length, ms: Math.round(performance.now() - t0) };
}

const COLOURS = [[150, 150, 150], [255, 140, 0], [0, 200, 255], [255, 0, 255], [255, 0, 0]];

/** the result as a map over the page (north up), until hide() */
export function show(r, size = 560) {
  hide();
  const cv = document.createElement('canvas');
  cv.width = r.nx; cv.height = r.ny;
  const cx = cv.getContext('2d'), im = cx.createImageData(r.nx, r.ny);
  for (let i = 0; i < r.nx; i++) {
    for (let j = 0; j < r.ny; j++) {
      const k = r.grid[j * r.nx + i], o = ((r.ny - 1 - j) * r.nx + i) * 4;
      if (k === 255) { im.data[o + 3] = 0; continue; }
      const c = COLOURS[k];
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
    }
  }
  cx.putImageData(im, 0, 0);
  const wrap = document.createElement('div');
  wrap.id = '__drivecheck';
  const s = size / Math.max(r.nx, r.ny);
  wrap.style.cssText = `position:fixed;left:8px;top:8px;z-index:99999;background:#111d;padding:6px;font:11px monospace;color:#eee`;
  cv.style.cssText = `width:${r.nx * s}px;height:${r.ny * s}px;image-rendering:pixelated;display:block`;
  const c = r.counts;
  wrap.append(cv, Object.assign(document.createElement('div'), { textContent:
    `box ${r.box.join(',')} | ok ${c.ok} sink ${c.sink} bump ${c.bump} hole ${c.hole} block ${c.block} (step ${r.step} m)` }));
  document.body.append(wrap);
}

export function hide() { document.getElementById('__drivecheck')?.remove(); }
