import type { Bounds, FrameJson } from '../geo/frame';

/** file: buildings; roads: the pack's road layers (M4), absent where a pack has no roads; walls: compound walls and gates (M5) */
export interface PackInfo { i: number; j: number; file: string; bytes: number; buildings: number; chunks: number; roads?: string; roadBytes?: number; walls?: string; wallBytes?: number }

export interface Manifest {
  version: number;
  generated: string;
  compression: 'gzip';
  frame: FrameJson;
  packGrid: [number, number];
  files: {
    overview: string; terrain: string; places: string; bookmarks: string; landmarks: string; ground: string;
    /** Sentinel-2 ground colour (KTX2): the city as photographed, the ground without roofs and roads, the 40 km ring */
    macro: Record<'carpet' | 'ground' | 'ring' | 'carpetHalf' | 'groundHalf' | 'ringHalf', string>;
  };
  bytes: { overview: number; terrain: number; packs: number; ground: number; roadPacks: number };
  packs: PackInfo[];
  stats: Record<string, unknown>;
  attribution: string[];
}

export interface Place { n: string; t: number; x: number; y: number }

export interface Bookmark {
  id: string;
  name: string;
  x: number;
  y: number;
  heading: number;
  views: Record<'overview' | 'low', { agl: number; back: number }>;
}

export interface Landmark { id: string; name: string; osm: string[]; x: number | null; y: number | null; status: string }

export interface GridInfo { bounds: Bounds; shape: [number, number]; res: number }

export const DATA_ROOT = `${import.meta.env.BASE_URL}data/v1/`;

export async function fetchJson<T>(name: string): Promise<T> {
  const res = await fetch(DATA_ROOT + name);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return (await res.json()) as T;
}
