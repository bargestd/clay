// Sun shadows (PLAN §4 later task 1, ARCHITECTURE §8.3). three r186's SunLight addon is one light whose cascades share
// one depth atlas and are sampled by the built-in shader chunks, so every MeshStandardMaterial in the scene (terrain,
// roads, procedural and authored buildings, props) receives shadows with no per-material setup. It ships with two
// cascades; CityShadow extends it to N (a square atlas of tiles), places the splits by the camera's height above ground
// (nothing is closer than the roofs below from the air), and scales the depth and normal offsets with each cascade's
// texel size. The cascade fitting (bounding sphere per slice, snapped to the texel grid, ceiling raised towards the
// sun so casters behind the camera still cast) follows three's SunLightShadow (MIT).
// Staggered updates: the city does not move, so a cascade's depth stays valid as long as its sphere still covers its
// slice. The nearest cascade is re-rendered every frame and the farther ones take turns (only their atlas tiles are
// cleared, through the shadow map's scissor); fits carry a margin for a frame or two of camera motion.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';

/** The fields of LightShadow / SunLightShadow that the renderer reads (not in the typings). */
interface ShadowInternals {
  _cameras: THREE.OrthographicCamera[];
  _matrices: THREE.Matrix4[];
  _frustums: THREE.Frustum[];
  _cascadeSplits: number[];
  /** per cascade (begin, end, fade start, texel size in metres) view depths; w is ours (the stock chunk ignores it) */
  _cascadeData: THREE.Vector4[];
  _viewportCount: number;
  _viewports: THREE.Vector4[];
  _frameExtents: THREE.Vector2;
  _updateMatrix(cam: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, viewport?: THREE.Vector4): void;
}

const _orient = new THREE.Matrix4(), _viewToLight = new THREE.Matrix4();
const _dir = new THREE.Vector3(), _up = new THREE.Vector3(), _center = new THREE.Vector3(), _c = new THREE.Vector3();
const _nearCorners = [0, 1, 2, 3].map(() => new THREE.Vector3());
const _slice = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3());

/** a surface is looked up at most this many texels off itself (`sunOut` in the patched chunk below: 2.2 across the light, or 0.8 x 2.1 along a wall's normal) */
const PUSHED = 2.2;

export class CityShadow extends SunLightShadow {
  /** nearest view depth that can hold geometry (m), set each frame from the height above ground */
  nearHint = 0;
  /** last cascade's far end (m) */
  far = 1200;
  /** share of logarithmic vs uniform split placement */
  lambda = 0.7;
  /** share of each cascade's depth that blends into the next */
  fade = 0.12;
  /** depth offset in texels of the cascade */
  biasTexels = 1.5;
  /** re-render the far cascades in turns (see the header) */
  stagger = true;
  /** called as the renderer starts each cascade's face (index of the cascade), e.g. to leave small casters out of the
   *  far cascades, where they are under a texel */
  onCascade: ((cascade: number) => void) | null = null;
  /** seen from in a building: the nearest and the far ones take turns, one a frame */
  calm = false;
  /** whether a cascade as it was last drawn no longer holds for this frame (a caster was left out whose shadow may show now): all are drawn again */
  stale: ((cascade: number) => boolean) | null = null;
  /** a frame went by without them: all are drawn at the next */
  skipped = false;
  private span = 1;
  /** the cascades re-rendered this frame, and whether the renderer's shadow pass is under way */
  private chosen: number[] = [];
  private rendering = false;
  private frameNo = 0;
  private flagNeedsUpdate = false;
  private readonly lastPos = new THREE.Vector3(Infinity, 0, 0);
  private readonly lastQuat = new THREE.Quaternion();
  private readonly lastDir = new THREE.Vector3();

