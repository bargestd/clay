// Effects: Clay's Effects (flight-sim left it a stub: the tab, the kind and the icon) made the game's (src/render/fx.ts):
// smoke over a fish smoker or a cooking fire, the thick smoke of burning rubbish, fire, laterite dust, a fountain's
// spray, steam. Click the ground with the Effect tool to put one down; move it with the gizmo; its kind, strength,
// size, height above the ground and colour in Properties (src/editor/panels/fx.tsx). A fishing beach's smokers smoke on
// their own (theirs, not rows of their own: src/editor/modules/aquatic.tsx). Saved in world.json `fx`; "Effects" in
// Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { FX_KINDS } from '../../gen/place/fx';
import { piecer } from '../prefab/piecers';
import { isPiece } from '../../prefab/lay';
import type { FxPlace } from '../../data/worldEdits';
import type { Fx } from '../../render/fx';
import { useTools } from '../tools';

const GROUP = 'g:fx';
export const isFx = (e: EntityBase) => e.kind === 'fx' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('fx:') ? e.id.slice(3) : e.id);

let drawer: Fx | null = null;
const drawerReady = (): Promise<Fx> => host().fx().then((d) => (drawer = d));
const effects = new Map<string, FxPlace>();
/** the effects a fishing beach made (its smokers' smoke), by zone */
const zones = new Map<string, FxPlace[]>();

export function recOf(e: EntityBase): FxPlace {
  const w = worldOf(e), d = e.data, kind = String(d.kind ?? 'smoke');
  const r: FxPlace = { id: pidOf(e), kind, x: +w.x.toFixed(2), y: +(-w.z).toFixed(2) };
  if (e.name !== (FX_KINDS[kind]?.label.split(' (')[0] ?? 'Effect')) r.name = e.name;
  if (Number(d.lift)) r.lift = +Number(d.lift).toFixed(2);
  if (d.strength != null && Number(d.strength) !== 1) r.strength = +Number(d.strength).toFixed(2);
  if (d.size != null && Number(d.size) !== 1) r.size = +Number(d.size).toFixed(2);
  if (d.colour) r.colour = String(d.colour);
  if (!shown(e)) r.hidden = true;
  return r;
}

function fxEntity(r: FxPlace): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  return entity({
    id: `fx:${r.id}`, name: r.name ?? FX_KINDS[r.kind]?.label.split(' (')[0] ?? 'Effect', kind: 'fx', parentId: GROUP,
    position: [r.x, g + (r.lift ?? 0), -r.y], visible: !r.hidden,
    data: { kind: r.kind, lift: r.lift ?? 0, strength: r.strength ?? 1, size: r.size ?? 1, ...(r.colour ? { colour: r.colour } : {}) },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    host().worldEdits.set('fx', [...effects.values(), ...[...zones.values()].flat()]);
    const list = (host().worldEdits.data.fx ?? []) as FxPlace[];
    if ((list.length || drawer) && host().q.fx > 0) void drawerReady().then((a) => a.set(list));
  });
}

/** a fishing beach's smoke (null: none any more) */
export function setZoneFx(zone: string, list: FxPlace[] | null): void {
  if (list?.length) zones.set(zone, list); else zones.delete(zone);
  flush();
}

piecer('fx', { is: isFx, rec: recOf, row: (r: FxPlace) => fxEntity(r), key: (id) => `fx:${id}`, relay: flush });

/** the ground under the effects changed (sculpting): they rise from it again */
export function fxGroundChanged(): void { drawer?.rebuild(); }

export function createFx(pos: readonly number[], kind = useTools.getState().fxKind): EntityBase {
  return fxEntity({ id: nextId('fx'), kind, x: pos[0], y: -pos[2] });
}

/** the effect a click hit: its column, from the ground to a few metres up */
const a = new THREE.Vector3(), b = new THREE.Vector3();
function fxHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isFx(e) || !shown(e)) continue;
    const r = recOf(e), k = FX_KINDS[r.kind] ?? FX_KINDS.smoke, sz = r.size ?? 1;
    const g = host().terrain.heightAt(r.x, r.y) + (r.lift ?? 0);
    a.set(r.x, g, -r.y);
    b.set(r.x, g + Math.min(8, k.top * 0.3 * sz), -r.y);
    const d2 = probe.ray.distanceSqToSegment(a, b), rad = Math.max(1.2, k.size * sz);
    if (d2 > rad * rad) continue;
    const dist = probe.ray.origin.distanceTo(a);
    if (bestD <= dist) continue;
    bestD = dist;
    best = { entityId: e.id, kind: 'fx', subject: null, specificity: MENU_HIT.BODY + 1, distance: dist };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 6 ? null : best;
}

const box = new THREE.Box3();
export function fxModule(): AccraModule {
  return {
    id: 'fx',
    title: 'Effects',
    kind: 'fx',
    seed() {
      effects.clear();
      zones.clear();
      const saved: FxPlace[] = [];
      for (const r of host().worldEdits.data.fx ?? []) {
        if (isPiece(r.id)) continue;
        // (a fishing beach's smoke is its row's)
        if (r.zone) { const l = zones.get(r.zone) ?? []; l.push(r); zones.set(r.zone, l); continue; }
        effects.set(r.id, r);
        saved.push(r);
      }
      if (host().worldEdits.data.fx?.length && host().q.fx > 0) void drawerReady();
      return [entity({ id: GROUP, name: 'Effects', kind: 'group', data: { undeletable: true } }), ...saved.map(fxEntity)];
    },
    apply(e) {
      if (!isFx(e)) return;
      const r = recOf(e), was = effects.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      effects.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isFx(e) || teardown.on) return;
      effects.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isFx(e) ? { translate: true, rotate: false, planar: true } : null),
    bounds(e, out) {
      if (!isFx(e)) return false;
      const r = recOf(e), k = FX_KINDS[r.kind] ?? FX_KINDS.smoke, sz = r.size ?? 1;
      const g = host().terrain.heightAt(r.x, r.y) + (r.lift ?? 0), w = k.size * sz * 2;
      box.min.set(r.x - w, g, -r.y - w);
      box.max.set(r.x + w, g + k.top * 0.5 * sz, -r.y + w);
      out.copy(box);
      return true;
    },
    save() {
      const list = [...effects.values(), ...[...zones.values()].flat()];
      host().worldEdits.set('fx', list);
    },
    createEntity: (pos) => createFx(pos),
    duplicable: (e) => isFx(e),
    contextMenu: { hitTest: fxHit, provider: () => null },
  };
}
