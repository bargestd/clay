// Areas that notice who comes in and goes out (src/game/kit/areas.ts): drawn like any outline, their walls shown while
// editing, heard by the graphs by their name ("When someone enters an area"). A change is in the running game at once.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { bboxOf, inside, type Pt } from '../draw';
import { definePath } from '../pathKind';
import { piecer } from '../prefab/piecers';
import { isPiece } from '../../prefab/lay';
import { NEW_TRIGGER, type TriggerRec } from '../../game/kit/areas';

const GROUP = 'g:triggers';
export const isTrigger = (e: EntityBase) => e.kind === 'trigger' && e.data.trigger === true;
export const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];
const groupEntity = (): EntityBase => entity({ id: GROUP, name: 'Trigger areas', kind: 'group', data: { undeletable: true } });

export function recOf(e: EntityBase): TriggerRec {
  const d = e.data;
  return { id: e.id, name: e.name, ring: ringOf(e), who: d.who as TriggerRec['who'], low: Number(d.low), high: Number(d.high), ...(d.camera ? { camera: d.camera as TriggerRec['camera'] } : {}), ...(!e.visible ? { hidden: true } : {}) };
}
const rowOf = (r: Omit<TriggerRec, 'hidden'>, visible = true): EntityBase => entity({ id: r.id, name: r.name, kind: 'trigger', parentId: GROUP, visible,
  position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]], data: { trigger: true, ring: r.ring, who: r.who, low: r.low, high: r.high, ...(r.camera && { camera: r.camera }) } });

function add(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('trigger'), names = new Set(Object.values(s.entities).filter(isTrigger).map((e) => e.name));
  let n = 1;
  while (names.has(`Area ${n}`)) n++;
  const e = rowOf({ id, name: `Area ${n}`, ring, ...NEW_TRIGGER });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Draw trigger area');
}
export const triggerPath = definePath({
  kind: 'trigger', noun: ['trigger area', 'trigger areas'], is: isTrigger, closed: true, pts: ringOf,
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  label: () => 'Reshape trigger area',
  make: (q, _g, look) => rowOf({ ...recOf(look!), id: nextId('trigger'), ring: q }),
  draw: { tool: 'place.trigger', noun: 'trigger area', done: add },
  off: { move: 'its outline is kept in world metres (data.ring): drag its nodes', copy: 'Duplicate would lay a second on top of it (Draw another)' },
});

// ------------------------------------------------------------------ what is drawn of them: one mesh of walls, made again on a change
let walls: THREE.Mesh | null = null, queued = false;
export function redraw(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const s = useEditor.getState(), t = host().terrain, pos: number[] = [], edge: number[] = [];
    for (const e of Object.values(s.entities)) {
      if (!isTrigger(e) || !shown(e)) continue;
      const r = recOf(e), g = t.heightAt(...r.ring[0]);
      r.ring.forEach(([x, y], i) => {
        const [u, v] = r.ring[(i + 1) % r.ring.length], a = g + r.low, b = g + r.high;
        pos.push(x, a, -y, u, a, -v, u, b, -v, x, a, -y, u, b, -v, x, b, -y);
        edge.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      });
    }
    if (!pos.length || !s.editing) { if (walls) walls.visible = false; return; }
    if (!walls) {
      walls = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
        vertexShader: 'attribute vec2 edge; varying vec2 vE; void main(){ vE = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vE; void main(){ vec2 w = fwidth(vE) * 1.5; float l = max(1.0 - smoothstep(0.0, w.y, min(vE.y, 1.0 - vE.y)), 1.0 - smoothstep(0.0, w.x, min(vE.x, 1.0 - vE.x))); gl_FragColor = vec4(0.36, 0.84, 0.94, 0.10 + 0.6 * l); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
      }));
      walls.name = 'editor_triggers'; walls.frustumCulled = false; walls.renderOrder = 57; walls.raycast = () => {};
      host().scene.add(walls);
    }
    walls.visible = true;
    walls.geometry.dispose();
    walls.geometry = new THREE.BufferGeometry();
    walls.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    walls.geometry.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 2));
  });
}
/** the running game's areas: the editor's, as they are now */
let told = 0;
function tell(): void {
  redraw();
  clearTimeout(told);
  told = window.setTimeout(() => { const h = host(); h.game()?.kit.setAreas(h.worldEdits.laying.full('triggers', seededRows(isTrigger).map(recOf)), (x, y) => h.terrain.heightAt(x, y)); }, 120);
}
piecer('triggers', { is: isTrigger, rec: recOf, row: (r: TriggerRec) => rowOf(r, !r.hidden), key: (id) => id, relay: () => tell() });
// (drawn while editing, gone in play)
useEditor.subscribe((s, was) => { if (s.editing !== was.editing || s.isolated !== was.isolated) redraw(); });

function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (isTrigger(e) && shown(e) && inside(g.x, -g.z, ringOf(e))) return { entityId: e.id, kind: 'trigger', subject: { trigger: e.id }, specificity: MENU_HIT.BODY - 3, distance: probe.ray.origin.distanceTo(g) + 0.4 };
  }
  return null;
}

export function triggersModule(): AccraModule {
  return {
    id: 'triggers', title: 'Trigger areas', kind: 'trigger',
    seed: () => [groupEntity(), ...(host().worldEdits.data.triggers ?? []).filter((r) => !isPiece(r.id)).map((r) => rowOf(r, !r.hidden))],
    apply(e) { if (isTrigger(e)) tell(); },
    removed(e) { if (isTrigger(e)) tell(); },
    save() {
      const list = seededRows(isTrigger).map(recOf);
      host().worldEdits.set('triggers', list);
    },
    canReparent: (e, parent) => !isTrigger(e) || parent?.id === GROUP,
    ...triggerPath.hooks,
    bounds(e, out) {
      if (!isTrigger(e)) return false;
      const r = recOf(e), b = bboxOf(r.ring, 2), g = host().terrain.heightAt(...r.ring[0]);
      out.min.set(b[0], g + r.low, -b[3]);
      out.max.set(b[2], g + r.high, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
  };
}
