// Effects placed in the editor (Clay's Effects, which flight-sim left a stub, made the game's): smoke over a fish
// smoker or a cooking fire, the thick black smoke of burning rubbish, fire, laterite dust, a fountain's spray, steam.
// Each emitter is so many particles (Quality.fx at strength 1), every one an instance of one quad: the place worker
// (src/gen/place/fx.ts) gives each its emitter, kind, numbers and phase, and the vertex shader does the rest from the
// clock: where it is in its life, how high it has risen, how far it has spread and the wind carried it, how big and
// how faint it is. Nothing is done on the CPU a frame but two uniforms. The puff is a small texture of four soft
// puffs with their lighting from the sky (one fetch a pixel), made in the worker once.
//
// What it costs: per 500 m block with emitters, one blended draw and, with fire, one additive draw, dropped beyond
// Quality.fxRange and culled by the frustum; vertices: four a particle; pixels: the puffs' area on screen (they fade
// out within 4 m of the camera, so none fills it). Saved in world.json `fx`; with none, nothing is made or drawn.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { place } from './placeWorker';
import type { FxBlock, FxPart } from '../gen/place/fx';
import type { FxPlace } from '../data/worldEdits';
import type { SharedUniforms } from './materials';

const BLOCK = 500;

const VERT = /* glsl */ `
  attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
  uniform float uTime; uniform vec2 uWind; uniform float uRange;
  varying vec2 vUv; varying vec4 vCol; varying vec2 vTile; varying float vFire; varying float vGlow; varying float vSpray;
  #include <fog_pars_vertex>
  vec4 h4(float n) { return fract(sin(vec4(n, n + 17.13, n + 41.71, n + 73.37)) * vec4(43758.5453, 22578.1459, 19642.349, 31415.9265)); }
  void main() {
    float kind = floor(aA.w + 0.01), glow = fract(aA.w + 0.01) * 2.0, life = aB.y, rise = aB.z, size = aB.w;
    // (each emitter its own clock: two smokers side by side do not puff together)
    float eh = fract(sin(dot(aA.xz, vec2(12.9898, 78.233))) * 43758.5453);
    float tt = uTime / life + aB.x + eh, cyc = floor(tt), t = tt - cyc, age = t * life;
    vec4 r = h4(aB.x * 91.7 + cyc * 7.31 + eh * 13.1);
    vec2 dir = normalize(r.xy - 0.5 + 1e-4) * sqrt(r.z);
    vec3 p = aA.xyz;
    float s, a, gust = 0.75 + 0.5 * r.w;
    vFire = 0.0; vGlow = 0.0; vSpray = 0.0;
    vec3 col = aC.yzw;
    if (kind < 1.5) {
      // smoke: it rises fast off the fire and slows as it cools, spreads, grows, and the wind leans it over the higher
      // it goes; thick smoke rises higher and lasts longer
      float h = rise * life * (1.0 - exp(-2.4 * t)) / 2.4 * 1.5;
      p += vec3(dir.x, 0.0, dir.y) * size * (0.2 + 1.3 * t);
      p.y += h;
      p.xz += uWind * age * gust * (0.25 + 0.75 * t);
      s = size * (0.5 + 1.8 * t);
      a = smoothstep(0.0, 0.06, t) * pow(1.0 - t, 1.3) * (kind < 0.5 ? 0.7 : 0.85);
      col *= 0.9 + 0.2 * r.w;
      // (a fire under it lights the smoke from below: the young puffs, low down)
      vGlow = glow * (1.0 - smoothstep(0.0, 0.35, t));
    } else if (kind < 2.5) {
      // fire: tongues that rise quickly and shrink, white-yellow at the base to orange to a dull red at the tip
      p += vec3(dir.x, 0.0, dir.y) * size * 0.35 * (1.0 - t);
      p.y += rise * age * (1.0 + 1.2 * t) + size * 0.3;
      p.xz += uWind * age * 0.25;
      s = size * (1.0 - 0.65 * t) * (0.8 + 0.4 * r.w);
      a = smoothstep(0.0, 0.12, t) * (1.0 - t);
      col = mix(vec3(1.0, 0.85, 0.55), col, smoothstep(0.0, 0.45, t));
      col = mix(col, vec3(0.45, 0.06, 0.02), smoothstep(0.55, 1.0, t));
      vFire = 1.0;
    } else if (kind < 3.5) {
      // dust: kicked up low and wide, carried off on the wind
      p += vec3(dir.x, 0.0, dir.y) * size * (0.6 + 2.6 * t);
      p.y += rise * age + size * 0.35;
      p.xz += uWind * age * gust;
      s = size * (0.6 + 1.3 * t);
      a = sin(3.14159 * t) * 0.38;
    } else if (kind < 4.5) {
      // spray: thrown up and falling back, spreading as it falls; the drops drift on the wind
      // (a jet up the middle, the drops thrown out round it falling in a ring)
      float v0 = rise * (0.75 + 0.4 * r.w), thrown = 0.25 + 1.6 * r.z;
      p += vec3(dir.x, 0.0, dir.y) * (0.1 + thrown * age);
      p.y += max(-0.1, v0 * age - 4.9 * age * age);
      p.xz += uWind * age * 0.3;
      s = size * (0.5 + 1.2 * t);
      a = 0.38 * (1.0 - t * t);
      // (drops, not a cloud: from further off they thin to a glitter, as spray does)
      a *= mix(1.0, 0.4, smoothstep(25.0, 140.0, distance(p, cameraPosition)));
      vSpray = 1.0;
    } else {
      // steam: a soft rise that thins out fast
      p += vec3(dir.x, 0.0, dir.y) * size * (0.1 + 0.8 * t);
      p.y += rise * age;
      p.xz += uWind * age * 0.6;
      s = size * (0.4 + 1.6 * t);
      a = smoothstep(0.0, 0.1, t) * (1.0 - t) * (1.0 - t) * 0.42;
    }
    // faced to the camera, turned as it rises
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float ang = r.w * 6.2832 + t * (r.x - 0.5) * 2.0, ca = cos(ang), sa = sin(ang);
    mv.xy += mat2(ca, sa, -sa, ca) * position.xy * s;
    // near the camera (none fills the screen) and at the end of the range they fade out
    float d = -mv.z, far = length(p - cameraPosition);
    a *= aC.x * smoothstep(1.5, 4.0, d) * (1.0 - smoothstep(uRange * 0.8, uRange, far));
    if (a < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec4(0.0); return; }
    vCol = vec4(col, min(1.0, a));
    vUv = position.xy;
    vTile = vec2(step(0.5, fract(r.z * 7.0)), step(0.5, fract(r.w * 5.0))) * 0.5;
    vec4 mvPosition = mv;
    gl_Position = projectionMatrix * mv;
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uPuff; uniform float uNight; uniform vec3 uSun;
  varying vec2 vUv; varying vec4 vCol; varying vec2 vTile; varying float vFire; varying float vGlow; varying float vSpray;
  #include <fog_pars_fragment>
  void main() {
    vec2 q = vTile + (vUv * 0.5 + 0.5) * 0.5;
    vec2 pf = texture2D(uPuff, q).rg;
    // (spray: the puff's thick core only, a drop's tight edge)
    pf.r = mix(pf.r, pf.r * pf.r * 1.6, vSpray);
    float a = pf.r * vCol.a;
    if (a < 0.004) discard;
    #ifdef FX_ADD
      // (fire: light, not lit; the core whiter)
      vec3 c = mix(vCol.rgb, vec3(1.0, 0.95, 0.8), pf.r * pf.r * 0.5) * a * 1.6;
      gl_FragColor = vec4(c, 1.0);
    #else
      // lit by the sky: lighter on the top of a puff, darker beneath, and dim at night
      vec3 c = vCol.rgb * uSun * mix(0.55, 1.15, pf.g);
      // lit from below by the fire under it: the undersides, warm, the more the darker the night
      c += vec3(1.0, 0.42, 0.12) * vGlow * (1.0 - pf.g * 0.6) * (0.08 + 0.9 * uNight);
      gl_FragColor = vec4(c, a);
      #include <fog_fragment>
    #endif
  }`;

