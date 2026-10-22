// Flags placed one at a time (Kobina, 22 Oct 2026: "build a flag asset (pole and fabric), instance-able with changeable
// design on fabric ... pole (diameter and height) can be sized as we want"). The Flag tool puts one down where the
// ground is clicked (Ghana's, on a 9 m white pole); the Move gizmo moves it on the ground; Properties
// (src/editor/panels/flag.tsx) sets its design, its pole's height, diameter, finish and plinth, and its flag's size. It
// flies with the wind (the Weather's). Saved in world.json `flags`; the game flies them as the landmarks' and the
// canoes' (src/render/flags). "Flags" in Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import type { FlagPlace } from '../../data/worldEdits';
import { placedFlags } from '../../render/flags/flags';

const GROUP = 'g:flags';
export const isFlag = (e: EntityBase) => e.kind === 'flag' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('flag:') ? e.id.slice(5) : e.id);

const flags = new Map<string, FlagPlace>();

/** a flag as the world edits keep it, from its entity */
export function recOf(e: EntityBase): FlagPlace {
  const w = worldOf(e), d = e.data;
  const r: FlagPlace = { id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), height: +Number(d.height ?? 9).toFixed(2), diameter: +Number(d.diameter ?? 0.12).toFixed(3),
    finish: Number(d.finish ?? 1), fly: +Number(d.fly ?? 1.8).toFixed(2), hoist: +Number(d.hoist ?? 1.2).toFixed(2), design: String(d.design ?? 'ghana') };
  if (d.plinth) r.plinth = true;
  if (Number(d.lift)) r.lift = +Number(d.lift).toFixed(2);
  if (e.name !== 'Flag') r.name = e.name;
  if (!shown(e)) r.hidden = true;
  return r;
}

function flagEntity(r: FlagPlace): EntityBase {
  return entity({
    id: `flag:${r.id}`, name: r.name ?? 'Flag', kind: 'flag', parentId: GROUP,
    position: [r.x, host().terrain.heightAt(r.x, r.y) + (r.lift ?? 0), -r.y], visible: !r.hidden,
    data: { height: r.height, diameter: r.diameter, finish: r.finish, plinth: !!r.plinth, fly: r.fly, hoist: r.hoist, design: r.design, lift: r.lift ?? 0 },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...flags.values()], d = host().worldEdits.data;
    if (list.length) d.flags = list; else delete d.flags;
    host().flags?.setGroup('placed', placedFlags(list, (x, y) => host().terrain.heightAt(x, y)));
  });
}

export function createFlag(pos: readonly number[]): EntityBase {
  return flagEntity({ id: nextId('flag'), x: pos[0], y: -pos[2], height: 9, diameter: 0.12, finish: 1, fly: 1.8, hoist: 1.2, design: 'ghana' });
}

// ------------------------------------------------------------------ picking: the pole, and the flag beside its top
const a = new THREE.Vector3(), b = new THREE.Vector3();
function flagHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isFlag(e) || !shown(e)) continue;
    const r = recOf(e), g = host().terrain.heightAt(r.x, r.y) + (r.lift ?? 0);
    a.set(r.x, g, -r.y);
    b.set(r.x, g + r.height, -r.y);
    const d2 = probe.ray.distanceSqToSegment(a, b), rad = Math.max(0.6, r.fly * 0.6);
    if (d2 > rad * rad) continue;
    const dist = probe.ray.origin.distanceTo(a);
    if (bestD <= dist) continue;
    bestD = dist;
    best = { entityId: e.id, kind: 'flag', subject: null, specificity: MENU_HIT.BODY + 1, distance: dist };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 8 ? null : best;
}

const box = new THREE.Box3();
export function flagsModule(): AccraModule {
  return {
    id: 'flags',
    title: 'Flags',
    kind: 'flag',
    seed() {
      flags.clear();
      const saved = host().worldEdits.data.flags ?? [];
      for (const r of saved) flags.set(r.id, r);
      return [entity({ id: GROUP, name: 'Flags', kind: 'group', data: { undeletable: true } }), ...saved.map(flagEntity)];
    },
    apply(e) {
      if (!isFlag(e)) return;
      const r = recOf(e), was = flags.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      flags.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isFlag(e) || teardown.on) return;
      flags.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isFlag(e) ? { translate: true, planar: true } : null),
    bounds(e, out) {
      if (!isFlag(e)) return false;
      const r = recOf(e), g = host().terrain.heightAt(r.x, r.y) + (r.lift ?? 0), w = Math.max(0.5, r.fly);
      box.min.set(r.x - w, g, -r.y - w);
      box.max.set(r.x + w, g + r.height + 0.3, -r.y + w);
      out.copy(box);
      return true;
    },
    save() {
      const list = [...flags.values()], d = host().worldEdits.data;
      if (list.length) d.flags = list; else delete d.flags;
    },
    createEntity: (pos) => createFlag(pos),
    duplicable: (e) => isFlag(e),
    contextMenu: { hitTest: flagHit, provider: () => null },
  };
}
