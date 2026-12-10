// Lights: lights placed by hand (Kobina, 10 Dec 2026: "I want to be able to place lights of all kinds and edit their
// settings to control them"). The Light tool puts a warm bulb three metres over the ground where it is clicked; its
// kind (a bulb, a tube, a lantern, a fire, a sodium or LED street lamp, a flood, a down light, neon), colour, strength,
// reach, beam and aim, when it is lit and its glow in Properties (src/editor/panels/lights.tsx). The game lights with
// it as with any lamp (src/render/lights/placed.ts: the local lights' capped pool). In the editor each light shows as a
// small badge in its colour with a line down to the ground, and the selected one its reach (a point light's ring) or
// its beam (a spot's cone). The Move gizmo moves it anywhere and turns it about the vertical (a spot's bearing). Saved
// in world.json `lights`; "Lights" in Layers holds them.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { pickPoint } from '../pick';
import { FatLine } from '../fatLine';
import { PLACED_DEFAULT, PLACED_OWNER, placedRecords, type PlacedLight } from '../../render/lights/placed';
import { kelvin } from '../../render/lights/records';

const GROUP = 'g:lights';
export const isLight = (e: EntityBase) => e.kind === 'light' && e.id !== GROUP;
const pidOf = (e: EntityBase): string => (e.id.startsWith('lgt:') ? e.id.slice(4) : e.id);
/** how high over the ground a new light is put (m) */
const LIFT = 3;

/** the kinds of light, and what choosing one sets (its colour, strength, reach, beam, when it is lit) */
export interface LightKind { label: string; set: Partial<PlacedLight> }
export const LIGHT_KINDS: Record<string, LightKind> = {
  bulb: { label: 'Warm bulb', set: { type: 'point', kelvin: 2700, colour: '', cd: 150, range: 12, size: 0.06, night: true } },
  tube: { label: 'Fluorescent tube', set: { type: 'point', kelvin: 4000, colour: '', cd: 250, range: 10, size: 0.3, night: true } },
  lantern: { label: 'Lantern or candle', set: { type: 'point', kelvin: 1900, colour: '', cd: 40, range: 6, size: 0.05, night: true } },
  fire: { label: 'Fire', set: { type: 'point', kelvin: 1800, colour: '', cd: 300, range: 14, size: 0.4, night: false } },
  sodium: { label: 'Street lamp (sodium)', set: { type: 'spot', colour: '#ffb559', cd: 3500, range: 34, inner: 50, outer: 76, tilt: 78, size: 0.15, night: true } },
  led: { label: 'Street lamp (LED)', set: { type: 'spot', kelvin: 4000, colour: '', cd: 4000, range: 34, inner: 50, outer: 76, tilt: 78, size: 0.15, night: true } },
  flood: { label: 'Floodlight', set: { type: 'spot', kelvin: 5000, colour: '', cd: 12000, range: 45, inner: 20, outer: 40, tilt: 35, size: 0.25, night: true } },
  down: { label: 'Down light', set: { type: 'spot', kelvin: 3000, colour: '', cd: 400, range: 8, inner: 30, outer: 55, tilt: 90, size: 0.05, night: true } },
  neon: { label: 'Neon', set: { type: 'point', colour: '#ff2a6d', cd: 60, range: 5, size: 0.3, night: false } },
};

const lights = new Map<string, PlacedLight>();

/** a light's record from its row: where it stands, and its settings (the bearing from the row's turn) */
export function recOf(e: EntityBase): PlacedLight {
  const w = worldOf(e), d = e.data;
  const r: PlacedLight = {
    id: pidOf(e), x: +w.x.toFixed(2), y: +(-w.z).toFixed(2), z: +w.y.toFixed(2),
    type: d.type === 'spot' ? 'spot' : 'point', kelvin: Number(d.kelvin ?? PLACED_DEFAULT.kelvin), cd: Number(d.cd ?? PLACED_DEFAULT.cd),
    range: Number(d.range ?? PLACED_DEFAULT.range),
  };
  if (d.kind) r.kind = String(d.kind);
  if (d.colour) r.colour = String(d.colour);
  if (r.type === 'spot') {
    r.inner = Number(d.inner ?? PLACED_DEFAULT.inner); r.outer = Number(d.outer ?? PLACED_DEFAULT.outer);
    r.tilt = Number(d.tilt ?? PLACED_DEFAULT.tilt);
    r.bearing = +((((-THREE.MathUtils.radToDeg(w.rotationY)) % 360) + 360) % 360).toFixed(1);
  }
  if (d.size !== undefined) r.size = Number(d.size);
  if (d.night === false) r.night = false;
  if (d.noGlow) r.noGlow = true;
  if (!shown(e)) r.hidden = true;
  return r;
}

