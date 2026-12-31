// The lamps drawn (src/render/lights/fixtures.ts names them): every shape is made once in Rust (wasm/accra-lights fittings.rs), two levels, and
// instanced; which are drawn, at which level, and how brightly each one's glass is lit are worked out there in one call a frame. This
// file only hands the arrays to the card: a row a part (its place, turn, size and colour) in a small texture sent when the camera has gone
// four metres or a lamp changed, the lit glass's light in another, and each shape's list of rows when it changes.
//
// Quality.lampReach: how many metres off a metre of lamp is still drawn (0: none, and nothing of this is made); Quality.lampsDrawn: parts at most.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { loadKtx2 } from '../ktx2';
import { warmPrograms } from '../warm';

type Wasm = typeof import('../../wasm/lights/accra_lights.js');
type Core = InstanceType<Wasm['Lights']>;
const TORCHES = [21, 22];
/** how many shapes there are (fittings.rs SHAPES) */
const SHAPES = 34;
const VERT_PARS = /* glsl */ `
attribute vec4 aE;
#ifdef LAMP_TORCH
varying vec2 vLampUv;
#else
attribute vec4 aC;
#endif
attribute float aI;
uniform sampler2D lampRows;
uniform sampler2D lampGlow;
varying vec4 vLampC;
varying vec4 vLampG;
vec3 lampTurn(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
`;
const VERT_NORMAL = /* glsl */ `
int lampI = int(aI + 0.5);
vec4 lampO = texelFetch(lampRows, ivec2(lampI, 0), 0), lampQ = texelFetch(lampRows, ivec2(lampI, 1), 0), lampX = texelFetch(lampRows, ivec2(lampI, 2), 0), lampT = texelFetch(lampRows, ivec2(lampI, 3), 0);
vec3 objectNormal = lampTurn(lampQ, normal);
#ifdef LAMP_TORCH
vLampC = vec4(1.0, 1.0, 1.0, aE.x);
vLampUv = uv;
vLampG = vec4(0.0, 0.0, 0.0, aE.y);
#else
float lampM = step(0.5, aC.a);
vLampC = vec4(aE.w < 0.0 && lampT.w > 0.5 ? lampT.rgb : aC.rgb * aC.rgb, clamp((aC.a - 0.5 * lampM) / 0.49, 0.05, 1.0));
vLampG = vec4(texelFetch(lampGlow, ivec2(lampI, 0), 0).rgb * max(aE.w, 0.0), lampM);
#endif
`;
const VERT_PLACE = /* glsl */ `
#ifdef LAMP_TORCH
vec3 transformed = lampO.xyz + lampTurn(lampQ, position);
#else
vec3 transformed = lampO.xyz + lampTurn(lampQ, position + aE.xyz * lampX.xyz);
#endif
`;

