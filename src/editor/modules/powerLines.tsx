// Power lines: Clay's Power Line (flight-sim src/sculptor/modules/powerlines: a run of poles along its own X, so many
// at an interval, wires sagging between them) drawn with the city's own utility poles and cables
// (src/render/powerLines.ts). Click the ground with the tool to put one down; move and turn it with the gizmo, its
// poles, interval, height and kind of pole in Properties. Clay's crossarm spread and wire count are the city pole's:
// three conductors on the cross-arm and the low-voltage line below. Saved in world.json `powerLines`; "Power lines" in
// Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { polesOf, type PowerLinePlace, type PowerLines } from '../../render/powerLines';

const GROUP = 'g:powerlines';
const isLine = (e: EntityBase) => e.kind === 'powerline';
const pidOf = (e: EntityBase): string => (e.id.startsWith('pwr:') ? e.id.slice(4) : e.id);

let drawer: PowerLines | null = null;
const drawerReady = (): Promise<PowerLines> => host().powerLines().then((d) => (drawer = d));
const lines = new Map<string, PowerLinePlace>();

export function recOf(e: EntityBase): PowerLinePlace {
  const w = worldOf(e), d = e.data;
  const r: PowerLinePlace = {
    id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), turn: +w.rotationY.toFixed(4),
    poles: Math.max(2, Math.round(Number(d.poles ?? 5))), interval: +Number(d.interval ?? 24).toFixed(2), height: +Number(d.height ?? 9.2).toFixed(2),
  };
  if (e.name !== 'Power Line') r.name = e.name;
  if (d.timber) r.timber = true;
  if (!shown(e)) r.hidden = true;
  return r;
}

function lineEntity(r: PowerLinePlace): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  return entity({
    id: `pwr:${r.id}`, name: r.name ?? 'Power Line', kind: 'powerline', parentId: GROUP,
    position: [r.x, g, -r.y], rotation: [0, r.turn, 0], visible: !r.hidden,
    data: { poles: r.poles, interval: r.interval, height: r.height, timber: !!r.timber },
  });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...lines.values()], d = host().worldEdits.data;
    if (list.length) d.powerLines = list; else delete d.powerLines;
    if (list.length || drawer) void drawerReady().then((a) => a.set(list));
  });
}

/** the ground under the lines changed (sculpting): their poles stand on it again */
export function linesGroundChanged(): void { drawer?.rebuild(); }

/** Clay's createPowerline, with the city's pole (9.2 m) */
export function createPowerLine(pos: readonly number[]): EntityBase {
  return lineEntity({ id: nextId('pwr'), x: pos[0], y: -pos[2], turn: 0, poles: 5, interval: 24, height: 9.2 });
}

/** the line a click hit: one of its poles */
function lineHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = drawer?.lineAt(probe.ray);
  if (!h) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  return { entityId: `pwr:${h.id}`, kind: 'powerline', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}

function LineProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, r = recOf(e);
  const span = (r.poles - 1) * r.interval;
  return (
    <>
      <Section title="Power line">
        <Row label="Length">{span.toFixed(0)} m · {r.poles} poles</Row>
        <HistorySlider label="Poles" history="Poles" value={Number(d.poles)} min={2} max={40} step={1} onChange={(v) => setData(e.id, 'poles', v)} />
        <HistorySlider label="Interval (m)" history="Interval" value={Number(d.interval)} min={10} max={80} step={1} onChange={(v) => setData(e.id, 'interval', v)} />
        <HistorySlider label="Pole height (m)" history="Pole height" value={Number(d.height)} min={6} max={18} step={0.1} onChange={(v) => setData(e.id, 'height', v)} />
        <Select label="Pole" value={d.timber ? 'timber' : 'concrete'} options={[{ value: 'concrete', label: 'Concrete (as most in Accra)' }, { value: 'timber', label: 'Timber' }]}
          onChange={(v) => setDataStep(e.id, 'timber', v === 'timber', 'Pole')} />
      </Section>
      <Note>The city's own utility pole and cables: three conductors on the cross-arm and the low-voltage line below. Move (M) and Turn (R) place the run; it stands on the ground pole by pole.</Note>
      <div className="btn-row">
        <Btn onClick={() => useEditor.getState().duplicateEntities([e.id])}>Duplicate</Btn>
      </div>
    </>
  );
}

const box = new THREE.Box3();
export function powerLinesModule(): AccraModule {
  return {
    id: 'powerlines',
    title: 'Power Lines',
    kind: 'powerline',
    seed() {
      lines.clear();
      const saved = host().worldEdits.data.powerLines ?? [];
      for (const r of saved) lines.set(r.id, r);
      if (saved.length) void drawerReady();
      return [entity({ id: GROUP, name: 'Power lines', kind: 'group', data: { undeletable: true } }), ...saved.map(lineEntity)];
    },
    apply(e) {
      if (!isLine(e)) return;
      const r = recOf(e), was = lines.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      lines.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isLine(e) || teardown.on) return;
      lines.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isLine(e) ? { translate: true, rotate: true, planar: true } : null),
    bounds(e, out) {
      if (!isLine(e)) return false;
      const r = recOf(e);
      box.makeEmpty();
      for (const [x, y] of polesOf(r)) {
        const g = host().terrain.heightAt(x, y);
        box.expandByPoint(new THREE.Vector3(x, g, -y)).expandByPoint(new THREE.Vector3(x, g + r.height, -y));
      }
      out.copy(box);
      return true;
    },
    save() {
      const list = [...lines.values()], d = host().worldEdits.data;
      if (list.length) d.powerLines = list; else delete d.powerLines;
    },
    createEntity: (pos) => createPowerLine(pos),
    duplicable: (e) => isLine(e),
    contextMenu: { hitTest: lineHit, provider: () => null },
    PropertiesComponent: LineProps,
  };
}
