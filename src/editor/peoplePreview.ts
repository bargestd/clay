// The people viewer's picture (src/editor/ui/HumansLibrary.tsx, the Assets panel's Full-body people): any of the
// street's people at their nearest level (the close one where they have it), dressed as the viewer's controls say and
// moving in any of their clips (src/npc/assets.ts loadPeople: the game's geometry), drawn by the game's own people
// program (src/npc/materials.ts peopleMaterial), which reads a person from the simulation's snapshot: here a texture of
// one record written by the stage each frame (where they stand and face, their clip and when it began, the pose being
// left and when, their look). Walking, the ground goes by under them at the clip's own speed, so a planted foot keeps to
// it; a start, a stop or a turn plays from its first frame, holds its last a moment, and plays again, a turn turning
// them as the simulation does. Lit plainly, with a WebGL renderer of its own that lives only while the viewer is on
// screen. Editor only: the game never loads it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { loadPeople, VTAB, type PeopleModels } from '../npc/assets';
import { heroMaterial, peopleMaterial, type LifeUniforms } from '../npc/materials';
import { loadHero, type HeroModel } from '../npc/hero';
import { onRings } from '../npc/heroRings';
import { HeroRingsView } from './heroRingsView';
import type { SharedUniforms } from '../render/materials';

/** a clip as the pack lists it (people.json), with where it came from (tools/npc/mixamo_bake.mjs's mixamo.json) */
export interface ClipInfo {
  name: string; row: number; len: number;
  /** a loop's metres a cycle; a start's, stop's or turn's metres it carries the body (0: a clip that goes nowhere) */
  stride: number;
  /** mixamo, gait (spiderbench's Spider-Man gait for this rig) or spiderbench (his clips as they are) */
  made: string;
  kind?: 'loop' | 'start' | 'stop' | 'turn';
  /** a turn's degrees, left positive */
  turn?: number;
  /** Mixamo's name and settings for it, and a loop's cycles (two steps each) */
  src?: string;
  cycles?: number;
}
/** one of the pack's people: its place in the simulation's table, its name, a woman, one of the Sketchfab people */
export interface BodyInfo { index: number; name: string; female: boolean; own: boolean }
/** how the picture's person is dressed (nothing of it is saved: in the game each person is dressed by the simulation) */
export interface PersonLook {
  /** deep 0 .. 1 light, as the simulation's scale */
  skin: number;
  /** a hairstyle of the eight, a colour of the four (black, softer black, brown, grey), a face of the eight */
  style: number; hair: number; face: number;
  top: string; bottom: string;
  /** sandals (else the body's closed shoe) */
  sandals: boolean;
  /** slight -0.12 .. heavy 0.28 (the Sketchfab people keep their own shape) */
  build: number;
  /** what the outfits add (a pack of version 7 on: wasm/accra-sim ped.rs Wear): the pattern (src/npc/clothLook.ts PAT)
   *  and where (1 the top, 2 the bottom, 3 both), the garments (GARMENT bits), a tunic's or a skirt's length (0 .. 3),
   *  the bottom's finish (1 jeans, 2 chinos), a jacket's colour, the person's seed for the pattern's own choices */
  pattern?: number; worn?: number; garments?: number; length?: number; finish?: number; outer?: string; seed?: number;
}
export const DEFAULT_LOOK: PersonLook = { skin: 0.42, style: 1, hair: 0, face: 0, top: '#2f6fb2', bottom: '#3a3a40', sandals: false, build: 0 };

/** the simulation's skins, deep to light (wasm/accra-sim ped.rs SKIN) */
const SKINS: [number, number, number][] = [[0.1, 0.034, 0.016], [0.15, 0.051, 0.024], [0.2, 0.068, 0.031], [0.245, 0.082, 0.038], [0.3, 0.104, 0.05]];
// the optional parts' bits (ped.rs O_*)
const O_OPEN = 16, O_CLOSED = 32;

/** r, g, b (linear 0 .. 1) as the shaders unpack them: square-root encoded, 8 bits a channel (ped.rs pack_rgb) */
function packRgb(r: number, g: number, b: number): number {
  const q = (v: number) => Math.floor(Math.sqrt(Math.min(1, Math.max(0, v))) * 255 + 0.5);
  return q(r) * 65536 + q(g) * 256 + q(b);
}
function packHex(hex: string): number {
  const c = new THREE.Color(hex);           // (three keeps colours linear: the CSS hex is taken as sRGB)
  return packRgb(c.r, c.g, c.b);
}
function skinAt(t: number): number {
  const x = Math.max(0, Math.min(1, t)) * (SKINS.length - 1), k = Math.min(SKINS.length - 2, Math.floor(x)), f = x - k;
  const c = [0, 1, 2].map((i) => SKINS[k][i] + (SKINS[k + 1][i] - SKINS[k][i]) * f);
  return packRgb(c[0], c[1], c[2]);
}