export class Fittings {
  readonly group = new THREE.Group();
  /** draws and parts now, for the pages' figures */
  get drawn(): { draws: number; parts: number; triangles: number } {
    const on = [...this.meshes.values()].filter((m) => m.visible);
    return { draws: on.length, parts: on.reduce((n, m) => n + m.count, 0), triangles: on.reduce((n, m) => n + (m.count * m.geometry.index!.count) / 3, 0) };
  }
  private readonly rows: THREE.DataTexture;
  private readonly glow: THREE.DataTexture;
  private readonly rowsV: Float32Array;
  private readonly glowV: Float32Array;
  private readonly meshes = new Map<number, THREE.Mesh & { count: number }>();
  private readonly material: THREE.MeshStandardMaterial;
  private torchMaterial: THREE.MeshStandardMaterial | null = null;
  private torches: THREE.BufferGeometry[] | null = null;
  private asked = false;
  /** what it holds on the card, given back when it is let go */
  private bytes = 0;
  /** the programs' first use, as soon as there is a lamp anywhere and not when one is first near (../warm.ts) */
  private warm: (() => boolean) | null = null;
  private warmed = 0;
  /** the torches' files came: a page that draws only when asked draws again */
  onCame: (() => void) | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly wasm: Wasm, private readonly core: Core, private readonly mem: WebAssembly.Memory, readonly cap: number, readonly reach: number) {
    const tex = (h: number): THREE.DataTexture => { const t = new THREE.DataTexture(new Float32Array(cap * h * 4), cap, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    this.rows = tex(4); this.glow = tex(1);
    this.rowsV = this.rows.image.data as unknown as Float32Array; this.glowV = this.glow.image.data as unknown as Float32Array;
    this.hold(cap * 5 * 16);
    this.material = this.make(false);
    this.group.name = 'lamps';
    this.group.matrixAutoUpdate = false;
  }

  private hold(n: number): void { this.bytes += n; memory.add('lamps', n); }
  /** a triangle of no size with the lamps' own vertices, drawn while the city loads (bit 1: the lamps' program, 2: the torches') */
  private speck(torch: boolean): THREE.Mesh {
    const g = new THREE.InstancedBufferGeometry(), four = () => new THREE.BufferAttribute(new Uint8Array(12), 4, true);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(12), 4, true));
    g.setAttribute('aE', four());
    if (torch) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(6), 2, true)); else g.setAttribute('aC', four());
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(3), 1));
    g.instanceCount = 1;
    return this.dress(new THREE.Mesh(g, torch ? this.torchMaterial! : this.material));
  }
  /** as the group is: what the lighting made of it (its layer, that it is shaded by the sun's shadows) */
  private dress<T extends THREE.Mesh>(m: T): T { m.layers.mask = this.group.layers.mask; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; return m; }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.meshes.clear();
    this.rows.dispose(); this.glow.dispose(); this.material.dispose();
    (this.torchMaterial?.userData.look as THREE.Texture | undefined)?.dispose();
    this.torchMaterial?.dispose();
    memory.remove('lamps', this.bytes);
    this.bytes = 0;
  }

  private make(torch: boolean): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, name: torch ? 'torches' : 'lamps', side: torch ? THREE.DoubleSide : THREE.FrontSide });
    if (torch) m.defines = { ...m.defines, LAMP_TORCH: 1 };
    m.onBeforeCompile = (s) => {
      s.uniforms.lampRows = { value: this.rows };
      s.uniforms.lampGlow = { value: this.glow };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}`).replace('#include <beginnormal_vertex>', VERT_NORMAL).replace('#include <begin_vertex>', VERT_PLACE);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLampC;\nvarying vec4 vLampG;${torch ? '\nvarying vec2 vLampUv;\nuniform sampler2D lampLook;' : ''}`)
        .replace('#include <color_fragment>', torch ? 'vec4 lampS = texture2D(lampLook, vLampUv);\ndiffuseColor.rgb = lampS.rgb;' : 'diffuseColor.rgb = vLampC.rgb;')
        .replace('#include <roughnessmap_fragment>', torch ? 'float roughnessFactor = max(lampS.a, 0.08);' : 'float roughnessFactor = vLampC.a;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLampG.a;')
        .replace('#include <emissivemap_fragment>', torch ? '' : '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLampG.rgb * (0.6 + 0.4 * abs(dot(normalize(vNormal), normalize(vViewPosition))));');
      // (a lamp is centimetres from its own light, which its real case and glass would mostly keep off it: a soft top on what light it takes)
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse /= 1.0 + max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b) * 2.0;\nreflectedLight.directSpecular /= 1.0 + max(max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g), reflectedLight.directSpecular.b);');
      if (torch) s.uniforms.lampLook = { value: m.userData.look as THREE.Texture };
    };
    m.customProgramCacheKey = () => (torch ? 'lamps-torch' : 'lamps');
    return m;
  }

  private shape(k: number, level: number): THREE.BufferGeometry {
    const s = new this.wasm.LampShape(k, level), g = new THREE.InstancedBufferGeometry(), pos = s.pos();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(s.nrm(), 4, true));
    g.setAttribute('aE', new THREE.BufferAttribute(s.ext(), 4, true));
    g.setAttribute('aC', new THREE.BufferAttribute(s.col(), 4, true));
    const idx = s.idx();
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    s.free();
    this.hold((pos.length / 3) * 28 + idx.byteLength + this.cap * 4);
    return g;
  }
  /** both torches' meshes and picture (tools/lights/torchpack.mjs), asked for when the first is placed */
  private async bring(): Promise<void> {
    this.asked = true;
    try {
      const base = `${import.meta.env.BASE_URL}textures/`;
      const [bin, look] = await Promise.all([fetch(`${base}torches.bin`).then((r) => { if (!r.ok) throw new Error(`torches.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(this.renderer, [`${base}torches.ktx2`], { color: [true] })]);
      const v = new DataView(bin), runs = v.getUint32(4, true), nv = v.getUint32(8, true);
      if (v.getUint32(0, true) !== 0x31524f54) throw new Error('torches.bin is not one');
      let at = 16 + runs * 8;
      const pos = new THREE.BufferAttribute(new Float32Array(bin, at, nv * 3), 3); at += nv * 12;
      const nrm = new THREE.BufferAttribute(new Int8Array(bin, at, nv * 4), 4, true); at += nv * 4;
      const uv = new THREE.BufferAttribute(new Uint16Array(bin, at, nv * 2), 2, true); at += nv * 4;
      const e = new THREE.BufferAttribute(new Uint8Array(bin, at, nv * 4), 4, true); at += nv * 4;
      this.torches = Array.from({ length: runs }, (_, i) => {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', pos); g.setAttribute('normal', nrm); g.setAttribute('uv', uv); g.setAttribute('aE', e);
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, at + v.getUint32(16 + i * 8, true) * 2, v.getUint32(20 + i * 8, true)), 1));
        return g;
      });
      this.hold(bin.byteLength + look.gpuBytes);
      this.torchMaterial = this.make(true);
      this.torchMaterial.userData.look = look.textures[0];
      this.fresh = true;
      this.onCame?.();
    } catch (err) { console.error('the torches did not come', err); }
  }
  private fresh = true;
  private readonly runs = new Uint32Array(SHAPES * 4);

  private mesh(k: number, level: number): (THREE.Mesh & { count: number }) | null {
    const key = k * 2 + level, had = this.meshes.get(key), torch = TORCHES.indexOf(k);
    if (had) return had;
    if (torch >= 0 && !this.torches) { if (!this.asked) void this.bring(); return null; }
    const g = (torch >= 0 ? this.torches![torch * 2 + level] : this.shape(k, level)) as THREE.InstancedBufferGeometry;
    const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aI', a);
    const m = Object.assign(new THREE.Mesh(g, torch >= 0 ? this.torchMaterial! : this.material), { count: 0 });
    m.name = `lamp ${k}/${level}`;
    this.group.add(this.dress(m));
    this.meshes.set(key, m);
    return m;
  }

  /** once a frame, after the lights' own call (the camera and the clock are set) */
  frame(on: boolean): void {
    const { core, mem, group } = this;
    group.visible = on;
    if (!on || (!core.lamps_known() && !this.meshes.size)) return;
    if (!this.asked && core.lamps_torch()) void this.bring();
    if (this.warm) { if (this.warm()) this.warm = null; } else {
      const due = (this.warmed & 1 ? 0 : 1) | (this.torchMaterial && !(this.warmed & 2) ? 2 : 0);
      if (due) { this.warmed |= due; this.warm = warmPrograms(group, [...(due & 1 ? [this.speck(false)] : []), ...(due & 2 ? [this.speck(true)] : [])]); }
    }
    let did = core.lamps(this.cap, this.reach);
    if (this.fresh) { this.fresh = false; did |= 2; }
    if (!did) return;
    const n = core.lamp_count(), buf = mem.buffer;
    if (did & 1) {
      this.rowsV.set(new Float32Array(buf, core.lamp_rows(), this.cap * 16));
      this.rows.needsUpdate = true;
      const o = new Float32Array(buf, core.lamp_origin(), 3);
      group.matrix.makeTranslation(o[0], o[1], o[2]);
      group.matrixWorldNeedsUpdate = true;
    }
    if (did & 4) { this.glowV.set(new Float32Array(buf, core.lamp_glow(), n * 4)); this.glow.needsUpdate = true; }
    if (did & 2) {
      // (a shape made on the way may grow the module's memory: the lists are looked up again after it)
      const runs = this.runs, list = core.lamp_list();
      runs.set(new Uint32Array(buf, core.lamp_runs(), SHAPES * 4));
      for (let key = 0; key < SHAPES * 2; key++) {
        const at = runs[key * 2], k = runs[key * 2 + 1], m = k ? this.mesh(key >> 1, key & 1) : this.meshes.get(key);
        if (!m) continue;
        m.count = k; m.visible = k > 0;
        if (!k) continue;
        const a = m.geometry.getAttribute('aI') as THREE.InstancedBufferAttribute;
        (a.array as Float32Array).set(new Float32Array(mem.buffer, list + at * 4, k));
        a.needsUpdate = true;
        (m.geometry as THREE.InstancedBufferGeometry).instanceCount = k;
      }
    }
  }
}
