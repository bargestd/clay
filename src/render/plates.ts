// Live screens: a list of plates and letters made in Rust (wasm/accra-plates), drawn in one go into one picture a few times a second. The train's desk (src/rail/pesaDesk.ts) and the jet's flight deck
// (src/airport/flightDeck.ts) both show theirs with it.
// Cost: one instanced draw into the picture when it has changed, nothing else.
import * as THREE from 'three';
import { memory } from '../stream/memory';

/** the letters a screen writes with, from `top` down in a canvas 2048 wide: a square of 64 each, the pen 8 in, 48 to an em; gives how far each moves the pen */
export function letters(g: CanvasRenderingContext2D, top: number): Float32Array {
  const wide = new Float32Array(96); g.font = '500 48px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  for (let k = 0; k < 95; k++) { const t = String.fromCharCode(32 + k); wide[k] = g.measureText(t).width / 48; g.fillText(t, (k % 32) * 64 + 8, top + (k >> 5) * 64 + 34); }
  return wide;
}
/** a picture of letters alone, for a screen with no other use for one (`Pen::new(wide, 0, 24, ..)`) */
export function letterSheet(aniso: number, tag: string): { map: THREE.Texture; wide: Float32Array } {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const g = c.getContext('2d', { alpha: false })!; g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 192); const wide = letters(g, 0), map = new THREE.CanvasTexture(c);
  map.format = THREE.RedFormat; map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = aniso; map.unpackAlignment = 1; memory.add(tag, 2048 * 192 * 1.34); return { map, wide };
}
export class Plates {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly buf: THREE.InstancedInterleavedBuffer; private readonly geo = new THREE.InstancedBufferGeometry();
  drawn = 0;
  /** `wide`, `tall`: the picture the list is written for; `most` plates; `scale` points of it each */
  constructor(private readonly renderer: THREE.WebGLRenderer, ink: THREE.Texture, wide: number, tall: number, private readonly most: number, scale: number, aniso: number, tag: string) {
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(16 * most), 16);
    this.target = new THREE.WebGLRenderTarget(Math.round(wide * scale), Math.round(tall * scale), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, anisotropy: aniso });
    memory.add(tag, wide * tall * scale * scale * 5.34);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    ['iBox', 'iTurn', 'iCell', 'iInk'].forEach((n, k) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uInk: { value: ink } },
      vertexShader: /* glsl */`precision highp float; in vec3 position; in vec4 iBox, iTurn, iCell, iInk; out vec2 vP; out vec2 vC; flat out vec4 vInk; flat out vec4 vBox;
        void main() { vec2 e = iCell.z > 0.0 ? vec2(0.0) : vec2(1.5); vec2 p = position.xy * (iBox.zw + e); vP = p; vC = mix(iCell.xy, iCell.zw, position.xy + 0.5); vInk = iInk; vBox = vec4(iBox.zw * 0.5, iTurn.z, iCell.z);
          vec2 q = iBox.xy + vec2(p.x * iTurn.x - p.y * iTurn.y, p.x * iTurn.y + p.y * iTurn.x); gl_Position = vec4(q.x / ${wide.toFixed(1)} * 2.0 - 1.0, q.y / ${tall.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`precision highp float; uniform sampler2D uInk; in vec2 vP; in vec2 vC; flat in vec4 vInk; flat in vec4 vBox; out vec4 o;
        void main() { float a; if (vBox.w > 0.0) a = texture(uInk, vC).r; else { vec2 q = abs(vP) - vBox.xy + vBox.z; a = clamp(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vBox.z) / max(fwidth(vP.x), fwidth(vP.y)), 0.0, 1.0); } o = vec4(vInk.rgb, vInk.a * a); }` });
    const q = new THREE.Mesh(this.geo, m); this.scene.add(q); this.scene.matrixWorldAutoUpdate = false;
  }
  draw(list: Float32Array, n: number): void {
    n = Math.min(n, this.most); (this.buf.array as Float32Array).set(list.subarray(0, n * 16)); this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 16); this.buf.needsUpdate = true; this.geo.instanceCount = n;
    const r = this.renderer, was = r.getRenderTarget(), clear = r.autoClear, info = r.info.autoReset, shadow = r.shadowMap.autoUpdate;
    r.autoClear = false; r.info.autoReset = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.target); r.render(this.scene, this.cam); r.setRenderTarget(was); r.autoClear = clear; r.info.autoReset = info; r.shadowMap.autoUpdate = shadow; this.drawn++;
  }
}

