// Grass pressed by vehicles (Quality.grassPress; Kobina, 9 Nov 2026: "when a car passes or is parked over grass, tall
// grass is shows up in the car's cabin and on top of it, even on the sides"). The grass's field (grass.ts) is drawn
// every few tens of metres from what lies on the ground; a vehicle moves, and the street's vehicles are only on the GPU
// (the street life's snapshot texture, src/npc/layout.ts), so they cannot be in it. Instead, each frame, a map round the
// camera says how much each spot is pressed by a vehicle: 1 under one, falling to 0 at MARGIN from its sides. The
// blades read it once each (grass.ts BLADE_PARS): under a vehicle none stands; beside it they lean away from it, lower,
// and the wind moves them less, so a car parked in tall grass sits in it, and none of it is in its cabin or through its
// roof. The plants in the grass (grassPlants.ts) are not drawn within half the margin.
//
// Drawn: one draw of a box a street vehicle (every vehicle record, placed as its shadow is, from the same two snapshots
// and the same blend between them, so the press never lags the car), and one of the game's vehicles (src/game/draw.ts:
// at most GAME_CAP boxes, a few floats each a frame), into a one-byte target, the boxes' presses kept by their greatest
// (no depth, no sort). A vehicle more than LIFT above the grass's ground there (on a bridge or a deck over a field)
// presses nothing.
//
// Cost (perf-gate): main thread, a few uniforms and up to GAME_CAP x 8 floats a frame while the blades are drawn;
// none while they are not (the camera above their reach, or no blades). GPU: a clear of the map (512² at 64 m, 1024²
// at 128 m, one byte a texel) and a few hundred small boxes; the blades one fetch each within the map, three beside a
// vehicle. Memory: 256 kB at 64 m, 1 MB at 128 m, registered. Measured in docs/worklog/grass-session.md.
import * as THREE from 'three';
import { H, N_MODEL, TEXELS } from '../npc/layout';
import type { LifeKit } from '../npc/life';
import { memory } from '../stream/memory';

/** the map's texel (m) */
const TEXEL = 0.25;
/** how far beside a vehicle the grass is pushed aside (m) */
export const PRESS_MARGIN = 0.75;
/** a vehicle this far above or below the grass's ground there presses none of it (m) */
const LIFT = 1.6;
/** the game's vehicles pressed at most */
const GAME_CAP = 16;
/** the markets' and the roadside's stands pressed at most (19 Dec 2026: grass came up through the kiosks' floors) */
const STAND_CAP = 256;
/** floats a game vehicle's box: its middle (three x, y, z), the way its length points (x, z), half its length and width */
export const PRESS_BOX = 8;

/** what the blades' and plants' programs read: the map, and its west and north edges (three x, z), 1 / its size (m)
 *  and 1 while it is drawn */
export interface PressUniforms {
  uPressTex: { value: THREE.Texture | null };
  uPressRect: { value: THREE.Vector4 };
}

/** the GLSL the blades and plants read the map with (`#ifdef GRASS_PRESS`) */
export const PRESS_PARS = /* glsl */ `
  uniform sampler2D uPressTex;
  uniform vec4 uPressRect;
  // how pressed the ground at w (world x, z) is: 1 under a vehicle, falling to 0 at ${PRESS_MARGIN} m from it
  float grassPressed(vec2 w) {
    if (uPressRect.w < 0.5) return 0.0;
    vec2 uv = (w - uPressRect.xy) * uPressRect.z;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
    return textureLod(uPressTex, uv, 0.0).r;
  }
  // the way away from the nearest vehicle at w (world x, z), where it is pressed by p (two more fetches)
  vec2 grassPressAway(vec2 w, float p) {
    vec2 uv = (w - uPressRect.xy) * uPressRect.z;
    float e = ${TEXEL.toFixed(3)} * uPressRect.z;
    vec2 g = vec2(textureLod(uPressTex, uv + vec2(e, 0.0), 0.0).r, textureLod(uPressTex, uv + vec2(0.0, e), 0.0).r) - p;
    float l = length(g);
    return l > 1e-4 ? -g / l : vec2(0.0);
  }`;

