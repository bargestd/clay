// The ocean (High and Ultra): the gpuocean project's wave model on Accra's sea. Loaded with a dynamic import only when
// the quality's `ocean` is on; Low and Medium keep the flat plane and never fetch this.
// Per frame: two small passes blend scrolled copies of the wave noise into the gravity and capillary wave fields
// (WaveField, as gpuocean's waveField.js), then one camera-centred warped grid is drawn with the material in
// oceanShader.ts. The grid's cell doubles with the camera's height above the sea, so the vertices go where waves can
// still be told apart.
import * as THREE from 'three';
import type { TerrainData } from '../../gen/terrainSampler';
import type { SharedUniforms } from '../materials';
import type { TerrainRenderer } from '../terrain';
import { CAP_LAYERS, FIELD_FRAG, FIELD_VERT, MAX_LAYERS, patchOceanFragment, patchOceanVertex } from './oceanShader';
import type { CapillaryNoise, GravityNoise } from './noise';
import type { WaterAssets, WaterRequest } from './water.worker';
import { seaRingReady } from './seaExtent';
import { seaShow } from './seaParts';

const GRAVITY = 9.81;
/** σ/ρ of water [m³/s²] for the capillary dispersion c = sqrt(g/k + (σ/ρ)k) */
const CAPILLARY_SIGMA_RHO = 7.4e-5;
const CAP_DISPERSION = 1.5;
/** each wave layer is this much shorter than the last; amplitude follows wavelength, so steepness is constant */
const SCALE_RATIO = 0.68;
const DIR_FRACS = [0, 0.9, -0.75, 0.45, -0.35, 0.7, -1, 0.2];
const UV_OFFSETS = [[0.11, 0.63], [0.42, 0.17], [0.78, 0.55], [0.05, 0.91], [0.33, 0.4], [0.66, 0.08], [0.9, 0.77], [0.24, 0.31]];
const CAP_ANGLES = [0.4, -0.8, 1.7];
/** anisotropic ripple directions follow the gravity waves (fractions of the spread): parasitic capillaries */
const CAP_ANISO_FRACS = [0, 0.45, -0.35];
const CAP_SCALES = [1, 0.72, 0.52];
const CAP_UV_OFFSETS = [[0.19, 0.47], [0.61, 0.83], [0.07, 0.29], [0.37, 0.71], [0.83, 0.13], [0.53, 0.59]];
// the wave field: a few copies of the noise scrolling at different speeds, approximating in-band dispersion; the
// crest-parallel drift advances oblique components differently from straight-ahead ones
const COPY_FACTORS = [-0.65, -0.3, 0.1, 0.4, 0.7];
const COPY_FACTORS_Y = [0.5, -0.35, -0.65, 0.2, 0.35];
const COPY_OFFSETS = [[0.13, 0.71], [0.53, 0.29], [0.87, 0.61], [0.31, 0.07], [0.67, 0.43]];
/** the grid reaches this far (the camera's far plane is 90 km) */
const REACH = 95000;
/** cells that grow, from the uniform centre to the edge */
const GROW_CELLS = 96;

/** How the sea looks and moves. The wave, ripple and foam names are gpuocean's panel parameters. */
export interface SeaParams {
  /** longest wave layer (m) and the root-mean-square height of all layers (m) */
  wavelength: number;
  amplitude: number;
  choppiness: number;
  /** direction the waves travel to (degrees clockwise from north) and the fan of the layers about it (degrees) */
  heading: number;
  spread: number;
  dispersion: number;
  lean: number;
  /** ripple slope amplitude, wavelength (m), share that follows the waves, concentration on the wave fronts */
  ripple: number;
  rippleScale: number;
  rippleAniso: number;
  rippleBias: number;
  /** water body: suspended sediment offshore and in the shallows (0..1), the depth by which it has settled (m),
   *  chlorophyll (0..2), reflectance of deep water, green glow under breakers, albedo of wetted ground */
  turbidity: number;
  turbidityShore: number;
  clearDepth: number;
  deep: number;
  chlorophyll: number;
  glow: number;
  wet: number;
  caustics: number;
  /** whitecaps: Jacobian threshold (lower = fewer) and how long foam lasts (s) */
  foam: number;
  foamLife: number;
  foamOpacity: number;
  /** foam plates: tile scale (x 5 m), drift speed, coverage ramp, raft scale, flow streaks */
  noiseScale: number;
  noiseSpeed: number;
  laceLow: number;
  laceHigh: number;
  crestStart: number;
  crestFull: number;
  crestScale: number;
  streaks: number;
  /** shore: swell period (s), height (m), crests per sqrt(m) of depth, depths where it breaks and where it first shows */
  swellPeriod: number;
  swellHeight: number;
  crests: number;
  breakDepth: number;
  swellDepth: number;
  /** rise and fall of the water level at the shore (m; the land is never below 0.4 m), depth the open-sea waves fade
   *  below, foam decay behind a bore */
  swash: number;
  shoalDepth: number;
  boreDecay: number;
  /** slope variance of what no layer carries (sets how sharp the nearest glitter is) */
  micro: number;
}

