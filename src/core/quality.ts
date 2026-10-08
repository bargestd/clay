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
  antialias: boolean;
  /** road surfaces + decals within this radius (m), while the camera is below roadMaxAgl */
  roadRadius: number;
  roadMaxAgl: number;
  /** street detail (kerbs, sidewalks, drains, props) within this 3D distance (m) */
  lod0Radius: number;
  /** road texture arrays: 'uastc' (7 MB albedo), 'etc1s' (1.8 MB) or 'none' (flat colours) */
  roadTex: string;
  /** M5 authored buildings (faithful recreations, src/hero) instead of the procedural ones; needs ?m5=1 */
  hero: boolean;
  /** authored buildings' small parts (mullions, frames, sills, rails) within this distance (m); beyond, the glass
   *  shader draws the mullion lines */
  heroDetailR: number;
}

const PRESETS: Record<PresetName, Quality> = {
  low: {
    preset: 'low', pixelRatioCap: 1.5, minLoadRadius: 1800, maxLoadRadius: 3200, workers: 2, nightTexWidth: 1536,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: true, macroFmt: 'ktx2', splatFar: 300, splat: 'blend', texAniso: 4,
    uploadMB: 1, maxNewMeshesPerFrame: 2, antialias: true,
    roadRadius: 1200, roadMaxAgl: 1200, lod0Radius: 260, roadTex: 'etc1s', hero: false, heroDetailR: 250,
  },
  medium: {
    preset: 'medium', pixelRatioCap: 1.5, minLoadRadius: 2000, maxLoadRadius: 4500, workers: 3, nightTexWidth: 2048,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 400, splat: 'blend', texAniso: 4,
    uploadMB: 2, maxNewMeshesPerFrame: 4, antialias: true,
    roadRadius: 1800, roadMaxAgl: 1500, lod0Radius: 350, roadTex: 'etc1s', hero: false, heroDetailR: 300,
  },
  high: {
    preset: 'high', pixelRatioCap: 1.75, minLoadRadius: 2300, maxLoadRadius: 6000, workers: 4, nightTexWidth: 3072,
    terrain: 'cdlod', terrainRatio: 128, terrainRings: 6, macroHalf: false, macroFmt: 'ktx2', splatFar: 500, splat: 'blend', texAniso: 4,
    uploadMB: 3, maxNewMeshesPerFrame: 6, antialias: true,
    roadRadius: 2400, roadMaxAgl: 1800, lod0Radius: 450, roadTex: 'etc1s', hero: true, heroDetailR: 450,
  },
  ultra: {
    preset: 'ultra', pixelRatioCap: 2, minLoadRadius: 2600, maxLoadRadius: 8000, workers: 6, nightTexWidth: 4096,
    terrain: 'cdlod', terrainRatio: 192, terrainRings: 8, macroHalf: false, macroFmt: 'ktx2', splatFar: 800, splat: 'blend', texAniso: 8,
    uploadMB: 4, maxNewMeshesPerFrame: 8, antialias: true,
    roadRadius: 3200, roadMaxAgl: 2500, lod0Radius: 600, roadTex: 'uastc', hero: true, heroDetailR: 800,
  },
};

export function defaultPreset(): PresetName {
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}

export function getQuality(params = new URLSearchParams(location.search)): Quality {
  const name = params.get('q') as PresetName | null;
  const q: Quality = { ...PRESETS[name && name in PRESETS ? name : defaultPreset()] };
  q.workers = Math.min(q.workers, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
  if (params.has('hero')) q.hero = params.get('hero') === '1';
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