/** the box's shape, the fragment side both draws share: the press by how far outside the box (rounded at its corners) */
const BOX_FRAG = /* glsl */ `
  varying vec2 vQ;
  varying vec2 vHs;
  void main() {
    vec2 d = abs(vQ) - (vHs - 0.25);
    float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.25;
    gl_FragColor = vec4(clamp(1.0 - sd / ${PRESS_MARGIN.toFixed(2)}, 0.0, 1.0), 0.0, 0.0, 1.0);
  }`;

/** the ground test and the place in the map, both draws' vertex side (c: the vehicle's middle, world) */
const BOX_PLACE = /* glsl */ `
  uniform vec4 uRect;         // the map's west and north edges (three x, z), 1 / its size (m)
  uniform sampler2D uGField;  // the grass's field (grass.ts): its ground above its base in red
  uniform vec4 uGRect;        // its west and north edges (three x, z), 1 / its size (m), its base height
  varying vec2 vQ;
  varying vec2 vHs;
  vec4 boxAt(vec3 c, vec2 hs, vec2 len) {
    vec2 q = position.xz * (hs + ${PRESS_MARGIN.toFixed(2)});
    vQ = q; vHs = hs;
    // (x across, z along its length)
    vec2 w = c.xz + vec2(len.y, -len.x) * q.x + len * q.y;
    vec2 g = (c.xz - uGRect.xy) * uGRect.z;
    float gy = textureLod(uGField, g, 0.0).r + uGRect.w;
    bool off = c.y < -1000.0 || abs(c.y - gy) > ${LIFT.toFixed(1)} || g.x <= 0.0 || g.y <= 0.0 || g.x >= 1.0 || g.y >= 1.0;
    vec2 uv = (w - uRect.xy) * uRect.z;
    return off ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  }`;

/** the street's vehicles: a box each from its record, placed and turned as its shadow is (src/npc/materials.ts) */
const STREET_VERT = /* glsl */ `
  uniform highp sampler2D uLife;
  uniform float uAlpha;
  uniform vec3 uOrigin;       // the snapshot's origin (three x, -, z)
  uniform float uHalf[${N_MODEL}];
  uniform float uHalfW[${N_MODEL}];
  attribute float aStart;
  vec4 lifeAt(float i) { int k = int(i + 0.5); return texelFetch(uLife, ivec2(k & 255, k >> 8), 0); }
  ${BOX_PLACE}
  void main() {
    float base = aStart + float(gl_InstanceID) * ${TEXELS.veh.toFixed(1)};
    vec4 a = lifeAt(base), b = lifeAt(base + 1.0), m = lifeAt(base + 2.0);
    int k = int(mod(floor(m.y / 8.0), 64.0));
    float yaw = mix(a.w, b.w, uAlpha);
    vec3 c = mix(a.xyz, b.xyz, uAlpha) + vec3(uOrigin.x, 0.0, uOrigin.z);
    gl_Position = boxAt(c, vec2(uHalfW[k], uHalf[k]), vec2(sin(yaw), cos(yaw)));
  }`;

/** the game's vehicles: a box each from the boxes the game drew them at */
const GAME_VERT = /* glsl */ `
  attribute vec4 aBoxA;       // its middle (three x, y, z), -
  attribute vec4 aBoxB;       // the way its length points (x, z), half its width and length
  ${BOX_PLACE}
  void main() {
    vec2 len = aBoxB.xy / max(length(aBoxB.xy), 1e-4);
    gl_Position = boxAt(aBoxA.xyz, aBoxB.zw, len);
  }`;

function quad(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.instanceCount = 0;
  return g;
}

function boxMaterial(name: string, vert: string, uniforms: Record<string, { value: unknown }>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name, uniforms, vertexShader: vert, fragmentShader: BOX_FRAG,
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    // (the greatest press of the boxes over a texel)
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
}

/** n boxes (PRESS_BOX floats each) into the two attributes the draws read */
function boxesInto(bx: Float32Array, n: number, A: THREE.InstancedBufferAttribute, B: THREE.InstancedBufferAttribute): void {
  const a = A.array as Float32Array, b = B.array as Float32Array;
  for (let i = 0; i < n; i++) {
    const k = i * PRESS_BOX;
    a[i * 4] = bx[k]; a[i * 4 + 1] = bx[k + 1]; a[i * 4 + 2] = bx[k + 2];
    b[i * 4] = bx[k + 3]; b[i * 4 + 1] = bx[k + 4]; b[i * 4 + 2] = bx[k + 6]; b[i * 4 + 3] = bx[k + 5];
  }
  A.clearUpdateRanges(); A.addUpdateRange(0, n * 4); A.needsUpdate = true;
  B.clearUpdateRanges(); B.addUpdateRange(0, n * 4); B.needsUpdate = true;
}

