// Export GLB: Clay's exportSceneGLTF (flight-sim src/sculptor/io/exportGltf.ts: three's GLTFExporter, binary, only
// what is visible) on the isolated blocks (or the block in the middle of the view), so a piece of the city can go to
// Blender and come back. The game's shaders do not travel, so what goes is shapes and colours: the ground under the
// blocks (a 4 m grid of the game's heights, which the GPU makes and the scene does not hold), the city's buildings,
// walls, roads and street detail of those blocks with their vertex colours, the hand-built models standing there, the
// street furniture there, and what the editor placed (assets, power lines, tunnels, drawn roads and bridges). It is
// centred on the blocks' middle at the ground there; the file's name carries that origin (`…-o<x>_<y>_<z>.glb`, local
// metres) so a model imported back from it (Assets → Import) stands where it came from.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { viewCentre } from './modules/drawnRoads';

/** the city's streamed objects of a block, by name (src/stream/layers.ts) */
const BLOCK_OBJECT = /^(chunk|hero|heroglass|herodetail|hdetail|bdetail|walls|roads|detail)_(\d+)_(\d+)$/;
/** what the editor placed: drawn whole when it crosses the blocks */
const PLACED = new Set(['placed_assets', 'power_lines', 'struct_tunnels', 'drawn_roads']);
const GRID = 4;

function blocksToExport(): string[] {
  const s = useEditor.getState();
  if (s.isolated.length) return [...s.isolated];
  const f = host().frame, c = viewCentre();
  const ci = Math.floor((c.x - f.detail[0]) / f.chunk), cj = Math.floor((-c.z - f.detail[1]) / f.chunk);
  return [`${ci},${cj}`];
}

/** a plain copy of a mesh for the file, in the export's frame: its shape, its normals, its vertex colours if it has
 *  them (as bytes or floats), one standard material of its colour */
function plainCopy(src: THREE.Mesh, toExport: THREE.Matrix4, mats: Map<string, THREE.Material>): THREE.Mesh | null {
  const g0 = src.geometry, pos = g0.getAttribute('position');
  if (!pos || pos.count === 0) return null;
  const g = g0.getAttribute('aFA') ? unpackFaces(g0 as THREE.InstancedBufferGeometry) : new THREE.BufferGeometry();
  if (!g0.getAttribute('aFA')) {
    g.setAttribute('position', (pos as THREE.BufferAttribute).clone());
    const col = g0.getAttribute('color') ?? g0.getAttribute('aCol');
    if (col && (col.itemSize === 3 || col.itemSize === 4)) g.setAttribute('color', (col as THREE.BufferAttribute).clone());
    if (g0.index) g.setIndex(g0.index.clone());
  }
  if (!g.getAttribute('position')?.count) return null;
  g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toExport, src.matrixWorld));
  g.computeVertexNormals();
  const srcMat = (Array.isArray(src.material) ? src.material[0] : src.material) as THREE.MeshStandardMaterial;
  const hex = srcMat?.color ? srcMat.color.getHexString() : 'cccccc', vc = !!g.getAttribute('color');
  const key = `${hex}-${vc}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshStandardMaterial({ color: vc ? 0xffffff : `#${hex}`, vertexColors: vc, roughness: 0.85, side: THREE.DoubleSide })));
  const out = new THREE.Mesh(g, m);
  out.name = src.name;
  return out;
}

/** the authored buildings' packed faces (src/render/heroMaterial.ts heroFaceGeometry: each instance a quad, its four
 *  corners and colour per instance, made in the shader) as plain quads */
function unpackFaces(g0: THREE.InstancedBufferGeometry): THREE.BufferGeometry {
  const A = g0.getAttribute('aFA'), B = g0.getAttribute('aFB'), C = g0.getAttribute('aFC'), D = g0.getAttribute('aFD'), col = g0.getAttribute('aCol');
  const n = Math.min(A.count, Number.isFinite(g0.instanceCount) ? g0.instanceCount : A.count);
  const pos = new Float32Array(n * 12), cols = new Uint8Array(n * 16), idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    [A, B, C, D].forEach((at, k) => { pos[i * 12 + k * 3] = at.getX(i); pos[i * 12 + k * 3 + 1] = at.getY(i); pos[i * 12 + k * 3 + 2] = at.getZ(i); });
    for (let k = 0; k < 4; k++) for (let c = 0; c < 4; c++) cols[i * 16 + k * 4 + c] = col ? Math.round((c < 3 ? [col.getX(i), col.getY(i), col.getZ(i)][c] : 1) * 255) : 200;
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** an instanced mesh's instances inside the box, as an instanced mesh of the file (EXT_mesh_gpu_instancing) */
function instancesIn(src: THREE.InstancedMesh, box: THREE.Box3, toExport: THREE.Matrix4, mats: Map<string, THREE.Material>): THREE.InstancedMesh | null {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), keep: THREE.Matrix4[] = [];
  for (let i = 0; i < src.count; i++) {
    src.getMatrixAt(i, m);
    m.premultiply(src.matrixWorld);
    p.setFromMatrixPosition(m);
    if (box.containsPoint(p)) keep.push(new THREE.Matrix4().multiplyMatrices(toExport, m));
  }
  if (!keep.length) return null;
  const one = plainCopy(new THREE.Mesh(src.geometry, src.material), new THREE.Matrix4(), mats);
  if (!one) return null;
  const out = new THREE.InstancedMesh(one.geometry, one.material, keep.length);
  keep.forEach((k, i) => out.setMatrixAt(i, k));
  out.name = src.name;
  return out;
}

