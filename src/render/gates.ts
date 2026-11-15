// Compound gates on High and Ultra (Quality.gates; Kobina, 24 Oct 2026: "the gates you made are crap (they look like
// walls) ... let's make gate variations too"; 6 Nov 2026: "the container style corrugation, the bevel plates, the double
// and single gable tops, arch tops, the single gate option (stand alone or inset), also gate width settings, and color
// ways. sliding or hinge options"). The walls job (src/gen/walls.ts) sends each chunk's gates as records (GATE_REC:
// where, facing, width, height, look, paint, trim, the piers' colour, lamps) and builds their piers in its own mesh; here
// they are the kit's models (src/render/kit/gates.ts), each look built at the gate's own width and height (5 cm steps)
// at three levels, made in the place worker (src/gen/place/gateModels.ts) the first time one is wanted, and a globe
// lamp on the piers of some. With Quality.gates 0 the walls job draws the old leaf and posts in its own mesh instead.
//
// Cost (perf-gate): one program (the kit's, batched, with the instance's paint and trim read from a small texture), and
// two draws whatever the looks: every gate within Quality.gates m in one BatchedMesh (its near model within
// Quality.gateDetail m, its mid model beyond; a shadow caster with the props), every gate out to Quality.gateFar in
// another (the far model, no shadow). Instances sorted into levels when the chunks change, a model arrives or the camera
// has moved REFRESH m: a pass over the loaded gates writing their matrices and colours, nothing a frame otherwise (no
// per-instance culling or sorting: three's BatchedMesh then skips its own pass). Models kept in a fixed buffer, a slot
// reused once its model has gone out of use; the buffer grows by half when it is full of models in use.
import * as THREE from 'three';
import { kitMaterial, kitMeans } from './kit/material';
import { PAINTED, TRIM } from './kit/gates';
import { PIER_TOP, besideSide, pierXs, unpackLook } from './kit/gateLook';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { place } from './placeWorker';
import type { GateGeo } from '../gen/place/gateModels';
import { GATE_REC } from '../gen/walls';
import { viewCull } from './viewCull';

/** the camera moves this far (m) before the gates are sorted again */
const REFRESH = 15;
const UP = new THREE.Vector3(0, 1, 0);
/** models asked of the place worker at once */
const IN_FLIGHT = 2;
/** a model's key: look, width and height in 5 cm, level (lamps: their own keys) */
const keyOf = (look: number, w: number, h: number, lod: number) => ((look * 256 + Math.min(255, Math.round(w * 20))) * 128 + Math.min(127, Math.round(h * 20))) * 4 + lod;
const LAMP_NEAR = -1, LAMP_FAR = -2;
/** the levels that stand in for one not made yet, nearest first */
const STAND_IN = [[1, 2], [2, 0], [1]];
/** bytes a vertex (position, normal, colour, kit uv, kit bytes) and an index */
const VB = 12 + 12 + 3 + 8 + 4, IB = 4;

interface Model { mesh: 0 | 1; id: number; verts: number; idx: number; used: number }
interface Slot { id: number; verts: number; idx: number }

/** the kit's material, batched, with the gates' paint and trim: the instance's colours (from `uGatePaint`, two texels
 *  an instance) on the surfaces marked PAINTED and TRIM */
function gateMaterial(shared: SharedUniforms, paint: { value: THREE.DataTexture }): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    sh.uniforms.uGatePaint = paint;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2D uGatePaint;')
      .replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>
        #ifdef USE_BATCHING
        {
          int gi = int(getIndirectIndex(gl_DrawID)) * 2, gs = textureSize(uGatePaint, 0).x;
          if (aKit.z > ${PAINTED - 0.5} && aKit.z < ${PAINTED + 0.5}) vColor.rgb *= texelFetch(uGatePaint, ivec2(gi % gs, gi / gs), 0).rgb;
          else if (aKit.z > ${TRIM - 0.5} && aKit.z < ${TRIM + 0.5}) vColor.rgb *= texelFetch(uGatePaint, ivec2((gi + 1) % gs, (gi + 1) / gs), 0).rgb;
          vPW = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'propskit-gate-b';
  return m;
}

