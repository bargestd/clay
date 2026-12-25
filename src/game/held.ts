// What the player holds as the page has it: a phone, a length of wood, a baton, a handgun or a rifle (Tab, Shift+Tab, I: src/game/input.ts), its flash,
// the streak and the mark of a shot, and the few things the screen says about it (what it is, how many rounds, where a shot goes, how hurt the player is).
// What is done with it and where it is are the physics' (wasm/accra-phys hands.rs), one record a snapshot (shared.ts HELD_OFF) and its events ('held').
//
// The four weapons are one file of 75 kB and one picture (tools/models/heldpack.mjs; "Weapons Pack Lowpoly Pro" by 00amza, CC BY 4.0); the phone is made
// here, its glass a small canvas drawn again when it is pressed, and once a second in a call.
//
// Cost: nothing in the hands, one compare a frame and no memory. Out: a gun 2 draws (1,177 triangles the handgun with its magazine, 992 the rifle), a club
// 1, the phone 2; a shot 1 draw of a few quads for half a second; the marks on walls 1 draw, Quality.heldMarks quads at most. Fetched and compiled the
// first time something is taken out. (TypeScript: glue between three.js, the DOM and the worker; a shot writes twelve numbers.)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadKtx2 } from '../render/ktx2';
import type { SharedUniforms } from '../render/materials';
import { memory } from '../stream/memory';
import { H, HANDS_EV, HELD, HELD_OFF, S, type GameResponse } from './shared';

export interface HeldOptions {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; shared: SharedUniforms;
  /** marks of shots kept on walls and ground, at most (Quality.heldMarks) */
  marks: number;
}
type Said = Extract<GameResponse, { type: 'held' }>;

/** the meshes of held.bin (tools/models/heldpack.mjs) */
const PART = { pistol: 0, rifle: 1, mag: 2, bat: 3, baton: 4 } as const;
const NAMES = ['', 'Phone', 'Wood', 'Baton', 'Handgun', 'Rifle'];
/** what to press, said when it is first taken out */
const HOW = ['', 'Left mouse presses it, right mouse to the ear and back, O changes hands, I puts it away', 'Left mouse swings, right mouse guards (Space with it dodges), R kicks',
  'Left mouse swings, right mouse guards (Space with it dodges), R kicks', 'Hold the right mouse button to aim, left mouse shoots, R loads', 'Hold the right mouse button to aim, left mouse shoots, R loads'];
/** the magazine's own place in the rifle's frame that lies in the hand which takes it out (hands.rs `well`) */
const WELL = new THREE.Vector3(-0.167, 0.08, 0);
/** while loading, the magazine is in the gun up to the first and from the last of these (hands.rs `mag`) */
const OUT_AT = 0.2, IN_AT = 0.74;
/** the phone: half its width and height, its thickness (m) */
const PHONE = { w: 0.0365, h: 0.0765, d: 0.0082 };
const SPARKS = 24;
const KIND = { flash: 0, streak: 1, puff: 2, spark: 3 } as const;