/** The Gulf of Guinea off Accra: a long south-westerly swell over a light sea-breeze chop, green and silty inshore. */
export const SEA: SeaParams = {
  wavelength: 38, amplitude: 0.3, choppiness: 1.3, heading: 20, spread: 38, dispersion: 1, lean: 0.4,
  ripple: 0.2, rippleScale: 0.5, rippleAniso: 0.8, rippleBias: 0.8,
  turbidity: 0.12, turbidityShore: 0.85, clearDepth: 14, deep: 0.16, chlorophyll: 0.3, glow: 1, wet: 0.62, caustics: 0,   // (no net of light: gpuocean/params.ts)
  foam: 0.5, foamLife: 5, foamOpacity: 1,
  noiseScale: 1, noiseSpeed: 1, laceLow: 0.12, laceHigh: 0.35, crestStart: 0.72, crestFull: 0.97, crestScale: 1, streaks: 0.5,
  swellPeriod: 9, swellHeight: 0.38, crests: 3.3, breakDepth: 2.2, swellDepth: 7, swash: 0.3, shoalDepth: 5, boreDecay: 5,
  micro: 0.0008,
};

export interface OceanOptions {
  renderer: THREE.WebGLRenderer;
  terrain: TerrainRenderer;
  data: TerrainData;
  shared: SharedUniforms;
  /** Earth curvature (1 / 2R, or 0), shared with the terrain */
  curve: { value: number };
  /** 1 High, 2 Ultra */
  level: number;
}

type GlslAssets = WaterAssets & { gravity: GravityNoise; capillary: CapillaryNoise };

/** the scene's sun: the M0 directional light or the lighting upgrade's SunLight (its position is the direction to it) */
export interface SunLike { position: THREE.Vector3; color: THREE.Color; intensity: number }

const fract = (x: number) => x - Math.floor(x);

function halfTexture(data: Uint16Array, w: number, h: number, channels: 1 | 4, repeat: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, w, h, channels === 1 ? THREE.RedFormat : THREE.RGBAFormat, THREE.HalfFloatType);
  tex.internalFormat = channels === 1 ? 'R16F' : 'RGBA16F';
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = channels === 1 ? 2 : 8;
  tex.needsUpdate = true;
  return tex;
}

/** Blend of scrolled copies of the noise, re-rendered every frame (gpuocean src/waveField.js). The noise is
 *  band-limited, so the renderers attenuate each layer by its sampling footprint instead of using mipmaps. */
class WaveField {
  readonly target: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.Camera();
  private readonly copies = COPY_FACTORS.map(() => new THREE.Vector3());
  private readonly phases = COPY_FACTORS.map(() => 0);
  private readonly phasesY = COPY_FACTORS.map(() => 0);

