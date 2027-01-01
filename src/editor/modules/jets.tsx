// The aircraft at Kotoka (src/airport/cityJets.ts), one row each under "Airport jets": clicked in the view or in Layers, moved and turned on the ground with the gizmo, hidden with
// the eye. Properties (src/editor/panels/jet.tsx) has the airline. The jumbo's stairs truck goes with it, to its door. Saved in world.json `settings.jets`, only what is not as they
// were first stood.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { jetPlaces, type JetPlace } from '../../airport/cityJets';
import type { SettingValue } from '../../data/worldEdits';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';

export const JETS = 'g:jets', KEY = 'jets';
export const isJet = (e: EntityBase): boolean => e.kind === 'jet' && e.id !== JETS;
export const keyOf = (e: EntityBase): string => e.id.slice(4);
const FIRST = new Map(jetPlaces(undefined).map((p) => [p.key, p]));
const facing = (rotationY: number): number => ((((-rotationY * 180) / Math.PI) % 360) + 360) % 360;
const row = (p: JetPlace): EntityBase => entity({ id: `jet:${p.key}`, name: p.name, kind: 'jet', parentId: JETS, position: [p.x, host().terrain.heightAt(p.x, p.y), -p.y], rotation: [0, (-p.faces * Math.PI) / 180, 0], visible: !p.hidden, data: { airline: p.airline, undeletable: true } });

/** what differs from how they were first stood */
function write(): void {
  const s = useEditor.getState().entities, out: Record<string, SettingValue> = {}; if (!s[JETS]) return;
  for (const [key, p] of FIRST) {
    const e = s[`jet:${key}`]; if (!e) continue; const w = worldOf(e), x = +w.x.toFixed(2), y = +(-w.z).toFixed(2), to = +facing(w.rotationY).toFixed(2);
    if (Math.hypot(x - p.x, y - p.y) > 0.02) { out[`${key}.x`] = x; out[`${key}.y`] = y; } if (Math.abs(((to - p.faces + 540) % 360) - 180) > 0.02) out[`${key}.faces`] = to;
    if (e.data.airline !== p.airline) out[`${key}.airline`] = String(e.data.airline); if (!shown(e)) out[`${key}.hidden`] = true;
  }
  host().worldEdits.put('settings', KEY, Object.keys(out).length ? out : undefined); host().jets()?.relay();
}
let queued = false;
const later = (): void => { if (queued || teardown.on) return; queued = true; queueMicrotask(() => { queued = false; write(); }); };

function hit(probe: MenuProbe): MenuHitCandidate | null {
  const j = host().jets()?.pick(probe.ray); if (!j) return null;
  // (something in front of it leaves the click to that)
  const p = pickPoint(probe.pointer.x, probe.pointer.y); if (p && probe.ray.origin.distanceTo(p) < j.distance - 6) return null;
  return { entityId: `jet:${j.key}`, kind: 'jet', subject: null, specificity: MENU_HIT.BODY + 1, distance: j.distance };
}

export function jetsModule(): AccraModule {
  const rows = (): EntityBase[] => [entity({ id: JETS, name: 'Airport jets', kind: 'jet', data: { undeletable: true } }), ...jetPlaces(host().worldEdits.data.settings[KEY]).map(row)];
  return {
    id: 'jets', title: 'Airport jets', kind: 'jet', seed: rows, rows, apply: later, removed() { /* undeletable */ }, save: write,
    gizmo: (e) => (isJet(e) ? { translate: true, rotate: true, planar: true, turn: true } : null),
    preview: (e, o) => { if (isJet(e)) host().jets()?.relay({ key: keyOf(e), x: o.position.x, y: -o.position.z, faces: facing(o.rotation.y) }); },
    duplicable: () => false,
    bounds(e, out) {
      const j = host().jets(), b = new THREE.Box3(); out.makeEmpty(); for (const key of isJet(e) ? [keyOf(e)] : FIRST.keys()) if (j?.box(key, b)) out.union(b);
      return !out.isEmpty();
    },
    contextMenu: { hitTest: hit, provider: () => null },
  };
}
