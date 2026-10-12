// Quality presets (docs/ARCHITECTURE.md §8.8). M0 covers the streaming / resolution knobs; M2 adds the render stack.
// Any field can be overridden from the URL for A/B tests: ?q=high&qset=workers:2,uploadMB:1

export type PresetName = 'low' | 'medium' | 'high' | 'ultra';

export interface Quality {
  preset: PresetName;
  pixelRatioCap: number;
  /** building streaming radius (m): grows with height above ground, clamped to [minLoadRadius, maxLoadRadius] */
  minLoadRadius: number;
  maxLoadRadius: number;
  workers: number;
  /** night street-light texture over the detail domain (32 x 20 km), pixels wide */
  nightTexWidth: number;
  /** terrain LOD (M3 A/B): 'cdlod' = quadtree by 3D distance, 'clipmap' = nested rings around the camera */
  terrain: string;
  /** CDLOD: LOD range in grid spacings (>= 128 keeps neighbouring nodes within one LOD) */
  terrainRatio: number;
  /** clipmap: ring half-size in blocks (even) */
  terrainRings: number;
  /** Sentinel-2 ground colour at 20 m instead of 10 m (a quarter of the download and memory) */
  macroHalf: boolean;
  /** ground colour format (M3 A/B): 'ktx2' (GPU-compressed) or 'webp' */
  macroFmt: string;
  /** ground textures splatted within this distance (m): beyond ~0.3 m a pixel their detail is gone, the cost is not
   *  (M3 profile, 1080p: 1200 m cost 0.9 ms a frame at 600 m up for nothing visible) */
  splatFar: number;
  /** splatting (M3 A/B): 'blend' = four 10 m cells height-blended, 'nearest' = the dominant class only */
  splat: string;
  /** anisotropic filtering of the ground and road texture arrays (0 = the GPU's maximum). M3 A/B at street level,
   *  1080p: 16x to 4x took the frame from 3.6 to 2.8 ms, no visible difference (the detail fades with distance) */
  texAniso: number;
  /** GPU upload budget per frame */
  uploadMB: number;
  maxNewMeshesPerFrame: number;
  /** staged uploads (src/stream/streaming.ts `stage`) per second, MB, on top of the budget per frame; 0 = no limit.
   *  Chromium passes vertex data to its GPU process through a 16 MB buffer, and a page that fills it faster than that
   *  process empties it waits there. Twenty landmark models at once (28 MB), uncapped: sent 3 MB or 1 MB a frame, one
   *  frame of 0.33 to 0.85 s where the total passed 16 MB; sent at about 14 MB a second, none. With the frame rate
   *  capped the wait is shorter (0.17 s, once in three). Whether this rate is low enough on a busy GPU is not settled
   *  (docs/worklog/m5-session.md, 12 Oct 2026). The first 8 MB go at once, so one model (6.5 MB at most) never waits.
   *  The same on every preset: it is the browser's buffer, not the machine's speed */
  stageRateMB: number;
  antialias: boolean;
  /** road surfaces + decals within this radius (m), while the camera is below roadMaxAgl */
  roadRadius: number;
  roadMaxAgl: number;
  /** street detail (kerbs, sidewalks, drains, props) within this 3D distance (m) */
  lod0Radius: number;
  /** road texture arrays: 'uastc' (7 MB albedo), 'etc1s' (1.8 MB) or 'none' (flat colours) */
  roadTex: string;
  /** M5 buildings: straight-skeleton roofs, eaves, parapets, class-driven shaders, compound walls and gates, building
   *  detail; and with `hero` the authored ones. On High and Ultra since 10 Oct 2026 (Kobina); Low and Medium keep the
   *  M0 shells. `?m5=0|1` overrides at any quality (the building packs serve both) */
  m5: boolean;
  /** M5 authored buildings (faithful recreations, src/hero) instead of the procedural ones; needs `m5` */
  hero: boolean;
  /** authored buildings' small parts (mullions, frames, sills, rails) within this distance (m); beyond, the glass
   *  shader draws the mullion lines */
  heroDetailR: number;
  /** lighting upgrade (PLAN §4 later task 1, M2 pulled forward): sun shadows, AO, bloom, tone mapping and grade in a
   *  post chain (src/render/lighting). On High and Ultra since 8 Oct 2026 (accepted); `?light=0|1` overrides */
  light: boolean;
  /** sun shadow cascades (0 = none), each a square tile of `shadowRes` texels, out to `shadowFar` m at street level
   *  (farther with height) */
  shadowCascades: number;
  shadowRes: number;
  shadowFar: number;
  /** street and rooftop props cast shadows too */
  shadowProps: boolean;
  /** ambient occlusion (N8AO): 0 off, 1 half resolution, 2 full */
  ao: number;
  /** reflection probe for the authored glass: cube face size (0 = sky-only environment) */
  probeRes: number;
  /** screen-space reflections on the authored glass (Ultra) */
  ssr: boolean;
  /** bloom on the night lights */
  bloom: boolean;
  /** anti-aliasing in the post chain: 'fxaa', 'smaa', 'msaa' (4x scene buffer: resolving its depth for the AO costs
   *  ~3 ms on Apple GPUs through ANGLE), 'none'. Lighting A/B, 8 Oct, 1080p: FXAA 10.8 ms, SMAA 17.1, MSAA 16.1 a frame */
  aa: string;
  /** the sky: 'off' = the M0 gradient dome; 'low' | 'medium' | 'high' | 'ultra' = the volumetric sky (src/sky: physically
   *  based atmosphere and raymarched clouds) at that march quality. Needs `light` (it draws into the post chain's HDR
   *  buffer); `?sky=0|1` overrides */
  sky: string;
  /** the volumetric sky's internal resolution relative to the drawing buffer (its cloud march is most of its cost
   *  and scales with it; the sky is soft, and the city's edges against it stay at full resolution) */
  skyScale: number;
  /** road wear (graphics pass, 11 Oct 2026): asphalt drawn in each road's own coordinates (wheel paths, lane-centre
   *  oil, long and transverse cracks, alligator cracking, repair patches and trenches, potholes, dust towards the edges)
   *  and kerbs as precast kerbstones. 0 off (the M4 look), 1 on, 2 with close-range relief (crack and patch edges
   *  shaded from a height field). `?wear=0|1|2` overrides */
  roadWear: number;
  /** the sea: 0 the flat M0 plane; 1 a GLSL ocean after gpuocean's wave model (src/render/water), only ever by
   *  request (`?qset=ocean:1`); 2 gpuocean itself, on WebGPU next to the game and composited into the post chain
   *  (src/render/gpuocean). Where 2 cannot run (no WebGPU in the browser, `light` off) the plane stays and the HUD
   *  says why: it never falls back to 1. With 2 the inland water (lagoons, the reservoir, rivers) is gpuocean's too;
   *  otherwise the terrain paints it */
  ocean: number;
  /** gpuocean's frame size relative to the drawing buffer (it is laid over the scene with a linear filter) */
  oceanScale: number;
}