  constructor(size: number, textures: THREE.Texture[]) {
    this.target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    // single-texture noises (capillary) bind the same texture to all copies
    const mat = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: COPY_FACTORS.map((_, i) => textures[i % textures.length]) }, uCopies: { value: this.copies } },
      vertexShader: FIELD_VERT, fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
    });
    this.quad = new THREE.Mesh(geo, mat);
    this.quad.frustumCulled = false;
  }

  /** texFreq: scroll speed in tiles per second matching the texture's dominant wave */
  update(dt: number, texFreq: number, dispersion: number): void {
    const weight = 1 / Math.sqrt(COPY_FACTORS.length);
    for (let i = 0; i < COPY_FACTORS.length; i++) {
      this.phases[i] = fract(this.phases[i] + COPY_FACTORS[i] * dispersion * texFreq * dt);
      this.phasesY[i] = fract(this.phasesY[i] + COPY_FACTORS_Y[i] * dispersion * texFreq * dt);
      this.copies[i].set(COPY_OFFSETS[i][0] - this.phases[i], COPY_OFFSETS[i][1] - this.phasesY[i], weight);
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.setRenderTarget(this.target);
    renderer.render(this.quad, this.cam);
  }
}

/** the material's uniforms; the terrain's own are shared by reference (they are filled in as its data arrives) */
function oceanUniforms(o: OceanOptions, a: GlslAssets, gravity: THREE.Texture, capillary: THREE.Texture, plates: THREE.Texture, layers: number) {
  const c = a.capillary, d = o.data.detail, r = o.data.ring, tu = o.terrain.u, ultra = o.level >= 2;
  return {
    uSnap: { value: new THREE.Vector2() }, uWarp: { value: new THREE.Vector4(1, 1, 1.1, GROW_CELLS) }, uCurv: o.curve,
    uWaveTex: { value: gravity }, uCapTex: { value: capillary },
    uLayA: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector4(1, 0, 1, 0)) },
    uLayB: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector4()) },
    uCapA: { value: Array.from({ length: CAP_LAYERS }, () => new THREE.Vector4(1, 0, 1, 0)) },
    uCapB: { value: Array.from({ length: CAP_LAYERS }, () => new THREE.Vector4()) },
    uNumLayers: { value: layers },
    uWave: { value: new THREE.Vector4() }, uWave2: { value: new THREE.Vector4(c.size, 0, 0, ultra ? 1.6 : 1) }, uLean: { value: new THREE.Vector2() },
    uFoam: { value: new THREE.Vector4() }, uPlates: { value: plates }, uPlate: { value: new THREE.Vector4() }, uPlate2: { value: new THREE.Vector4() },
    uPlateOff: { value: [0, 1, 2].map(() => new THREE.Vector2()) }, uPlateTexels: { value: a.plateSize },
    uBody: { value: new THREE.Vector4() }, uBody2: { value: new THREE.Vector4() }, uCaust: { value: new THREE.Vector4() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunL: { value: new THREE.Vector3() },
    uShore: { value: new THREE.Vector4() }, uShoreAmp: { value: new THREE.Vector4() },
    uBedD: { value: halfTexture(a.bedDetail, d.w, d.h, 1, false) }, uBedR: { value: halfTexture(a.bedRing, r.w, r.h, 1, false) },
    uDebug: { value: 0 },
    // the terrain's own: domain rectangles, the coast field, the photographed ground colour and its grade
    uDRect: tu.uDRect, uRRect: tu.uRRect, uDB: tu.uDB, uRB: tu.uRB, uCoast: tu.uCoast, uCoastR: tu.uCoastR, uCoastB: tu.uCoastB, uCoastBand: tu.uCoastBand, uCoastW: tu.uCoastW,
    uMacC: tu.uMacC, uMacR: tu.uMacR, uMacSat: tu.uMacSat, uMacWarm: tu.uMacWarm,
    uHaze: o.shared.uHaze,
  };
}

export class Ocean {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** look-dev: change and it applies on the next frame */
  readonly params: SeaParams = { ...SEA };
  paused = false;
  readonly gpuBytes: number;
  private readonly layers: number;
  private readonly baseCell: number;
  private readonly linearCells: number;
  private readonly gravity: WaveField;
  private readonly capillary: WaveField;
  private time = 0;
  private cellLevel = -1;
  private readonly phases = new Float64Array(MAX_LAYERS);
  private readonly capPhases = new Float64Array(CAP_LAYERS);
  private readonly u: ReturnType<typeof oceanUniforms>;

  private readonly a: GlslAssets;

