// Tunnels placed in the editor (Clay's Tunnel, flight-sim src/sculptor/modules/tunnels: a bore along its own X with a
// floor and a portal frame at each end, in one of five finishes), drawn as Clay draws one, made with three's
// geometries, but all tunnels merged into one vertex-coloured mesh: one draw however many. Clay lights the bore with
// point lights; here none (a real light a lamp is a loop over every pixel: the game's night lights are emissive), so
// the bore is lit by the day and the street lights' pools. Saved in world.json `tunnels`; with none nothing is made.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { place } from './placeWorker';
import type { TunnelArrays } from '../gen/place/tunnels';

/** a tunnel as world.json keeps it: its bore's middle (local m, y north; z the bore's centre height), its direction
 *  (radians from east, anticlockwise), finish and size (m) */
export interface TunnelPlace {
  id: string; name?: string;
  x: number; y: number; z: number; turn: number;
  type: string; length: number; width: number; height: number;
  hidden?: boolean;
}

export { TUNNEL_TYPES } from '../gen/place/tunnels';

export class Tunnels {
  readonly mesh: THREE.Mesh;
  /** whose triangles are whose (picking) */
  private owners: TunnelArrays['owners'] = [];
  private bytes = 0;
  private readonly rc = (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r; })();

  constructor(private readonly scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
    this.mesh.name = 'struct_tunnels';
    this.mesh.matrixAutoUpdate = false;
  }

  /** the tunnels to draw: made in the place worker (src/gen/place/tunnels.ts), wrapped here; a newer list replaces one
   *  on its way */
  private asked = 0;
  set(list: readonly TunnelPlace[]): void {
    const mine = ++this.asked;
    void place<TunnelArrays | null>({ type: 'tunnels', list: [...list] }).then((a) => { if (mine === this.asked) this.show(a); })
      .catch((e: unknown) => console.error('tunnels', e));
  }

  private show(a: TunnelArrays | null): void {
    const g = new THREE.BufferGeometry();
    if (a) {
      g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      g.setAttribute('color', new THREE.BufferAttribute(a.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
    }
    this.owners = a?.owners ?? [];
    g.boundingSphere = a ? new THREE.Sphere(new THREE.Vector3(a.sphere[0], a.sphere[1], a.sphere[2]), a.sphere[3]) : new THREE.Sphere();
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    // out of the scene and back: the lighting flags it a caster as the city's structures
    this.mesh.removeFromParent();
    if (a) this.scene.add(this.mesh);
    memory.remove('tunnels', this.bytes);
    this.bytes = a ? a.pos.byteLength + a.normal.byteLength + a.col.byteLength + a.index.byteLength : 0;
    memory.add('tunnels', this.bytes);
  }

  /** the tunnel a ray meets first */
  tunnelAt(ray: THREE.Ray): { id: string; distance: number } | null {
    if (!this.mesh.parent) return null;
    this.rc.ray.copy(ray);
    const hit = this.rc.intersectObject(this.mesh, false)[0];
    if (!hit || hit.faceIndex == null) return null;
    const f = hit.faceIndex, o = this.owners.find((x) => f >= x.first && f < x.first + x.count);
    return o ? { id: o.id, distance: hit.distance } : null;
  }
}