/** a paint texture for `n` instances (two texels each), square */
function paintTexture(n: number): THREE.DataTexture {
  const s = Math.ceil(Math.sqrt(n * 2));
  const t = new THREE.DataTexture(new Float32Array(s * s * 4).fill(1), s, s, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

/** a model's arrays as a geometry the batch takes */
function geometryOf(g: GateGeo): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(g.color, 3, true));
  geo.setAttribute('aKUv', new THREE.BufferAttribute(g.aKUv, 2));
  geo.setAttribute('aKit', new THREE.BufferAttribute(g.aKit, 4));
  geo.setIndex(new THREE.BufferAttribute(g.index, 1));
  return geo;
}
/** one triangle of no size with the models' vertex layout (the batch's first model: its program made at load) */
const ZERO: GateGeo = { position: new Float32Array(9), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), color: new Uint8Array(9).fill(255), aKUv: new Float32Array(6),
  aKit: new Uint8Array([7, 255, PAINTED, 0, 7, 255, PAINTED, 0, 7, 255, PAINTED, 0]), index: new Uint32Array([0, 1, 2]), tris: 1, ms: 0 };

/** one of the two batches: its mesh, paint, the instances used now, the free model slots */
class Batch {
  mesh: THREE.BatchedMesh;
  paint: THREE.DataTexture;
  private readonly paintU: { value: THREE.DataTexture };
  readonly material: THREE.MeshStandardMaterial;
  used = 0;
  made = 0;
  readonly free: Slot[] = [];
  private bytes = 0;
  constructor(shared: SharedUniforms, private instances: number, private verts: number, private idx: number, name: string) {
    this.paint = paintTexture(instances);
    this.paintU = { value: this.paint };
    this.material = gateMaterial(shared, this.paintU);
    this.mesh = new THREE.BatchedMesh(instances, verts, idx, this.material);
    this.mesh.name = name;
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // (the program and its shadow's made while the city loads: a triangle of no size, always drawn)
    const z = this.mesh.addGeometry(geometryOf(ZERO));
    this.mesh.addInstance(z);
    this.made = 1; this.used = 1;
    this.count();
  }
  private count(): void {
    memory.remove('gates', this.bytes);
    this.bytes = this.verts * VB + this.idx * IB + this.instances * (16 + 8) * 4 + this.paint.image.width * this.paint.image.height * 16;
    memory.add('gates', this.bytes);
  }
  /** room for `v` more vertices and `i` more indices at the end */
  room(v: number, i: number): boolean {
    const g = this.mesh as unknown as { _nextVertexStart: number; _nextIndexStart: number };
    return g._nextVertexStart + v <= this.verts && g._nextIndexStart + i <= this.idx;
  }
  grow(v: number, i: number): void {
    this.verts = Math.ceil(Math.max(this.verts * 1.5, this.verts + v));
    this.idx = Math.ceil(Math.max(this.idx * 1.5, this.idx + i));
    this.mesh.setGeometrySize(this.verts, this.idx);
    this.count();
  }
  /** instance `n` (made if new) showing model `id`, placed by m, painted (linear rgb) */
  put(n: number, id: number, m: THREE.Matrix4, pr: number, pg: number, pb: number, tr: number, tg: number, tb: number): void {
    if (n >= this.instances) {
      this.instances = Math.ceil(this.instances * 1.5);
      this.mesh.setInstanceCount(this.instances);
      const old = this.paint;
      this.paint = paintTexture(this.instances);
      const od = old.image.data as Float32Array, nd = this.paint.image.data as Float32Array;
      nd.set(od.subarray(0, Math.min(od.length, nd.length)));
      old.dispose();
      this.paintU.value = this.paint;
      this.count();
    }
    if (n >= this.made) { this.mesh.addInstance(id); this.made++; } else { this.mesh.setGeometryIdAt(n, id); this.mesh.setVisibleAt(n, true); }
    this.mesh.setMatrixAt(n, m);
    const d = this.paint.image.data as Float32Array, o = n * 8;
    d[o] = pr; d[o + 1] = pg; d[o + 2] = pb; d[o + 4] = tr; d[o + 5] = tg; d[o + 6] = tb;
  }
  /** the instances from `n` on hidden; the textures to upload */
  close(n: number): void {
    for (let k = n; k < this.used; k++) this.mesh.setVisibleAt(k, false);
    this.used = n;
    this.paint.needsUpdate = true;
  }
  dispose(): void { this.mesh.dispose(); this.paint.dispose(); this.material.dispose(); memory.remove('gates', this.bytes); }
}

