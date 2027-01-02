// Text: Clay's Text (flight-sim src/sculptor/modules/text: legible labels placed in the world, a gate's name, a sign,
// a note), shown as the game shows its place names: a label of the labels overlay (src/ui/labels.ts), so it costs no
// draw and reads the same at any distance. Clay draws SDF glyphs on a plate in the scene; here the label has Clay's
// text, size, colour and plate, a height above the ground and the range it is seen within. Click the ground with the
// Text tool; move it with the gizmo; its words and look in Properties. Saved in world.json `texts`; the labels' switch
// (L) and the Debug drop-up's "Text placed in the editor" show or hide them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { piecer } from '../prefab/piecers';
import { isPiece } from '../../prefab/lay';
import { host } from '../host';
import type { TextLabel } from '../../ui/labels';
import { viewRect } from '../../ui/viewport';

const GROUP = 'g:texts';
export const isText = (e: EntityBase) => e.kind === 'text';
const pidOf = (e: EntityBase): string => (e.id.startsWith('txt:') ? e.id.slice(4) : e.id);
const texts = new Map<string, TextLabel>();

function recOf(e: EntityBase): TextLabel {
  const w = worldOf(e), d = e.data;
  const r: TextLabel = {
    id: pidOf(e), text: String(d.text ?? ''), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), h: Number(d.h ?? 6),
    size: (Number(d.size ?? 1) as 0 | 1 | 2), range: Number(d.range ?? 1500),
  };
  if (d.colour) r.colour = String(d.colour);
  if (d.plate) r.plate = true;
  if (!shown(e)) r.hidden = true;
  return r;
}

function textEntity(r: TextLabel): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  return entity({
    id: `txt:${r.id}`, name: r.text.slice(0, 40) || 'Text', kind: 'text', parentId: GROUP,
    position: [r.x, g, -r.y], visible: !r.hidden,
    data: { text: r.text, h: r.h, size: r.size, range: r.range, colour: r.colour ?? '', plate: !!r.plate },
  });
}

/** Clay's text defaults: its words, a sign's size, on a plate */
export function createText(pos: readonly number[]): EntityBase {
  return textEntity({ id: nextId('text'), text: 'Label', x: pos[0], y: -pos[2], h: 6, size: 1, range: 1500, plate: true });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    host().worldEdits.set('texts', [...texts.values()]);
    host().labels.setTexts((host().worldEdits.data.texts ?? []) as TextLabel[]);
  });
}

piecer('texts', { is: isText, rec: recOf, row: (r: TextLabel) => textEntity(r), key: (id) => `txt:${id}`, relay: flush });

/** the text a click is on: its label's point on screen, within 40 px */
const V = new THREE.Vector3();
function textHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = host(), cam = h.camera;
  let best: { id: string; d: number; dist: number } | null = null;
  for (const t of texts.values()) {
    if (t.hidden) continue;
    V.set(t.x, h.terrain.heightAt(t.x, t.y) + t.h, -t.y);
    const dist = cam.position.distanceTo(V);
    if (dist > t.range) continue;
    V.project(cam);
    if (V.z > 1) continue;
    const sx = viewRect.x + ((V.x + 1) / 2) * viewRect.w, sy = viewRect.y + ((1 - V.y) / 2) * viewRect.h;
    // (the label stands above its point: its middle is half a line up)
    const d = Math.hypot(probe.pointer.x - sx, probe.pointer.y - (sy - 10));
    if (d < 40 && (!best || d < best.d)) best = { id: t.id, d, dist };
  }
  return best ? { entityId: `txt:${best.id}`, kind: 'text', subject: null, specificity: MENU_HIT.BODY + 3, distance: best.dist } : null;
}

export function textModule(): AccraModule {
  return {
    id: 'text',
    title: 'Text',
    kind: 'text',
    seed() {
      texts.clear();
      const saved = (host().worldEdits.data.texts ?? []).filter((r) => !isPiece(r.id)) as TextLabel[];
      for (const r of saved) texts.set(r.id, r);
      return [entity({ id: GROUP, name: 'Text', kind: 'group', data: { undeletable: true } }), ...saved.map(textEntity)];
    },
    apply(e) {
      if (!isText(e)) return;
      const r = recOf(e), was = texts.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      texts.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isText(e) || teardown.on) return;
      texts.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isText(e) ? { translate: true, planar: true } : null),
    bounds(e, out) {
      if (!isText(e)) return false;
      const r = recOf(e), g = host().terrain.heightAt(r.x, r.y);
      out.set(new THREE.Vector3(r.x - 3, g, -r.y - 3), new THREE.Vector3(r.x + 3, g + r.h + 3, -r.y + 3));
      return true;
    },
    save() {
      const list = [...texts.values()];
      host().worldEdits.set('texts', list);
    },
    createEntity: (pos) => createText(pos),
    duplicable: (e) => isText(e),
    contextMenu: { hitTest: textHit, provider: () => null },
  };
}
