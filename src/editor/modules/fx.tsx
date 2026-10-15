// Effects: Clay's Effects (flight-sim left it a stub: the tab, the kind and the icon) made the game's (src/render/fx.ts):
// smoke over a fish smoker or a cooking fire, the thick smoke of burning rubbish, fire, laterite dust, a fountain's
// spray, steam. Click the ground with the Effect tool to put one down; move it with the gizmo; its kind, strength,
// size, height above the ground and colour in Properties. A fishing beach's smokers smoke on their own (theirs, not rows
// of their own: src/editor/modules/aquatic.tsx). Saved in world.json `fx`; "Effects" in Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Color, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { Note, setData, setDataStep } from '../ui/props';
import { FX_KINDS, FX_KIND_IDS, fxColour } from '../../gen/place/fx';
import type { FxPlace } from '../../data/worldEdits';
import type { Fx } from '../../render/fx';
import { useTools } from '../tools';

const GROUP = 'g:fx';
const isFx = (e: EntityBase) => e.kind === 'fx' && e.id !== GROUP;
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
    const list = [...effects.values(), ...[...zones.values()].flat()], d = host().worldEdits.data;
    if (list.length) d.fx = list; else delete d.fx;
    if ((list.length || drawer) && host().q.fx > 0) void drawerReady().then((a) => a.set(list));
  });
}

/** a fishing beach's smoke (null: none any more) */
export function setZoneFx(zone: string, list: FxPlace[] | null): void {
  if (list?.length) zones.set(zone, list); else zones.delete(zone);
  flush();
}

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

const KIND_OPTIONS = FX_KIND_IDS.map((k) => ({ value: k, label: FX_KINDS[k].label }));

function FxProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, kind = String(d.kind ?? 'smoke');
  return (
    <>
      <Section title="Effect">
        <Select label="Kind" value={kind} options={KIND_OPTIONS} onChange={(v) => {
          const s = useEditor.getState(), cur = s.entities[e.id];
          s.pushHistory('Effect kind');
          // (a new kind takes its own colour, and its name if the row still had the old kind's)
          const named = cur.name === FX_KINDS[kind]?.label.split(' (')[0];
          const data = { ...cur.data, kind: v };
          delete (data as Record<string, unknown>).colour;
          s.updateEntity(e.id, { data, ...(named ? { name: FX_KINDS[v].label.split(' (')[0] } : {}) });
        }} />
        <HistorySlider label="Strength" history="Strength" value={Number(d.strength ?? 1)} min={0.25} max={2} step={0.05} onChange={(v) => setData(e.id, 'strength', v)} />
        <HistorySlider label="Size" history="Size" value={Number(d.size ?? 1)} min={0.3} max={3} step={0.05} onChange={(v) => setData(e.id, 'size', v)} />
        <HistorySlider label="Height above the ground (m)" history="Height" value={Number(d.lift ?? 0)} min={0} max={60} step={0.1} onChange={(v) => {
          const s = useEditor.getState(), cur = s.entities[e.id], r = recOf(cur);
          s.updateEntity(e.id, { data: { ...cur.data, lift: v }, position: [cur.position[0], host().terrain.heightAt(r.x, r.y) + v, cur.position[2]] });
        }} />
        <Color label="Colour" value={String(d.colour ?? fxColour(kind))} onChange={(v) => setDataStep(e.id, 'colour', v, 'Colour')} />
      </Section>
      <Note>Particles moved on the graphics card: they rise, spread and drift on the wind (the Weather's), and fade in and out of range. Strength sets how many and how dense, Size how big and how high it reaches. Raise one onto a roof or a chimney with its height.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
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
        // (a fishing beach's smoke is its row's)
        if (r.zone) { const l = zones.get(r.zone) ?? []; l.push(r); zones.set(r.zone, l); continue; }
        effects.set(r.id, r);
        saved.push(r);
      }
      if ((effects.size || zones.size) && host().q.fx > 0) void drawerReady();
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
      const list = [...effects.values(), ...[...zones.values()].flat()], d = host().worldEdits.data;
      if (list.length) d.fx = list; else delete d.fx;
    },
    createEntity: (pos) => createFx(pos),
    duplicable: (e) => isFx(e),
    contextMenu: { hitTest: fxHit, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isFx(e) ? <FxProps entity={e} /> : null),
  };
}
