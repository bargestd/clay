// The engine's things on the screen (src/matter/material.ts how they look, wasm/accra-phys/src/matter what they are): every
// solid part of every thing and every piece is one BatchedMesh (one draw, one more in the shadow pass), every pane another; the
// soft things are a mesh each, their points and the way they face straight from the engine; dust, chips and drops move in the
// vertex shader from the moment they were thrown, so a hundred of them cost nothing on this side; puddles lie on the ground.
// A frame: one matrix a thing that moved. A thing's triangles are sent once, when it is made or marked.
import * as THREE from 'three';
import { matterMaterial, matterUniforms } from './material';
import { EV, EV_REC, POSE, SLOTS, type CoachMsg, type Frame, type Lists, type MeshMsg } from './protocol';

class Batch {
  readonly mesh: THREE.BatchedMesh;
  private readonly geom = new Int32Array(SLOTS).fill(-1);
  private readonly inst = new Int32Array(SLOTS).fill(-1);
  private readonly shown = new Uint8Array(SLOTS);
  private used = 0; private usedI = 0; private live = 0;
  constructor(mat: THREE.Material, private readonly verts: number, private readonly ids: number, clear: boolean) {
    this.mesh = new THREE.BatchedMesh(SLOTS, verts, ids, mat);
    this.mesh.castShadow = !clear; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.sortObjects = clear; this.mesh.visible = false;
  }
  drop(s: number): void {
    if (this.geom[s] < 0) return;
    // (its instance goes with it)
    this.mesh.deleteGeometry(this.geom[s]); this.mesh.visible = --this.live > 0;
    this.geom[s] = this.inst[s] = -1; this.shown[s] = 0;
  }
  put(m: MeshMsg): void {
    this.drop(m.slot);
    const n = m.pos.length / 3;
    if (!m.idx.length) return;
    if (this.used + n > this.verts || this.usedI + m.idx.length > this.ids) {
      this.mesh.optimize();
      this.used = this.usedI = 0;
      const info = (this.mesh as unknown as { _geometryInfo: { active: boolean; reservedVertexCount: number; reservedIndexCount: number }[] })._geometryInfo;
      for (const g of info) if (g.active) { this.used += g.reservedVertexCount; this.usedI += g.reservedIndexCount; }
      if (this.used + n > this.verts || this.usedI + m.idx.length > this.ids) return;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); g.setAttribute('loc', new THREE.BufferAttribute(m.loc, 3));
    g.setAttribute('mcol', new THREE.BufferAttribute(m.col, 4, true)); g.setAttribute('mtag', new THREE.BufferAttribute(m.tag, 4)); g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    this.geom[m.slot] = this.mesh.addGeometry(g);
    this.inst[m.slot] = this.mesh.addInstance(this.geom[m.slot]);
    this.shown[m.slot] = 1; this.live++; this.mesh.visible = true;
    this.used += n; this.usedI += m.idx.length;
  }
  has(s: number): boolean { return this.inst[s] >= 0; }
  at(s: number, m: THREE.Matrix4): void { if (this.inst[s] >= 0) this.mesh.setMatrixAt(this.inst[s], m); }
  show(s: number, on: boolean): void { if (this.inst[s] >= 0 && !!this.shown[s] !== on) { this.shown[s] = on ? 1 : 0; this.mesh.setVisibleAt(this.inst[s], on); } }
}