function rounded(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false); s.lineTo(w, h - r); s.absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w + r, h); s.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** the phone's glass: what it shows, drawn on a canvas */
class Glass {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private page = 0;
  private said = '';
  private readonly W = 216;
  private readonly H = 456;
  constructor() {
    const c = document.createElement('canvas');
    c.width = this.W; c.height = this.H;
    this.g = c.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }
  /** a press goes to the next thing */
  next(): void { this.page = (this.page + 1) % 4; }
  /** what is on it now; drawn again only when that changes */
  show(call: number): void {
    const t = new Date(), clock = `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`, s = Math.floor(call), say = call >= 0 ? `call ${s}` : `${this.page} ${clock}`;
    if (say === this.said) return;
    this.said = say;
    const { g, W, H: h } = this, round = (x: number, y: number, w: number, k: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, k, r); g.fill(); };
    const text = (v: string, x: number, y: number, size: number, c: string, align: CanvasTextAlign = 'left', weight = 500) => { g.fillStyle = c; g.font = `${weight} ${size}px system-ui, sans-serif`; g.textAlign = align; g.fillText(v, x, y); };
    const sky = g.createLinearGradient(0, 0, 0, h);
    const [a, b] = call >= 0 ? ['#1d3b34', '#0c1715'] : this.page === 0 ? ['#e08a3c', '#3a2550'] : this.page === 1 ? ['#f3f1ec', '#f3f1ec'] : this.page === 2 ? ['#dfe6d8', '#dfe6d8'] : ['#101114', '#101114'];
    sky.addColorStop(0, a); sky.addColorStop(1, b);
    g.fillStyle = sky; g.fillRect(0, 0, W, h);
    const pale = call >= 0 || this.page === 0 || this.page === 3, ink = pale ? '#ffffff' : '#22252a';
    text(clock, 16, 24, 14, ink, 'left', 600);
    round(W - 34, 13, 20, 10, 3, ink);
    if (call >= 0) {
      round(W / 2 - 42, 92, 84, 84, 42, '#c98a4b');
      text('A', W / 2, 149, 42, '#fff', 'center', 600);
      text('Ama', W / 2, 212, 26, '#fff', 'center', 600);
      text(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, W / 2, 238, 16, '#b8cfc8', 'center');
      round(W / 2 - 29, 358, 58, 58, 29, '#d8412f'); round(W / 2 - 14, 382, 28, 10, 5, '#fff');
    } else if (this.page === 0) {
      text(clock, W / 2, 104, 50, '#fff', 'center', 300);
      const c = ['#2f8f5b', '#e3b23c', '#c4413a', '#3b6fb6', '#f0efe9', '#7a4fa3', '#1f2a33', '#e0763a', '#4aa3a0', '#d45c86', '#6b7f3a', '#b9b3a6'];
      c.forEach((v, i) => round(20 + (i % 4) * 47, 178 + Math.floor(i / 4) * 56, 36, 36, 10, v));
      round(12, 384, W - 24, 58, 18, 'rgba(255,255,255,.22)');
      ['#2f8f5b', '#3b6fb6', '#f0efe9', '#e0763a'].forEach((v, i) => round(24 + i * 45, 395, 36, 36, 10, v));
    } else if (this.page === 1) {
      text('Ama', W / 2, 54, 16, ink, 'center', 600);
      const said: [string, boolean][] = [['Charley, where you dey?', false], ['On my way', true], ['Traffic for Circle paa', true], ['Ok, buy kelewele come', false], ['Sure', true]];
      let y = 76;
      for (const [v, mine] of said) { g.font = '500 13px system-ui, sans-serif'; const w = g.measureText(v).width + 22; round(mine ? W - 12 - w : 12, y, w, 32, 14, mine ? '#2f8f5b' : '#dcd8ce'); text(v, mine ? W - 12 - w + 11 : 23, y + 21, 13, mine ? '#fff' : ink); y += 42; }
      round(12, h - 50, W - 24, 34, 17, '#e4e0d6');
    } else if (this.page === 2) {
      g.strokeStyle = '#fff'; g.lineCap = 'round';
      for (const [x0, y0, x1, y1, w] of [[-10, 130, 230, 90, 16], [60, 30, 96, 460, 13], [150, 30, 176, 460, 9], [-10, 260, 230, 300, 11], [-10, 370, 230, 350, 8]]) { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.strokeStyle = '#3b6fb6'; g.lineWidth = 7; g.beginPath(); g.moveTo(90, 400); g.lineTo(80, 274); g.lineTo(166, 288); g.lineTo(156, 104); g.stroke();
      round(147, 92, 18, 18, 9, '#d8412f'); round(81, 391, 18, 18, 9, '#3b6fb6');
      round(12, 40, W - 24, 32, 16, '#fff'); text('Osu, Oxford Street', 26, 61, 13, '#22252a');
    } else {
      const far = g.createLinearGradient(0, 60, 0, 350);
      far.addColorStop(0, '#8fbfe0'); far.addColorStop(0.55, '#d9dfd6'); far.addColorStop(0.56, '#4b7f94'); far.addColorStop(0.75, '#c9b58d'); far.addColorStop(1, '#b89c6c');
      g.fillStyle = far; g.fillRect(0, 50, W, 310);
      round(W / 2 - 25, 380, 50, 50, 25, '#fff'); round(W / 2 - 21, 384, 42, 42, 21, '#101114'); round(W / 2 - 18, 387, 36, 36, 18, '#fff');
    }
    this.texture.needsUpdate = true;
  }
  dispose(): void { this.texture.dispose(); }
}

