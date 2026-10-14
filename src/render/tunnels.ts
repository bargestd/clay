// Tunnels placed in the editor (Clay's Tunnel, flight-sim src/sculptor/modules/tunnels: a bore along its own X with a
// floor and a portal frame at each end, in one of five finishes), drawn as Clay draws one, made with three's
// geometries, but all tunnels merged into one vertex-coloured mesh: one draw however many. Clay lights the bore with
// point lights; here none (a real light a lamp is a loop over every pixel: the game's night lights are emissive), so
// the bore is lit by the day and the street lights' pools. Saved in world.json `tunnels`; with none nothing is made.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { memory } from '../stream/memory';

/** a tunnel as world.json keeps it: its bore's middle (local m, y north; z the bore's centre height), its direction
 *  (radians from east, anticlockwise), finish and size (m) */
export interface TunnelPlace {
  id: string; name?: string;
  x: number; y: number; z: number; turn: number;
  type: string; length: number; width: number; height: number;
  hidden?: boolean;
}

/** Clay's finishes: the bore's wall and the portals' trim */
export const TUNNEL_TYPES: Record<string, { wall: string; trim: string }> = {
  rock: { wall: '#3a3a3e', trim: '#5c5650' },
  concrete: { wall: '#33363b', trim: '#8a8d92' },
  brick: { wall: '#2e2622', trim: '#6b3f2f' },
  stone: { wall: '#2f2a26', trim: '#b8a98c' },
  modern: { wall: '#26292e', trim: '#9aa6b0' },
};

/** one tunnel's geometry in world space (three.js coordinates), vertex-coloured: Clay's bore, floor and portals */
function tunnelGeometry(t: TunnelPlace): THREE.BufferGeometry {
  const type = TUNNEL_TYPES[t.type] ?? TUNNEL_TYPES.concrete;
  const r = Math.max(t.width, t.height) / 2, L = t.length;
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, colour: string, m: THREE.Matrix4) => {
    const ng = g.applyMatrix4(m);
    ng.deleteAttribute('uv');
    const c = new THREE.Color(colour), n = ng.attributes.position.count, col = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) col.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
    ng.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    parts.push(ng);
  };
  const M = (x: number, y: number, z: number, rz = 0, ry = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z);
  // bore (open cylinder along X), its floor
  add(new THREE.CylinderGeometry(r, r, L, 24, 1, true), type.wall, M(0, 0, 0, Math.PI / 2));
  add(new THREE.BoxGeometry(L, 0.4, t.width), '#2a2a2c', M(0, -r + 0.2, 0));
  // a portal at each end: two posts, a lintel, a ring round the bore
  for (const s of [-1, 1]) {
    for (const zs of [-1, 1]) add(new THREE.BoxGeometry(2.5, 2 * r + 3, 2.5), type.trim, M((s * L) / 2, 0, zs * (r + 1)));
    add(new THREE.BoxGeometry(2.5, 2.5, 2 * (r + 1) + 2.5), type.trim, M((s * L) / 2, r + 1.5, 0));
    add(new THREE.TorusGeometry(r + 0.4, 0.8, 10, 28), type.trim, M((s * L) / 2, 0, 0, 0, Math.PI / 2));
  }
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  // into place: the tunnel's middle, turned about the vertical (its own X along `turn`)
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(t.turn).setPosition(t.x, t.z, -t.y));
  return g;
}

export class Tunnels {
  readonly mesh: THREE.Mesh;
  /** whose each triangle is (picking) */
  private owners: string[] = [];
  private bytes = 0;
  private readonly rc = (() => { const r = new THREE.Raycaster(); r.layers.enableAll(); return r; })();

  constructor(private readonly scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
    this.mesh.name = 'struct_tunnels';
    this.mesh.matrixAutoUpdate = false;
  }

  /** the tunnels to draw (made at once: a tunnel is a few thousand triangles) */
  set(list: readonly TunnelPlace[]): void {
    const shown = list.filter((t) => !t.hidden);
    const gs = shown.map(tunnelGeometry);
    this.owners = [];
    shown.forEach((t, i) => { for (let k = 0; k < gs[i].index!.count / 3; k++) this.owners.push(t.id); });
    const g = gs.length ? mergeGeometries(gs, false)! : new THREE.BufferGeometry();
    for (const x of gs) x.dispose();
    g.computeBoundingSphere();
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    // out of the scene and back: the lighting flags it a caster as the city's structures
    this.mesh.removeFromParent();
    if (gs.length) this.scene.add(this.mesh);
    memory.remove('tunnels', this.bytes);
    this.bytes = g.attributes.position ? g.attributes.position.count * 28 + (g.index?.array.byteLength ?? 0) : 0;
    memory.add('tunnels', this.bytes);
  }

  /** the tunnel a ray meets first */
  tunnelAt(ray: THREE.Ray): { id: string; distance: number } | null {
    if (!this.mesh.parent) return null;
    this.rc.ray.copy(ray);
    const hit = this.rc.intersectObject(this.mesh, false)[0];
    if (!hit || hit.faceIndex == null) return null;
    const id = this.owners[hit.faceIndex];
    return id ? { id, distance: hit.distance } : null;
  }
}
