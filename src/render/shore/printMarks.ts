// Low's footprints (Quality.shorePrints to 8): the player's last 64, and of the tracks laid by hand (src/shore/lines.ts) the
// marks within 24 m, 384 at most, each its shape's picture laid on the sand as a flat mark
// that darkens it, its wall towards the sun in shade, in one draw each. No window, no worker's work after the mark is made, no
// texture but the pictures (0.35 MB); nothing drawn with no sand near or none made.
// (TypeScript: one write a print into the buffer the GPU reads, and the ground's height there asked of the kernel.)
import * as THREE from 'three';
import { onSheets, printsIn, printsKeep, sheetBack, type PrintSheet } from '../../shore/client';
import { PRINT_LIFE, shapeTable, type PrintShapeRec } from '../../shore/prints';
import { shoreNow } from '../../shore/clock';
import { CloudMarks } from './clouds';

const CAP = 64, INST = 12, F = 12, LAID = 384, REACH = 24;
export class PrintMarks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  /** the tracks' marks near the camera, how many there are in all, where they were last asked for */
  readonly laid: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  many = 0;
  private readonly laidAt = { x: NaN, z: NaN, gen: 0 };
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private n = 0;
  private until = 0;
  private readonly t0 = shoreNow();
  /** about the camera's place at the first of them: metres nine kilometres off are a centimetre coarse in the shader */
  private readonly mid = new THREE.Vector3(NaN, 0, 0);
  drawn = 0;
  /** the sand stirred up under the water (null: Quality.shoreCloud is 0) */
  readonly clouds: CloudMarks | null;

  constructor(pics: { tex: THREE.DataArrayTexture; squares: Float32Array }, shapes: readonly PrintShapeRec[], private readonly height: (x: number, y: number) => number, private readonly sun: () => THREE.Vector3, clouds = 0) {
    this.clouds = clouds > 0 ? new CloudMarks(clouds, this.t0, (x, z) => height(x, -z)) : null;
    const quads = (cap: number) => {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F);
      g.setAttribute('aC', new THREE.Float32BufferAttribute([-1, -1, 1, -1, -1, 1, 1, 1], 2));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      b.setUsage(THREE.DynamicDrawUsage);
      ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
      g.instanceCount = 0;
      return { g, b };
    };
    const { g, b } = quads(CAP);
    this.buf = b;
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uPics: { value: pics.tex }, uNow: { value: 0 }, uSunWay: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: /* glsl */ `
        precision highp float;
        uniform mat4 projectionMatrix, modelViewMatrix;
        uniform float uNow;
        in vec2 aC; in vec4 iA; in vec4 iB; in vec4 iC;      // place and way; half length, half width, picture, when; the ground's slope (x, z), how deep
        out vec2 vUv; flat out vec4 vK; flat out vec2 vWay;
        void main() {
          // (128: a tyre's, whose picture runs on along the track)
          float tyre = step(127.5, iB.z), pic = iB.z - 128.0 * tyre, mir = step(63.5, pic), s = sin(iA.w), c = cos(iA.w);
          // (it begins a hand back over the last stretch, prints.rs RUN_IN, which here would lie there twice)
          float al = tyre > 0.5 ? mix(min(0.1 / iB.x, 0.9) - 1.0, 1.0, 0.5 + 0.5 * aC.y) : aC.y;
          vec2 d = vec2(s, c) * (al * iB.x) + vec2(-c, s) * (aC.x * iB.y);
          vUv = vec2(0.5 - 0.5 * aC.x * (1.0 - 2.0 * mir), mix(0.5 + 0.5 * al, iC.w + iB.x * (al + 1.0) / 0.32, tyre));
          vec4 p = modelViewMatrix * vec4(iA.x + d.x, iA.y + dot(d, iC.xy) + 0.006, iA.z + d.y, 1.0);
          vK = vec4(pic - 64.0 * mir, iC.z * (iB.w < 0.0 ? 1.0 : exp(-2.5 * (uNow - iB.w) / ${PRINT_LIFE.toFixed(1)})) * (1.0 - smoothstep(12.0, 22.0, -p.z)), 1.0 - 2.0 * mir, 0.0);
          vWay = vec2(s, c);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; precision highp sampler2DArray;
        uniform sampler2DArray uPics; uniform vec3 uSunWay;
        in vec2 vUv; flat in vec4 vK; flat in vec2 vWay;
        out vec4 o;
        float h(vec2 p) { vec2 t = texture(uPics, vec3(p, vK.x)).rg; return t.g * 0.35 - t.r; }
        void main() {
          vec2 t = texture(uPics, vec3(vUv, vK.x)).rg;
          // (the light on its slopes, by the picture's own: along it and across it)
          vec2 g = vec2(-(h(vUv + vec2(0.03, 0.0)) - h(vUv - vec2(0.03, 0.0))) * vK.z, h(vUv + vec2(0.0, 0.02)) - h(vUv - vec2(0.0, 0.02)));
          vec2 across = vec2(-vWay.y, vWay.x);
          float s = -dot(uSunWay.xz, vWay * g.y + across * g.x) / max(uSunWay.y, 0.3);
          float k = vK.y * smoothstep(0.02, 0.2, t.r + t.g);
          o = vec4(vec3(clamp(1.0 - k * (0.2 * t.r - s * 0.45), 0.35, 1.25)), 1.0);
        }` });
    this.mesh = new THREE.Mesh(g, m);
    this.laid = new THREE.Mesh(quads(LAID).g, m);
    for (const q of [this.mesh, this.laid]) { q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = 3; q.visible = false; }
    this.mesh.name = 'shore-prints'; this.laid.name = 'shore-tracks';
    onSheets((s) => { this.take(s); sheetBack(s.data); });
    this.setShapes(8, pics.squares, shapes);
  }
  setShapes(_told: number, squares: Float32Array, shapes: readonly PrintShapeRec[]): void { printsKeep(CAP, PRINT_LIFE, squares, shapeTable(shapes)); }

  private take(s: PrintSheet): void {
    if (s.layer >= 0) {
      if (s.gen !== this.laidAt.gen) return;
      this.lay(s);
      if (this.anew) { this.anew = false; this.n = 0; this.put(s, s.still); }
      return;
    }
    this.put(s, 0);
  }
  /** the marks made in play of a sheet, from the `from`th on */
  private put(s: PrintSheet, from: number): void {
    const a = new Float32Array(s.data, 0, s.n * INST), b = this.buf.array as Float32Array;
    const now = shoreNow() - this.t0;
    for (let i = Math.max(from, s.n - CAP); i < s.n; i++) {
      const p = i * INST, code = Math.floor(a[p + 6]), left = Math.max(0.05, Math.min(1, (a[p + 6] - code) / 0.99));
      if (code >= 128) continue;      // (tyres have the game's own tracks: src/game/tyres.ts)
      const x = s.ox + a[p], z = s.oz + a[p + 1], h = this.height(x, -z), e = 0.4;
      if (this.mid.x !== this.mid.x || (x - this.mid.x) ** 2 + (z - this.mid.z) ** 2 > 4e6) { this.mid.set(x, 0, z); this.n = 0; this.mesh.matrix.setPosition(this.mid); this.mesh.matrixWorldNeedsUpdate = true; }
      b.set([x - this.mid.x, h, z - this.mid.z, a[p + 2], a[p + 4], a[p + 5], code, now + (Math.log(left) * PRINT_LIFE) / 2.5, (this.height(x + e, -z) - h) / e, (this.height(x, -(z + e)) - h) / e, Math.min(1.2, a[p + 3]), 0], (this.n++ % CAP) * F);
      this.drawn++;
    }
    this.buf.needsUpdate = true;
    this.mesh.geometry.instanceCount = Math.min(CAP, this.n);
    this.until = now + PRINT_LIFE * 1.2;
  }
  /** the tracks' marks near, as they came: `mid` their origin */
  private lay(s: PrintSheet): void {
    const a = new Float32Array(s.data, 0, s.still * INST), g = this.laid.geometry, b = (g.getAttribute('iA') as THREE.InterleavedBufferAttribute).data, d = b.array as Float32Array, e = 0.4;
    let n = 0;
    for (let i = 0; i < s.still && n < LAID; i++) {
      const p = i * INST, x = s.ox + a[p], z = s.oz + a[p + 1];
      if (a[p] ** 2 + a[p + 1] ** 2 > REACH * REACH) continue;
      const h = this.height(x, -z), code = Math.floor(a[p + 6]) - 256;
      d.set([a[p], h, a[p + 1], a[p + 2], a[p + 4], a[p + 5], code, -1, (this.height(x + e, -z) - h) / e, (this.height(x, -(z + e)) - h) / e, Math.min(1.2, a[p + 3]) * (a[p + 6] % 1), a[p + 8]], n++ * F);
    }
    b.needsUpdate = true;
    g.instanceCount = n;
    this.laid.matrix.setPosition(s.ox, 0, s.oz); this.laid.matrixWorldNeedsUpdate = true;
  }
  /** the tracks asked for again (one changed) */
  refresh(): void { this.laidAt.x = NaN; if (!this.many) this.laid.geometry.instanceCount = 0; }
  /** the sea has run over some: all of them asked for again as they are now, the ones made in play too */
  washed(): void { this.laidAt.x = NaN; this.anew = true; }
  private anew = false;
  stirred(a: Float32Array, ox: number, oz: number): void { this.clouds?.put(a, ox, oz); }
  update(camera: THREE.Vector3, _origin: THREE.Vector3, sand: boolean, _sea?: Float32Array | null): void {
    this.clouds?.update(shoreNow(), sand);
    const at = this.laidAt;
    if (sand && (this.many || this.anew) && !(Math.abs(camera.x - at.x) < 4 && Math.abs(camera.z - at.z) < 4)) { at.x = Math.round(camera.x); at.z = Math.round(camera.z); printsIn(0, ++at.gen, at.x, at.z, new Float32Array([-REACH, -REACH, REACH, REACH])); }
    this.laid.visible = sand && this.many > 0 && this.laid.geometry.instanceCount > 0;
    const now = shoreNow() - this.t0, u = this.mesh.material.uniforms;
    this.mesh.visible = sand && this.n > 0 && now < this.until;
    if (!this.mesh.visible && !this.laid.visible) return;
    u.uNow.value = now;
    (u.uSunWay.value as THREE.Vector3).copy(this.sun()).normalize();
  }
  wipe(): void { this.clouds?.wipe(); this.n = 0; this.mesh.geometry.instanceCount = 0; }
}