/** a floor of half-metre squares fading out, which goes by under a walker */
function floorTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d9dcdf';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(60, 66, 74, 0.35)';
  g.lineWidth = 2;
  for (let k = 0; k <= 256; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 256); g.moveTo(0, k); g.lineTo(256, k); g.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const HOLD = 0.7;                            // seconds a start, stop or turn holds its last frame before it plays again

export class PeopleStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  private readonly env: THREE.Texture;
  private readonly floor: THREE.Mesh;
  private readonly floorMap = floorTexture();
  /** the snapshot: one person's record of six texels (wasm/accra-sim out.rs) */
  private readonly rec = new Float32Array(6 * 4);
  private readonly life = new THREE.DataTexture(this.rec, 6, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly u: LifeUniforms = { uSun: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() }, uLife: { value: this.life }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
  private readonly shared: SharedUniforms = {
    uNight: { value: 0 }, uHaze: { value: 1e6 }, uFadeR: { value: 1e6 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4() },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uGrass: { value: new THREE.Vector4() }, uWet: { value: 0 },
  };
  /** what the game's programs bind that is the game renderer's: this stage's own instead */
  private readonly own: Record<string, { value: unknown }> = { uLifeWarm: { value: 0 }, uProbe: { value: null }, uProbeInfo: { value: new THREE.Vector4() } };
  private ppl: PeopleModels | null = null;
  private loading: Promise<void> | null = null;
  /** the clips by name, in the pack's order */
  clips: ClipInfo[] = [];
  bodies: BodyInfo[] = [];
  private readonly meshes = new Map<number, THREE.Mesh[]>();
  private body = -1;
  private clip: ClipInfo | null = null;
  // the clip's start, the pose left (a row of the clip before) and when
  private t = 0;
  private t0 = 0;
  private leftRow = 0;
  private leftAt = -10;
  private walked = 0;
  private raf = 0;
  private last = 0;
  playing = true;
  /** the clip's pace against its own (the simulation plays a clip at the person's speed over the clip's) */
  rate = 1;
  /** the ground goes by at the clip's speed (off: they walk on the spot, the feet sliding) */
  moving = true;
  look: PersonLook = { ...DEFAULT_LOOK };
  /** the camera: about the person (radians: 0 in front), above (radians), how close (1: they fill the view), the
   *  height it looks at (m), and how far the place it looks at has been panned from there (m, the world's axes) */
  aim = 0.92;
  turn = 0.75;
  tilt = 0.12;
  zoom = 1;
  readonly pan = new THREE.Vector3();
  /** the picture's height in pixels and the camera's distance, as last drawn (a pan's metres a pixel) */
  private lastH = 1;
  private lastD = 4.6;
  /** the picture's pixels at its left and right that floating panels cover: the person is framed in the room between */
  inset = { l: 0, r: 0 };
  /** triangles and draws in the last picture */
  drawn = { tris: 0, calls: 0 };
  // ---- the main character (src/npc/hero.ts): drawn on the street man's skeleton and record, in place of his meshes;
  // his clothes' rings round him (src/editor/heroRingsView.ts), which stand in his rest pose
  private heroMesh: THREE.Mesh | null = null;
  private heroModel: HeroModel | null = null;
  private heroLoad: Promise<void> | null = null;
  heroOn = false;
  /** 1: his rest pose, no clip (the rings stand in it) */
  readonly heroRest = { value: 1 };
  readonly rings: HeroRingsView;
  private readonly unRings: () => void;

  constructor(readonly canvas: HTMLCanvasElement, private readonly root: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pm = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04).texture;
    room.dispose();
    pm.dispose();
    this.scene.environment = this.env;
    const sun = new THREE.DirectionalLight(0xfff2e0, 2.4);
    sun.position.set(3, 6, 4);
    this.scene.add(new THREE.HemisphereLight(0xdfe8f2, 0x3c3530, 1.0), sun);
    this.life.minFilter = this.life.magFilter = THREE.NearestFilter;
    this.life.generateMipmaps = false;
    // (the floor: 16 m square, fading at its edge)
    const mat = new THREE.MeshBasicMaterial({ map: this.floorMap, transparent: true, depthWrite: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = position.xy;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(0.18, 0.5, length(vFloor));');
    };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.floor.scale.set(16, 16, 1);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.renderOrder = -1;
    this.floorMap.repeat.set(32, 32);
    this.scene.add(this.floor);
    this.rings = new HeroRingsView(this.scene, this.camera, canvas);
    this.unRings = onRings(() => this.rings.refresh());
  }

  /** the camera the picture is drawn with (the window's gizmo and picks) */
  get view(): THREE.PerspectiveCamera { return this.camera; }

  /** the pan for a drag of (`dx`, `dy`) pixels: across the picture as it is seen, the place under the pointer staying
   *  under it at the distance looked at */
  panBy(dx: number, dy: number): void {
    const k = (2 * this.lastD * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / Math.max(1, this.lastH);
    const m = this.camera.matrixWorld.elements;
    // (the camera's right and up, its matrix's first two columns)
    this.pan.x += (-m[0] * dx + m[4] * dy) * k;
    this.pan.y += (-m[1] * dx + m[5] * dy) * k;
    this.pan.z += (-m[2] * dx + m[6] * dy) * k;
  }

  /** the camera as it first was: the person whole in view, a little to their side */
  home(): void { this.pan.set(0, 0, 0); this.zoom = 1; this.turn = 0.75; this.tilt = 0.12; }

  /** the world's axes (X their left, Y up, Z their front) in the camera's frame: the view gizmo's turn */
  axesInView(out: THREE.Quaternion): THREE.Quaternion { return out.copy(this.camera.quaternion).invert(); }

  /** a person's mesh of `src` drawn from the record's first texel */
  private one(src: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) if (k !== 'aStart') g.setAttribute(k, src.attributes[k]);
    if (src.index) g.setIndex(src.index);
    g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9));
    g.instanceCount = 1;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
    return g;
  }

  /** the stage's own uniforms on a program of the game's */
  private mk(m: THREE.Material): THREE.Material {
    const f = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { f.call(m, sh, r); Object.assign(sh.uniforms, this.own); };
    return m;
  }

  /** the main character shown (his model and atlas fetched the first time), on the street man's skeleton */
  showHero(): Promise<void> {
    // (the people first: his clips are theirs)
    return this.ready().then(() => this.heroNow());
  }

  private heroNow(): Promise<void> {
    const ppl = this.ppl;
    if (!ppl) return Promise.resolve();
    const man = ppl.names.indexOf('lp_m_tee');
    if (man < 0) return Promise.reject(new Error('the street\'s Sketchfab man (lp_m_tee), whose skeleton he plays on, is not in the pack'));
    this.heroLoad ??= loadHero(this.root, 2).then((h) => {
      if (!h) throw new Error('his model (npc/hero.json) could not be read');
      const geom = this.one(h.geom);
      // (drawn as much of as his clothes leave uncovered: src/npc/hero.ts)
      h.use(geom);
      this.heroModel = h;
      const m = new THREE.Mesh(geom, this.mk(heroMaterial(this.u, this.shared, ppl.anim, h, ppl.look.frames, this.heroRest, ppl.look.animW ?? 0)));
      m.frustumCulled = false;
      this.scene.add(m);
      this.heroMesh = m;
      this.rings.build();
    });
    return this.heroLoad.then(() => {
      this.heroOn = true;
      this.body = man;
      for (const ms of this.meshes.values()) for (const m of ms) m.visible = false;
      this.heroMesh!.visible = true;
    });
  }

  /** the people, their clips and the clips' sources, fetched once */
  ready(): Promise<void> {
    return (this.loading ??= (async () => {
      const [ppl, meta, mix] = await Promise.all([
        loadPeople(this.root, 8, 4, 2, true, true, 2, false),
        fetch(`${this.root}people.json`).then((r) => r.json() as Promise<{ clips: ClipInfo[] }>),
        fetch(`${this.root}src/mixamo.json`).then((r) => (r.ok ? r.json() as Promise<{ clips: { name: string; src: string; cycles?: number }[] }> : { clips: [] })).catch(() => ({ clips: [] })),
      ]);
      this.ppl = ppl;
      const from = new Map(mix.clips.map((c) => [c.name, c]));
      this.clips = meta.clips.map((c) => ({ ...c, src: from.get(c.name)?.src, cycles: from.get(c.name)?.cycles }));
      this.bodies = ppl.names.map((name, index) => ({ index, name, female: ppl.variants[index * VTAB] > 0.5, own: ppl.lods[index].length > 3 || name.startsWith('lp_') }));
    })());
  }

  /** the person shown: the body's meshes made the first time */
  show(index: number): void {
    const ppl = this.ppl;
    if (!ppl || (index === this.body && !this.heroOn)) return;
    this.heroOn = false;
    if (this.heroMesh) this.heroMesh.visible = false;
    this.rings.visible = false;
    for (const [k, ms] of this.meshes) for (const m of ms) m.visible = k === index;
    this.body = index;
    if (this.meshes.has(index)) return;
    // its nearest level: the close one where it has it, else the near one; with the near level's program (four bones)
    const levels = ppl.lods[index];
    const geom = levels[3] ?? levels[0] ?? levels[1];
    if (!geom) return;
    const ms: THREE.Mesh[] = [new THREE.Mesh(this.one(geom), this.mk(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look)))];
    const cut = ppl.cuts[index]?.[levels[3] ? 3 : 0];
    if (cut) ms.push(new THREE.Mesh(this.one(cut), this.mk(peopleMaterial(this.u, this.shared, ppl.anim, 0, false, ppl.look, 0, undefined, true))));
    for (const m of ms) { m.frustumCulled = false; this.scene.add(m); }
    this.meshes.set(index, ms);
  }

  /** the clip played: from its first frame, the pose it leaves blended out over a quarter of a second as in the game */
  play(name: string): void {
    const c = this.clips.find((x) => x.name === name);
    if (!c || c === this.clip) return;
    this.leftRow = this.clip ? this.clip.row + this.frameOf(this.clip) : c.row;
    this.leftAt = this.t;
    this.clip = c;
    this.t0 = this.t;
    this.walked = 0;
  }

  /** clip `name` held `s` seconds in, nothing blended in (a still: tools/npc/outfitsheet.ts) */
  hold(name: string, s: number): void {
    this.play(name);
    this.t = this.t0 + s;
    this.leftAt = -10;
  }

  /** the frame of `c` showing now (its own pace at this.rate) */
  private frameOf(c: ClipInfo): number {
    return Math.floor(((this.t - this.t0) * this.rate * 30) % c.len);
  }

  /** a one-off clip's place: how far through it (0 .. 1), and whether it holds its last frame */
  private once(c: ClipInfo): { u: number; hold: boolean } {
    const dur = c.len / 30 / Math.max(this.rate, 0.05);
    const k = (this.t - this.t0) % (dur + HOLD);
    return k >= dur ? { u: 1, hold: true } : { u: k / dur, hold: false };
  }

  /** metres a second the clip carries the body now (the ground goes by at that) */
  speedNow(): number {
    const c = this.clip;
    if (!c || c.stride <= 0) return 0;
    const v0 = c.stride * 30 / c.len * this.rate * this.strideK();
    if (!c.kind || c.kind === 'loop') return v0;
    const { u, hold } = this.once(c);
    if (hold) return 0;
    // (a start from standing up to twice its mean; a stop the other way; a turn at its mean)
    return c.kind === 'start' ? 2 * v0 * u : c.kind === 'stop' ? 2 * v0 * (1 - u) : v0;
  }

  /** how far the body's stride carries it against the rig's (the Sketchfab people's are their own) */
  private strideK(): number {
    return this.ppl && this.body >= 0 ? this.ppl.variants[this.body * VTAB + 4] || 1 : 1;
  }

  /** the record: where they stand and face, the clip, the pose left, the look */
  private write(): void {
    const ppl = this.ppl, c = this.clip, r = this.rec, L = this.look;
    if (!ppl || !c || this.body < 0) return;
    const base = ppl.variants[this.body * VTAB + 5];
    const female = this.bodies[this.body]?.female ?? false;
    let yaw = 0, row = c.row + base, frames = c.len, t0 = this.t0, rate = this.rate;
    if (c.kind && c.kind !== 'loop') {
      const { u, hold } = this.once(c);
      // (holding: its last frame; else played from the start of this round)
      if (hold) { t0 = this.t - (c.len - 1) / 30 / Math.max(rate, 0.05); }
      else t0 = this.t - u * c.len / 30 / Math.max(rate, 0.05);
      // a turn turns them over it, as the simulation's facing comes round
      if (c.kind === 'turn' && c.turn) { const s = u * u * (3 - 2 * u); yaw = (c.turn * Math.PI / 180) * s; }
    }
    r[0] = 0; r[1] = 0; r[2] = 0; r[3] = yaw;
    r[4] = 0; r[5] = 0; r[6] = 0; r[7] = yaw;
    r[8] = row; r[9] = frames; r[10] = rate; r[11] = t0;
    const pat = L.pattern ?? 0;
    const look = (L.face & 7) + (female ? 8 : 0) | ((L.style & 7) + (female ? 8 : 0)) << 5 | (L.sandals ? O_OPEN : O_CLOSED) << 9 | (pat & 7) << 17 | (L.worn ?? (pat ? 1 : 0)) << 20 | (L.hair & 3) << 22;
    // (the seed the shader takes from the look, the bottom's colour and the height: a scale a hair off 1 moves it)
    r[12] = this.leftRow + base; r[13] = look; r[14] = 1 + (L.seed ?? 0) * 0.073; r[15] = this.leftAt;
    r[16] = packHex(L.top); r[17] = packHex(L.bottom); r[18] = packHex(L.outer ?? '#6b5e52'); r[19] = packHex('#5a3f2a');
    r[20] = skinAt(L.skin);
    r[21] = (L.sandals ? 1 : 0) | 3 << 2 | 3 << 5 | (female ? 1 : 0) << 9 | ((L.garments ?? 0) & 63) << 10 | ((L.length ?? 0) & 3) << 16 | ((pat >> 3) & 3) << 18 | ((L.finish ?? 0) & 3) << 20;
    r[22] = packHex(L.sandals ? '#7a5a3a' : '#2a2a2c');
    r[23] = this.bodies[this.body]?.own ? 0 : L.build;
    this.life.needsUpdate = true;
  }

  /** draws at `w` x `h` pixels: the time moved on by `dt` seconds (when playing) */
  draw(w: number, h: number, dt: number): void {
    if (!this.ppl || this.body < 0 || !this.clip) return;
    if (this.playing) {
      this.t += dt;
      // (the main character standing still to be sized: the floor too)
      if (!(this.heroOn && this.heroRest.value > 0.5)) this.walked += this.speedNow() * dt;
    }
    this.u.uLifeTime.value = this.t;
    this.write();
    // the floor goes by under them (they face +z; it moves back: the plane's v runs along -z)
    this.floorMap.offset.set(0, this.moving ? 1 - ((this.walked * 2) % 1) : 0);
    // the camera about them, the person framed in the room between the panels
    const px = this.renderer.getPixelRatio(), pr = Math.min(2, window.devicePixelRatio || 1);
    if (px !== pr) this.renderer.setPixelRatio(pr);
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    const d = 4.6 / this.zoom;
    this.lastH = h;
    this.lastD = d;
    this.camera.aspect = w / h;
    const p = this.pan;
    this.camera.position.set(p.x + Math.sin(this.turn) * Math.cos(this.tilt) * d, p.y + this.aim + 0.03 + Math.sin(this.tilt) * d, p.z + Math.cos(this.turn) * Math.cos(this.tilt) * d);
    this.camera.lookAt(p.x, p.y + this.aim, p.z);
    const shift = (this.inset.l - this.inset.r) / 2;
    this.camera.setViewOffset(w, h, -shift, 0, w, h);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const info = this.renderer.info.render;
    this.drawn = { tris: info.triangles, calls: info.calls };
  }

  /** drawn every frame until stopped; `size` the picture's pixels now; `after` once a frame (the controls' numbers) */
  start(size: () => { w: number; h: number }, after?: () => void): void {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const s = size();
      this.draw(s.w, s.h, dt);
      after?.();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unRings();
    this.rings.dispose();
    this.heroModel?.dispose();
    if (this.heroMesh) { (this.heroMesh.geometry as THREE.BufferGeometry).dispose(); (this.heroMesh.material as THREE.Material).dispose(); }
    for (const ms of this.meshes.values()) for (const m of ms) { (m.geometry as THREE.BufferGeometry).dispose(); (m.material as THREE.Material).dispose(); }
    this.floorMap.dispose();
    this.env.dispose();
    this.life.dispose();
    this.renderer.dispose();
  }
}
