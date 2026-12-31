// Inspect: one row of Entities looked at on its own (docs/research/sea-shore/06-editable.md; Kobina, 22 Dec 2026: "hide
// the individiual parts ... and inspect"). A module says which of its rows can be inspected and how each is shown
// (AccraModule.inspect); this holds what is the same for all of them: the row alone in the picture, the camera brought
// to it, the bar over the view with its name, its levels of detail, Previous, Next and Done. Escape is Done. A thing with
// a middle (a fish, a rock) turns slowly: a drag turns it by hand, the wheel comes closer. Nothing is saved and no undo
// step is made; Done puts the camera and every eye back.
// Cost: nothing while nothing is inspected (no frame hook, no listener).
import { useSyncExternalStore, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import type { View } from '../camera/freecam';
import { moduleOf } from './accra';
import { host, maybeHost } from './host';
import { onFrame } from './frame';
import './inspect.css';

/** one row, ready to be shown alone */
export interface InspectView {
  /** show it alone, and let it go again */
  start(): void;
  stop(): void;
  /** what of the scene stays in the picture, the rest of it out (none: the scene stays) */
  keep?: () => readonly (THREE.Object3D | null | undefined)[];
  /** it is turned on the spot: its middle now into `out`, and how big it is (m) */
  turn?: (out: THREE.Vector3) => number;
  /** the side it is first seen from (the camera's yaw), when it has a better one than the camera's own */
  side?: () => number;
  /** the backdrop's grey, 0 to 1 in linear light (0.09); what glows or drifts wants it darker */
  back?: number;
  /** where it is looked at from, when it is not turned (the camera flies free from there) */
  from?: View;
  /** its levels of detail, the nearest first, and showing one of them */
  levels?: readonly string[];
  level?: (i: number) => void;
  /** a line after its name */
  note?: string;
}
/** how a module's rows are inspected */
export interface Inspection {
  /** the rows Previous and Next go through, as Entities lists them */
  order(): readonly string[];
  /** a row made ready (its nearest one found, its models in), or a line saying why it cannot be shown */
  open(id: string): Promise<InspectView | string>;
}

export const inspectionOf = (e: EntityBase | undefined): Inspection | null => (e && moduleOf(e)?.inspect?.(e)) || null;

interface Now { id: string; name: string; within: string; icon: string; at: number; of: number; busy: boolean; note: string; levels: readonly string[]; level: number; turns: boolean }
let now: Now | null = null;
const subs = new Set<() => void>();
const show = (n: Now | null) => { now = n; for (const f of subs) f(); };
export const useInspecting = (): Now | null => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => now);
export const inspecting = (): string | null => now?.id ?? null;

// ------------------------------------------------------------------ what is in the picture
// The camera sees one layer of three's, given to what stays (and to the lights, which are found through the camera's
// layers too): nothing else in the scene is drawn, and no object's own `visible` is touched. Behind it a plain grey
// backdrop, so dark things and pale ones both show; a thing turned on the spot also has two lights of its own in place
// of the game's, so it looks the same by day and by night. Both are made at the first Inspect and out of the scene when
// it is done.
const ALONE = 29;
let mask = 0;
const given: THREE.Object3D[] = [];
let studio: { room: THREE.Mesh; lights: THREE.Group; key: THREE.DirectionalLight } | null = null;
function makeStudio(): NonNullable<typeof studio> {
  const geo = new THREE.SphereGeometry(1, 48, 24), y = geo.getAttribute('position'), c = new Float32Array(y.count * 3);
  // (lightest a little under the level of the eye, darker overhead and underfoot)
  for (let i = 0; i < y.count; i++) c.fill(0.45 + 0.75 * Math.exp(-(((y.getY(i) + 0.12) / 0.45) ** 2)), i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const room = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false }));
  room.frustumCulled = false;
  room.renderOrder = -100;
  const lights = new THREE.Group(), key = new THREE.DirectionalLight(0xfff6ea, 3.2), fill = new THREE.HemisphereLight(0xdfe8f0, 0x8a857c, 1.1);
  lights.add(key, key.target, fill);
  for (const o of [room, lights, key, key.target, fill]) o.layers.set(ALONE);
  return { room, lights, key };
}
function alone(v: InspectView | null): void {
  const { scene, camera } = host();
  if (given.length || mask) { camera.layers.mask = mask; for (const o of given) o.layers.disable(ALONE); given.length = 0; mask = 0; }
  if (studio) scene.remove(studio.room, studio.lights);
  const keep = v?.keep;
  if (!keep) return;
  mask = camera.layers.mask;
  const give = (o: THREE.Object3D) => { o.layers.enable(ALONE); given.push(o); };
  if (!v.turn) scene.traverse((o) => { if ((o as THREE.Light).isLight) give(o); });
  for (const k of keep()) k?.traverse(give);
  studio ??= makeStudio();
  (studio.room.material as THREE.MeshBasicMaterial).color.setScalar(v.back ?? 0.09);
  // (near for what is turned, so the air's haze does not reach it; past everything for what is flown about)
  studio.room.scale.setScalar(v.turn ? 60 : Math.min(camera.far * 0.45, 40000));
  scene.add(studio.room);
  if (v.turn) scene.add(studio.lights);
  camera.layers.mask = 1 << ALONE;
}

