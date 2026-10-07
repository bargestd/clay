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
  /** painted ground texture size for the detail domain (32 x 20 km) */
  groundTexWidth: number;
  /** terrain mesh: one vertex every `terrainStride` heightmap samples (31.25 m each) */
  terrainStride: number;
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
}

const PRESETS: Record<PresetName, Quality> = {
  low: {
    preset: 'low', pixelRatioCap: 1.5, minLoadRadius: 1800, maxLoadRadius: 3200, workers: 2, groundTexWidth: 2048,
    terrainStride: 2, uploadMB: 1, maxNewMeshesPerFrame: 2, antialias: true,
    roadRadius: 1200, roadMaxAgl: 1200, lod0Radius: 260, roadTex: 'etc1s',
  },
  medium: {
    preset: 'medium', pixelRatioCap: 1.5, minLoadRadius: 2000, maxLoadRadius: 4500, workers: 3, groundTexWidth: 4096,
    terrainStride: 2, uploadMB: 2, maxNewMeshesPerFrame: 4, antialias: true,
    roadRadius: 1800, roadMaxAgl: 1500, lod0Radius: 350, roadTex: 'etc1s',
  },
  high: {
    preset: 'high', pixelRatioCap: 1.75, minLoadRadius: 2300, maxLoadRadius: 6000, workers: 4, groundTexWidth: 6144,
    // terrainStride 2: M0 A/B, the 31 m mesh was 1.5 M of 2.6 M triangles on screen and ~2 ms GPU; M3 brings terrain LOD
    terrainStride: 2, uploadMB: 3, maxNewMeshesPerFrame: 6, antialias: true,
    roadRadius: 2400, roadMaxAgl: 1800, lod0Radius: 450, roadTex: 'etc1s',
  },
  ultra: {
    preset: 'ultra', pixelRatioCap: 2, minLoadRadius: 2600, maxLoadRadius: 8000, workers: 6, groundTexWidth: 8192,
    terrainStride: 1, uploadMB: 4, maxNewMeshesPerFrame: 8, antialias: true,
    roadRadius: 3200, roadMaxAgl: 2500, lod0Radius: 600, roadTex: 'uastc',
  },
};

export function defaultPreset(): PresetName {
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}

export function getQuality(params = new URLSearchParams(location.search)): Quality {
  const name = params.get('q') as PresetName | null;
  const q: Quality = { ...PRESETS[name && name in PRESETS ? name : defaultPreset()] };
  q.workers = Math.min(q.workers, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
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