  constructor(readonly cascades: number) {
    super();
    this.ends = new Float32Array(cascades * 3);
    const S = this as unknown as ShadowInternals;
    S._cameras = []; S._matrices = []; S._frustums = []; S._cascadeData = []; S._viewports = [];
    S._cascadeSplits = new Array(cascades + 1).fill(0);
    // (three or four can stand closer together near by: at street level High's first ends at about 85 m, not 125, its
    // texels 9 cm, not 13, for the same number of texels drawn)
    if (cascades > 2) this.lambda = 0.8;
    for (let i = 0; i < cascades; i++) {
      S._cameras.push(new THREE.OrthographicCamera());
      S._matrices.push(new THREE.Matrix4());
      S._frustums.push(new THREE.Frustum());
      S._cascadeData.push(new THREE.Vector4());
      S._viewports.push(new THREE.Vector4());
    }
    S._viewportCount = cascades;
    // square tiles keep three's PCF kernel round (it sizes the disk by the atlas width only)
    const cols = Math.ceil(Math.sqrt(cascades));
    S._frameExtents.set(cols, Math.ceil(cascades / cols));
  }

  /** view depths where the cascades end (for the debug overlay and stats) */
  get splits(): number[] { return (this as unknown as ShadowInternals)._cascadeSplits; }

  private anyStale(n: number): boolean { for (let i = 1; i < n; i++) if (this.stale!(i)) return true; return false; }
  /** frames between two drawings of a far cascade */
  get turns(): number { return this.stagger && this.cascades > 2 ? (this.calm ? 2 : 1) * (this.cascades - 1) : 1; }
  /** three numbers a cascade (m): the view depths it is read between, and how far off a shadow's soft edge is read. `slice` has been called for this frame's camera */
  readonly ends: Float32Array;