// ------------------------------------------------------------------ the camera
let home: { view: View; near: number; cam: boolean; nav: boolean } | null = null;
let view: InspectView | null = null, stopTick: (() => void) | null = null, asked = 0;
const mid = new THREE.Vector3();
let yaw = 0, pitch = 0.25, zoom = 1, held = false;

function tick(dt: number): void {
  const { camera, cam } = host();
  if (studio) studio.room.position.copy(camera.position);
  if (!view?.turn) return;
  const size = Math.max(0.02, view.turn(mid));
  if (!held) yaw += dt * 0.35;
  // (it fills about half the picture's height)
  const d = Math.max(0.12, (size * 0.95) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * zoom, c = Math.cos(pitch);
  camera.position.set(mid.x + Math.sin(yaw) * c * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(yaw) * c * d);
  cam.yaw = yaw; cam.pitch = -pitch;
  cam.applyRotation();
  // (the light comes over the viewer's left shoulder, wherever they turn to)
  if (studio) {
    studio.room.position.copy(camera.position);
    studio.key.target.position.copy(mid);
    studio.key.position.set(mid.x + Math.sin(yaw - 0.7) * 10, mid.y + 9, mid.z + Math.cos(yaw - 0.7) * 10);
  }
  // (the game sets the near plane from the ground under the camera: a small fish held close would be cut)
  const near = Math.max(0.01, Math.min(0.2, d * 0.1));
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
}

function onKey(e: KeyboardEvent): void {
  const t = e.target as HTMLElement | null;
  if (e.key !== 'Escape' || t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  inspectDone();
}
/** the editor closed, or the row went: Done */
let unwatch: (() => void) | null = null;
const watch = () => useEditor.subscribe((s) => { if (now && (!s.editing || !s.entities[now.id])) inspectDone(); });

/** look at this row alone */
export async function inspect(id: string): Promise<void> {
  const s = useEditor.getState(), e = s.entities[id], how = inspectionOf(e);
  if (!e || !how) return;
  const mine = ++asked, { cam, nav, camera } = host();
  if (!home) {
    home = { view: { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: cam.yaw, pitch: cam.pitch }, near: camera.near, cam: cam.enabled, nav: nav.enabled };
    addEventListener('keydown', onKey, true);
    unwatch = watch();
  }
  const list = how.order(), parent = e.parentId ? s.entities[e.parentId] : undefined;
  const head = { id, name: e.name, within: parent?.name ?? '', icon: typeof e.data.icon === 'string' ? e.data.icon : e.kind, at: list.indexOf(id), of: list.length };
  show({ ...head, busy: true, note: '', levels: now?.levels ?? [], level: 0, turns: now?.turns ?? false });
  s.select([id], false);
  let v: InspectView | string;
  try { v = await how.open(id); } catch (err) { console.warn('inspect', err); v = `It could not be shown: ${err instanceof Error ? err.message : String(err)}`; }
  if (mine !== asked) return;
  // (the last one let go and this one shown in the same breath: nothing flashes back between them)
  view?.stop();
  view = typeof v === 'string' ? null : v;
  if (!view) {
    alone(null);
    show({ ...head, busy: false, note: v as string, levels: [], level: 0, turns: false });
    return;
  }
  view.start();
  alone(view);
  const turns = !!view.turn;
  cam.cancelFlight();
  cam.enabled = nav.enabled = !turns;
  if (turns) { yaw = view.side?.() ?? cam.yaw; pitch = 0.25; zoom = 1; }
  else if (view.from) cam.set(view.from);
  stopTick ??= onFrame(tick);
  show({ ...head, busy: false, note: view.note ?? '', levels: view.levels ?? [], level: 0, turns });
}

/** the row before or after the one inspected, round the end */
export function inspectStep(by: number): void {
  const e = now && useEditor.getState().entities[now.id], list = inspectionOf(e ?? undefined)?.order() ?? [];
  if (!now || !list.length) return;
  void inspect(list[(Math.max(0, list.indexOf(now.id)) + by + list.length) % list.length]);
}

function setLevel(i: number): void {
  if (!now || !view?.level) return;
  view.level(i);
  show({ ...now, level: i });
}

/** everything as it was: the eyes, the camera, what it could do */
export function inspectDone(): void {
  asked++;
  view?.stop();
  view = null;
  stopTick?.(); stopTick = null;
  alone(null);
  removeEventListener('keydown', onKey, true);
  unwatch?.(); unwatch = null;
  if (home) {
    const { cam, nav, camera } = host();
    cam.enabled = home.cam; nav.enabled = home.nav;
    cam.set(home.view);
    camera.near = home.near;
    camera.updateProjectionMatrix();
    home = null;
  }
  held = false;
  if (now) show(null);
}

// ------------------------------------------------------------------ the bar, and the drag over the view
let lastX = 0, lastY = 0;
const down = (e: RPointerEvent<HTMLDivElement>) => { if (e.button !== 0) return; held = true; lastX = e.clientX; lastY = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); };
const move = (e: RPointerEvent<HTMLDivElement>) => {
  if (!held) return;
  yaw -= (e.clientX - lastX) * 0.008; pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - lastY) * 0.008));
  lastX = e.clientX; lastY = e.clientY;
};
const up = () => { held = false; };

