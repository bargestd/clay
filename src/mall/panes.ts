// The shops seen from afar: each open front is one quad with pictures of the shop behind it from three sides and how deep each thing in them stands, taken once from the shop at its fullest
// (tools/mall/fronts.mjs). The eye's ray is followed into the depths until it meets something, so the room stands behind its window and shifts as one walks by; whatever the
// shop holds, it is two triangles and one draw for all of them together. Where each lies on the sheet, the quads and which are shown: Rust (accra-mall panes.rs).
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { Panes as PanesClass, type Panes as Core } from '../wasm/mall/accra_mall.js';

/** a front: whose, its ends as seen from outside (left to right), its floor and its opening's head (m, the mall's axes) */
export interface Front { shop: number; a: [number, number]; b: [number, number]; z: number; head: number; /** how deep the shop is behind it */ deep: number }
/** the deepest that is told (m), and where a front's picture is taken from: this far before it, more before a wide one */
const DEEP = 24, OFF = 14, OFF_K = 1.1;

const VERT = /* glsl */ `
attribute vec2 place; attribute vec4 picture, size; attribute float deep; varying float vDeep, vLean; varying vec2 vAt; varying vec3 vRay; varying vec4 vCell; varying vec2 vHalf;
void paneAt() {
  vAt = place; vCell = picture; vHalf = size.zw; vDeep = deep;
  vec3 mid = position - vec3(size.x, 0.0, -size.y) * place.x - vec3(0.0, place.y, 0.0), e = cameraPosition - (modelMatrix * vec4(mid, 1.0)).xyz;
  vLean = dot(e, vec3(size.x, 0.0, -size.y)) / max(0.5, -dot(e, vec3(size.y, 0.0, size.x)));
  vRay = vec3(place - vec2(dot(e, vec3(size.x, 0.0, -size.y)), e.y), dot(e, vec3(size.y, 0.0, size.x)));
}`;
const FRAG = /* glsl */ `
uniform float uGlow; uniform sampler2D uFronts, uDeep; varying vec2 vAt; varying vec3 vRay; varying vec4 vCell; varying vec2 vHalf; varying float vDeep, vLean;
// (from: which of its three pictures, and how far to the side that was taken)
vec2 from;
vec2 paneUv(vec2 q, float t, float off) { q.x = mix(q.x, from.y, t / (off + t)); q.y *= off / (off + t); return vCell.xy + vec2(from.x * 2.0 * (vCell.z + PANE_EDGE), 0.0) + vCell.zw * clamp(q / vHalf, -1.0, 1.0); }
float paneDeep(vec2 uv) { float d = textureLod(uDeep, uv, 0.0).r; return d * d * ${DEEP.toFixed(1)}; }
vec3 pane() {
  float off = max(${OFF.toFixed(1)}, vHalf.x * ${(2 * OFF_K).toFixed(2)}); vec2 d = vRay.xy / max(0.05, vRay.z), gx = dFdx(vAt) / vHalf * vCell.zw, gy = dFdy(vAt) / vHalf * vCell.zw; float was = 0.0, t = 0.0, room = vDeep + 0.4; bool met = false;
  // (the one taken nearest to where the eye stands; one gives way to the next pixel by pixel)
  float lean = vLean + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.12; from = lean < -0.5 ? vec2(-1.0, -off) : lean > 0.5 ? vec2(1.0, off) : vec2(0.0);
  // (steps that lengthen as they go in; where the ray goes behind a thing it has met it if it is no further behind than a thing is thick, else it has passed behind it and goes on:
  // the picture tells the front of things alone. Then the place between the last two where the ray and the depths cross)
  for (int i = 1; i <= PANE_STEPS; i++) {
    float k = float(i) / float(PANE_STEPS); t = room * k * sqrt(k); float over = t - paneDeep(paneUv(vAt + d * t, t, off));
    if (over >= 0.0 && over < (t - was) * 1.1 + 0.2) { float lo = was, hi = t; for (int j = 0; j < 4; j++) { float m = mix(lo, hi, 0.5); if (m >= paneDeep(paneUv(vAt + d * m, m, off))) hi = m; else lo = m; } t = hi; met = true; break; }
    was = t;
  }
  // (nothing met: out through a further window of it, or behind something: what lies that way at the back)
  if (!met) for (int i = 0; i < 2; i++) t = max(room, paneDeep(paneUv(vAt + d * t, t, off)));
  float s = off / (off + t); vec3 c = textureGrad(uFronts, paneUv(vAt + d * t, t, off), gx * s, gy * s).rgb;
  #ifdef PANE_ROOT
    c *= c; c = 8.0 * c / max(vec3(0.004), 1.0 - c);
  #endif
  return c;
}`;

