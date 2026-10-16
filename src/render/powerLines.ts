// Power lines placed in the editor (Clay's Power Line: a straight run of poles along its own X, so many at an interval,
// wires sagging between them), drawn with the city's own: its utility pole (src/render/props.ts, concrete or timber,
// instanced with the street furniture's material, so its program is the props' and nothing new is compiled) and its
// overhead cables (the street detail's cable material: three conductors on the cross-arm and the low-voltage line
// below, with the city's sag). Per 500 m block: one instanced draw a pole kind and one draw of wires, dropped beyond
// Quality.powerLines and culled by the frustum. Saved in world.json `powerLines`; with none nothing is made or drawn.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';
import { memory } from '../stream/memory';
import { utilityPole, type Props } from './props';
import { place } from './placeWorker';
import type { LinesBlock } from '../gen/place/lines';

const BLOCK = 500;

/** a power line placed in the editor, as world.json keeps it: its middle (local m), its direction (radians from east,
 *  anticlockwise), so many poles at an interval (m), their height (m; the city's pole is 9.2). Drawn since 16 Oct 2026,
 *  `pts` is its line (local m): a pole on each corner, the others no further apart than the interval (src/gen/place/
 *  lines.ts polesAlong); without it, a straight run of `poles` along `turn` */
export interface PowerLinePlace {
  id: string; name?: string;
  x: number; y: number; turn: number;
  poles: number; interval: number; height: number;
  pts?: [number, number][];
  timber?: boolean;
  hidden?: boolean;
}

export { polesOf } from '../gen/place/lines';

interface Batch { objects: THREE.Object3D[]; x: number; z: number }

export class PowerLines {
  readonly group = new THREE.Group();
  private readonly pole: [THREE.BufferGeometry, THREE.BufferGeometry];
  private batches: Batch[] = [];
  private owners = new Map<THREE.InstancedMesh, string[]>();
  private last: PowerLinePlace[] = [];
  private bytes = 0;
  private rc = (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r; })();

  constructor(private readonly scene: THREE.Scene, private readonly props: Props, private readonly cableMat: THREE.Material,
    private readonly terrain: TerrainSampler, public range: number) {
    this.group.name = 'power_lines';
    this.group.matrixAutoUpdate = false;
    this.pole = [utilityPole(false, false).geometry(), utilityPole(true, false).geometry()];
    for (const g of this.pole) g.computeBoundingSphere();
  }

  /** the lines to draw: made in the place worker (src/gen/place/lines.ts: the poles' matrices and the wires), wrapped
   *  here; a newer list replaces one on its way */
  private asked = 0;
  set(list: readonly PowerLinePlace[]): void {
    this.last = [...list];
    const mine = ++this.asked;
    void place<LinesBlock[]>({ type: 'lines', list: this.last }).then((blocks) => { if (mine === this.asked) this.show(blocks); })
      .catch((e: unknown) => console.error('power lines', e));
  }

  private show(blocks: LinesBlock[]): void {
    // out of the scene with the old batches and back with the new: the lighting forgets the one and flags the other
    this.group.removeFromParent();
    for (const b of this.batches) for (const o of b.objects) {
      this.group.remove(o);
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else (o as THREE.LineSegments).geometry.dispose();
    }
    this.batches = [];
    this.owners = new Map();
    let bytes = 0;
    for (const blk of blocks) {
      const objects: THREE.Object3D[] = [];
      for (const pl of blk.poles) {
        const n = pl.ids.length;
        const mesh = new THREE.InstancedMesh(this.pole[pl.timber ? 1 : 0], this.props.material, n);
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(pl.m, 16);
        // (an instance colour, as the city's props have: the same program)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(pl.sphere[0], pl.sphere[1], pl.sphere[2]), pl.sphere[3]);
        mesh.matrixAutoUpdate = false;
        mesh.name = 'props';
        this.owners.set(mesh, pl.ids);
        objects.push(mesh);
        bytes += n * 76;
      }
      if (blk.wires) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(blk.wires, 3));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(blk.wsphere[0], blk.wsphere[1], blk.wsphere[2]), blk.wsphere[3]);
        const w = new THREE.LineSegments(g, this.cableMat);
        w.name = `cables_placed_${blk.bx}_${blk.by}`;
        w.matrixAutoUpdate = false;
        objects.push(w);
        bytes += blk.wires.byteLength;
      }
      for (const o of objects) this.group.add(o);
      this.batches.push({ objects, x: (blk.bx + 0.5) * BLOCK, z: -(blk.by + 0.5) * BLOCK });
    }
    if (this.group.children.length) this.scene.add(this.group);
    memory.remove('powerlines', this.bytes);
    memory.add('powerlines', (this.bytes = bytes));
    this.lastX = NaN;
  }

  /** the same lines again (the ground under them changed) */
  rebuild(): void { if (this.last.length) this.set(this.last); }

  private lastX = NaN;
  private lastZ = NaN;
  /** the blocks' batches in range of the camera (a few times a second; only after 25 m of travel) */
  update(cam: THREE.Vector3): void {
    if (!this.batches.length || (Math.abs(cam.x - this.lastX) < 25 && Math.abs(cam.z - this.lastZ) < 25)) return;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    for (const b of this.batches) {
      const on = Math.hypot(b.x - cam.x, b.z - cam.z) - BLOCK * 0.71 < this.range;
      for (const o of b.objects) o.visible = on;
    }
  }

  /** the line whose pole a ray meets first */
  lineAt(ray: THREE.Ray): { id: string; distance: number } | null {
    if (!this.group.parent) return null;
    this.rc.ray.copy(ray);
    const meshes = this.group.children.filter((c) => c.visible && (c as THREE.InstancedMesh).isInstancedMesh);
    const hit = this.rc.intersectObjects(meshes, false)[0];
    if (!hit || hit.instanceId == null) return null;
    const id = this.owners.get(hit.object as THREE.InstancedMesh)?.[hit.instanceId];
    return id ? { id, distance: hit.distance } : null;
  }
}
