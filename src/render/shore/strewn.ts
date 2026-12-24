// The rubbish along the wrack lines (src/shore/lines.ts; Quality.shoreLitter): water sachets, wrappers, bottles, caps, foam,
// film, cans, husks and sticks lying in the weed, half in the sand, near the camera. Where each lies is worked out in Rust in the
// shore's worker (wasm/accra-shore lines.rs `Wrack`), the same every time, asked again when the camera has gone a fifth of the
// reach; each sits in a soft dark patch of its own, for want of a shadow. The shapes and pictures are the city's own rubbish's (tools/shore/wrackbake.py, public/textures/refuse_*.webp).
//
// Cost (perf-gate): nothing until there is a wrack line with rubbish; then a frame two comparisons, and one instanced draw for
// each of the thirteen shapes that is near (24 to 172 triangles each) and one for their dark patches, Quality.shoreLitter times five pieces at most. No
// shadow casters. A move asks the worker once and the ground's heights in one call.
// (TypeScript: the files, the draws, and one copy of what Rust chose into the buffers the GPU reads.)
import * as THREE from 'three';
import { strewnNear, wracksSet } from '../../shore/client';
import { WRACK_PIECES, strewnSet, wrackRuns, type WrackRec } from '../../shore/lines';
import { memory } from '../../stream/memory';
import { loadImages } from '../ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from '../materials';

