// Bridges: Clay's (flight-sim src/sculptor/modules/bridges: its structure classes, deck alignment, spans, piers and
// towers, catenary, grade separation and interchanges, copied unchanged; its Bridges panel is config now,
// src/editor/panels/bridges.tsx) built with the roads drawn in the editor: the generation worker meshes the network and
// the bridges in one job (src/workers/drawnRoads.ts), and the game draws a bridge mesh and a deck-markings mesh beside
// the roads' (src/roads/drawn.ts). A bridge may carry a drawn road (its deck then takes the road's width, markings and
// line). Click the ground with the Bridge tool (the deck 14 m up, as Clay puts it), move it with the gizmo (its height
// too), the type, length, width and deck height in the tool's bar, everything else in the Bridges panel; a bridge's
// Properties are that panel's band for it. Saved with the roads, in world.json `roads`.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { BRIDGE_STRUCTURE_IDS, applyBridgeStructure } from '@sculptor/modules/bridges/bridgeClasses';
import { createBridge } from '@sculptor/modules/bridges/bridgeEditing';
import { indexEntities, isCompositeRoot, resolveCompositeClick } from '@sculptor/modules/roads/compositeGroup';
import { worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { viewCentre } from './drawnRoads';

export { applyBridgeStructure, bridgeClassOf } from '@sculptor/modules/bridges/bridgeClasses';
export type { BridgeStructureId } from '@sculptor/modules/bridges/bridgeClasses';
/** the tool bar's Type list (Clay's BridgesModule: keyed by structure id) */
export const BRIDGE_TYPE_KEYS: readonly string[] = BRIDGE_STRUCTURE_IDS;

/** a new one of the type chosen (src/editor/frame/kinds.ts) */
export function newBridge(pos: [number, number, number]): EntityBase {
  const e = createBridge(pos), kind = useTools.getState().clayBridge;
  return kind === 'beam' ? e : { ...e, data: applyBridgeStructure(e.data, kind) };
}

export const isBridge = (e: EntityBase) => e.kind === 'bridge';

/** the ground under a bridge's middle */
export function groundUnder(e: EntityBase): number {
  const w = worldOf(e);
  return host().terrain.heightAt(w.x, -w.z);
}

/** Add Bridge where you are looking, its deck 14 m up (flight-sim puts it in the middle of its world) */
export function addBridgeAt(): [number, number, number] {
  const c = viewCentre();
  return [c.x, host().terrain.heightAt(c.x, -c.z) + 14, c.z];
}

/** the bridge a click hit: its structure's triangles, unless something nearer is in the way */
function bridgeHit(probe: MenuProbe): MenuHitCandidate | null {
  const rc = new THREE.Raycaster();
  rc.ray.copy(probe.ray);
  const h = host().drawnRoads.bridgeAt(rc);
  if (!h) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  // (a part of an interchange picks the interchange first, as Clay's BridgesScene does)
  const s = useEditor.getState();
  const id = resolveCompositeClick(h.id, indexEntities(Object.values(s.entities)), s.selectedIds);
  return { entityId: id, kind: s.entities[id]?.kind ?? 'bridge', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

export function bridgesModule(): AccraModule {
  return {
    id: 'bridges',
    title: 'Bridges',
    kind: 'bridge',
    createEntity: (pos) => newBridge([pos[0], pos[1] + 14, pos[2]]),
    // moved and turned freely: its height is the deck's (Clay's Deck Y)
    gizmo: (e) => (isBridge(e) && !e.parentId ? { translate: true, rotate: true } : null),
    preview(e, o) {
      // the bridge follows the gizmo (the roads and bridges built again with it where the gizmo has it)
      if (e.parentId) return;
      const s = useEditor.getState();
      const all = Object.values(s.entities).filter((r) => r.kind === 'road' || isBridge(r) || isCompositeRoot(r))
        .map((r) => (r.id === e.id ? { ...r, position: [o.position.x, o.position.y, o.position.z] as [number, number, number], rotation: [0, o.rotation.y, 0] as [number, number, number] } : r));
      host().drawnRoads.set(all);
    },
    bounds(e, out) {
      if (!isBridge(e)) return false;
      const w = worldOf(e), len = Number(e.data.length ?? 60), wid = Number(e.data.width ?? 10);
      const c = Math.cos(w.rotationY), sn = Math.sin(w.rotationY), g = host().terrain.heightAt(w.x, -w.z);
      out.makeEmpty();
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const lx = (u * len) / 2, lz = (v * wid) / 2;
        out.expandByPoint(new THREE.Vector3(w.x + lx * c + lz * sn, Math.min(g, w.y) - 1, w.z - lx * sn + lz * c));
      }
      out.max.y = w.y + 4;
      return true;
    },
    duplicable: (e) => isBridge(e),
    contextMenu: { hitTest: bridgeHit, provider: () => null },
  };
}