/** over the view while a row is inspected (mounted once: src/editor/boot.tsx) */
export function InspectBar() {
  const n = useInspecting(), box = maybeHost()?.canvas.parentElement;
  if (!n || !box) return null;
  return createPortal(
    <div className="clay inspect" data-turns={n.turns || undefined}>
      {n.turns && <div className="inspect-turn" title="Drag to turn it, scroll to come closer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => { zoom = Math.max(0.35, Math.min(6, zoom * Math.exp(e.deltaY * 0.0015))); }} />}
      <div className="inspect-bar" role="toolbar" aria-label="Inspect">
        <span className="inspect-icon"><Icon name={n.icon} size={16} /></span>
        <span className="inspect-name"><b>{n.name}</b>{n.within && <small>{n.within}</small>}</span>
        {n.at >= 0 && <span className="inspect-count">{n.at + 1} of {n.of}</span>}
        {n.levels.length > 1 && (
          <span className="inspect-levels" role="group" aria-label="Level of detail">
            {n.levels.map((l, i) => <button key={l} type="button" aria-pressed={i === n.level} disabled={n.busy} onClick={() => setLevel(i)}>{l}</button>)}
          </span>
        )}
        <span className="inspect-go">
          <button type="button" title="The one before it in Scene entities" onClick={() => inspectStep(-1)}><Icon name="chevronLeft" size={14} /> Previous</button>
          <button type="button" title="The one after it in Scene entities" onClick={() => inspectStep(1)}>Next <Icon name="chevronRight" size={14} /></button>
          <button type="button" className="inspect-done" title="Everything back as it was (Escape)" onClick={inspectDone}>Done</button>
        </span>
        {(n.busy || n.note) && <span className="inspect-note" role="status">{n.busy ? 'Finding it…' : n.note}</span>}
      </div>
    </div>, box);
}