export interface PressOptions {
  renderer: THREE.WebGLRenderer;
  /** the map's half size (m): Quality.grassPress */
  range: number;
  /** the street life's kit and group, once it runs (null: no street vehicles) */
  life: () => { kit: LifeKit | null; group: THREE.Object3D; ready: boolean; nearVehicles(f: Float32Array, reach: number): number } | null;
  /** the game's vehicles as boxes (PRESS_BOX floats each, at most `cap`), the number written */
  game: (out: Float32Array, cap: number) => number;
  /** the stands' ground round a place (three x, z) within r, at most `cap`, as the two attributes take it: four floats
   *  each for the first, then four each for the second (wasm/accra-trade press_boxes); null: as last given */
  stands?: (x: number, z: number, r: number, cap: number) => Float32Array | null;
}

export class GrassPress {
  readonly u: PressUniforms;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly N: number;
  private readonly size: number;
  private readonly rect = new THREE.Vector4();
  /** the grass field's ground the boxes are tested against (set by grass.ts each frame) */
  readonly ground = { tex: { value: null as THREE.Texture | null }, rect: { value: new THREE.Vector4() } };
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private street: { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; start: THREE.InstancedBufferAttribute; origin: THREE.Vector3 } | null = null;
  private streetMaking = false;
  private readonly gameGeom: THREE.InstancedBufferGeometry;
  private readonly gameA: THREE.InstancedBufferAttribute;
  private readonly gameB: THREE.InstancedBufferAttribute;
  private readonly boxes = new Float32Array(GAME_CAP * PRESS_BOX);
  private readonly gameMesh: THREE.Mesh;
  private gameReady = false;
  /** the stands', as the game's: written when the list changes, some tens of metres on */
  private readonly standGeom = quad();
  private readonly standA = new THREE.InstancedBufferAttribute(new Float32Array(STAND_CAP * 4), 4);
  private readonly standB = new THREE.InstancedBufferAttribute(new Float32Array(STAND_CAP * 4), 4);
  private readonly standMesh: THREE.Mesh;
  private readonly clear = new THREE.Color();
  /** the boxes drawn last frame (the street's records and the game's) */
  readonly st = { street: 0, game: 0, stands: 0, frames: 0 };