/** the blocks as a GLB, downloaded; returns the file's name */
export async function exportBlocksGlb(): Promise<string> {
  const h = host(), f = h.frame, keys = blocksToExport();
  const rect = keys.map((k) => k.split(',').map(Number)).reduce((r, [ci, cj]) => [Math.min(r[0], ci), Math.min(r[1], cj), Math.max(r[2], ci), Math.max(r[3], cj)], [Infinity, Infinity, -Infinity, -Infinity]);
  const x0 = f.detail[0] + rect[0] * f.chunk, y0 = f.detail[1] + rect[1] * f.chunk, x1 = f.detail[0] + (rect[2] + 1) * f.chunk, y1 = f.detail[1] + (rect[3] + 1) * f.chunk;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = h.terrain.heightAt(cx, cy);
  // the export's frame: the blocks' middle at the ground there (three's axes: X east, Y up, Z south)
  const toExport = new THREE.Matrix4().makeTranslation(-cx, -cz, cy);
  const box = new THREE.Box3(new THREE.Vector3(x0, -1e4, -y1), new THREE.Vector3(x1, 1e4, -y0));
  const root = new THREE.Group(), mats = new Map<string, THREE.Material>();
  root.name = `accra_${keys.join('_')}`;
  root.userData = { accraOrigin: { x: cx, y: cy, z: cz }, blocks: keys };

  // the ground: the game's heights on a 4 m grid
  const nx = Math.round((x1 - x0) / GRID) + 1, ny = Math.round((y1 - y0) / GRID) + 1, pos = new Float32Array(nx * ny * 3), idx: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * GRID, y = y0 + j * GRID, o = (j * nx + i) * 3;
    pos[o] = x - cx; pos[o + 1] = h.terrain.heightAt(x, y) - cz; pos[o + 2] = -(y - cy);
    if (i + 1 < nx && j + 1 < ny) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gg.setIndex(idx);
  gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0x9c8b6e, roughness: 1 }));
  ground.name = 'ground';
  root.add(ground);

  const keySet = new Set(keys);
  h.scene.updateMatrixWorld(true);
  for (const o of h.scene.children) {
    if (!o.visible) continue;
    const bm = BLOCK_OBJECT.exec(o.name);
    const ours = bm ? keySet.has(`${bm[2]},${bm[3]}`) : PLACED.has(o.name) || o.name.startsWith('landmark_') || o.name === 'props';
    if (!ours) continue;
    o.traverseVisible((x) => {
      const mesh = x as THREE.Mesh;
      if (!mesh.isMesh) return;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const im = instancesIn(mesh as THREE.InstancedMesh, box, toExport, mats);
        if (im) root.add(im);
        return;
      }
      // (a whole object of another block, or a hand-built model elsewhere: only what stands in these blocks)
      if (!bm) {
        mesh.geometry.computeBoundingSphere();
        const c = mesh.geometry.boundingSphere!.center.clone().applyMatrix4(mesh.matrixWorld);
        if (!box.containsPoint(c) && !PLACED.has(o.name)) return;
      }
      const copy = plainCopy(mesh, toExport, mats);
      if (copy) root.add(copy);
    });
  }

  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const data = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true }) as ArrayBuffer;
  const name = `accra-${keys.join('_').replace(/,/g, '-')}-o${cx.toFixed(1)}_${cy.toFixed(1)}_${cz.toFixed(1)}.glb`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  for (const c of root.children) (c as THREE.Mesh).geometry?.dispose();
  for (const m of mats.values()) m.dispose();
  gg.dispose();
  return name;
}

/** the origin an exported file's name carries (local metres), if it has one */
export function exportOrigin(fileName: string): { x: number; y: number; z: number } | null {
  const m = /-o(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)(?:\s*\(\d+\))?\.gl(?:b|tf)$/i.exec(fileName);
  return m ? { x: +m[1], y: +m[2], z: +m[3] } : null;
}
