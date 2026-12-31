// Runs in the mall's page (tools/mall/racks.mjs): the goods of each rack's design drawn from its nine ways, without what they stand in (that is always drawn as
// it is made): their colour with how much of a pixel is goods, their depth with the way they face and how rough they are, metal or not. A pixel's colour is the mean of nine, its depth, facing and roughness the
// middle one of them, never a mean of two things; what is empty takes what is nearest it in its own picture. Gives each design's two pictures, in base 64.
import * as THREE from 'three';
import { CELL, VIEWS, reach, tiltOf, viewAxes } from '../../src/mall/racks';

type Kernel = { rack_design(k: number): number; rack_designs(): Float32Array; rack_goods(i: number, k: number): Float32Array; rack_goods_looks(i: number, k: number): Uint8Array };
const PASS = { value: 1 }, SS = 3;
function capture(mat: THREE.Material): THREE.Material {
  const m = mat.clone(), prev = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  m.defines = { ...(mat as THREE.MeshStandardMaterial).defines };
  m.onBeforeCompile = (s, r) => {
    prev(s, r); s.uniforms.uTake = PASS;
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform int uTake;\nvoid main() {').replace(/}\s*$/, `
      gl_FragColor = uTake == 1 ? vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), 1.0) : vec4(${r.capabilities.reversedDepthBuffer ? '1.0 - ' : ''}gl_FragCoord.z, inverseTransformDirection(normal, viewMatrix).xy * 0.5 + 0.5, 0.2 + 0.4 * clamp(roughnessFactor, 0.0, 0.99) + (metalnessFactor > 0.25 ? 0.4 : 0.0));\n}`);
  };
  m.customProgramCacheKey = () => `${key()}-rack-take`;
  return m;
}
/** the bytes as they are (a canvas would lose a colour whose alpha is nothing): width, height, four a pixel */
const png = (d: Uint8ClampedArray, w: number, h: number): string => { const b = new Uint8Array(8 + d.length); new DataView(b.buffer).setUint32(0, w, true); new DataView(b.buffer).setUint32(4, h, true); b.set(d, 8); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

export async function take(renderer: THREE.WebGLRenderer, core: Kernel, rows: THREE.Material, near: THREE.BufferGeometry[], first: number, keys: number[], /** another thing than a rack: its own views and picture's size, how far down they look, and what else stands in it */ own?: { views: number[]; cell: [number, number]; tilt: number; more: THREE.Mesh[]; /** its depth as fine as its colour */ fine?: boolean }): Promise<{ colour: string; inside: string }[]> {
  const VIEW = own?.views ?? VIEWS, [cw, ch] = own?.cell ?? CELL, W = cw * VIEW.length, H = ch, t = new THREE.WebGLRenderTarget(W * SS, H * SS, { type: THREE.UnsignedByteType, depthBuffer: true }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), row = capture(rows), out: { colour: string; inside: string }[] = [];
  scene.matrixAutoUpdate = false;
  const was = { t: renderer.getRenderTarget(), auto: renderer.autoClear, col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha() }; renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
  for (const k of keys) {
    const i = core.rack_design(k), d = core.rack_designs(), size: [number, number, number] = [d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]]; scene.clear();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, at: Float32Array, c: Uint8Array): void => { const q = new THREE.InstancedMesh(g, m, 0); q.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); q.instanceColor = new THREE.InstancedBufferAttribute(c, 4, true); q.count = at.length / 16; q.frustumCulled = false; scene.add(q); };
    near.forEach((g, n) => { const at = core.rack_goods(i, first + n); if (at.length) add(g, row, at, core.rack_goods_looks(i, first + n)); });
    for (const m of own?.more ?? []) { const q = new THREE.Mesh(m.geometry, capture(m.material as THREE.Material)); q.frustumCulled = false; scene.add(q); }
    const raw = [1, 2].map(() => new Uint8Array(W * SS * H * SS * 4));
    for (const pass of [1, 2]) {
      PASS.value = pass; t.scissorTest = false; t.viewport.set(0, 0, W * SS, H * SS); renderer.setRenderTarget(t); renderer.clear();
      VIEW.forEach((a, v) => {
        const { r, u, e } = viewAxes(a, own ? own.tilt : tiltOf(k)), hw = reach(r, size), hh = reach(u, size), hd = reach(e, size), mid = new THREE.Vector3(0, size[2] / 2, -size[1] / 2);
        cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.near = 1; cam.far = 1 + 2 * hd; cam.up.copy(u); cam.position.copy(mid).addScaledVector(e, hd + 1); cam.lookAt(mid); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        t.viewport.set(v * cw * SS, 0, cw * SS, ch * SS); t.scissor.copy(t.viewport); t.scissorTest = true; renderer.setRenderTarget(t); renderer.render(scene, cam);
      });
      renderer.readRenderTargetPixels(t, 0, 0, W * SS, H * SS, raw[pass - 1]);
    }
    // eight numbers a pixel: colour (in linear light), the mean of what was hit; depth, facing and roughness, of the hit whose depth is the middle one; how much was hit
    const K = 8, lin = new Float32Array(W * H * K), hits: number[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * K; hits.length = 0;
      for (let j = 0; j < SS; j++) for (let q = 0; q < SS; q++) { const s = ((y * SS + j) * W * SS + x * SS + q) * 4; if (raw[0][s + 3] < 128) continue; hits.push(s); for (let c = 0; c < 3; c++) lin[o + c] += (raw[0][s + c] / 255) ** 2; }
      const n = hits.length; if (!n) continue;
      for (let c = 0; c < 3; c++) lin[o + c] /= n; hits.sort((a, b) => raw[1][a] - raw[1][b]); const m = hits[n >> 1]; for (let c = 0; c < 4; c++) lin[o + 3 + c] = raw[1][m + c] / 255; lin[o + 7] = n / (SS * SS);
    }
    // (empty ones filled from their neighbours in the same picture, sixteen steps out)
    const full = Uint8Array.from({ length: W * H }, (_, p) => (lin[p * K + 7] > 0 ? 1 : 0)), s = new Float32Array(K);
    let edge: number[] = []; const round = (p: number, f: (o: number) => void): void => { const x = p % W, y = (p - x) / W; if (x % cw) f(p - 1); if (x % cw < cw - 1) f(p + 1); if (y) f(p - W); if (y < H - 1) f(p + W); };
    for (let p = 0; p < W * H; p++) if (full[p]) round(p, (o) => { if (!full[o]) edge.push(o); });
    for (let step = 0; step < 16 && edge.length; step++) { const done = [...new Set(edge)].filter((p) => !full[p]); for (const p of done) { let n = 0; s.fill(0); round(p, (o) => { if (full[o] === 1) { n++; for (let c = 0; c < 7; c++) s[c] += lin[o * K + c]; } }); for (let c = 0; c < 7; c++) lin[p * K + c] = s[c] / Math.max(1, n); } for (const p of done) full[p] = 1; edge = []; for (const p of done) round(p, (o) => { if (!full[o]) edge.push(o); }); }
    // (rows from the bottom, as the GPU will hold them: basisu is told not to turn them)
    const enc = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), col = new Uint8ClampedArray(W * H * 4), by = own?.fine ? 1 : 2, W2 = W / by, H2 = H / by, ins = new Uint8ClampedArray(W2 * H2 * 4);
    for (let p = 0; p < W * H; p++) { for (let c = 0; c < 3; c++) col[p * 4 + c] = enc(lin[p * K + c]); col[p * 4 + 3] = 255 * lin[p * K + 7]; }
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const four = (by > 1 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]).map(([dx, dy]) => ((y * by + dy) * W + x * by + dx) * K), on = four.filter((o) => lin[o + 7] > 0), any = on.length > 0; if (!any) on.push(...four); on.sort((p, q) => lin[p + 3] - lin[q + 3]); const m = on[on.length >> 1], o = (y * W2 + x) * 4; for (let c = 0; c < 3; c++) ins[o + c] = 255 * lin[m + 3 + c]; ins[o + 3] = any ? 255 * lin[m + 6] : 0; }
    out.push({ colour: png(col, W, H), inside: png(ins, W2, H2) });
  }
  renderer.setRenderTarget(was.t); renderer.autoClear = was.auto; renderer.setClearColor(was.col, was.a); t.dispose();
  return out;
}