const FOG = { vert: '#include <common>\n#include <fog_pars_vertex>\n#include <logdepthbuf_pars_vertex>', frag: '#include <common>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>' };
const quad = (g: THREE.InstancedBufferGeometry): void => {
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
};

/** a flash, a streak, a puff, sparks: a quad an instance, all from the clock (light added and smoke laid over in one draw: colours come multiplied) */
function sparkMaterial(shared: SharedUniforms, u: { uT: { value: number }; uPx: { value: number } }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u, uNight: shared.uNight }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aC;
      attribute vec2 aCorner;
      uniform float uT, uPx;
      varying vec3 vP;
      varying vec4 vK;
      ${FOG.vert}
      void main() {
        float t = (uT - aC.x) / aC.y;
        vec3 eye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz, p = aA.xyz;
        float far = distance(eye, p);
        if (aA.w > 0.5 && aA.w < 1.5) {
          // (the streak: thin as a thread, never under a pixel; the bright part runs along it)
          vec3 at = p + aB.xyz * (aCorner.x * 0.5 + 0.5), side = cross(aB.xyz, eye - at);
          float wide = max(0.006, 0.8 * uPx * distance(eye, at));
          p = at + (dot(side, side) > 1e-12 ? normalize(side) : vec3(0.0, 1.0, 0.0)) * wide * aCorner.y;
        } else {
          vec3 f = normalize(eye - p), r = normalize(cross(vec3(0.0, 1.0, 0.0), f) + vec3(1e-5, 0.0, 0.0)), up = cross(f, r);
          float puff = step(1.5, aA.w) * step(aA.w, 2.5), big = aB.w * (puff > 0.5 ? 0.3 + 0.7 * sqrt(max(t, 0.0)) : 1.0), a = aC.z * 6.283, c = cos(a), s = sin(a);
          p += aB.xyz * (1.0 - exp(-3.0 * max(t, 0.0))) + (r * (aCorner.x * c - aCorner.y * s) + up * (aCorner.x * s + aCorner.y * c)) * big + f * min(0.05, far * 0.1);
        }
        vP = vec3(aCorner, t); vK = vec4(aA.w, aC.z, aC.w, 0.0);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vP;
      varying vec4 vK;
      ${FOG.frag}
      void main() {
        #include <logdepthbuf_fragment>
        float t = vP.z, r = length(vP.xy), k = floor(vK.x + 0.5), day = 1.0 - 0.93 * uNight;
        vec3 c = vec3(0.0);
        float a = 0.0;
        if (k < 0.5) {
          float w = atan(vP.y, vP.x), ray = 0.55 + 0.45 * sin(w * 5.0 + vK.y * 40.0) * sin(w * 3.0 + vK.y * 17.0), core = exp(-r * r * 14.0), b = core + ray * exp(-r * 4.2) * smoothstep(1.0, 0.55, r);
          c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.9, 0.66), clamp(core * 1.6, 0.0, 1.0)) * b * 3.2 * (1.0 - t);
        } else if (k < 1.5) {
          float s = vP.x * 0.5 + 0.5, head = t * 1.25;
          c = vec3(1.0, 0.78, 0.45) * smoothstep(head - 0.4, head, s) * step(s, head) * (1.0 - vP.y * vP.y) * 0.85;
        } else if (k < 2.5) {
          float n = 0.75 + 0.25 * sin(vP.x * 5.0 + vK.y * 30.0) * sin(vP.y * 6.0 + vK.y * 11.0);
          a = smoothstep(1.0, 0.15, r) * n * 0.42 * (1.0 - t) * (1.0 - t);
          c = mix(vec3(0.62, 0.55, 0.46), vec3(0.72, 0.71, 0.69), vK.z) * day * a;
        } else {
          float w = atan(vP.y, vP.x), ray = pow(max(0.0, sin(w * 7.0 + vK.y * 50.0) * sin(w * 4.0 + vK.y * 23.0)), 3.0);
          c = vec3(1.0, 0.7, 0.35) * (ray * smoothstep(t * 1.1, t * 1.1 - 0.35, r) * step(t * 0.5, r) * 2.2 + exp(-r * r * 60.0) * (1.0 - t) * 2.0);
        }
        gl_FragColor = vec4(c, a);
        if (dot(c, vec3(1.0)) + a < 0.002) discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** holes in walls: a dark hole in a chipped ring, a quad an instance flat on the wall */
