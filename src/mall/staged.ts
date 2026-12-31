// The mall's buffers and pictures sent to the GPU a little a frame, before anything of it is drawn, and its making spread over frames.
import * as THREE from 'three';
import { Stager } from '../stream/streaming';

/** asked between two pieces of work: waits for the next frame when this one has had its share */
export type Rest = () => Promise<void>;
export const never: Rest = () => Promise.resolve();

export class Slices {
  private t = performance.now();
  private go: (() => void)[] = [];
  constructor(private readonly ms: number) {}
  readonly rest: Rest = async () => {
    if (performance.now() - this.t < this.ms) return;
    await new Promise<void>((r) => { this.go.push(r); }); this.t = performance.now();
  };
  /** the next frame */
  frame(): void { for (const f of this.go.splice(0)) f(); }
}

export class Sending {
  readonly stager = new Stager();
  private readonly list: THREE.BufferAttribute[] = [];
  private readonly art: { t: THREE.Texture; layer: number; of: number }[] = [];
  private readonly kinds: THREE.Object3D[] = [];
  private i = 0; private j = 0; private k = 0;
  /** `asked`: the pictures its materials' programs were given, once these are made */
  constructor(root: THREE.Object3D, private readonly asked: () => Iterable<THREE.Texture>) {
    const seen = new Set<unknown>();
    const put = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null | undefined): void => { if (!a) return; const k = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data : a; if (!seen.has(k)) { seen.add(k); this.list.push(a as THREE.BufferAttribute); } };
    const made = new Set<string>();
    root.traverse((o) => { const m = o as THREE.InstancedMesh; if (!m.geometry) return; for (const q of Array.isArray(m.material) ? m.material : [m.material]) { const key = `${q.uuid},${m.isInstancedMesh === true},${!!m.instanceColor},${m.receiveShadow},${!!m.geometry.attributes.color}`; if (!made.has(key)) { made.add(key); this.kinds.push(o); } } for (const a of Object.values(m.geometry.attributes)) put(a as THREE.BufferAttribute); if (m.isInstancedMesh) { put(m.instanceMatrix); put(m.instanceColor); } });
  }
  private pictures(): void { for (const t of this.asked()) { const c = t as THREE.CompressedArrayTexture, of = c.isCompressedArrayTexture ? (c.image as unknown as { depth: number }).depth : 1; for (let k = 0; k < of; k++) this.art.push({ t, layer: k, of }); } }
  /** up to so many bytes of it with the next frame; true once all of it is there */
  frame(renderer: THREE.WebGLRenderer, most: number, camera: THREE.Camera, scene: THREE.Scene): boolean {
    this.stager.clear();
    // (its programs, a mesh of each kind a frame: linked by the driver on the side, src/render/firstDraws.ts waits for them)
    if (this.k < this.kinds.length) {
      const o = this.kinds[this.k++], seen = o.visible; o.visible = true; const kids = o.children; o.children = []; renderer.compile(o, camera, scene); o.children = kids; o.visible = seen;
      if (this.k === this.kinds.length) this.pictures();
      return false;
    }
    let n = 0;
    while (this.i < this.list.length && n < most) { const a = this.list[this.i++]; this.stager.add(a); n += ((a as unknown as THREE.InterleavedBufferAttribute).data?.array ?? a.array).byteLength; }
    if (n) return false;
    // (one sheet of one picture a frame)
    if (this.j < this.art.length) {
      const { t, layer, of } = this.art[this.j++];
      if (of > 1) (t as THREE.CompressedArrayTexture).addLayerUpdate(layer);
      t.needsUpdate = true; renderer.initTexture(t); return false;
    }
    return true;
  }
}
