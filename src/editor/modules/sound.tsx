// Sounds: Clay's Sound (flight-sim src/sculptor/modules/sound: its catalogue of synthesised presets, its falloff and
// time windows, its preview, all copied as they are into the vendor folder) made the game's: the Sound tool puts the
// preset chosen in the tool bar down where the ground is clicked, and the game plays it (src/sound/ambience.ts), louder
// the nearer the camera, from its side, in the hours set. Properties (src/editor/panels/sound.tsx) holds Clay's
// settings and its Play preview, a section each in the sound's band (the sound: source, volume, pitch, loop; its reach:
// the radius of full volume and of silence; a time of day; the preview). In the editor each sound shows as Clay's
// badge, and the selected one its two radii on the ground. A fishing beach brings its surf and its crowd (theirs, not
// rows of their own). Saved in world.json `sounds`; "Sounds" in Layers holds them.
import * as THREE from 'three';
import { useEffect, useState } from 'react';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { soundParamsFrom, soundSourceOrDefault } from '@sculptor/modules/sound/soundCatalogue';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { useTools } from '../tools';
import { timeOfDayFromSun } from '../../sound/ambience';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { SoundPanel } from '@sculptor/modules/sound/SoundModule';
import type { SoundPlace } from '../../data/worldEdits';

const GROUP = 'g:sounds';
export const isSound = (e: EntityBase) => e.kind === 'sound' && e.id !== GROUP && e.id !== 'ambience';
const pidOf = (e: EntityBase): string => (e.id.startsWith('snd:') ? e.id.slice(4) : e.id);
/** metres the badge floats over the ground (Clay's SOUND_LIFT) */
const LIFT = 2;

const sounds = new Map<string, SoundPlace>();
/** the sounds a fishing beach made (its surf and crowd), by zone */
const zones = new Map<string, SoundPlace[]>();

export function recOf(e: EntityBase): SoundPlace {
  const w = worldOf(e), p = soundParamsFrom(e.data), x = +w.x.toFixed(2), y = +(-w.z).toFixed(2);
  const r: SoundPlace = { id: pidOf(e), x, y, ...p, timeWindow: { ...p.timeWindow } };
  if (e.name !== soundSourceOrDefault(p.sourceId).name) r.name = e.name;
  const lift = +(w.y - host().terrain.heightAt(x, y)).toFixed(2);
  if (Math.abs(lift - LIFT) > 0.05) r.lift = lift;
  if (!shown(e)) r.hidden = true;
  return r;
}

function soundEntity(r: SoundPlace): EntityBase {
  const g = host().terrain.heightAt(r.x, r.y);
  const { id: _i, name: _n, x: _x, y: _y, lift, hidden, zone: _z, ...data } = r;
  return entity({
    id: `snd:${r.id}`, name: r.name ?? soundSourceOrDefault(r.sourceId).name, kind: 'sound', parentId: GROUP,
    position: [r.x, g + (lift ?? LIFT), -r.y], visible: !hidden, data: { ...data, timeWindow: { ...r.timeWindow } },
  });
}

/** Clay's createSound: the preset's suggestions copied in */
export function createSound(pos: readonly number[], sourceId = useTools.getState().soundId): EntityBase {
  const def = soundSourceOrDefault(sourceId);
  return soundEntity({ id: nextId('snd'), x: pos[0], y: -pos[2], sourceId: def.id, ...def.defaults, timeWindow: { ...def.defaults.timeWindow } });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...sounds.values(), ...[...zones.values()].flat()], d = host().worldEdits.data;
    if (list.length) d.sounds = list; else delete d.sounds;
    host().ambience?.set(list);
    badges.refresh();
  });
}

/** a fishing beach's sounds (null: none any more) */
export function setZoneSounds(zone: string, list: SoundPlace[] | null): void {
  if (list?.length) zones.set(zone, list); else zones.delete(zone);
  flush();
}

// ------------------------------------------------------------------ the badges (the editor only)
/** Clay's badge (an octahedron of 1.5 m) for every sound, and the selected one's radii drawn on the ground: made on
 *  change, shown while the editor is open; nothing in play */
class Badges {
  private group: THREE.Group | null = null;
  private mesh: THREE.InstancedMesh | null = null;
  private rings: FatLine[] = [];
  private readonly geo = new THREE.OctahedronGeometry(1.5, 0);
  private readonly mat = new THREE.MeshBasicMaterial({ color: '#5ad2ff', transparent: true, opacity: 0.85, depthWrite: false });