function lightEntity(r: PlacedLight): EntityBase {
  const { id, x, y, z, hidden, bearing, kind, ...data } = r;
  return entity({
    id: `lgt:${id}`, name: LIGHT_KINDS[kind ?? '']?.label ?? 'Light', kind: 'light', parentId: GROUP,
    position: [x, z, -y], rotation: [0, -THREE.MathUtils.degToRad(bearing ?? 0), 0], visible: !hidden,
    data: { ...data, kind: kind ?? 'bulb', night: r.night !== false },
  });
}

/** a warm bulb three metres over the ground clicked */
export function createLight(pos: readonly number[]): EntityBase {
  return lightEntity({ id: nextId('light'), x: pos[0], y: -pos[2], z: pos[1] + LIFT, ...PLACED_DEFAULT, kind: 'bulb' });
}

let queued = false;
function flush(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const list = [...lights.values()], d = host().worldEdits.data;
    if (list.length) d.lights = list; else delete d.lights;
    feed(list);
    badges.refresh();
  });
}

/** the lights into the game's local lights (none on a preset without them) */
function feed(list: readonly PlacedLight[]): void {
  const L = host().scene.userData.localLights as { set(owner: string, recs: Float32Array | null): void } | undefined;
  L?.set(PLACED_OWNER, placedRecords(list));
}

