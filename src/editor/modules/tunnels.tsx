// Tunnels: Clay's Tunnel (flight-sim src/sculptor/modules/tunnels: a bore along its own X with a floor and portals, in
// one of five finishes, and Carve, which cuts the ground along it so a road reaches the portals), drawn by the game
// (src/render/tunnels.ts: every tunnel one mesh, no point lights). Click the ground with the Tunnel tool (the bore's
// middle 6 m up, as Clay puts it); move it (height too) and turn it with the gizmo; type, length, width, height and
// floor height in the tool's bar, with Carve Approach: Clay's cut, made a sculpt layer ("Tunnel cut" under Sculpted
// ground: its eye, Delete and undo as any). Saved in world.json `tunnels`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { carveLayer } from './sculpt';
import { TUNNEL_TYPES, type TunnelPlace, type Tunnels } from '../../render/tunnels';

const GROUP = 'g:tunnels';
const isTunnel = (e: EntityBase) => e.kind === 'tunnel';
const pidOf = (e: EntityBase): string => (e.id.startsWith('tun:') ? e.id.slice(4) : e.id);
export const TUNNEL_TYPE_KEYS = Object.keys(TUNNEL_TYPES);

let drawer: Tunnels | null = null;
const drawerReady = (): Promise<Tunnels> => host().tunnels().then((d) => (drawer = d));
const tunnels = new Map<string, TunnelPlace>();

function recOf(e: EntityBase): TunnelPlace {
  const w = worldOf(e), d = e.data;
  const r: TunnelPlace = {
    id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), z: +w.y.toFixed(2), turn: +w.rotationY.toFixed(4),
    type: String(d.type ?? 'concrete'), length: Number(d.length ?? 80), width: Number(d.width ?? 12), height: Number(d.height ?? 10),
  };
  if (e.name !== 'Tunnel') r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function tunnelEntity(r: TunnelPlace): EntityBase {
  return entity({
    id: `tun:${r.id}`, name: r.name ?? 'Tunnel', kind: 'tunnel', parentId: GROUP,
    position: [r.x, r.z, -r.y], rotation: [0, r.turn, 0], visible: !r.hidden,
    data: { type: r.type, length: r.length, width: r.width, height: r.height },
  });
}

/** Clay's createTunnel */
export function createTunnel(pos: readonly number[]): EntityBase {
  return tunnelEntity({ id: nextId('tunnel'), x: pos[0], y: -pos[2], z: pos[1], turn: 0, type: 'concrete', length: 80, width: 12, height: 10 });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...tunnels.values()], d = host().worldEdits.data;
    if (list.length) d.tunnels = list; else delete d.tunnels;
    if (list.length || drawer) void drawerReady().then((a) => a.set(list));
  });
}

/** Clay's carveTunnel (a channel along the bore: the floor under it, ramping up 30 m over an approach of 0.55 of its
 *  length each side), as a sculpt layer of its own */
export function carveTunnel(e: EntityBase): boolean {
  const r = recOf(e), floorY = r.z - r.height / 2, approach = r.length * 0.55, total = r.length + approach * 2;
  const c = Math.cos(r.turn), s = Math.sin(r.turn), R = Math.hypot(total / 2, r.width / 2);
  return carveLayer('Tunnel cut', [r.x - R, r.y - R, r.x + R, r.y + R], (x, y) => {
    // (the point in the tunnel's own frame: d along it, w across)
    const dx = x - r.x, dy = y - r.y, d = dx * c + dy * s, w = -dx * s + dy * c;
    if (Math.abs(w) > r.width / 2 || Math.abs(d) > total / 2) return null;
    const outside = Math.abs(d) - r.length / 2;
    return outside > 0 ? floorY + (outside / approach) * 30 : floorY;
  });
}

function tunnelHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = drawer?.tunnelAt(probe.ray);
  if (!h) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  return { entityId: `tun:${h.id}`, kind: 'tunnel', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

export function tunnelsModule(): AccraModule {
  return {
    id: 'tunnels',
    title: 'Tunnels',
    kind: 'tunnel',
    seed() {
      tunnels.clear();
      const saved = host().worldEdits.data.tunnels ?? [];
      for (const r of saved) tunnels.set(r.id, r);
      if (saved.length) void drawerReady();
      return [entity({ id: GROUP, name: 'Tunnels', kind: 'group', data: { undeletable: true } }), ...saved.map(tunnelEntity)];
    },
    apply(e) {
      if (!isTunnel(e)) return;
      const r = recOf(e), was = tunnels.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      tunnels.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isTunnel(e) || teardown.on) return;
      tunnels.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isTunnel(e) ? { translate: true, rotate: true } : null),
    bounds(e, out) {
      if (!isTunnel(e)) return false;
      const r = recOf(e), R = Math.max(r.width, r.height) / 2 + 2, c = Math.cos(r.turn), s = Math.sin(r.turn);
      out.makeEmpty();
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        const lx = (u * r.length) / 2, lz = v * R;
        out.expandByPoint(new THREE.Vector3(r.x + lx * c + lz * s, r.z - R, -r.y - lx * s + lz * c));
      }
      out.max.y = r.z + R + 2;
      return true;
    },
    save() {
      const list = [...tunnels.values()], d = host().worldEdits.data;
      if (list.length) d.tunnels = list; else delete d.tunnels;
    },
    createEntity: (pos) => createTunnel([pos[0], pos[1] + 6, pos[2]]),
    duplicable: (e) => isTunnel(e),
    contextMenu: { hitTest: tunnelHit, provider: () => null },
  };
}
