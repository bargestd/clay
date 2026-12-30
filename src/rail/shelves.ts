// What stands on a station's shelves, as pictures (Kobina, 30 Dec 2026, on the vending machine: "we can make an octahedral imposter of the things in it all arranged and shot,
// like we did for the super market. since it won't be used"): the machine's, and the shop's four racks behind its counter. The supermarket's own way (src/mall/racks.ts): the packets
// and bottles taken from five sides, with their depth, and the eye's ray followed to what the picture says is there. Taken by tools/train/shelfshot.mjs.
// Cost: 8 triangles a shelf and one draw for them all, where there were 52,000; six to fourteen reads a pixel of a shelf, and nothing where none is seen.
import * as THREE from 'three';
import { loadKtx2 } from '../render/ktx2';
import { memory } from '../stream/memory';
import { early, rackBox, rackMaterial } from '../mall/racks';

/** the ways they are taken from (what is round them stops what is further), a picture's pixels, and how far down they are looked into */
export const SHELF_VIEWS = [-50, -26, 0, 26, 50], SHELF_CELL: [number, number] = [448, 832], SHELF_TILT = (10 * Math.PI) / 180;
/** one, as station.rs `shows` has it: its foot's back edge (east, north, up on the station), the way it is turned, how wide, deep and high; then its light */
export const shelfAt = (s: number[]): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(s[3]).setPosition(s[0], s[2], -s[1]);

/** all of a station's shelves in one mesh; `full`: the pictures at their full size */
export async function shelves(renderer: THREE.WebGLRenderer, full: boolean, all: number[][]): Promise<THREE.InstancedMesh> {
  early(renderer.getContext() as WebGL2RenderingContext);
  const B = `${import.meta.env.BASE_URL}models/train/shelves`, tag = full ? '' : '_small', art = await loadKtx2(renderer, [`${B}${tag}.ktx2`, `${B}_in${tag}.ktx2`], { aniso: 4, color: [true, false] }), n = all.length;
  const s = new Float32Array(n * 8); all.forEach((q, i) => { s.set([q[4], q[5], q[6], i], i * 4); s.set([Math.cos(SHELF_TILT), Math.sin(SHELF_TILT)], (n + i) * 4); }); const sizes = new THREE.DataTexture(s, n, 2, THREE.RGBAFormat, THREE.FloatType); sizes.needsUpdate = true;
  const m = new THREE.InstancedMesh(rackBox(), rackMaterial(sizes, { colour: art.textures[0], inside: art.textures[1] }, SHELF_VIEWS, SHELF_CELL), n), g = m.geometry;
  g.setAttribute('aDesign', new THREE.InstancedBufferAttribute(Float32Array.from(all, (_, i) => i), 1)); g.setAttribute('aLight', new THREE.InstancedBufferAttribute(Uint8Array.from(all.flatMap((q) => [...q.slice(7, 10), 0])), 4, true)); all.forEach((q, i) => m.setMatrixAt(i, shelfAt(q)));
  memory.add('trains', art.gpuBytes); return m;
}