  /** the splits and each cascade's stretch of the view for this camera, `nearHint` and `far` */
  slice(cam: THREE.PerspectiveCamera): void {
    const S = this as unknown as ShadowInternals, n = this.cascades, near = Math.max(cam.near, Math.min(this.nearHint, this.far * 0.5)), far = Math.max(near * 2, this.far), sp = S._cascadeSplits;
    // splits: from the nearest possible geometry to `far`, blending logarithmic and uniform placement
    sp[0] = near;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      sp[i] = this.lambda * near * Math.pow(far / near, t) + (1 - this.lambda) * (near + (far - near) * t);
    }
    sp[n] = far;
    // (the corners of the view off its middle, at a depth of 1)
    const pe = cam.projectionMatrix.elements, wide = 1 / (pe[0] * pe[0]) + 1 / (pe[5] * pe[5]), res = this.mapSize.x * (1 - 2 * Math.min(0.25, (Math.ceil(this.radius) + 2) / this.mapSize.x));
    for (let i = 0; i < n; i++) {
      const d0 = i === 0 ? near : S._cascadeData[i - 1].z, d1 = sp[i + 1];
      S._cascadeData[i].set(i === 0 ? -1e10 : d0, d1, d1 - this.fade * (d1 - sp[i]), S._cascadeData[i].w);
      // (the filter's radius, a texel for its own blending and the push off the surface, in texels of the tile as `updateMatrices` makes it, a tenth over)
      this.ends[i * 3] = i === 0 ? 0 : d0; this.ends[i * 3 + 1] = d1;
      this.ends[i * 3 + 2] = (this.radius + PUSHED + 1) * 1.1 * 2 * Math.sqrt(d1 * d1 * wide + (d1 - d0) * (d1 - d0) * 0.25) / res;
    }
  }

  /** Before the frame's render (the renderer's shadow pass follows): picks the cascades to re-render and limits the
   *  atlas clear to their tiles. Jumps of the camera or the sun re-render all of them. */
  beginFrame(camera: THREE.Camera, sunDir: THREE.Vector3): void {
    const n = this.cascades, S = this as unknown as ShadowInternals;
    const jump = camera.position.distanceTo(this.lastPos) > 60 || camera.quaternion.angleTo(this.lastQuat) > 0.12 || !sunDir.equals(this.lastDir);
    this.lastPos.copy(camera.position); this.lastQuat.copy(camera.quaternion); this.lastDir.copy(sunDir);
    const all = !this.stagger || n < 3 || !this.map || jump || this.skipped || (this.stale !== null && this.anyStale(n)); this.skipped = false;
    const cols = S._frameExtents.x;
    if (all) this.chosen = Array.from({ length: n }, (_, i) => i);
    else if (this.calm) this.chosen = [this.frameNo & 1 ? 1 + ((this.frameNo >> 1) % (n - 1)) : 0];
    else {
      // tile 0 and one far tile that shares its row or column, so the two form one scissor rectangle
      const k = 1 + (this.frameNo % (n - 1));
      const sameLine = (a: number, b: number) => a % cols === b % cols || Math.floor(a / cols) === Math.floor(b / cols);
      const mate = sameLine(0, k) ? 0 : [...Array(n).keys()].find((j) => j !== k && sameLine(j, k))!;
      this.chosen = [Math.min(mate, k), Math.max(mate, k)];
    }
    this.frameNo++;
    this.rendering = true;
    const map = this.map;
    if (map) {
      map.scissorTest = !all;
      if (!all) {
        const tx = this.mapSize.x, ty = this.mapSize.y;
        const x0 = Math.min(...this.chosen.map((i) => i % cols)), x1 = Math.max(...this.chosen.map((i) => i % cols));
        const y0 = Math.min(...this.chosen.map((i) => Math.floor(i / cols))), y1 = Math.max(...this.chosen.map((i) => Math.floor(i / cols)));
        map.scissor.set(x0 * tx, y0 * ty, (x1 - x0 + 1) * tx, (y1 - y0 + 1) * ty);
      }
    }
  }

  // during the renderer's shadow pass the faces are the chosen cascades; the lights (set up after it) see all of them
  override getViewportCount(): number { return this.rendering ? this.chosen.length : this.cascades; }
  override getCamera(face = 0): THREE.OrthographicCamera {
    const i = this.rendering ? this.chosen[face] : face;
    if (this.rendering) this.onCascade?.(i);
    return (this as unknown as ShadowInternals)._cameras[i];
  }
  override getViewport(face: number): THREE.Vector4 { return (this as unknown as ShadowInternals)._viewports[this.rendering ? this.chosen[face] : face]; }
  override getFrustum(face = 0): THREE.Frustum { return (this as unknown as ShadowInternals)._frustums[this.rendering ? this.chosen[face] : face]; }
  // WebGLShadowMap clears this flag right after its face loop: the end of this frame's shadow pass
  // @ts-expect-error accessor over the base class's data property
  override get needsUpdate(): boolean { return this.flagNeedsUpdate; }
  override set needsUpdate(v: boolean) {
    this.flagNeedsUpdate = v;
    if (!v && this.rendering) { this.rendering = false; this.onCascade?.(-1); }
  }

  override updateMatrices(light: THREE.Light, viewCamera?: THREE.Camera): void {
    const cam = viewCamera as THREE.PerspectiveCamera | undefined;
    if (!cam || !cam.isPerspectiveCamera) return;
    const S = this as unknown as ShadowInternals;
    const n = this.cascades, cols = S._frameExtents.x;
    const inset = Math.min(0.25, (Math.ceil(this.radius) + 2) / this.mapSize.x);
    for (let i = 0; i < n; i++) S._viewports[i].set((i % cols) + inset, Math.floor(i / cols) + inset, 1 - 2 * inset, 1 - 2 * inset);
    if (!this.rendering) this.chosen = Array.from({ length: n }, (_, i) => i);
    const res = this.mapSize.x * (1 - 2 * inset);

    this.slice(cam);
    const sp = S._cascadeSplits, near = sp[0], far = sp[n];

    _dir.setFromMatrixPosition(light.matrixWorld).negate().normalize();
    _up.set(0, 1, 0);
    if (Math.abs(_up.dot(_dir)) > 0.99) _up.set(0, 0, 1);
    _orient.lookAt(_center.set(0, 0, 0), _dir, _up);
    _viewToLight.copy(_orient).transpose().multiply(cam.matrixWorld);
    // view-space corners at the camera's near plane; a corner at depth d is that corner times d / near
    const inv = cam.projectionMatrixInverse;
    for (let i = 0; i < 4; i++) _nearCorners[i].set(i === 0 || i === 1 ? 1 : -1, i === 0 || i === 3 ? 1 : -1, -1).applyMatrix4(inv);
    const nz = -_nearCorners[0].z;
    // the caster ceiling: the highest frustum point towards the sun, plus one shadow range so casters behind and above
    // the camera still cast into the view. One depth span for every cascade, so the depth offset is a single scale.
    let ceil = -Infinity, floorZ = Infinity;
    for (let i = 0; i < 4; i++) {
      for (const d of [near, far]) {
        const z = _c.copy(_nearCorners[i]).multiplyScalar(d / nz).applyMatrix4(_viewToLight).z;
        ceil = Math.max(ceil, z);
        floorZ = Math.min(floorZ, z);
      }
    }
    ceil += far;
    const shadowNear = 1;
    this.span = ceil - floorZ + 2 * shadowNear;
    this.bias = -this.biasTexels / this.span;      // scaled per cascade by its texel size in the patched chunk

    // (the selection ranges of every cascade are this frame's: `slice`); fits only for the cascades re-rendered now (the others
    // keep the matrix their depth was rendered with, and a sphere with room for the motion since)
    for (const i of this.chosen) {
      const d0 = i === 0 ? near : S._cascadeData[i - 1].z;
      const d1 = sp[i + 1];
      _center.set(0, 0, 0);
      for (let j = 0; j < 4; j++) {
        _slice[j * 2].copy(_nearCorners[j]).multiplyScalar(d0 / nz).applyMatrix4(_viewToLight);
        _slice[j * 2 + 1].copy(_nearCorners[j]).multiplyScalar(d1 / nz).applyMatrix4(_viewToLight);
        _center.add(_slice[j * 2]).add(_slice[j * 2 + 1]);
      }
      _center.multiplyScalar(1 / 8);
      let r2 = 0;
      for (let j = 0; j < 8; j++) r2 = Math.max(r2, _slice[j].distanceToSquared(_center));
      // radius in 2% steps: the texel size changes in steps while climbing, not every frame (no crawling edges)
      let radius = (Math.sqrt(r2) * (this.stagger ? 1.05 : 1)) / (1 - 1 / res);
      radius = Math.pow(1.02, Math.ceil(Math.log(radius) / Math.log(1.02)));
      const texel = (2 * radius) / res;
      _center.x = Math.round(_center.x / texel) * texel;
      _center.y = Math.round(_center.y / texel) * texel;
      S._cascadeData[i].w = texel;
      _center.z = ceil + shadowNear;
      _center.applyMatrix4(_orient);
      const sc = S._cameras[i];
      sc.position.copy(_center);
      sc.quaternion.setFromRotationMatrix(_orient);
      sc.left = -radius; sc.right = radius; sc.top = radius; sc.bottom = -radius;
      sc.near = shadowNear;
      sc.far = this.span;
      sc.updateProjectionMatrix();
      sc.updateMatrixWorld();
      S._updateMatrix(sc, S._matrices[i], S._frustums[i], S._viewports[i]);
    }
  }
}