const PIECE = 6, KINDS = 16, INST = 8, SHADE = 11, PER_M = 5;
function litterMaterial(shared: SharedUniforms, map: THREE.Texture, normalMap: THREE.Texture, reach: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uReach: { value: reach } }, streetLightUniforms(shared));
    const place = `
        float lC = cos(iA.w), lS = sin(iA.w);
        vec3 lAt = (modelMatrix * vec4(iA.xyz, 1.0)).xyz;
        float lK = iB.x * (1.0 - smoothstep(0.78, 1.0, distance(cameraPosition, lAt) / uReach));`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aA; attribute vec4 aCol;
        attribute vec4 iA; attribute vec4 iB;      // place, way; size, how far down in the sand (m), the ground's slope (x, z)
        uniform float uReach;
        varying vec3 vTint; varying vec4 vLook; varying vec3 vPW;`)
      .replace('#include <beginnormal_vertex>', `${place}
        vec3 objectNormal = vec3(lC * normal.x + lS * normal.z, normal.y, -lS * normal.x + lC * normal.z);
        objectNormal = normalize(objectNormal + vec3(-iB.z, 0.0, -iB.w) * objectNormal.y);`)
      .replace('#include <begin_vertex>', `
        vec3 lP = vec3(lC * position.x + lS * position.z, position.y, -lS * position.x + lC * position.z) * lK;
        vec3 transformed = iA.xyz + lP + vec3(0.0, dot(lP.xz, iB.zw) - iB.y * lK, 0.0);
        vTint = pow(aCol.rgb, vec3(2.2)); vLook = vec4(aA.z / 255.0, aA.w / 255.0, lP.y - iB.y * lK, fract(dot(iA.xz, vec2(7.31, 3.17))));
        vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        varying vec3 vTint; varying vec4 vLook; varying vec3 vPW;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= vTint;
        // (a bottle's clear plastic, the glossiest there is here: the sand through its middle, its own pale colour at its sides)
        float lG = smoothstep(0.47, 0.5, vLook.y);
        if (lG > 0.0) { float lF = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.3, 0.25, 0.18), diffuseColor.rgb, 0.35 + 0.65 * smoothstep(0.1, 0.75, lF)), lG); }
        // (sand blown over it and stuck to it, thickest where it lies on the beach)
        float lD = clamp((1.0 - smoothstep(0.0, 0.022, vLook.z)) * 0.55 + 0.1 + 0.25 * vLook.w * vLook.w, 0.0, 0.9) * (1.0 - 0.5 * lG);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.235, 0.155), lD * smoothstep(0.25, 0.7, vLook.x + 0.2));
        diffuseColor.rgb *= mix(0.2, 1.0, smoothstep(0.0, 0.85, vLook.x));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.34, vLook.y * (1.0 - lD)) + 0.15 * (1.0 - vLook.x);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= smoothstep(0.1, 0.7, vLook.x); reflectedLight.indirectSpecular *= smoothstep(0.05, 0.8, vLook.x);`);
    wetPatch(sh, shared);
  };
  m.customProgramCacheKey = () => 'wrack-litter';
  return m;
}

/** the dark under each piece, drawn away from the sun by its height */
const SHADE_VS = /* glsl */ `
  attribute vec2 aC; attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;      // place, way; half its length and width, its height, how dark; the slope
  uniform vec3 uSun; uniform float uReach;
  varying vec3 vC;
  void main() {
    float c = cos(iA.w), s = sin(iA.w);
    vec2 h = (iB.xy + 0.02) * 1.3 * aC, p = vec2(c * h.x + s * h.y, -s * h.x + c * h.y) - uSun.xz / max(uSun.y, 0.35) * iB.z * (0.35 + 0.35 * aC.y * aC.y);
    vec3 at = (modelMatrix * vec4(iA.x + p.x, iA.y + dot(p, iC.xy) + 0.006, iA.z + p.y, 1.0)).xyz;
    vC = vec3(aC, iB.w * (1.0 - smoothstep(0.6, 0.95, distance(cameraPosition, at) / uReach)));
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const SHADE_FS = /* glsl */ `
  varying vec3 vC;
  void main() { float a = (1.0 - smoothstep(0.3, 1.0, length(vC.xy))) * vC.z; if (a < 0.004) discard; gl_FragColor = vec4(0.05, 0.04, 0.03, a); }`;

export class Strewn {
  private pieces: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; buf: THREE.InstancedInterleavedBuffer; top: number; hx: number; hz: number }[] | null = null;
  private shade: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; buf: THREE.InstancedInterleavedBuffer } | null = null;
  private loading: Promise<void> | null = null;
  private has = false;
  private readonly at = { x: NaN, z: NaN, busy: false, due: false };
  private version = 0;
  drawn = 0;

  /** `reach` Quality.shoreLitter; `heights` the drawn ground's at x, y pairs (read before the next call) */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly reach: number, private readonly heights: (xy: Float64Array) => ArrayLike<number>, private readonly sun: () => THREE.Vector3) {}

  /** the wrack lines now */
  set(list: readonly WrackRec[]): void {
    const l = wrackRuns(list).filter((r) => r.of.litter > 0), had = this.has;
    this.has = l.length > 0;
    if (!this.has && !had) return;
    wracksSet(strewnSet(l));
    this.version++;
    this.at.due = true;
    if (this.has) this.loading ??= this.load().catch((e: unknown) => console.error('the wrack lines\' rubbish', e));
    else this.show(null, 0, 0);
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}textures/`;
    const [buf, tex] = await Promise.all([fetch(`${base}wrack.bin`).then((r) => { if (!r.ok) throw new Error(`wrack.bin: ${r.status}`); return r.arrayBuffer(); }), loadImages(this.renderer, [`${base}refuse_albedo.webp`, `${base}refuse_normal.webp`])]);
    const [map, normal] = tex.textures;
    normal.colorSpace = THREE.NoColorSpace; normal.needsUpdate = true;
    memory.add('shore', tex.gpuBytes);
    const mat = litterMaterial(this.shared, map, normal, this.reach), dv = new DataView(buf), n = Math.min(dv.getUint32(4, true), WRACK_PIECES.length), cap = Math.ceil(this.reach * PER_M * 0.5);
    let o = 8 + dv.getUint32(4, true) * 8, bytes = 0;
    const pieces = Array.from({ length: n }, (_, k) => {
      const nv = dv.getUint32(8 + k * 8, true), ni = dv.getUint32(12 + k * 8, true), g = new THREE.InstancedBufferGeometry();
      const f = new THREE.InterleavedBuffer(new Float32Array(buf, o, nv * 10), 10), b = new THREE.InterleavedBuffer(new Uint8Array(buf, o, nv * 40), 40);
      o += nv * 40;
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(f, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 6));
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(b, 4, 32, false)); g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(b, 4, 36, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
      o += ni * 2; o += (4 - (o % 4)) % 4;
      const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * INST), INST);
      ib.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
      g.instanceCount = 0;
      let top = 0, hx = 0, hz = 0;
      for (let i = 0; i < nv; i++) { top = Math.max(top, f.array[i * 10 + 1]); hx = Math.max(hx, Math.abs(f.array[i * 10])); hz = Math.max(hz, Math.abs(f.array[i * 10 + 2])); }
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false; mesh.name = `wrack-litter-${k}`;
      bytes += nv * 80 + ni * 2 + cap * INST * 4;
      return { mesh, buf: ib, top, hx, hz };
    });
    const all = Math.ceil(this.reach * PER_M), sg = new THREE.InstancedBufferGeometry(), sb = new THREE.InstancedInterleavedBuffer(new Float32Array(all * SHADE), SHADE);
    sb.setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('aC', new THREE.Float32BufferAttribute([-1, -1, 1, -1, -1, 1, 1, 1], 2)); sg.setIndex([0, 2, 1, 1, 2, 3]);
    sg.setAttribute('iA', new THREE.InterleavedBufferAttribute(sb, 4, 0)); sg.setAttribute('iB', new THREE.InterleavedBufferAttribute(sb, 4, 4)); sg.setAttribute('iC', new THREE.InterleavedBufferAttribute(sb, 3, 8));
    const shade = new THREE.Mesh(sg, new THREE.ShaderMaterial({ vertexShader: SHADE_VS, fragmentShader: SHADE_FS, transparent: true, depthWrite: false, uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uReach: { value: this.reach } } }));
    shade.frustumCulled = false; shade.matrixAutoUpdate = false; shade.name = 'wrack-litter-shade'; shade.renderOrder = 3;
    bytes += all * SHADE * 4;
    // (their programs made before the first is seen)
    for (const m of [pieces[0].mesh, shade]) { m.visible = true; await this.renderer.compileAsync(m, new THREE.PerspectiveCamera(), this.scene); m.visible = false; }
    for (const p of pieces) this.scene.add(p.mesh);
    this.scene.add(shade);
    this.shade = { mesh: shade, buf: sb };
    this.pieces = pieces;
    memory.add('shore', bytes);
    this.at.due = true;
  }

  /** a frame: asked again where the camera has moved on, `sand` whether any is near */
  update(camera: THREE.Vector3, sand: boolean): void {
    if (!this.has || !this.pieces) return;
    const a = this.at, far = this.reach * 0.2;
    if (!sand) { if (a.x === a.x) this.show(null, 0, 0); return; }
    (this.shade!.mesh.material.uniforms.uSun.value as THREE.Vector3).copy(this.sun()).normalize();
    if (a.busy || (!a.due && Math.abs(camera.x - a.x) < far && Math.abs(camera.z - a.z) < far)) return;
    a.busy = true; a.due = false;
    const x = camera.x, z = camera.z, v = this.version;
    // (as far as the reach and the walk to the next asking)
    void strewnNear(x, z, this.reach * 1.2, this.reach * PER_M).then((d) => { a.busy = false; if (v !== this.version) { a.due = true; return; } a.x = x; a.z = z; this.show(d, x, z); });
  }
  get settled(): boolean { return !this.has || (!!this.pieces && !this.at.busy && !this.at.due); }

  private show(d: Float32Array | null, cx: number, cz: number): void {
    this.drawn = 0;
    if (!d) { this.at.x = NaN; for (const p of this.pieces ?? []) p.mesh.visible = false; if (this.shade) this.shade.mesh.visible = false; return; }
    const n = (d.length - KINDS) / PIECE, e = 0.15, xy = new Float64Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = d[KINDS + i * PIECE], y = -d[KINDS + i * PIECE + 1];
      xy[i * 6] = x; xy[i * 6 + 1] = y; xy[i * 6 + 2] = x + e; xy[i * 6 + 3] = y; xy[i * 6 + 4] = x; xy[i * 6 + 5] = y - e;
    }
    const h = this.heights(xy), sh = this.shade!, s = sh.buf.array as Float32Array;
    let i = 0;
    this.pieces!.forEach((p, k) => {
      const all = d[k], m = Math.min(all, p.buf.count), a = p.buf.array as Float32Array;
      for (let j = 0; j < m; j++) {
        const o = KINDS + (i + j) * PIECE, q = j * INST, y = h[(i + j) * 3];
        a[q] = d[o] - cx; a[q + 1] = y; a[q + 2] = d[o + 1] - cz; a[q + 3] = d[o + 2];
        a[q + 4] = d[o + 3]; a[q + 5] = d[o + 5] * 0.55 * p.top; a[q + 6] = (h[(i + j) * 3 + 1] - y) / e; a[q + 7] = (h[(i + j) * 3 + 2] - y) / e;
        // (a flat wrapper's is faint, a bottle's plain)
        const w = this.drawn + j, up = Math.max(0, p.top - a[q + 5]) * a[q + 4];
        if (w < sh.buf.count) s.set([a[q], y, a[q + 2], a[q + 3], p.hx * a[q + 4], p.hz * a[q + 4], up, 0.22 + 0.4 * Math.min(1, up / 0.05), a[q + 6], a[q + 7]], w * SHADE);
      }
      i += all;
      p.mesh.visible = m > 0;
      if (!m) return;
      p.mesh.geometry.instanceCount = m;
      p.mesh.matrix.setPosition(cx, 0, cz); p.mesh.matrixWorldNeedsUpdate = true;
      p.buf.clearUpdateRanges(); p.buf.addUpdateRange(0, m * INST); p.buf.needsUpdate = true;
      this.drawn += m;
    });
    const m = Math.min(this.drawn, sh.buf.count);
    sh.mesh.visible = m > 0; sh.mesh.geometry.instanceCount = m;
    sh.mesh.matrix.setPosition(cx, 0, cz); sh.mesh.matrixWorldNeedsUpdate = true;
    sh.buf.clearUpdateRanges(); sh.buf.addUpdateRange(0, m * SHADE); sh.buf.needsUpdate = true;
  }
}