interface Batch { objects: THREE.Mesh[]; x: number; z: number }

export class Fx {
  readonly group = new THREE.Group();
  private readonly quad: THREE.BufferAttribute;
  private readonly index: THREE.BufferAttribute;
  private readonly u = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(1.4, -1.4) }, uRange: { value: 1000 }, uNight: { value: 0 },
    uSun: { value: new THREE.Color(1, 1, 1) }, uPuff: { value: null as THREE.Texture | null },
  };
  private blend: THREE.ShaderMaterial | null = null;
  private add: THREE.ShaderMaterial | null = null;
  private batches: Batch[] = [];
  private bytes = 0;
  private last: FxPlace[] = [];

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.Camera,
    private readonly shared: SharedUniforms, private readonly per: number, public range: number) {
    this.group.name = 'fx';
    this.group.matrixAutoUpdate = false;
    this.quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
    this.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    this.u.uRange.value = range;
  }

  /** the materials and the puff texture, the first time there is something to draw */
  private async materials(): Promise<void> {
    if (this.blend) return;
    const data = await place<Uint8Array>({ type: 'fxtex' });
    const tex = new THREE.DataTexture(data, 128, 128, THREE.RGFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this.u.uPuff.value = tex;
    memory.add('fx', 128 * 128 * 2 * 1.34);
    const make = (add: boolean) => new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u }, vertexShader: VERT, fragmentShader: FRAG, fog: !add,
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, defines: add ? { FX_ADD: '' } : {},
    });
    this.blend = make(false);
    this.add = make(true);
  }

  /** the effects to draw: made in the place worker, wrapped here; a newer list replaces one on its way */
  private asked = 0;
  set(list: readonly FxPlace[]): void {
    this.last = [...list];
    const mine = ++this.asked;
    void (async () => {
      const blocks = this.last.length && this.per > 0 ? await place<FxBlock[]>({ type: 'fx', list: this.last, per: this.per }) : [];
      if (blocks.length) await this.materials();
      if (mine === this.asked) await this.show(blocks);
    })().catch((e: unknown) => console.error('effects', e));
  }

  /** the same effects again (the ground under them changed) */
  rebuild(): void { if (this.last.length) this.set(this.last); }

  private mesh(p: FxPart, add: boolean, sphere: number[]): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', this.quad);
    g.setIndex(this.index);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(p.a, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(p.b, 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(p.c, 4));
    g.instanceCount = p.n;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(sphere[0], sphere[1], sphere[2]), sphere[3]);
    const m = new THREE.Mesh(g, add ? this.add! : this.blend!);
    m.name = add ? 'fx_fire' : 'fx_smoke';
    m.matrixAutoUpdate = false;
    // (after the city's other blended things: smoke over a canopy, not under it)
    m.renderOrder = add ? 46 : 45;
    m.raycast = () => {};
    return m;
  }

  private async show(blocks: FxBlock[]): Promise<void> {
    const next: Batch[] = [];
    let bytes = 0;
    const fresh = new THREE.Group();
    for (const b of blocks) {
      const objects: THREE.Mesh[] = [];
      if (b.blend) objects.push(this.mesh(b.blend, false, b.sphere));
      if (b.add) objects.push(this.mesh(b.add, true, b.sphere));
      for (const o of objects) { fresh.add(o); bytes += (o.geometry as THREE.InstancedBufferGeometry).instanceCount * 48; }
      next.push({ objects, x: (b.bx + 0.5) * BLOCK, z: -(b.by + 0.5) * BLOCK });
    }
    // (their programs made before they are first drawn: none compiled in flight)
    if (fresh.children.length) await this.renderer.compileAsync(fresh, this.camera, this.scene).catch(() => {});
    for (const b of this.batches) for (const o of b.objects) { this.group.remove(o); o.geometry.dispose(); }
    for (const b of next) for (const o of b.objects) this.group.add(o);
    this.batches = next;
    if (this.group.children.length) { if (!this.group.parent) this.scene.add(this.group); } else this.group.removeFromParent();
    memory.remove('fx', this.bytes);
    memory.add('fx', (this.bytes = bytes));
    this.lastX = NaN;
  }

  private lastX = NaN;
  private lastZ = NaN;
  /** a frame: the clock and the wind (two uniforms); the blocks in range a few times a second, after 25 m of travel */
  update(cam: THREE.Vector3, now: number, wind: number, windFrom: number, frameNo: number): void {
    if (!this.batches.length) return;
    this.u.uTime.value = (now / 1000) % 3600;
    if ((frameNo & 7) !== 2) return;
    const rad = ((windFrom + 180) * Math.PI) / 180;
    this.u.uWind.value.set(Math.sin(rad) * wind, -Math.cos(rad) * wind);
    // (lit as the city is: the shared night amount dims the smoke, the sky's tint is left to the fog)
    const n = this.shared.uNight.value as number;
    this.u.uSun.value.setScalar(0.05 + 0.95 * (1 - n) * (1 - n));
    this.u.uNight.value = n;
    if (Math.abs(cam.x - this.lastX) < 25 && Math.abs(cam.z - this.lastZ) < 25) return;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    for (const b of this.batches) {
      const on = Math.hypot(b.x - cam.x, b.z - cam.z) - BLOCK * 0.71 < this.range;
      for (const o of b.objects) o.visible = on;
    }
  }

  /** how many particles it draws now (the blocks in range) */
  get particles(): number {
    let n = 0;
    for (const b of this.batches) for (const o of b.objects) if (o.visible) n += (o.geometry as THREE.InstancedBufferGeometry).instanceCount;
    return n;
  }
}