export class Gates {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  /** gates drawn now at the near, mid and far levels */
  shown = [0, 0, 0];
  /** models made, and their triangles (the profiler's) */
  readonly made = { models: 0, tris: 0, ms: 0 };
  private readonly chunks = new Map<number, Float32Array>();
  private readonly batches: [Batch, Batch];
  private readonly models = new Map<number, Model>();
  private readonly asked = new Set<number>();
  private readonly queue: { key: number; look: number; w: number; h: number; lod: number }[] = [];
  private flying = 0;
  private stamp = 1;
  private dirty = false;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the gates were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(1, 1, 1); private readonly c = new THREE.Color();

  /** `detail`: Quality.gateDetail (m of near models), `mid`: Quality.gates (m in the shadow-casting batch), `far`:
   *  Quality.gateFar (m of any) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, private readonly detail: number, private readonly mid: number, private readonly far: number,
    private readonly ground: (x: number, y: number) => number) {
    void kitMeans();
    // (near: a shadow caster with the props, out of the reflection probes; far: neither (src/render/lighting))
    this.batches = [new Batch(shared, 384, 1 << 17, 3 << 16, 'props'), new Batch(shared, 768, 1 << 15, 1 << 16, 'detail_gates')];
    this.material = this.batches[0].material;
    for (const b of this.batches) this.group.add(b.mesh);
    this.group.name = 'gates';
    scene.add(this.group);
  }

  /** a chunk's gates (the walls job's records), or null */
  set(chunkKey: number, recs: Float32Array | null): void {
    if (recs?.length) this.chunks.set(chunkKey, recs);
    else if (!this.chunks.delete(chunkKey)) return;
    this.dirty = true;
  }

  /** the gates of the chunks loaded now, by chunk key (the editor's picking) */
  each(f: (chunkKey: number, recs: Float32Array) => void): void { for (const [k, r] of this.chunks) f(k, r); }

  /** a model wanted: asked of the place worker (a few at a time) */
  private want(key: number, look: number, w: number, h: number, lod: number): void {
    if (this.asked.has(key)) return;
    this.asked.add(key);
    this.queue.push({ key, look, w: Math.round(w * 20) / 20, h: Math.round(h * 20) / 20, lod });
  }
  private ask(): void {
    while (this.flying < IN_FLIGHT && this.queue.length) {
      const j = this.queue.shift()!;
      this.flying++;
      place<GateGeo>({ type: 'gateModel', look: j.look, w: j.w, h: j.h, lod: j.lod }).then((g) => {
        this.flying--;
        this.add(j.key, j.key === LAMP_FAR || j.lod === 2 ? 1 : 0, g);
        this.dirty = true;
      }, (e: unknown) => {
        this.flying--;
        // (the place worker not started yet, or a fault: asked again on a later sort)
        this.asked.delete(j.key);
        console.warn('gate model', e);
      });
    }
  }

  /** a model into its batch: a free slot it fits, else the end; with no room, the slots of models not in use freed,
   *  else the buffer made bigger */
  private add(key: number, mi: 0 | 1, g: GateGeo): void {
    const b = this.batches[mi], nv = g.position.length / 3, ni = g.index.length;
    this.made.models++; this.made.tris += g.tris; this.made.ms += g.ms;
    const geo = geometryOf(g);
    let slot = -1;
    for (let k = 0; k < b.free.length; k++) if (b.free[k].verts >= nv && b.free[k].idx >= ni && (slot < 0 || b.free[k].verts < b.free[slot].verts)) slot = k;
    if (slot < 0 && !b.room(nv, ni)) {
      for (const [k, m] of this.models) if (m.mesh === mi && m.used < this.stamp) { b.free.push({ id: m.id, verts: m.verts, idx: m.idx }); this.models.delete(k); this.asked.delete(k); }
      for (let k = 0; k < b.free.length; k++) if (b.free[k].verts >= nv && b.free[k].idx >= ni && (slot < 0 || b.free[k].verts < b.free[slot].verts)) slot = k;
      if (slot < 0 && !b.room(nv, ni)) b.grow(nv, ni);
    }
    let id: number, verts: number, idx: number;
    if (slot >= 0) { ({ id, verts, idx } = b.free[slot]); b.free.splice(slot, 1); b.mesh.setGeometryAt(id, geo); }
    else {
      // (room for a slightly bigger model later in the same slot)
      verts = Math.ceil(nv * 1.15 / 64) * 64; idx = Math.ceil(ni * 1.15 / 64) * 64;
      if (!b.room(verts, idx)) { verts = nv; idx = ni; }
      id = b.mesh.addGeometry(geo, verts, idx);
    }
    geo.dispose();
    this.models.set(key, { mesh: mi, id, verts, idx, used: this.stamp });
  }

