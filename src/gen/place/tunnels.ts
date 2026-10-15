// Tunnels placed in the editor (src/render/tunnels.ts), made in the place worker: Clay's bore, floor and portals for
// each, in its finish, all merged into one vertex-coloured geometry, with the triangles each tunnel owns (for picking).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TunnelPlace } from '../../render/tunnels';

/** Clay's finishes: the bore's wall and the portals' trim */
export const TUNNEL_TYPES: Record<string, { wall: string; trim: string }> = {
  rock: { wall: '#3a3a3e', trim: '#5c5650' },
  concrete: { wall: '#33363b', trim: '#8a8d92' },
  brick: { wall: '#2e2622', trim: '#6b3f2f' },
  stone: { wall: '#2f2a26', trim: '#b8a98c' },
  modern: { wall: '#26292e', trim: '#9aa6b0' },
};

/** one tunnel's geometry in world space (three.js coordinates), vertex-coloured: Clay's bore, floor and portals */
export function tunnelGeometry(t: TunnelPlace): THREE.BufferGeometry {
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


export interface TunnelArrays { pos: Float32Array; normal: Float32Array; col: Uint8Array; index: Uint32Array; owners: { id: string; first: number; count: number }[]; sphere: number[] }

/** every shown tunnel merged, and whose triangles are whose (null: none) */
export function tunnelsGeometry(list: readonly TunnelPlace[]): TunnelArrays | null {
  const shown = list.filter((t) => !t.hidden);
  if (!shown.length) return null;
  const gs = shown.map(tunnelGeometry), owners: TunnelArrays['owners'] = [];
  let tri = 0;
  shown.forEach((t, i) => { const n = gs[i].index!.count / 3; owners.push({ id: t.id, first: tri, count: n }); tri += n; });
  const g = mergeGeometries(gs, false)!;
  for (const x of gs) x.dispose();
  g.computeBoundingSphere();
  const s = g.boundingSphere!;
  return {
    sphere: [s.center.x, s.center.y, s.center.z, s.radius],
    pos: g.attributes.position.array as Float32Array, normal: g.attributes.normal.array as Float32Array, col: g.attributes.color.array as Uint8Array,
    index: new Uint32Array(g.index!.array), owners,
  };
}