  constructor(private readonly o: OceanOptions, assets: WaterAssets) {
    if (!assets.gravity || !assets.capillary) throw new Error('ocean: no wave noise');
    const a = this.a = assets as GlslAssets;
    const ultra = o.level >= 2;
    this.layers = ultra ? 8 : 6;
    // lattice: uniform cells out to linearCells, then GROW_CELLS growing ones each way
    this.baseCell = ultra ? 0.4 : 0.5;
    this.linearCells = ultra ? 144 : 80;
    const n = 2 * (this.linearCells + GROW_CELLS);

    const g = a.gravity, c = a.capillary;
    this.gravity = new WaveField(g.size, g.variants.map((v) => halfTexture(v, g.size, g.size, 4, true)));
    this.capillary = new WaveField(c.size, [halfTexture(c.texels, c.size, c.size, 4, true)]);
    const plates = new THREE.DataArrayTexture(a.plates ?? new Uint8Array(a.plateCount).fill(128), a.plateSize, a.plateSize, a.plateCount);
    plates.format = THREE.RedFormat;
    plates.type = THREE.UnsignedByteType;
    plates.internalFormat = 'R8';
    plates.wrapS = plates.wrapT = THREE.RepeatWrapping;
    plates.minFilter = THREE.LinearMipmapLinearFilter;
    plates.magFilter = THREE.LinearFilter;
    plates.generateMipmaps = true;
    plates.unpackAlignment = 1;
    plates.needsUpdate = true;
    const d = o.data.detail, r = o.data.ring;
    this.gpuBytes = (5 * g.size * g.size + c.size * c.size + g.size * g.size + c.size * c.size) * 8
      + Math.round(a.plateSize * a.plateSize * a.plateCount * 4 / 3) + (d.w * d.h + r.w * r.h) * 2 + (n + 1) * (n + 1) * 12 + n * n * 24;

    this.u = oceanUniforms(o, a, this.gravity.target.texture, this.capillary.target.texture, plates, this.layers);

    const half = n / 2;
    const pos = new Float32Array((n + 1) * (n + 1) * 3);
    for (let iz = 0, p = 0; iz <= n; iz++) for (let ix = 0; ix <= n; ix++, p += 3) { pos[p] = ix - half; pos[p + 2] = iz - half; }
    const idx = new Uint32Array(n * n * 6);
    for (let z = 0, t = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const v0 = z * (n + 1) + x, v1 = v0 + 1, v2 = v0 + n + 1, v3 = v2 + 1;
        idx[t++] = v0; idx[t++] = v2; idx[t++] = v1; idx[t++] = v1; idx[t++] = v2; idx[t++] = v3;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0 }); mat.defines = { ...mat.defines, CLAY_WATER: '' };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = patchOceanVertex(sh.vertexShader);
      sh.fragmentShader = patchOceanFragment(sh.fragmentShader);
    };
    mat.customProgramCacheKey = () => 'ocean-1';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'ocean';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** the wave fields and the uniforms for this frame; `sun` is the light the scene is lit with */
  update(dt: number, camera: THREE.Camera, sun: SunLike): void {
    const p = this.params, u = this.u, g = this.a.gravity, c = this.a.capillary;
    const wdt = this.paused ? 0 : dt;
    this.time += wdt;

    // ---- the grid: the cell doubles with the height above the sea (0.5 m at the beach, 4 m from 400 m up), switched
    // with some hysteresis; the growth is solved so the last ring lands on REACH whatever the cell
    const h = Math.max(camera.position.y, 1) / 50;
    let lvl = this.cellLevel;
    if (lvl < 0) lvl = Math.floor(Math.log2(Math.max(h, 1)));
    while (lvl < 7 && h > 2 ** (lvl + 1) * 1.08) lvl++;
    while (lvl > 0 && h < 2 ** lvl * 0.92) lvl--;
    const cell = this.baseCell * 2 ** lvl;
    if (lvl !== this.cellLevel) {
      this.cellLevel = lvl;
      const want = (REACH - this.linearCells * cell) / cell;
      let lo = 1.0005, hi = 1.6;
      for (let i = 0; i < 48; i++) {
        const mid = 0.5 * (lo + hi);
        if ((mid ** GROW_CELLS - 1) / (mid - 1) < want) lo = mid; else hi = mid;
      }
      u.uWarp.value.set(cell, this.linearCells * cell, 0.5 * (lo + hi), GROW_CELLS);
    }
    const sx = Math.round(camera.position.x / cell) * cell, sz = Math.round(camera.position.z / cell) * cell;
    this.mesh.position.set(sx, 0, sz);
    this.mesh.updateMatrix();
    this.mesh.matrixWorld.copy(this.mesh.matrix);
    u.uSnap.value.set(sx, sz);

    // ---- wave layers: amp_i ∝ λ_i keeps per-layer steepness constant; total variance = amplitude². Scrolls are taken
    // relative to the grid's centre in double precision, so the shader works with small coordinates
    const heading = (p.heading * Math.PI) / 180, dirAngle = Math.atan2(-Math.cos(heading), Math.sin(heading));
    const spread = (p.spread * Math.PI) / 180;
    let sq = 0;
    for (let i = 0; i < this.layers; i++) sq += SCALE_RATIO ** (2 * i);
    const ampNorm = p.amplitude / Math.sqrt(sq);
    let meanX = 0, meanZ = 0;
    for (let i = 0; i < this.layers; i++) {
      const lambda = p.wavelength * SCALE_RATIO ** i, tile = lambda * g.wavesPerTile, invL = 1 / tile, amp = ampNorm * SCALE_RATIO ** i;
      this.phases[i] = fract(this.phases[i] + (Math.sqrt((GRAVITY * lambda) / (2 * Math.PI)) / tile) * wdt);
      const angle = dirAngle + DIR_FRACS[i] * spread, dx = Math.cos(angle), dz = Math.sin(angle);
      meanX += SCALE_RATIO ** (2 * i) * dx;
      meanZ += SCALE_RATIO ** (2 * i) * dz;
      u.uLayA.value[i].set(dx, dz, invL, amp);
      u.uLayB.value[i].set(fract(UV_OFFSETS[i][0] - this.phases[i] + (sx * dx + sz * dz) * invL), fract(UV_OFFSETS[i][1] + (-sx * dz + sz * dx) * invL),
        (amp * g.size * invL) ** 2 * g.slopeVar, 0);
    }
    // the ripple parameter is a slope amplitude; height amplitude = slope * λ / 2π
    const capNorm = p.ripple / Math.sqrt(CAP_SCALES.length) / (2 * Math.PI);
    const isoWeight = Math.sqrt(1 - p.rippleAniso), anisoWeight = Math.sqrt(p.rippleAniso);
    for (let i = 0; i < CAP_LAYERS; i++) {
      const aniso = i >= CAP_ANGLES.length, j = i % CAP_SCALES.length, noise = aniso ? g : c;
      const lambda = p.rippleScale * CAP_SCALES[j], tile = lambda * noise.wavesPerTile, invL = 1 / tile, k = (2 * Math.PI) / lambda;
      this.capPhases[i] = fract(this.capPhases[i] + (Math.sqrt(GRAVITY / k + CAPILLARY_SIGMA_RHO * k) / tile) * wdt);
      // anisotropic parasitic ripples follow the gravity waves; the isotropic wind ripples keep their own directions
      const angle = aniso ? dirAngle + CAP_ANISO_FRACS[j] * spread : CAP_ANGLES[j], dx = Math.cos(angle), dz = Math.sin(angle);
      const amp = capNorm * lambda * (aniso ? anisoWeight : isoWeight);
      u.uCapA.value[i].set(dx, dz, invL, amp);
      u.uCapB.value[i].set(fract(CAP_UV_OFFSETS[i][0] - this.capPhases[i] + (sx * dx + sz * dz) * invL), fract(CAP_UV_OFFSETS[i][1] + (-sx * dz + sz * dx) * invL),
        (amp * noise.size * invL) ** 2 * noise.slopeVar, 0);
    }
    u.uWave.value.set(p.choppiness, 1 / Math.max(p.amplitude, 0.01), g.size * g.dispGradPerTexel, g.size);
    u.uWave2.value.y = p.rippleBias;
    u.uWave2.value.z = (2 * Math.PI) / p.wavelength;
    const meanLen = Math.hypot(meanX, meanZ) || 1;
    u.uLean.value.set((p.lean * meanX) / meanLen, (p.lean * meanZ) / meanLen);

    // ---- foam plates: world-anchored, offsets relative to the grid's centre like the wave layers
    const s = 1 / (5 * p.noiseScale), stretch = 1 + 1.2 * p.streaks;
    const fx = u.uLayA.value[0].x, fz = u.uLayA.value[0].y;
    u.uFoam.value.set(p.foam, p.foamLife, seaShow.foam ? p.foamOpacity : 0, p.micro);
    u.uPlate.value.set(p.laceLow, Math.max(p.laceHigh, p.laceLow + 1e-3), p.crestStart, Math.max(p.crestFull, p.crestStart + 1e-3));
    u.uPlate2.value.set(s, 0.25 * p.noiseSpeed * this.time, stretch, p.crestScale);
    u.uPlateOff.value[0].set(fract(sx * s), fract(sz * s));
    u.uPlateOff.value[1].set(fract(((sx * fx + sz * fz) / stretch) * s), fract((-sx * fz + sz * fx) * s));
    u.uPlateOff.value[2].set(fract((sx * s * 2.2) / p.crestScale), fract((sz * s * 2.2) / p.crestScale));

    u.uBody.value.set(p.turbidity, p.chlorophyll, p.glow, p.wet);
    u.uBody2.value.set(p.turbidityShore, p.clearDepth, p.deep, seaShow.reflections ? 0 : 1);
    u.uCaust.value.set(p.caustics, p.rippleScale / 0.6, this.time, 0);
    u.uShore.value.set(p.crests, this.time / p.swellPeriod, p.breakDepth, p.swellDepth);
    u.uShoreAmp.value.set(p.swellHeight, p.swash, p.shoalDepth, p.boreDecay);
    u.uSunDir.value.copy(sun.position).normalize();
    u.uSunL.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);

    // ---- the wave fields
    const lambda = p.wavelength;
    this.gravity.update(wdt, Math.sqrt((GRAVITY * lambda) / (2 * Math.PI)) / (lambda * g.wavesPerTile), p.dispersion);
    const capK = (2 * Math.PI) / p.rippleScale;
    this.capillary.update(wdt, Math.sqrt(GRAVITY / capK + CAPILLARY_SIGMA_RHO * capK) / (p.rippleScale * c.wavesPerTile), CAP_DISPERSION);
    const r = this.o.renderer, target = r.getRenderTarget();
    this.gravity.render(r);
    this.capillary.render(r);
    r.setRenderTarget(target);
  }

  /** debug views: 0 off, 1 depth, 2 foam coverage / mask / swell phase, 3 lost slope variance / roughness / film, 4 normals */
  set debug(v: number) { this.u.uDebug.value = v; }

  get triangles(): number { return this.mesh.geometry.index!.count / 3; }

  /** the sea bed made again (the sea's extent reshaped: src/render/water/seaExtent.ts), in place */
  setBeds(detail: Uint16Array, ring: Uint16Array): void {
    for (const [t, d] of [[this.u.uBedD.value, detail], [this.u.uBedR.value, ring]] as const) {
      (t.image.data as Uint16Array).set(d);
      t.needsUpdate = true;
    }
  }
}

/** generates the wave noise, decodes the foam plates and the sea bed in a worker, then builds the ocean */
export function createOcean(o: OceanOptions): Promise<Ocean> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./water.worker.ts', import.meta.url), { type: 'module', name: 'water' });
    w.onmessage = (e: MessageEvent<WaterAssets>) => {
      w.terminate();
      try { resolve(new Ocean(o, e.data)); } catch (err) { reject(err); }
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    const base = `${import.meta.env.BASE_URL}water/`;
    const abs = (f: string) => new URL(base + f, location.href).href;
    const { detail, ring, hOffset, hStep } = o.data;
    const req: WaterRequest = {
      plateUrls: ['foam_sparse.jpg', 'foam_mid.jpg', 'foam_dense.jpg'].map(abs),
      detail: { data: detail.data, w: detail.w, h: detail.h, bounds: detail.bounds, res: detail.res },
      ring: { data: ring.data, w: ring.w, h: ring.h, bounds: ring.bounds, res: ring.res }, hOffset, hStep,
    };
    // (its sea bed is made with the sea's extent: src/render/water/seaExtent.ts)
    void seaRingReady().then((seaRing) => w.postMessage({ ...req, seaRing }));
  });
}