// ------------------------------------------------------------------ the badges (the editor only)
const RGB = [0, 0, 0];
/** a light's colour as the badge shows it (sRGB, its brightest channel full) */
function badgeColour(r: PlacedLight, out: THREE.Color): THREE.Color {
  if (r.colour && /^#[0-9a-f]{6}$/i.test(r.colour)) return out.set(r.colour);
  kelvin(r.kelvin || 2700, RGB);
  const m = Math.max(RGB[0], RGB[1], RGB[2]);
  return out.setRGB(RGB[0] / m, RGB[1] / m, RGB[2] / m, THREE.LinearSRGBColorSpace);
}

/** a badge (an octahedron of 0.35 m) in each light's colour with a line down to the ground, and the selected one's
 *  reach or beam: made on change, shown while the editor is open; nothing in play */
class Badges {
  private group: THREE.Group | null = null;
  private mesh: THREE.InstancedMesh | null = null;
  private drops: FatLine | null = null;
  private reach: FatLine | null = null;
  private beam: FatLine | null = null;
  private readonly geo = new THREE.OctahedronGeometry(0.35, 0);
  private readonly mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false });
  private readonly c = new THREE.Color();

  refresh(): void {
    const s = useEditor.getState(), list = Object.values(s.entities).filter((e) => isLight(e) && shown(e));
    if (!list.length && !this.group) return;
    if (!this.group) {
      this.group = new THREE.Group();
      this.group.name = 'editor_lights';
      host().scene.add(this.group);
      this.drops = new FatLine(512, 0x9aa4b2, 1.5, 'editor_light_drops');
      // (the drops hidden behind what stands in front of them, a little faint: set on the line's own materials, so this
      // needs nothing of FatLine's that is not yet committed)
      for (const l of this.drops.group.children) {
        const m = (l as THREE.Mesh).material as THREE.Material;
        m.depthTest = true;
        m.toneMapped = false;
        m.opacity *= 0.7;
      }
      this.reach = new FatLine(96, 0xffd21a, 2.5, 'editor_light_reach');
      this.beam = new FatLine(4 + 48, 0xffd21a, 2.5, 'editor_light_beam');
      this.group.add(this.drops.group, this.reach.group, this.beam.group);
    }
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); this.mesh = null; }
    this.reach!.visible = false;
    this.beam!.visible = false;
    if (list.length) {
      const m = new THREE.InstancedMesh(this.geo, this.mat, list.length), o = new THREE.Object3D();
      // (each light's drop to the ground below it: a segment each)
      const n = Math.min(list.length, 512), pts = new Float32Array(n * 6);
      list.forEach((e, i) => {
        const w = worldOf(e);
        o.position.set(w.x, w.y, w.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, badgeColour(recOf(e), this.c));
        if (i < n) {
          const g = host().terrain.heightAt(w.x, -w.z);
          pts.set([w.x, w.y, w.z, w.x, g, w.z], i * 6);
        }
      });
      this.drops!.segments(pts, n);
      this.drops!.visible = true;
      m.computeBoundingSphere();
      m.renderOrder = 60;
      m.raycast = () => {};
      this.mesh = m;
      this.group.add(m);
    } else this.drops!.visible = false;
    const sel = s.selectedIds.length === 1 ? s.entities[s.selectedIds[0]] : null;
    if (sel && isLight(sel)) this.outline(recOf(sel));
    this.group.visible = s.editing;
  }

  /** the selected light's reach (a point light: a ring at its height) or its beam (a spot: rays to its cone's rim at
   *  its reach, and the rim) */
  private outline(r: PlacedLight): void {
    const x = r.x, y = r.z, z = -r.y;
    if (r.type !== 'spot') {
      const n = 96, pts = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.set([x + Math.cos(a) * r.range, y, z + Math.sin(a) * r.range], i * 3); }
      this.reach!.through(pts, n, true);
      this.reach!.visible = true;
      return;
    }
    const rad = Math.PI / 180, b = (r.bearing ?? 0) * rad, t = (r.tilt ?? 90) * rad;
    const f = new THREE.Vector3(Math.sin(b) * Math.cos(t), -Math.sin(t), -Math.cos(b) * Math.cos(t));
    const u = Math.abs(f.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const s1 = new THREE.Vector3().crossVectors(f, u).normalize(), s2 = new THREE.Vector3().crossVectors(f, s1);
    const half = (r.outer ?? 45) * rad, len = r.range * Math.cos(half), wide = r.range * Math.sin(half);
    // the rays from the lamp to four points of the rim, and the rim: a segment each
    const n = 48, rays = 4, pts = new Float32Array((rays + n) * 6), p = new THREE.Vector3(), q = new THREE.Vector3();
    const rim = (a: number, out: THREE.Vector3) =>
      out.set(x, y, z).addScaledVector(f, len).addScaledVector(s1, Math.cos(a) * wide).addScaledVector(s2, Math.sin(a) * wide);
    let k = 0;
    for (let i = 0; i < rays; i++) { rim((i / rays) * Math.PI * 2, p); pts.set([x, y, z, p.x, p.y, p.z], k++ * 6); }
    for (let i = 0; i < n; i++) {
      rim((i / n) * Math.PI * 2, p); rim(((i + 1) / n) * Math.PI * 2, q);
      pts.set([p.x, p.y, p.z, q.x, q.y, q.z], k++ * 6);
    }
    this.beam!.segments(pts, k);
    this.beam!.visible = true;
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

/** the light a click hit: its badge (within a metre, or a few pixels' worth far off) */
function lightHit(probe: MenuProbe): MenuHitCandidate | null {
  const s = useEditor.getState(), c = new THREE.Vector3();
  let best: MenuHitCandidate | null = null, bestD = Infinity;
  for (const e of Object.values(s.entities)) {
    if (!isLight(e) || !shown(e)) continue;
    const w = worldOf(e);
    c.set(w.x, w.y, w.z);
    const d = probe.ray.origin.distanceTo(c), reach = Math.max(0.8, d * 0.012);
    if (probe.ray.distanceSqToPoint(c) > reach * reach || d >= bestD) continue;
    bestD = d;
    best = { entityId: e.id, kind: 'light', subject: null, specificity: MENU_HIT.BODY + 3, distance: d };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < bestD - 2 ? null : best;
}

// ------------------------------------------------------------------ the module
export function lightsModule(): AccraModule {
  return {
    id: 'lights',
    title: 'Lights',
    kind: 'light',
    seed() {
      lights.clear();
      const saved = host().worldEdits.data.lights ?? [];
      for (const r of saved) lights.set(r.id, r);
      queueMicrotask(() => badges.refresh());
      return [entity({ id: GROUP, name: 'Lights', kind: 'group', data: { undeletable: true } }), ...saved.map(lightEntity)];
    },
    apply(e) {
      if (!isLight(e)) return;
      const r = recOf(e), was = lights.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      lights.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isLight(e) || teardown.on) return;
      lights.delete(pidOf(e));
      flush();
    },
    gizmo: (e) => (isLight(e) ? { translate: true, turn: true } : null),
    bounds(e, out) {
      if (!isLight(e)) return false;
      const w = worldOf(e);
      out.min.set(w.x - 1, w.y - 1, w.z - 1);
      out.max.set(w.x + 1, w.y + 1, w.z + 1);
      return true;
    },
    save() {
      const list = [...lights.values()], d = host().worldEdits.data;
      if (list.length) d.lights = list; else delete d.lights;
    },
    createEntity: (pos) => createLight(pos),
    duplicable: (e) => isLight(e),
    contextMenu: { hitTest: lightHit, provider: () => null },
  };
}
