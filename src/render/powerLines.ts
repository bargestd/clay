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

/** a power line placed in the editor, as world.json keeps it: its middle (local m), its direction (radians from east,
 *  anticlockwise), so many poles at an interval (m), their height (m; the city's pole is 9.2) */
export interface PowerLinePlace {
  id: string; name?: string;
  x: number; y: number; turn: number;
  poles: number; interval: number; height: number;
  timber?: boolean;
  hidden?: boolean;
}

/** the city's pole: its height, and its wires (offset across the line, height on the pole, sag a metre of span) */
const POLE_H = 9.2;
const WIRES = [[0.62, 8.62, 0.022], [-0.62, 8.62, 0.025], [0, 7.4, 0.032]] as const;
const BLOCK = 500;

/** where a line's poles stand (local m), in order */
export function polesOf(l: PowerLinePlace): [number, number][] {
  const n = Math.max(2, Math.round(l.poles)), c = Math.cos(l.turn), s = Math.sin(l.turn), out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = -((n - 1) * l.interval) / 2 + i * l.interval;
    out.push([l.x + c * t, l.y + s * t]);
  }
  return out;
}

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

  /** the lines to draw (made at once: a few hundred poles are a few hundred matrices) */
  set(list: readonly PowerLinePlace[]): void {
    this.last = [...list];
    const byBlock = new Map<string, PowerLinePlace[]>();
    for (const l of list) {
      if (l.hidden) continue;
      const k = `${Math.floor(l.x / BLOCK)},${Math.floor(l.y / BLOCK)}`;
      let a = byBlock.get(k);
      if (!a) byBlock.set(k, (a = []));
      a.push(l);
    }
    // out of the scene with the old batches and back with the new: the lighting forgets the one and flags the other
    this.group.removeFromParent();
    for (const b of this.batches) for (const o of b.objects) {
      this.group.remove(o);
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else (o as THREE.LineSegments).geometry.dispose();
    }
    this.batches = [];
    this.owners = new Map();
    let bytes = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const [k, lines] of byBlock) {
      const [bx, by] = k.split(',').map(Number), objects: THREE.Object3D[] = [];
      for (const timber of [false, true]) {
        const ls = lines.filter((l) => !!l.timber === timber);
        const n = ls.reduce((a, l) => a + Math.max(2, Math.round(l.poles)), 0);
        if (!n) continue;
        const mesh = new THREE.InstancedMesh(this.pole[timber ? 1 : 0], this.props.material, n);
        // (an instance colour, as the city's props have: the same program)
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
        const ids: string[] = [];
        let i = 0;
        for (const l of ls) {
          // the cross-arm across the line
          q.setFromAxisAngle(up, l.turn + Math.PI / 2);
          s.set(1, l.height / POLE_H, 1);
          for (const [x, y] of polesOf(l)) {
            mesh.setMatrixAt(i++, m.compose(p.set(x, this.terrain.heightAt(x, y), -y), q, s));
            ids.push(l.id);
          }
        }
        mesh.computeBoundingSphere();
        mesh.matrixAutoUpdate = false;
        mesh.name = 'props';
        this.owners.set(mesh, ids);
        objects.push(mesh);
        bytes += n * 76;
      }
      // the wires: three conductors and the low-voltage line, between each pole and the next, as the city's cables
      const pos: number[] = [];
      for (const l of lines) {
        const ps = polesOf(l), sc = l.height / POLE_H, nx = -Math.sin(l.turn), ny = Math.cos(l.turn);
        for (let k2 = 0; k2 + 1 < ps.length; k2++) {
          const [x0, y0] = ps[k2], [x1, y1] = ps[k2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
          const h0 = this.terrain.heightAt(x0, y0), h1 = this.terrain.heightAt(x1, y1);
          for (const [off, top, sagF] of WIRES) {
            const sag = sagF * len;
            let px = 0, py = 0, pz = 0;
            for (let sg = 0; sg <= 8; sg++) {
              const f = sg / 8, x = x0 + (x1 - x0) * f + nx * off, y = y0 + (y1 - y0) * f + ny * off;
              const z = h0 + (h1 - h0) * f + top * sc - sag * 4 * f * (1 - f);
              if (sg) pos.push(px, pz, -py, x, z, -y);
              px = x; py = y; pz = z;
            }
          }
        }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeBoundingSphere();
        const w = new THREE.LineSegments(g, this.cableMat);
        w.name = `cables_placed_${bx}_${by}`;
        w.matrixAutoUpdate = false;
        objects.push(w);
        bytes += pos.length * 4;
      }
      for (const o of objects) this.group.add(o);
      this.batches.push({ objects, x: (bx + 0.5) * BLOCK, z: -(by + 0.5) * BLOCK });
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