const PRESETS: Record<PresetName, Quality> = {
  low: {
    preset: 'low', pixelRatioCap: 1.5, minLoadRadius: 1800, maxLoadRadius: 3200, workers: 2, nightTexWidth: 1536,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: true, macroFmt: 'ktx2', splatFar: 300, splat: 'blend', texAniso: 4,
    uploadMB: 1, maxNewMeshesPerFrame: 2, stageRateMB: 12, antialias: true,
    roadRadius: 1200, roadMaxAgl: 1200, lod0Radius: 260, roadTex: 'etc1s', m5: false, hero: false, heroDetailR: 250,
    light: false, shadowCascades: 1, shadowRes: 1024, shadowFar: 400, shadowProps: false, ao: 0, probeRes: 0, ssr: false, bloom: false, aa: 'fxaa', sky: 'off', skyScale: 0.75,
    ocean: 0, oceanScale: 0.5,
    roadWear: 0,
  },
  medium: {
    preset: 'medium', pixelRatioCap: 1.5, minLoadRadius: 2000, maxLoadRadius: 4500, workers: 3, nightTexWidth: 2048,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 400, splat: 'blend', texAniso: 4,
    uploadMB: 2, maxNewMeshesPerFrame: 4, stageRateMB: 12, antialias: true,
    roadRadius: 1800, roadMaxAgl: 1500, lod0Radius: 350, roadTex: 'etc1s', m5: false, hero: false, heroDetailR: 300,
    light: false, shadowCascades: 2, shadowRes: 2048, shadowFar: 800, shadowProps: false, ao: 1, probeRes: 0, ssr: false, bloom: true, aa: 'fxaa', sky: 'off', skyScale: 0.75,
    ocean: 0, oceanScale: 0.5,
    roadWear: 0,
  },
  high: {
    preset: 'high', pixelRatioCap: 1.75, minLoadRadius: 2300, maxLoadRadius: 6000, workers: 4, nightTexWidth: 3072,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 500, splat: 'blend', texAniso: 4,
    uploadMB: 3, maxNewMeshesPerFrame: 6, stageRateMB: 12, antialias: true,
    roadRadius: 2400, roadMaxAgl: 1800, lod0Radius: 450, roadTex: 'etc1s', m5: true, hero: true, heroDetailR: 450,
    light: true, shadowCascades: 3, shadowRes: 2048, shadowFar: 1200, shadowProps: true, ao: 1, probeRes: 256, ssr: false, bloom: true, aa: 'fxaa', sky: 'medium', skyScale: 0.75,
    ocean: 2, oceanScale: 0.75,
    roadWear: 1,
  },
  ultra: {
    preset: 'ultra', pixelRatioCap: 2, minLoadRadius: 2600, maxLoadRadius: 8000, workers: 6, nightTexWidth: 4096,
    terrain: 'cdlod', terrainRatio: 192, terrainRings: 8, macroHalf: false, macroFmt: 'ktx2', splatFar: 800, splat: 'blend', texAniso: 8,
    uploadMB: 4, maxNewMeshesPerFrame: 8, stageRateMB: 12, antialias: true,
    roadRadius: 3200, roadMaxAgl: 2500, lod0Radius: 600, roadTex: 'uastc', m5: true, hero: true, heroDetailR: 800,
    light: true, shadowCascades: 4, shadowRes: 2048, shadowFar: 1600, shadowProps: true, ao: 2, probeRes: 512, ssr: true, bloom: true, aa: 'fxaa', sky: 'high', skyScale: 0.75,
    ocean: 2, oceanScale: 1,
    roadWear: 2,
  },
};

export function defaultPreset(): PresetName {
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}

export function getQuality(params = new URLSearchParams(location.search)): Quality {
  const name = params.get('q') as PresetName | null;
  const q: Quality = { ...PRESETS[name && name in PRESETS ? name : defaultPreset()] };
  q.workers = Math.min(q.workers, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
  if (params.has('m5')) q.m5 = params.get('m5') === '1';
  if (params.has('hero')) q.hero = params.get('hero') === '1';
  if (params.has('light')) q.light = params.get('light') === '1';
  if (params.has('wear')) q.roadWear = Math.max(0, Math.min(2, Number(params.get('wear')) || 0));
  if (params.has('sky')) q.sky = params.get('sky') === '0' ? 'off' : q.sky === 'off' ? 'medium' : q.sky;
  const overrides = params.get('qset');
  if (overrides) {
    for (const kv of overrides.split(',')) {
      const [k, v] = kv.split(':');
      if (k && v !== undefined && k in q) {
        const cur = (q as unknown as Record<string, unknown>)[k];
        (q as unknown as Record<string, unknown>)[k] = typeof cur === 'number' ? Number(v) : typeof cur === 'boolean' ? v === '1' || v === 'true' : v;
      }
    }
  }
  return q;
}