export class ShopPanes {
  readonly mesh: THREE.Mesh;
  private readonly core: Core;
  private readonly on: Uint8Array;
  private readonly index: THREE.BufferAttribute;
  private readonly mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly u = { uGlow: { value: 1 } as { value: number }, uFronts: { value: null as THREE.Texture | null }, uDeep: { value: null as THREE.Texture | null } };
  /** the painted pictures and their depths (the playground's, and what tools/mall/fronts.mjs keeps) */
  sheet: THREE.WebGLRenderTarget | null = null; depths: THREE.WebGLRenderTarget | null = null;
  ready = false;
  /** `steps`: how finely the ray is followed (Quality.mallPanes) */
  constructor(readonly fronts: readonly Front[], private readonly steps: number) {
    const c = this.core = new PanesClass(Float32Array.from(fronts.flatMap((f) => [...f.a, ...f.b, f.z, f.head, f.deep]))), g = new THREE.BufferGeometry();
    this.on = new Uint8Array(fronts.length); this.index = new THREE.BufferAttribute(new Uint16Array(fronts.length * 6), 1); this.index.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(c.positions(), 3)); g.setAttribute('place', new THREE.BufferAttribute(c.places(), 2)); g.setAttribute('picture', new THREE.BufferAttribute(c.pictures(), 4)); g.setAttribute('deep', new THREE.BufferAttribute(c.depths(), 1)); g.setAttribute('size', new THREE.BufferAttribute(c.sizes(), 4));
    g.setIndex(this.index); g.setDrawRange(0, 0);
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\npaneAt();');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`).replace('#include <map_fragment>', 'diffuseColor.rgb = uGlow * pane();');
    };
    this.mat.customProgramCacheKey = () => `mall-panes-${this.steps}`;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'mall pictures'; this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** their picture and its depths. `root`: kept as the reflections are, the root of c / (c + 8); `glow`: how bright they are shown */
  set(picture: THREE.Texture, deep: THREE.Texture, root: boolean, glow: { value: number }): void {
    this.u.uFronts.value = picture; this.u.uDeep.value = deep; this.u.uGlow = glow; this.mat.defines = { PANE_STEPS: this.steps, PANE_EDGE: (1.5 / this.core.across()).toFixed(8), ...(root ? { PANE_ROOT: 1 } : {}) }; this.mat.needsUpdate = true; this.ready = true;
  }
  /** a front's picture shown or not; `flush` after the last */
  show(i: number, on: boolean): void { this.on[i] = on ? 1 : 0; }
  flush(): void { const n = this.ready ? this.core.shown(this.on, this.index.array as Uint16Array) : 0; this.index.needsUpdate = true; this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0; }

  /** all of them painted: `draw` draws front i's shop alone for the camera into what is bound */
  paint(renderer: THREE.WebGLRenderer, draw: (i: number, cam: THREE.PerspectiveCamera) => void): void {
    const across = this.core.across(), down = this.core.down(), cells = this.core.cells(), cam = new THREE.PerspectiveCamera(), was = renderer.getRenderTarget(), auto = renderer.autoClear, back = renderer.capabilities.reversedDepthBuffer;
    const t = this.sheet = new THREE.WebGLRenderTarget(across, down, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4, depthBuffer: true });
    const deep = this.depths = new THREE.WebGLRenderTarget(across / 2, down / 2, { type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const one = new THREE.WebGLRenderTarget(1024, 256, { depthTexture: new THREE.DepthTexture(1024, 256, THREE.FloatType) });
    t.texture.anisotropy = 4; memory.add('mall pictures', (across * down * 4 * 4) / 3 + (across * down) / 4);
    const tell = new THREE.ShaderMaterial({ depthTest: false, uniforms: { d: { value: one.depthTexture }, k: { value: new THREE.Vector4() }, o: { value: new THREE.Vector2() } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform highp sampler2D d; uniform vec4 k; uniform vec2 o; void main() { float z = texelFetch(d, ivec2(gl_FragCoord.xy - o) * 2, 0).r; ${back ? 'z = 1.0 - z;' : ''} float m = k.x * k.y / (k.y - z * (k.y - k.x)) - k.z; gl_FragColor = vec4(sqrt(clamp(m / ${DEEP.toFixed(1)}, 0.0, 1.0))); }` });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tell), stage = new THREE.Scene(), flat = new THREE.Camera(); quad.frustumCulled = false; stage.add(quad);
    renderer.autoClear = false;
    this.fronts.forEach((f, i) => {
      const [cx, cy, cw, ch] = cells.subarray(i * 4, i * 4 + 4), w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), d = [(f.b[0] - f.a[0]) / w, (f.b[1] - f.a[1]) / w], mid = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], tall = f.head - f.z, y = f.z + tall / 2, off = Math.max(OFF, w * OFF_K);
      for (const side of [-1, 0, 1]) {
        // (square to the front whichever side it is taken from, the front filling the picture: a window cut out of a wider one)
        const x = cx + (side + 1) * cw, out = side * off, half = Math.abs(out) + w / 2;
        cam.fov = (2 * Math.atan(tall / 2 / off) * 180) / Math.PI; cam.aspect = (2 * half) / tall; cam.near = off + 0.2; cam.far = off + 60; cam.setViewOffset(2 * half, tall, half - w / 2 - out, 0, w, tall);
        cam.position.set(mid[0] + d[1] * off + d[0] * out, y, -(mid[1] - d[0] * off + d[1] * out)); cam.lookAt(mid[0] + d[0] * out, y, -(mid[1] + d[1] * out)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        for (const [to, u, v] of [[t, x, cy], [one, 0, 0]] as const) { to.viewport.set(u, v, cw, ch); to.scissor.set(u, v, cw, ch); to.scissorTest = true; renderer.setRenderTarget(to); renderer.clear(); draw(i, cam); }
        deep.viewport.set(x / 2, cy / 2, cw / 2, ch / 2); deep.scissor.set(x / 2, cy / 2, cw / 2, ch / 2); deep.scissorTest = true; (tell.uniforms.k.value as THREE.Vector4).set(cam.near, cam.far, off, 0); (tell.uniforms.o.value as THREE.Vector2).set(x / 2, cy / 2);
        renderer.setRenderTarget(deep); renderer.render(stage, flat);
      }
    });
    t.scissorTest = deep.scissorTest = false; one.depthTexture!.dispose(); one.dispose(); tell.dispose(); quad.geometry.dispose(); renderer.setRenderTarget(was); renderer.autoClear = auto;
    this.set(t.texture, deep.texture, false, { value: 1 });
  }
}

/** how deep what the pictures show stands (tools/mall/fronts.mjs): pixels across and down, then a byte each */
export async function loadDeep(): Promise<THREE.DataTexture> {
  const b = await fetch(`${import.meta.env.BASE_URL}data/v1/mall/fronts.bin`).then((r) => r.arrayBuffer()), [w, h] = new Uint32Array(b, 0, 2);
  const t = new THREE.DataTexture(new Uint8Array(b, 8), w, h, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; memory.add('mall pictures', w * h); return t;
}