  constructor(private readonly o: PressOptions) {
    this.N = Math.max(16, Math.ceil((2 * o.range) / TEXEL / 16) * 16);
    this.size = this.N * TEXEL;
    this.target = new THREE.WebGLRenderTarget(this.N, this.N, {
      type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, generateMipmaps: false,
    });
    this.target.texture.name = 'grass-press';
    this.u = { uPressTex: { value: this.target.texture }, uPressRect: { value: this.rect } };
    memory.add('grass', this.N * this.N);
    this.scene.matrixWorldAutoUpdate = false;
    const common = { uRect: { value: this.rect }, uGField: this.ground.tex, uGRect: this.ground.rect };
    // the game's: two attributes of GAME_CAP boxes, the first `n` written a frame
    const g = this.gameGeom = quad();
    this.gameA = new THREE.InstancedBufferAttribute(new Float32Array(GAME_CAP * 4), 4);
    this.gameB = new THREE.InstancedBufferAttribute(new Float32Array(GAME_CAP * 4), 4);
    for (const a of [this.gameA, this.gameB]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBoxA', this.gameA);
    g.setAttribute('aBoxB', this.gameB);
    this.gameMesh = new THREE.Mesh(g, boxMaterial('grass-press-game', GAME_VERT, common));
    this.gameMesh.frustumCulled = false;
    this.gameMesh.matrixAutoUpdate = false;
    this.gameMesh.visible = false;
    this.scene.add(this.gameMesh);
    this.standGeom.setAttribute('aBoxA', this.standA);
    this.standGeom.setAttribute('aBoxB', this.standB);
    this.standMesh = new THREE.Mesh(this.standGeom, this.gameMesh.material);
    this.standMesh.frustumCulled = false;
    this.standMesh.matrixAutoUpdate = false;
    this.standMesh.visible = false;
    this.scene.add(this.standMesh);
    // (compiled now, used when the first game vehicle comes)
    void this.compile(this.gameMesh).then(() => { this.gameReady = true; });
  }

  /** a draw's program compiled for the map's target (its output differs from the screen's: compiled for another target
   *  it would be compiled again at its first draw) */
  private compile(mesh: THREE.Mesh): Promise<unknown> {
    const r = this.o.renderer, t = r.getRenderTarget();
    r.setRenderTarget(this.target);
    const p = r.compileAsync(mesh, this.cam).catch(() => {});
    r.setRenderTarget(t);
    return p;
  }

  /** the street's draw, once the street life runs: its program compiled first (it draws from then on) */
  private makeStreet(kit: LifeKit, group: THREE.Object3D): void {
    if (this.streetMaking || !kit.veh) return;
    this.streetMaking = true;
    const geom = quad();
    const start = new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9);
    start.setUsage(THREE.DynamicDrawUsage);
    geom.setAttribute('aStart', start);
    const mat = boxMaterial('grass-press-street', STREET_VERT, {
      uRect: { value: this.rect }, uGField: this.ground.tex, uGRect: this.ground.rect,
      uLife: kit.u.uLife, uAlpha: kit.u.uAlpha, uOrigin: { value: group.position }, uHalf: { value: kit.veh.half }, uHalfW: { value: kit.veh.halfW },
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    this.scene.add(mesh);
    void this.compile(mesh).then(() => { this.street = { mesh, geom, start, origin: group.position }; });
  }

  /** A frame while the blades are drawn: the map round (x, z) (three), drawn afresh */
  frame(x: number, z: number): void {
    const life = this.o.life();
    if (life?.ready && life.kit && !this.street) this.makeStreet(life.kit, life.group);
    // the street's vehicles: the run of vehicle records in the snapshot now, as far as the near ones go (they come first)
    let ns = 0;
    const s = this.street;
    if (s) {
      const f = (life?.kit?.u.uLife.value?.image as { data?: Float32Array } | undefined)?.data;
      ns = life?.group.visible && f ? life.nearVehicles(f, this.size * Math.SQRT1_2 + TEXEL) : 0;
      if (ns > 0 && s.start.array[0] !== f![H.vehRun]) { s.start.array[0] = f![H.vehRun]; s.start.needsUpdate = true; }
      s.geom.instanceCount = ns;
      s.mesh.visible = ns > 0;
    }
    // the game's
    let ng = this.gameReady ? this.o.game(this.boxes, GAME_CAP) : 0;
    if (ng > 0) {
      boxesInto(this.boxes, ng, this.gameA, this.gameB);
    } else ng = 0;
    this.gameGeom.instanceCount = ng;
    this.gameMesh.visible = ng > 0;
    // the stands'
    const sb = this.gameReady ? this.o.stands?.(x, z, this.size * 0.72 + 8, STAND_CAP) : null;
    if (sb) {
      const n = sb.length / PRESS_BOX;
      for (const [a, at] of [[this.standA, 0], [this.standB, n * 4]] as const) {
        (a.array as Float32Array).set(sb.subarray(at, at + n * 4));
        a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true;
      }
      this.standGeom.instanceCount = n;
      this.standMesh.visible = n > 0;
    }
    const nt = this.standMesh.visible ? this.standGeom.instanceCount : 0;
    this.st.street = ns; this.st.game = ng; this.st.stands = nt;
    if (ns + ng + nt === 0 || !this.ground.tex.value) { this.rect.w = 0; return; }
    // (on the map's own grid, so that a parked car is drawn into the same texels however the camera moves)
    const h = this.size / 2;
    this.rect.set(Math.round(x / TEXEL) * TEXEL - h, Math.round(z / TEXEL) * TEXEL - h, 1 / this.size, 1);
    const r = this.o.renderer, target = r.getRenderTarget(), alpha = r.getClearAlpha();
    r.getClearColor(this.clear);
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(this.scene, this.cam);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    this.st.frames++;
  }

  /** not drawn (the blades are not): the blades read nothing */
  off(): void { this.rect.w = 0; }

  get gpuBytes(): number { return this.N * this.N; }

  dispose(): void {
    this.target.dispose();
    this.gameGeom.dispose();
    this.standGeom.dispose();
    (this.gameMesh.material as THREE.Material).dispose();
    if (this.street) { this.street.geom.dispose(); (this.street.mesh.material as THREE.Material).dispose(); }
    memory.remove('grass', this.N * this.N);
  }
}