  /** the model to draw for a gate at a level, or the nearest level of it made while that one is made, or null */
  private modelFor(look: number, w: number, h: number, lod: number): Model | null {
    const k = keyOf(look, w, h, lod), m = this.models.get(k);
    if (m) return m;
    this.want(k, look, w, h, lod);
    for (const l of STAND_IN[lod]) { const o = this.models.get(keyOf(look, w, h, l)); if (o) return o; }
    return null;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.queue.length && this.flying < IN_FLIGHT) this.ask();
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    this.stamp++;
    const det2 = this.detail * this.detail, mid2 = this.mid * this.mid, far2 = this.far * this.far;
    const [bn, bf] = this.batches;
    let nn = 1, nf = 1;
    const shown = this.shown;
    shown[0] = shown[1] = shown[2] = 0;
    const lampN = this.models.get(LAMP_NEAR) ?? (this.want(LAMP_NEAR, -1, 0, 0, 0), null);
    const lampF = this.models.get(LAMP_FAR) ?? (this.want(LAMP_FAR, -1, 0, 0, 2), null);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += GATE_REC) {
        const gx = r[i], gy = r[i + 1], dx = gx - x, dy = gy - y, d2 = dx * dx + dy * dy;
        if (d2 > far2) continue;
        const lod = d2 < det2 ? 0 : d2 < mid2 ? 1 : 2, look = r[i + 6], w = r[i + 4], h = r[i + 5];
        const m = this.modelFor(look, w, h, lod);
        if (!m) continue;
        m.used = this.stamp;
        // (the view's choice, Quality.viewCull: a gate's sphere about the middle of its leaves, its piers, a door beside
        // (1.8 m more to one side), its top and the lamps on its piers; in the near batch it casts with the props, so its
        // shadow's reach counts too. One left out keeps its models in use, so a turn neither lets them go nor asks again)
        if (!viewCull.keeps(gx, r[i + 2] + h * 0.5, -gy, Math.hypot(w * 0.5 + 1.8, h * 0.5 + 1), m.mesh === 0 ? h + 1 : 0)) {
          if ((r[i + 9] & 3) === 3) { const lm = lod < 2 ? lampN : lampF; if (lm) lm.used = this.stamp; }
          continue;
        }
        shown[lod]++;
        const face = r[i + 3];
        this.q.setFromAxisAngle(UP, -face);
        this.m4.compose(this.p.set(gx, r[i + 2], -gy), this.q, this.s);
        this.c.setHex(r[i + 7]);
        const pr = this.c.r, pg = this.c.g, pb = this.c.b;
        this.c.setHex(r[i + 12]);
        const b = m.mesh === 0 ? bn : bf;
        b.put(m.mesh === 0 ? nn++ : nf++, m.id, this.m4, pr, pg, pb, this.c.r, this.c.g, this.c.b);
        // lamps on the piers' caps (two, or three with a door beside: as the walls job stands them)
        const lm = lod < 2 ? lampN : lampF;
        if ((r[i + 9] & 3) !== 3 || !lm) continue;
        lm.used = this.stamp;
        const ex = Math.cos(face), ey = -Math.sin(face), door = unpackLook(look).door;
        for (const o of pierXs(w, besideSide(door) ? door : 0)) {
          const lx = gx + ex * o, ly = gy + ey * o;
          this.m4.compose(this.p.set(lx, this.ground(lx, ly) + h + PIER_TOP, -ly), this.q, this.s);
          (lm.mesh === 0 ? bn : bf).put(lm.mesh === 0 ? nn++ : nf++, lm.id, this.m4, 1, 1, 1, 1, 1, 1);
        }
      }
    }
    bn.close(nn); bf.close(nf);
  }

  /** draw calls now (the batches with something in them; the shadow passes draw the near one again) */
  get draws(): number { return this.batches.reduce((n, b) => n + (b.used > 1 ? 1 : 0), 0); }
  /** the models kept now, and the vertices they take */
  get kept(): { models: number; verts: number } {
    let v = 0;
    for (const m of this.models.values()) v += m.verts;
    return { models: this.models.size, verts: v };
  }
  /** whether the browser draws a batch in one call (WEBGL_multi_draw); without it three draws each instance alone */
  static multiDraw(renderer: THREE.WebGLRenderer): boolean { return renderer.extensions.has('WEBGL_multi_draw'); }
}