  refresh(): void {
    const s = useEditor.getState(), list = Object.values(s.entities).filter((e) => isSound(e) && shown(e));
    if (!list.length && !this.group) return;
    if (!this.group) { this.group = new THREE.Group(); this.group.name = 'editor_sounds'; host().scene.add(this.group); }
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); this.mesh = null; }
    if (!this.rings.length) {
      this.rings = [new FatLine(96, EDITOR_LINE.reach, 3, 'editor_sound_reach'), new FatLine(96, EDITOR_LINE.core, 2.5, 'editor_sound_core')];
      for (const r of this.rings) this.group.add(r.group);
    }
    for (const r of this.rings) r.visible = false;
    if (list.length) {
      const m = new THREE.InstancedMesh(this.geo, this.mat, list.length), o = new THREE.Object3D();
      list.forEach((e, i) => { const w = worldOf(e); o.position.set(w.x, w.y, w.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.computeBoundingSphere();
      m.renderOrder = 60;
      m.raycast = () => {};
      this.mesh = m;
      this.group.add(m);
    }
    // the selected one's reach: full volume within the green ring, silent past the yellow
    const sel = s.selectedIds.length === 1 ? s.entities[s.selectedIds[0]] : null;
    if (sel && isSound(sel)) {
      const w = worldOf(sel), p = soundParamsFrom(sel.data);
      [p.outerRadius, p.innerRadius].forEach((rad, k) => {
        if (!(rad > 0)) return;
        const n = 96, pts = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, x = w.x + Math.cos(a) * rad, z = w.z + Math.sin(a) * rad;
          pts.set([x, host().terrain.heightAt(x, -z) + 1.5, z], i * 3);
        }
        this.rings[k].through(pts, n, true);
        this.rings[k].visible = true;
      });
    }
    this.group.visible = s.editing;
  }
}
const badges = new Badges();
let lastSel: unknown = null, lastOn = false;
useEditor.subscribe((s) => {
  if (s.selectedIds === lastSel && s.editing === lastOn) return;
  lastSel = s.selectedIds;
  lastOn = s.editing;
  badges.refresh();
});

/** the sound a click hit: its badge */
function soundHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), c = new THREE.Vector3();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isSound(e) || !shown(e)) continue;
    const w = worldOf(e);
    c.set(w.x, w.y, w.z);
    if (probe.ray.distanceSqToPoint(c) > 2.6 * 2.6) continue;
    const d = probe.ray.origin.distanceTo(c);
    if (d >= bestD) continue;
    bestD = d;
    best = { entityId: e.id, kind: 'sound', subject: null, specificity: MENU_HIT.BODY + 2, distance: d };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 3 ? null : best;
}

// ------------------------------------------------------------------ the module
export function soundModule(): AccraModule {
  return {
    id: 'sound',
    title: 'Sounds',
    kind: 'sound',
    seed() {
      sounds.clear();
      zones.clear();
      const saved: SoundPlace[] = [];
      for (const r of host().worldEdits.data.sounds ?? []) {
        // (a fishing beach's sounds are its row's)
        if (r.zone) { const l = zones.get(r.zone) ?? []; l.push(r); zones.set(r.zone, l); continue; }
        sounds.set(r.id, r);
        saved.push(r);
      }
      queueMicrotask(() => badges.refresh());
      return [entity({ id: GROUP, name: 'Sounds', kind: 'group', data: { undeletable: true } }), ...saved.map(soundEntity)];
    },
    apply(e) {
      if (!isSound(e)) return;
      const r = recOf(e), was = sounds.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      sounds.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isSound(e) || teardown.on) return;
      sounds.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isSound(e) ? { translate: true, rotate: false, planar: false } : null),
    bounds(e, out) {
      if (!isSound(e)) return false;
      const w = worldOf(e);
      out.min.set(w.x - 2, w.y - 2, w.z - 2);
      out.max.set(w.x + 2, w.y + 2, w.z + 2);
      return true;
    },
    save() {
      const list = [...sounds.values(), ...[...zones.values()].flat()], d = host().worldEdits.data;
      if (list.length) d.sounds = list; else delete d.sounds;
    },
    createEntity: (pos) => createSound(pos),
    duplicable: (e) => isSound(e),
    contextMenu: { hitTest: soundHit, provider: () => null },
    // Clay's Sound panel (its library, the selected sound's settings and its preview), the Sound tool's dock tab
    PanelComponent: SoundPanel,
  };
}

// ------------------------------------------------------------------ for Clay's Sound panel (vendor/.../SoundModule.tsx)
/** a sound of `sourceId` where the view looks (the ground under the middle of the view), selected; one undo step */
export function placeSoundHere(sourceId: string): void {
  const h = host();
  const r = h.canvas.getBoundingClientRect();
  const p = h.pick(r.left + r.width / 2, r.top + r.height / 2);
  const c = h.camera.position, d = new THREE.Vector3();
  h.camera.getWorldDirection(d);
  const at = p ?? new THREE.Vector3(c.x + d.x * 150, 0, c.z + d.z * 150);
  const e = createSound([at.x, h.terrain.heightAt(at.x, -at.z), at.z], sourceId);
  useEditor.getState().addEntity(e, true, `Add ${soundSourceOrDefault(sourceId).name}`);
}

/** the time of day the sky shows (0 midnight, 0.5 noon), read again every second */
export function useSkyTime(): number {
  const [t, setT] = useState(0.5);
  useEffect(() => {
    const read = () => { const sd = (host().lighting?.sun ?? host().sky.sun).position; setT(timeOfDayFromSun(sd.x, sd.y, sd.z, host().night())); };
    read();
    const id = setInterval(read, 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}
