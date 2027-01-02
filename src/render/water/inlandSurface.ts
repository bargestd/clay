// Inland water's surface where gpuocean does not draw it (Low and Medium, a browser without WebGPU). There the terrain
// paints the water on its own ground, and that ground is the bed now (pipeline terrain.py inland_depth: it falls away
// from the bank), below the water's surface. So each body's surface is laid flat at its level over it: its outline
// (data water.json; as the editor reshaped it, world.json `cityWater`; a lake drawn in the editor, `water`), all of
// them one merged mesh: one draw, a few thousand triangles, in the painted water's colour. Made after the city is
// flyable (main.ts); the editor makes its geometry again from the outlines as they are edited (surfaceGeometry).
import * as THREE from 'three';
import type { WorldEditsData } from '../../data/worldEdits';
import { freshRings } from './plainFresh';

interface CityBody { osm: string; level: number; ring: [number, number][] }

/** the bodies' surfaces as one mesh (null: none could be made) */
export async function inlandSurface(dataRoot: string, edits: WorldEditsData, colour: THREE.Vector4): Promise<THREE.Mesh | null> {
  const r = await fetch(`${dataRoot}water.json`);
  if (!r.ok) return null;
  const { bodies } = (await r.json()) as { bodies: CityBody[] };
  const edited = new Map((edits.cityWater ?? []).map((c) => [c.osm, c]));
  const rings: { ring: [number, number][]; level: number }[] = [];
  for (const b of bodies) {
    const e = edited.get(b.osm);
    if (e?.hidden) continue;
    // (its surface: 0.3 m under its shore's level, as the pipeline laid it)
    rings.push(e ? { ring: e.pts, level: e.level } : { ring: b.ring, level: b.level - 0.3 });
  }
  for (const w of edits.water ?? []) if (!w.hidden && w.shape === 'lake' && w.pts.length >= 3) rings.push({ ring: w.pts, level: w.level });
  const g = surfaceGeometry(rings);
  if (!g) return null;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(colour.x, colour.y, colour.z, THREE.LinearSRGBColorSpace), roughness: 0.45, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide }); mat.defines = { ...mat.defines, CLAY_WATER: '' };
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'inland_surface';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** the surfaces of these outlines, each flat at its level, as one geometry (null: none) */
export function surfaceGeometry(rings: readonly { ring: readonly (readonly [number, number])[]; level: number }[]): THREE.BufferGeometry | null {
  freshRings(rings);
  const pos: number[] = [], idx: number[] = [];
  for (const { ring, level } of rings) {
    if (ring.length < 3) continue;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
    let tris: number[][];
    try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { continue; }
    const base = pos.length / 3;
    for (const [x, y] of ring) pos.push(x, level, -y);
    for (const t of tris) idx.push(base + t[0], base + t[2], base + t[1]);
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
