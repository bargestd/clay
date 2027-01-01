// The truck that carries stairs up to the jumbo's door: Kobina's model from the drive, through the remesher (tools/airport/truckpack.py), its stairs as high as that door. One stands on the apron.
//
// Cost (Quality.plane, as the aircraft it serves): 3 draws (the truck, its cab's panes, the rams under its platform), 2,400 triangles, two pictures of 2048 x 1024. Nothing is worked out in a frame.
import * as THREE from 'three';
import { loadKtx2 } from '../render/ktx2';
import { memory } from '../stream/memory';

/** at `east`, `north`, `up`, its front along +x; null where the model is not here */
export async function truck(renderer: THREE.WebGLRenderer, aniso: number, at: { east: number; north: number; up: number }): Promise<THREE.Group | null> {
  const base = `${import.meta.env.BASE_URL}models/airport/truck`;
  try {
    const [b, art] = await Promise.all([fetch(`${base}.bin`).then((r) => { if (!r.ok) throw new Error(`truck.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(renderer, [`${base}.ktx2`, `${base}_n.ktx2`], { color: [true, false], aniso })]), v = new DataView(b);
    if (v.getUint32(0, true) !== 0x314b5254) throw new Error('truck.bin: not one'); // ('TRK1')
    let o = 4; const read = (): THREE.BufferGeometry => {
      const n = v.getUint32(o, true), i = v.getUint32(o + 4, true), g = new THREE.BufferGeometry(); o += 8;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.slice(o, o + n * 12)), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.slice(o + n * 12, o + n * 16)), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b.slice(o + n * 16, o + n * 20)), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o + n * 20, o + n * 20 + i * 2)), 1));
      o += n * 20 + ((i * 2 + 3) & ~3); memory.add('airport truck', n * 20 + i * 2); return g;
    };
    memory.add('airport truck', art.gpuBytes); const g = new THREE.Group(); g.name = 'boarding truck';
    const painted = new THREE.MeshStandardMaterial({ map: art.textures[0], normalMap: art.textures[1], roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }), glass = new THREE.MeshStandardMaterial({ color: 0x0c1216, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    // (the platform stands a metre higher than it was made: four square rams from the bed to under it)
    const rams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1, 0.14), new THREE.MeshStandardMaterial({ color: 0xa9afb4, roughness: 0.35, metalness: 0.4 }), 4), m = new THREE.Matrix4(), foot = 0.95;
    [[-0.62, 0.9], [0.66, 0.9], [-0.62, -0.5], [0.66, -0.5]].forEach(([x, z], k) => { const top = z > 0 ? 3.55 : 2.25; rams.setMatrixAt(k, m.makeScale(1, top - foot, 1).setPosition(x, (top + foot) / 2, z)); });
    for (const k of [new THREE.Mesh(read(), painted), new THREE.Mesh(read(), glass), rams]) { k.castShadow = k.receiveShadow = true; g.add(k); }
    g.position.set(at.east, at.up, -at.north); g.rotation.y = Math.PI / 2; g.updateMatrixWorld(true); return g;
  } catch (e) { console.warn('the boarding truck is not here:', e); return null; }
}