/** Patches the sun shadow chunk for `cascades` cascades and per-cascade offsets. Call before any program compiles. */
export function patchSunShadowChunk(cascades: number): void {
  const key = 'shadowmap_pars_fragment' as const;
  let s = THREE.ShaderChunk[key];
  const swaps: [string, string][] = [
    ['#define SUN_LIGHT_CASCADES 2', `#define SUN_LIGHT_CASCADES ${cascades}`],
    ['vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );',
      'vec3 shadowWorldPosition = vSunShadowWorldPosition.xyz;'],
    ['sunLightShadow.shadowBias,\n', 'sunLightShadow.shadowBias * cascade.w * SUN_DEPTH,\n'],
    ['sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition',
      // (a wall under a high sun is lit at a slant that takes the filter's outer taps, a texel and a half out, into the wall
      // itself: it shaded itself in scallops a texel apart, seen on a plain wall behind Laboma 22 Dec 2026. A wall's point
      // is moved out by twice the ground's share; the ground keeps its own, or shadows would come away from what casts them)
      'sunShadowMatrix[ cascadeOffset + i ] * vec4( shadowWorldPosition + sunOut * cascade.w, 1.0 )'],
    // (SUN_FLAT: a material whose normals are its faces' own, the landmarks' and buildings'. Pulled 1.5 texels towards the
    // sun, as leaves and people need, the top of a wall came out above the thin roof on it: a saw-tooth band of light a
    // foot high under every eave, seen in the beach bars 22 Dec 2026. Such a face is moved across the light instead, by
    // what the filter needs at its slant, which leaves its depth as it is, and pulled by under half a texel; never by
    // more in all than the others are)
    ['float viewDepth = vSunShadowWorldPosition.w;', `float viewDepth = vSunShadowWorldPosition.w;
#ifdef SUN_FLAT
	#define SUN_DEPTH 0.27
	vec3 sunAx = normalize( vec3( sunShadowMatrix[ shadowIndex * SUN_LIGHT_CASCADES ][ 0 ].z, sunShadowMatrix[ shadowIndex * SUN_LIGHT_CASCADES ][ 1 ].z, sunShadowMatrix[ shadowIndex * SUN_LIGHT_CASCADES ][ 2 ].z ) );
	float sunCos = dot( vSunShadowWorldNormal, sunAx ), sunSin = sqrt( max( 1.0 - sunCos * sunCos, 1e-4 ) ), sunC = abs( sunCos );
	vec3 sunOut = ( vSunShadowWorldNormal - sunCos * sunAx ) * ( max( 0.0, min( 2.2 - 0.4 * sunC / sunSin, ( sunLightShadow.shadowNormalBias * ( 2.1 - 1.1 * abs( vSunShadowWorldNormal.y ) ) + 1.1 * sunC ) / sunSin ) ) / sunSin );
#else
	#define SUN_DEPTH 1.0
	vec3 sunOut = vSunShadowWorldNormal * ( sunLightShadow.shadowNormalBias * ( 2.1 - 1.1 * abs( vSunShadowWorldNormal.y ) ) );
#endif`],
    // (three turns its five taps by a noise of the pixel, made for a temporal AA: without one every soft edge was a net of
    // single pixels, seen on the beach terraces 22 Dec 2026. Five taps set as a turned square and its middle, a texel or
    // less apart along every edge, are smooth by themselves, and save the ten sines a lookup)
    ['float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'radius *= 0.9;'],
    ...[[0, 0], [1, 0.5], [-0.5, 1], [-1, -0.5], [0.5, -1]].map(([x, y], i): [string, string] =>
      [`vogelDiskSample( ${i}, 5, phi ) * radius, shadowCoord.z`, `vec2( ${x.toFixed(1)}, ${y.toFixed(1)} ) * radius, shadowCoord.z`]),
  ];
  for (const [a, b] of swaps) {
    if (s.includes(b)) continue;     // (done already)
    if (!s.includes(a) && !s.includes(b)) throw new Error(`sun shadow chunk changed: "${a.slice(0, 40)}…" not found`);
    s = s.replace(a, b);
  }
  THREE.ShaderChunk[key] = s;
}

export function createSun(cascades: number, mapSize: number): SunLight {
  patchSunShadowChunk(cascades);
  const sun = new SunLight(0xffffff, 1);
  const shadow = new CityShadow(cascades);
  shadow.mapSize.set(mapSize, mapSize);
  shadow.radius = 1.6;
  shadow.normalBias = 0.8;           // texels of the cascade, along the surface normal
  sun.shadow = shadow;
  sun.castShadow = cascades > 0;
  return sun;
}