function markMaterial(shared: SharedUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uNight: shared.uNight }, transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
      attribute vec4 aA, aB;
      attribute vec2 aCorner;
      varying vec3 vP;
      ${FOG.vert}
      void main() {
        vec3 n = aB.xyz, r = normalize(abs(n.y) > 0.9 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(vec3(0.0, 1.0, 0.0), n)), u = cross(n, r);
        float a = aB.w * 6.283, c = cos(a), s = sin(a);
        vP = vec3(aCorner, aB.w);
        vec4 mvPosition = modelViewMatrix * vec4(aA.xyz + n * 0.004 + (r * (aCorner.x * c - aCorner.y * s) + u * (aCorner.x * s + aCorner.y * c)) * aA.w, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vP;
      ${FOG.frag}
      void main() {
        #include <logdepthbuf_fragment>
        float w = atan(vP.y, vP.x), r = length(vP.xy) * (1.0 + 0.16 * sin(w * 3.0 + vP.z * 20.0) + 0.1 * sin(w * 7.0 + vP.z * 43.0)), hole = 1.0 - smoothstep(0.2, 0.27, r), chip = 1.0 - smoothstep(0.5, 0.78, r);
        float a = max(hole * 0.95, chip * 0.55);
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.5, 0.47, 0.43), vec3(0.03, 0.028, 0.026), hole) * (1.0 - 0.93 * uNight), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** quads of twelve or eight numbers each in a ring, round a point of their own that follows the player (their places are exact however far out in the city) */
class Quads {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly data: Float32Array;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private n = 0;
  constructor(readonly cap: number, private readonly rec: number, material: THREE.ShaderMaterial, name: string, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    quad(g);
    this.data = new Float32Array(cap * rec);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, rec).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    for (let k = 0; k < rec / 4; k++) g.setAttribute(['aA', 'aB', 'aC'][k], new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    Object.assign(this.mesh, { frustumCulled: false, renderOrder: order, name, visible: false });
  }
  /** the place of the next one's numbers in `data` (its own place round the mesh's: `x, y, z` given in the world) */
  add(x: number, y: number, z: number): number {
    const at = this.mesh.position, d = this.data;
    if (this.n === 0) at.set(Math.round(x), Math.round(y), Math.round(z));
    else if (Math.abs(x - at.x) + Math.abs(z - at.z) > 250) {
      const dx = at.x - Math.round(x), dy = at.y - Math.round(y), dz = at.z - Math.round(z);
      at.set(Math.round(x), Math.round(y), Math.round(z));
      for (let i = 0; i < d.length; i += this.rec) { d[i] += dx; d[i + 1] += dy; d[i + 2] += dz; }
    }
    const o = (this.n++ % this.cap) * this.rec;
    d[o] = x - at.x; d[o + 1] = y - at.y; d[o + 2] = z - at.z;
    this.buf.needsUpdate = true;
    this.mesh.geometry.instanceCount = Math.min(this.n, this.cap);
    this.mesh.visible = true;
    return o;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export class Held {
  tell: (text: string, seconds: number) => void = () => {};
  /** the last thing that happened, for the test pages */
  last: Said | null = null;
  private making: Promise<void> | null = null;
  private group: THREE.Group | null = null;
  private readonly parts: THREE.Mesh[] = [];
  private phone: THREE.Group | null = null;
  private pistolMag: THREE.Mesh | null = null;
  private glass: Glass | null = null;
  private screen: THREE.MeshStandardMaterial | null = null;
  private sparks: Quads | null = null;
  private marks: Quads | null = null;
  private readonly u = { uT: { value: 0 }, uPx: { value: 0.001 } };
  /** when the last of the sparks is out */
  private until = 0;
  private shown = false;
  private unit = 1;
  private callFrom = -1;
  private told = 0;
  private readonly m = new THREE.Matrix4();
  private readonly p0 = new THREE.Vector3();
  private readonly p1 = new THREE.Vector3();
  private readonly q0 = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly big = new THREE.Vector3(1, 1, 1);
  private hud: { cross: HTMLDivElement; ticks: HTMLDivElement[]; label: HTMLDivElement; hurt: HTMLDivElement } | null = null;
  private crossSaid = -1;
  private labelSaid = '';
  private hurtSaid = 0;

  constructor(private readonly o: HeldOptions) {}

  /** the models, and every program they are drawn with, before any is shown */
  private make(): Promise<void> {
    return (this.making ??= (async () => {
      const o = this.o, base = `${import.meta.env.BASE_URL}textures/`;
      const [bin, look] = await Promise.all([fetch(`${base}held.bin`).then((r) => { if (!r.ok) throw new Error(`held.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(o.renderer, [`${base}held.ktx2`], { color: [true], aniso: 4 })]);
      const h = new DataView(bin), n = h.getUint32(4, true), nv = h.getUint32(8, true), ni = h.getUint32(12, true), at = 20 + n * 8;
      if (new TextDecoder().decode(new Uint8Array(bin, 0, 4)) !== 'HLD1') throw new Error('held.bin is not one');
      this.unit = h.getFloat32(16, true);
      const place = new THREE.BufferAttribute(new Int16Array(bin, at, nv * 4), 4, true), normal = new THREE.BufferAttribute(new Int8Array(bin, at + nv * 8, nv * 4), 4, true), uv = new THREE.BufferAttribute(new Uint16Array(bin, at + nv * 12, nv * 2), 2, true);
      const index = new THREE.BufferAttribute(new Uint16Array(bin, at + nv * 16, ni), 1), steel = new THREE.MeshStandardMaterial({ map: look.textures[0], roughness: 1, metalness: 0.25 });
      // (how rough it is, in the picture's fourth channel)
      steel.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = diffuseColor.a; diffuseColor.a = 1.0;'); };
      steel.customProgramCacheKey = () => 'held';
      const g = (this.group = new THREE.Group());
      g.name = 'held';
      const add = (m: THREE.Mesh, name: string): THREE.Mesh => { Object.assign(m, { frustumCulled: false, matrixAutoUpdate: false, receiveShadow: true, visible: false, name }); g.add(m); return m; };
      for (let k = 0; k < n; k++) {
        const b = new THREE.BufferGeometry();
        b.setAttribute('position', place); b.setAttribute('normal', normal); b.setAttribute('uv', uv);
        b.setIndex(index);
        b.setDrawRange(h.getUint32(20 + k * 8, true), h.getUint32(24 + k * 8, true));
        this.parts.push(add(new THREE.Mesh(b, steel), `held_${Object.keys(PART)[k]}`));
      }
      const dark = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.38, metalness: 0.3 });
      this.pistolMag = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.017), dark), 'held_pistol_mag');
      this.pistolMag.userData.lift = new THREE.Vector3(0, 0.02, 0);
      // the phone: a slab with round corners and edges, its camera's bump, and its glass
      const bevel = 0.0012, body = new THREE.ExtrudeGeometry(rounded(PHONE.w - bevel, PHONE.h - bevel, 0.0095), { depth: PHONE.d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, bevel - PHONE.d / 2);
      const bump = new THREE.ExtrudeGeometry(rounded(0.0115, 0.0145, 0.004), { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 3 }).translate(0.02, 0.054, -PHONE.d / 2 - 0.0016);
      const front = new THREE.ShapeGeometry(rounded(PHONE.w - 0.0024, PHONE.h - 0.0024, 0.0082), 5), pos = front.getAttribute('position'), map = front.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) map.setXY(i, pos.getX(i) / (2 * PHONE.w - 0.0048) + 0.5, pos.getY(i) / (2 * PHONE.h - 0.0048) + 0.5);
      front.translate(0, 0, PHONE.d / 2 + 0.0002);
      this.glass = new Glass();
      this.glass.show(-1);
      this.screen = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, emissive: 0xffffff, emissiveMap: this.glass.texture });
      this.phone = new THREE.Group();
      Object.assign(this.phone, { matrixAutoUpdate: false, visible: false, name: 'held_phone' });
      for (const m of [new THREE.Mesh(mergeGeometries([body, bump]), dark), new THREE.Mesh(front, this.screen)]) { Object.assign(m, { frustumCulled: false, receiveShadow: true }); this.phone.add(m); }
      g.add(this.phone);
      this.sparks = new Quads(SPARKS, 12, sparkMaterial(o.shared, this.u), 'held_sparks', 8);
      if (o.marks > 0) this.marks = new Quads(o.marks, 8, markMaterial(o.shared), 'held_marks', 3);
      g.add(this.sparks.mesh, ...(this.marks ? [this.marks.mesh] : []));
      // (hidden things are not compiled: shown for that, off the scene)
      const seen: THREE.Object3D[] = [];
      g.traverse((m) => { if (!m.visible) { m.visible = true; seen.push(m); } });
      const ready = o.renderer.compileAsync(g, o.camera, o.scene);
      for (const m of seen) m.visible = false;
      await ready;
      o.renderer.initTexture(look.textures[0]);
      memory.add('held', look.gpuBytes + nv * 16 + ni * 2 + 216 * 456 * 4 * 1.33 + this.sparks.data.byteLength + (this.marks?.data.byteLength ?? 0));
      o.scene.add(g);
    })().catch((e: unknown) => console.error('what is held', e)));
  }

  /** what the physics says happened */
  said(m: Said): void {
    this.last = m;
    const now = performance.now() / 1000, s = this.sparks, d = s?.data;
    switch (m.what) {
      case HANDS_EV.out:
        if (m.a > 0) { void this.make(); if (!(this.told & (1 << m.a))) { this.told |= 1 << m.a; this.tell(`${NAMES[m.a]}. ${HOW[m.a]}`, 6); } }
        if (m.a !== HELD.phone) this.callFrom = -1;
        break;
      case HANDS_EV.shot: {
        if (!s || !d) break;
        const big = m.a * m.a + m.b * m.b + m.c * m.c, long = Math.sqrt(big);
        let o = s.add(m.x, m.y, m.z);
        d.set([KIND.flash, 0, 0, 0, this.item === HELD.rifle ? 0.2 : 0.15, now, 0.055, Math.random(), 0], o + 3);
        if (long > 4) {
          o = s.add(m.x + m.a / long, m.y + m.b / long, m.z + m.c / long);
          const k = Math.min(1, 120 / long);
          d.set([KIND.streak, m.a * k, m.b * k, m.c * k, 0, now, 0.07, 0, 0], o + 3);
        }
        o = s.add(m.x, m.y, m.z);
        d.set([KIND.puff, (m.a / long) * 0.25, (m.b / long) * 0.25 + 0.06, (m.c / long) * 0.25, 0.14, now, 0.5, Math.random(), 1], o + 3);
        this.until = Math.max(this.until, now + 0.6);
        break;
      }
      case HANDS_EV.into: {
        if (!s || !d) break;
        const c = Math.cos(m.c), nx = Math.sin(m.b) * c, ny = Math.sin(m.c), nz = Math.cos(m.b) * c;
        if (m.a === 1) d.set([KIND.spark, 0, 0, 0, 0.16, now, 0.16, Math.random(), 0], s.add(m.x + nx * 0.01, m.y + ny * 0.01, m.z + nz * 0.01) + 3);
        d.set([KIND.puff, nx * 0.3, ny * 0.3 + 0.05, nz * 0.3, m.a === 2 ? 0.1 : 0.24, now, m.a === 2 ? 0.35 : 0.8, Math.random(), m.a === 0 || m.a === 4 ? 0.35 : 1], s.add(m.x, m.y, m.z) + 3);
        // (a mark only from a bullet, and only on what stays where it is: not a car, a person, a thing knocked about: hands.rs INTO)
        if (m.a === 0 && this.marks) this.marks.data.set([0.034 + 0.014 * Math.random(), nx, ny, nz, Math.random()], this.marks.add(m.x, m.y, m.z) + 3);
        this.until = Math.max(this.until, now + 0.9);
        break;
      }
      case HANDS_EV.empty: this.tell('Empty: loading', 1.4); break;
      case HANDS_EV.tap: this.glass?.next(); break;
      default:
    }
  }
  private item = 0;

  /** a frame: the two snapshots and how far between them the page's clock is */
  frame(p: Float32Array, c: Float32Array, f: number): void {
    const o = HELD_OFF, item = c[o + H.item], hurt = c[o + H.hurt];
    this.item = item;
    const now = performance.now() / 1000;
    if (this.sparks?.mesh.visible) {
      this.u.uT.value = now;
      // (each one's birth is kept near the clock's own start, so that a second of it is exact)
      if (now > this.until) this.sparks.mesh.visible = false;
    }
    if (hurt !== this.hurtSaid) this.hurts(hurt);
    if (item === 0) { if (this.shown) this.away(); return; }
    this.shown = true;
    void this.make();
    if (!this.group || !this.phone || !this.pistolMag) return;
    const cam = this.o.camera, k = p[o + H.item] === item ? f : 1, sx = c[S.ox], sz = -c[S.oy], px = p[S.ox], pz = -p[S.oy];
    this.u.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, this.o.renderer.domElement.height);
    const put = (m: THREE.Object3D, i: number, lift: THREE.Vector3 | null, of: number, from: number): void => {
      this.p0.set(p[o + i] + px, p[o + i + 1], p[o + i + 2] + pz).lerp(this.p1.set(c[o + i] + sx, c[o + i + 1], c[o + i + 2] + sz), from);
      this.q0.set(p[o + i + 3], p[o + i + 4], p[o + i + 5], p[o + i + 6]).slerp(this.q1.set(c[o + i + 3], c[o + i + 4], c[o + i + 5], c[o + i + 6]), from);
      if (lift) this.p0.add(this.p1.copy(lift).applyQuaternion(this.q0));
      m.matrix.compose(this.p0, this.q0, of === 1 ? this.one : this.big.setScalar(of));
      m.matrixWorldNeedsUpdate = true;
      m.visible = true;
    };
    const main = item === HELD.pistol ? PART.pistol : item === HELD.rifle ? PART.rifle : item === HELD.wood ? PART.bat : item === HELD.baton ? PART.baton : -1, loads = c[o + H.loads], out = c[o + H.mag] > 0.5;
    for (let i = 0; i < this.parts.length; i++) if (i !== main) this.parts[i].visible = false;
    this.pistolMag.visible = this.phone.visible = false;
    if (main >= 0 && this.parts[main]) {
      put(this.parts[main], H.at, null, this.unit, k);
      const rifle = item === HELD.rifle, mag = rifle ? this.parts[PART.mag] : this.pistolMag;
      if (out) put(mag, H.mag + 1, rifle ? WELL : (this.pistolMag.userData.lift as THREE.Vector3), rifle ? this.unit : 1, p[o + H.mag] > 0.5 ? k : 1);
      else if (rifle && (loads <= OUT_AT || loads >= IN_AT)) { mag.matrix.copy(this.parts[main].matrix); mag.matrixWorldNeedsUpdate = true; mag.visible = true; }
    } else if (item === HELD.phone) {
      put(this.phone, H.at, null, 1, k);
      const calls = c[o + H.mode] === 2;
      if (!calls) this.callFrom = -1; else if (this.callFrom < 0) this.callFrom = now;
      this.glass!.show(calls ? now - this.callFrom : -1);
      // (as bright as a screen turns itself up by day and down by night)
      this.screen!.emissiveIntensity = 1 - 0.72 * this.o.shared.uNight.value;
    }
    this.words(item, c[o + H.rounds], c[o + H.holds], loads);
    this.cross(c[o + H.aim] > 0.5 && item >= HELD.pistol && loads === 0 ? c[o + H.wide] : -1, cam);
  }

  private box(): NonNullable<Held['hud']> {
    if (this.hud) return this.hud;
    const div = (css: string, to: HTMLElement): HTMLDivElement => { const d = document.createElement('div'); d.style.cssText = css; to.appendChild(d); return d; };
    const cross = div('position:fixed;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:20;display:none', document.body);
    const tick = 'position:absolute;background:#fff;box-shadow:0 0 2px rgba(0,0,0,.75);';
    const ticks = [`${tick}width:2px;height:8px;left:-1px;bottom:0`, `${tick}width:2px;height:8px;left:-1px;top:0`, `${tick}width:8px;height:2px;top:-1px;right:0`, `${tick}width:8px;height:2px;top:-1px;left:0`].map((s) => div(s, cross));
    div(`${tick}width:2px;height:2px;left:-1px;top:-1px`, cross);
    return (this.hud = { cross, ticks,
      label: div('position:fixed;right:24px;bottom:92px;pointer-events:none;z-index:20;color:#fff;font:600 15px/1.3 system-ui,sans-serif;text-align:right;text-shadow:0 1px 3px rgba(0,0,0,.7);display:none', document.body),
      hurt: div('position:fixed;inset:0;pointer-events:none;z-index:19;box-shadow:inset 0 0 160px 30px rgba(150,12,8,.85);opacity:0;transition:opacity .25s', document.body) });
  }
  private words(item: number, rounds: number, holds: number, loads: number): void {
    const say = holds > 0 ? `${NAMES[item]}  ${loads > 0 ? 'loading' : `${rounds} / ${holds}`}` : NAMES[item];
    if (say === this.labelSaid) return;
    this.labelSaid = say;
    const l = this.box().label;
    l.textContent = say; l.style.display = say ? 'block' : 'none';
  }
  /** the four ticks, as far apart as a shot may go wide */
  private cross(wide: number, cam: THREE.PerspectiveCamera): void {
    const gap = wide < 0 ? -1 : Math.round(3 + (Math.tan(wide) / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5);
    if (gap === this.crossSaid) return;
    this.crossSaid = gap;
    const h = this.box();
    h.cross.style.display = gap < 0 ? 'none' : 'block';
    if (gap < 0) return;
    h.ticks[0].style.transform = `translateY(${-gap}px)`; h.ticks[1].style.transform = `translateY(${gap}px)`;
    h.ticks[2].style.transform = `translateX(${-gap}px)`; h.ticks[3].style.transform = `translateX(${gap}px)`;
  }
  private hurts(v: number): void {
    const s = Math.round(Math.min(1, Math.max(0, v)) * 20) / 20;
    this.hurtSaid = v;
    if (s > 0 || this.hud) this.box().hurt.style.opacity = String(s * 0.8);
  }

  /** nothing in the hands: the marks and the last of the smoke stay */
  private away(): void {
    this.shown = false;
    for (const m of this.parts) m.visible = false;
    if (this.phone) this.phone.visible = false;
    if (this.pistolMag) this.pistolMag.visible = false;
    if (this.hud) { this.hud.cross.style.display = 'none'; this.hud.label.style.display = 'none'; }
    this.crossSaid = -1; this.labelSaid = ''; this.callFrom = -1;
  }
  /** none of it drawn (the game stopped) */
  hide(): void {
    this.away();
    if (this.sparks) this.sparks.mesh.visible = false;
    if (this.hud) this.hud.hurt.style.opacity = '0';
    this.hurtSaid = 0;
  }
}