const PUFFS = 1024, POOLS = 48;
const PUFF_VERT = /* glsl */ `
attribute vec4 iAt; attribute vec4 iVel; attribute vec4 iLook; uniform float uT; uniform float uFloor; varying vec2 vUv; varying vec4 vC; varying float vKind;
void main() {
  float age = uT - iAt.w, life = iVel.w, k = age / life; vKind = iLook.w < 0.0 ? 1.0 : 0.0; vUv = uv;
  float size = vKind > 0.5 ? -iLook.w : iLook.w;
  // a puff slows and spreads and hangs; a chip or a drop flies and falls
  vec3 p = vKind > 0.5 ? iAt.xyz + iVel.xyz * age + vec3(0.0, -4.9 * age * age, 0.0) : iAt.xyz + iVel.xyz * (1.0 - exp(-age * 3.0)) / 3.0 + vec3(0.0, 0.12 * age, 0.0);
  if (vKind > 0.5) p.y = max(p.y, size > 1.0 ? iAt.y - 0.05 : uFloor + 0.004);
  // (over 2: running water, a drop drawn out the way it falls and spreading)
  bool runs = size > 2.0; if (runs) { size -= 2.0; vKind = 2.0; } else if (size > 1.0) size -= 1.0;
  float s = k < 0.0 || k > 1.0 ? 0.0 : vKind > 0.5 ? size : size * (0.35 + 1.5 * sqrt(k));
  vC = vec4(iLook.rgb, vKind > 0.5 ? 1.0 - smoothstep(0.8, 1.0, k) : 0.42 * smoothstep(0.0, 0.05, k) * (1.0 - k) * (1.0 - k));
  vec4 v = viewMatrix * vec4(p, 1.0);
  if (runs) {
    vec2 d = (viewMatrix * vec4(iVel.xyz + vec3(0.0, -9.8 * age, 0.0), 0.0)).xy; float l = length(d); d = l > 0.05 ? d / l : vec2(0.0, 1.0);
    s *= 1.0 + 1.6 * k; v.xy += vec2(d.y, -d.x) * position.x * s + d * position.y * s * (1.0 + 0.9 * l);
    vC.a = 0.34 * smoothstep(0.0, 0.08, k) * (1.0 - 0.6 * k);
  } else v.xy += position.xy * s;
  gl_Position = projectionMatrix * v;
}`;
const PUFF_FRAG = /* glsl */ `
uniform sampler2D uGrain; varying vec2 vUv; varying vec4 vC; varying float vKind;
void main() {
  vec2 q = vUv * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  float a = vKind > 1.5 ? (1.0 - r) * smoothstep(0.15, 0.6, texture2D(uGrain, vUv * vec2(0.34, 0.09) + vC.a * 0.7).g + 0.3 * (1.0 - r)) : vKind > 0.5 ? step(r, 0.8) : (1.0 - r) * smoothstep(0.2, 0.75, texture2D(uGrain, vUv * 0.23 + vC.rg).g + 0.35 * (1.0 - r));
  gl_FragColor = vec4(vC.rgb, vC.a * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const NOTHING = new THREE.MeshBasicMaterial({ visible: false });

export class MatterDraw {
  readonly solid: Batch;
  readonly clear: Batch;
  /** the vehicles drawn as their models, by slot: moved with the thing, and its own vertices once it is crushed (coach.rs) */
  private readonly over = new Map<number, { o: THREE.Mesh; serial: number; own: boolean; /** who was on it, thrown off: their middle over the model's */ off: boolean }>();
  /** a vehicle kind's model, when it is here; `wants` is asked once a kind that has none yet */
  readonly models = new Map<number, THREE.Mesh>();
  wants: ((kind: number) => void) | null = null;
  private readonly asked = new Set<number>();
  /** each slot's place now, and its serial (0: nobody there) */
  poses: Float32Array = new Float32Array(SLOTS * POSE);
  private readonly serial = new Int32Array(SLOTS);
  private readonly soft = new Map<number, { mesh: THREE.Mesh; n: number; serial: number }>();
  private readonly softMat = matterMaterial();
  private readonly puffs: THREE.InstancedMesh; private readonly puffAt: THREE.InstancedBufferAttribute[]; private nextPuff = 0;
  private readonly uT = { value: 0 };
  private readonly pools: THREE.InstancedMesh;
  private readonly m4 = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly q = new THREE.Quaternion(); private readonly one = new THREE.Vector3(1, 1, 1);
  /** `room`: how much is kept for triangles, of what the whole yard of the playground takes (where most things are drawn by their own models: less) */
  constructor(readonly group: THREE.Object3D, private readonly lists: Lists, room = 1) {
    this.solid = new Batch(matterMaterial(), 220_000 * room, 700_000 * room, false); this.clear = new Batch(matterMaterial(true), 90_000 * room, 260_000 * room, true);
    this.softMat.side = THREE.DoubleSide;
    const g = new THREE.PlaneGeometry(1, 1);
    this.puffAt = ['iAt', 'iVel', 'iLook'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4).fill(k === 'iVel' ? 1 : k === 'iAt' ? -1e6 : 0), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    this.puffs = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, uniforms: { uT: this.uT, uFloor: matterUniforms.uFloor, uGrain: matterUniforms.uGrain }, transparent: true, depthWrite: false }), PUFFS);
    this.puffs.frustumCulled = false; this.puffs.visible = false; this.puffs.renderOrder = 3;
    const pm = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.06, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    pm.onBeforeCompile = (s) => {
      s.uniforms.uGrain = matterUniforms.uGrain;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec2 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xz; vPw = (instanceMatrix * vec4(position, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; varying vec2 vQ; varying vec2 vPw;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat edge = length(vQ) + 0.55 * (texture2D(uGrain, vPw * 0.31).g - 0.5); float inside = 1.0 - smoothstep(0.78, 0.82, edge); diffuseColor.a *= inside; if (inside < 0.01) discard;');
    };
    this.pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), pm, POOLS);
    this.pools.count = 0; this.pools.frustumCulled = false; this.pools.receiveShadow = true; this.pools.renderOrder = 1;
    this.pools.setColorAt(0, new THREE.Color());
    group.add(this.solid.mesh, this.clear.mesh, this.puffs, this.pools);
  }

  /** Everything it draws with, drawn once with nothing to see (a triangle of no size, a puff long over): a shader waits at its first draw even when it has been
   *  compiled, and the first plate broken stood the picture still for 0.1 to 0.4 s. On for a few frames at load, then off */
  warm(on: boolean): void {
    const s = SLOTS - 1, n = 3;
    for (const b of [this.solid, this.clear]) {
      if (!on) { b.drop(s); continue; }
      if (!b.has(s)) b.put({ slot: s, serial: 0, pos: new Float32Array(9), nrm: new Float32Array(9).fill(0.577), loc: new Float32Array(9), col: new Uint8Array(12).fill(255), tag: new Float32Array(12), idx: Uint32Array.from({ length: n }, (_, i) => i) } as unknown as MeshMsg);
      b.at(s, this.m4.identity()); b.show(s, true);
    }
    this.puffs.visible = on; if (on) { this.pools.setMatrixAt(0, this.m4.makeScale(0, 0, 0)); this.pools.instanceMatrix.needsUpdate = true; } this.pools.count = on ? 1 : 0;
  }
  private bare(slot: number): void { const w = this.over.get(slot); if (!w) return; w.o.removeFromParent(); if (w.own) w.o.geometry.dispose(); this.over.delete(slot); }
  /** a vehicle drawn as its model, bent as the engine has it; glass newly gone flies */
  private coach(slot: number, serial: number, c: CoachMsg, t: number): void {
    const model = this.models.get(c.kind);
    if (!c.worn || !model) { if (!this.asked.has(c.kind)) { this.asked.add(c.kind); this.wants?.(c.kind); } this.bare(slot); return; }
    let w = this.over.get(slot);
    if (w && (w.serial !== serial || (w.own && !c.pos))) { this.bare(slot); w = undefined; }
    if (!w) { w = { o: model.clone(), serial, own: false, off: c.worn === 3 }; this.over.set(slot, w); this.group.add(w.o); }
    // (its rider goes with it, or on their own)
    if (Array.isArray(model.material) && model.geometry.groups.some((g) => g.materialIndex === 5)) { const all = model.material; w.o.material = c.worn === 1 ? all : all.map((m, i) => (i === 5) === (c.worn === 3) ? m : NOTHING); }
    if (!c.pos) return;
    const was = w.o.geometry.getAttribute('hurt').array as Uint8Array;
    if (!w.own) {
      const g = new THREE.BufferGeometry(), from = model.geometry;
      for (const k of Object.keys(from.attributes)) g.setAttribute(k, from.attributes[k]);
      g.setIndex(from.index); for (const q of from.groups) g.addGroup(q.start, q.count, q.materialIndex);
      w.o.geometry = g; w.own = true; w.o.frustumCulled = false;
    }
    const n = c.pos.length / 3, r = Math.random;
    for (let k = 0, flown = 0; k < 260 && flown < 26; k++) {
      const i = Math.floor(r() * n);
      if ((c.hurt![i * 2 + 1] & 3) % 3 === 0 || was[i * 2 + 1] === c.hurt![i * 2 + 1]) continue;
      flown++;
      this.p.set(c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]).applyMatrix4(w.o.matrixWorld);
      this.puff(t, this.p.x, this.p.y, this.p.z, (r() - 0.5) * 3, 0.6 + r() * 1.6, (r() - 0.5) * 3, 0.8 + r() * 0.7, this.hue.setHex(0xcfe0e2), -(0.004 + 0.009 * r()));
    }
    for (const [k, a, s, nm] of [['position', c.pos, 3, false], ['normal', c.nrm!, 3, false], ['hurt', c.hurt!, 2, true]] as const) {
      const at = w.o.geometry.getAttribute(k) as THREE.BufferAttribute;
      if (w.o.userData.mine && at.array.length === a.length) { at.array = a; at.needsUpdate = true; } else w.o.geometry.setAttribute(k, new THREE.BufferAttribute(a, s, nm));
    }
    w.o.userData = { mine: true };
  }

  private puff(t: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, c: THREE.Color, size: number): void {
    const i = this.nextPuff; this.nextPuff = (i + 1) % PUFFS;
    const [a, v, l] = this.puffAt;
    a.setXYZW(i, x, y, z, t); v.setXYZW(i, vx, vy, vz, life); l.setXYZW(i, c.r, c.g, c.b, size);
    for (const b of this.puffAt) { b.addUpdateRange(i * 4, 4); b.needsUpdate = true; }
    this.lastPuff = Math.max(this.lastPuff, t + life);
  }
  private lastPuff = 0;
  private readonly hue = new THREE.Color();
  /** what happened that shows: dust from what crumbles, drops from what bursts */
  private event(e: Float32Array, o: number, t: number): void {
    const x = e[o + 1], y = e[o + 2], z = e[o + 3], r = Math.random, s = (k: number): number => (r() - 0.5) * k;
    if (e[o] === EV.dust) {
      const m = this.lists.mats[e[o + 4]], many = Math.min(1, e[o + 5]), size = Math.min(1.2, e[o + 9]);
      this.hue.setHex(m.hue).lerp(new THREE.Color(0xb9ad9b), 0.45);
      for (let i = 0, n = 2 + Math.round(many * 8); i < n; i++) this.puff(t, x + s(size), y + s(size), z + s(size), e[o + 6] * 1.4 + s(1.6), 0.3 + r() * 0.8, e[o + 8] * 1.4 + s(1.6), 1.1 + r() * 1.6, this.hue, 0.25 + size * (0.4 + 0.5 * r()));
      this.hue.setHex(m.hue);
      for (let i = 0, n = Math.round(many * 14); i < n; i++) this.puff(t, x + s(size * 0.6), y + s(size * 0.6), z + s(size * 0.6), e[o + 6] * 2 + s(3), 1 + r() * 2.2, e[o + 8] * 2 + s(3), 0.8 + r() * 0.8, this.hue, -(0.006 + 0.014 * r() * r()));
    } else if (e[o] === EV.splash) {
      const m = this.lists.mats[e[o + 6]], k = e[o + 4];
      this.hue.setHex(m.id === 'water' ? 0xdfeaea : m.hue);
      for (let i = 0, n = Math.round(10 + k * 40); i < n; i++) { const a = r() * 6.283, v = (0.5 + r()) * (1 + 2 * k); this.puff(t, x + s(0.2), y + 0.03, z + s(0.2), Math.cos(a) * v * 0.7, v * (0.7 + r()), Math.sin(a) * v * 0.7, 0.5 + 0.6 * r(), this.hue, -(1.008 + 0.022 * r())); }
      for (let i = 0; i < 3; i++) this.puff(t, x + s(0.3), y + 0.1, z + s(0.3), s(1), 0.8, s(1), 0.7, this.hue, 0.3 + 0.5 * k);
    } else if (e[o] === EV.pour) {
      // (a twentieth of a second of what runs out of a split tank)
      const m = this.lists.mats[e[o + 8]], n = Math.min(34, 6 + Math.round(e[o + 4] * 3));
      this.hue.setHex(m.id === 'water' ? 0xa9c2c8 : m.hue);
      for (let i = 0; i < n; i++) { const vy = e[o + 6] + s(0.5), fall = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.02, y))) / 9.8; this.puff(t - r() * 0.05, x + s(0.05), y + s(0.09), z + s(0.05), e[o + 5] + s(0.5), vy, e[o + 7] + s(0.5), Math.max(0.1, fall), this.hue, i % 5 ? -(2.03 + 0.05 * r()) : -(0.008 + 0.014 * r())); }
    }
  }

  take(f: Frame, t: number): void {
    this.uT.value = t;
    this.poses = f.poses;
    for (const m of f.meshes) {
      const serial = f.poses[m.slot * POSE + 7];
      if (m.clear) this.clear.put(m); else { this.clear.drop(m.slot); this.solid.put(m); }
      this.serial[m.slot] = serial;
      if (m.coach) this.coach(m.slot, serial, m.coach, t); else if (!m.clear) this.bare(m.slot);
    }
    for (let k = 0, o = 0; k < SLOTS; k++, o += POSE) {
      const s = f.poses[o + 7];
      if (!s) { if (this.serial[k]) { this.solid.drop(k); this.clear.drop(k); this.serial[k] = 0; this.bare(k); } continue; }
      const mine = s === this.serial[k], c = this.over.get(k)?.o;
      if (c) c.visible = mine;
      this.solid.show(k, mine); this.clear.show(k, mine);
      if (!mine) continue;
      this.m4.compose(this.p.set(f.poses[o], f.poses[o + 1], f.poses[o + 2]), this.q.set(f.poses[o + 3], f.poses[o + 4], f.poses[o + 5], f.poses[o + 6]), this.one);
      this.solid.at(k, this.m4); this.clear.at(k, this.m4);
      if (c) { c.quaternion.copy(this.q); c.position.copy(this.p); if (this.over.get(k)!.off) c.position.add(this.p.set(0.11, -1.33, 0).applyQuaternion(this.q)); }
    }
    this.softs(f);
    for (let o = 0; o < f.ev.length; o += EV_REC) this.event(f.ev, o, t);
    this.puffs.visible = t < this.lastPuff;
    const n = Math.min(POOLS, f.puddles.length / 4);
    this.pools.count = n; this.pools.visible = n > 0;
    for (let i = 0; i < n; i++) {
      const r = f.puddles[i * 4 + 2], m = this.lists.mats[f.puddles[i * 4 + 3]];
      this.pools.setMatrixAt(i, this.m4.makeScale(r, 1, r).setPosition(f.puddles[i * 4], 0.004 + i * 0.0002, f.puddles[i * 4 + 1]));
      this.pools.setColorAt(i, m.id === 'water' ? this.hue.setRGB(0.13, 0.125, 0.115) : this.hue.setHex(m.hue));
    }
    if (n) { this.pools.instanceMatrix.needsUpdate = true; this.pools.instanceColor!.needsUpdate = true; }
  }

  private softs(f: Frame): void {
    let o = 0, i = 0;
    const live = new Set<number>();
    while (o + 7 <= f.softLen) {
      const slot = f.soft[o], mat = f.soft[o + 1], hue = f.soft[o + 2], n = f.soft[o + 3], tris = f.soft[o + 4], serial = f.soft[o + 6], at = o + 7;
      live.add(slot);
      let s = this.soft.get(slot);
      const buf = (): THREE.InterleavedBuffer => { const b = new THREE.InterleavedBuffer(new Float32Array(n * 6), 6); b.setUsage(THREE.DynamicDrawUsage); return b; };
      if (!s || s.n !== n || s.serial !== serial) {
        if (s) { s.mesh.geometry.dispose(); s.mesh.removeFromParent(); }
        const g = new THREE.BufferGeometry(), b = buf(), loc = new Float32Array(n * 3), col = new Uint8Array(n * 4), tag = new Uint8Array(n * 4);
        for (let k = 0; k < n; k++) { for (let a = 0; a < 3; a++) loc[k * 3 + a] = f.soft[at + k * 6 + a]; col.set([hue >> 16, (hue >> 8) & 255, hue & 255, mat], k * 4); tag.set([0, this.lists.mats[mat].look, 0, 0], k * 4); }
        g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3));
        g.setAttribute('loc', new THREE.BufferAttribute(loc, 3)); g.setAttribute('mcol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('mtag', new THREE.BufferAttribute(tag, 4));
        s = { mesh: new THREE.Mesh(g, this.softMat), n, serial };
        s.mesh.frustumCulled = false; s.mesh.castShadow = s.mesh.receiveShadow = true;
        this.group.add(s.mesh); this.soft.set(slot, s);
      }
      const b = (s.mesh.geometry.attributes.position as THREE.InterleavedBufferAttribute).data;
      (b.array as Float32Array).set(f.soft.subarray(at, at + n * 6)); b.needsUpdate = true;
      if (f.softIdx) s.mesh.geometry.setIndex(new THREE.BufferAttribute(f.softIdx.slice(i, i + tris * 3), 1));
      i += tris * 3; o = at + n * 6;
    }
    for (const [k, s] of this.soft) if (!live.has(k)) { s.mesh.geometry.dispose(); s.mesh.removeFromParent(); this.soft.delete(k); }
  }
}
