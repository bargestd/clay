// The cars (Kobina, 21 Oct 2026: "add a section to the assets panel where we can view cars"): his Sketchfab and
// 3D Warehouse models made game-ready by tools/models/convert.mjs and published by tools/models/publish.py to
// public/data/v1/cars (cars.json; per car a glb for each level of detail and a picture). The Assets panel's Cars
// section lists them (src/editor/ui/CarsLibrary.tsx), a placed car's Properties switch its level
// (src/editor/panels/asset.tsx). cars.json is read the first time either asks, nothing before. A car is viewed as a
// placed asset (src/editor/modules/placedAssets.tsx): set down where the view looks, at its real size (fit off),
// turned three quarters on to the camera, which flies to it; the game draws it from its id alone
// (src/render/placedAssets.ts carDef: `car/<id>`, `car/<id>/lod1`, `car/<id>/lod2`).
import * as THREE from 'three';
import { useEffect, useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity } from './accra';
import { host } from './host';
import { ASSETS, assetEntity } from './modules/placedAssets';
import { carAsset, parseCar } from '../render/placedAssets';

export interface CarLevel { file: string; triangles: number; bytes: number }
export interface Car {
  id: string; title: string; make: string;
  /** its role in traffic: sedan, hatch, suv, truck */
  role: string;
  weight: number;
  /** length, width, height (m) */
  size: [number, number, number];
  /** [0] the full model, then -lod1, -lod2 */
  levels: CarLevel[];
  /** "<id>/<id>.jpg", 320 x 200 */
  thumb: string;
  credits: { author: string; licence: string; source: string; from: string };
  /** CC BY (and not NC) */
  cc: boolean;
  warnings: string[];
}

/** the roles in the order the section shows them, and their names */
export const ROLES: readonly { role: string; title: string; one: string }[] = [
  { role: 'sedan', title: 'Sedans', one: 'sedan' },
  { role: 'hatch', title: 'Hatchbacks', one: 'hatchback' },
  { role: 'suv', title: 'SUVs', one: 'SUV' },
  { role: 'truck', title: 'Vans and trucks', one: 'van or truck' },
];
export const roleName = (role: string): string => ROLES.find((r) => r.role === role)?.one ?? role;
export const LEVEL_NAMES = ['Full detail', 'LOD 1', 'LOD 2'];

// ------------------------------------------------------------------ cars.json, read once when first asked

interface CarsState { cars: readonly Car[] | null; failed: string }
let state: CarsState = { cars: null, failed: '' };
let loading: Promise<void> | null = null;
const subs = new Set<() => void>();
const setState = (s: CarsState) => { state = s; for (const f of subs) f(); };

export const carsRoot = (): string => `${host().dataRoot}cars/`;

/** cars.json read (once; again after a failure) */
export function loadCars(): Promise<void> {
  return (loading ??= fetch(`${carsRoot()}cars.json`)
    .then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as { cars?: Car[] };
      if (!Array.isArray(j.cars)) throw new Error('no cars list');
      setState({ cars: j.cars, failed: '' });
    })
    .catch((e: unknown) => {
      loading = null;
      setState({ cars: null, failed: e instanceof Error ? e.message : String(e) });
    }));
}

/** the cars (null until read); `want`: read them now if they are not */
export function useCars(want = true): CarsState {
  useEffect(() => { if (want && !state.cars) void loadCars(); }, [want]);
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

export const carById = (id: string): Car | undefined => state.cars?.find((c) => c.id === id);

/** a car placed at one of its levels, by its asset id (null: not a car) */
export const carOf = (asset: string): { car: string; level: number; c: Car | undefined } | null => {
  const p = parseCar(asset);
  return p ? { ...p, c: carById(p.car) } : null;
};

/** what a car is called once placed: its title, and its level below the full one (written into the placement, so a
 *  reload shows it before cars.json is read) */
export const carName = (car: string, level: number): string => `${carById(car)?.title ?? car}${level ? ` · ${LEVEL_NAMES[level] ?? `LOD ${level}`}` : ''}`;

/** a placed car's model by its asset id: its name at its level */
export const carModelName = (asset: string): string => { const p = parseCar(asset); return p ? carName(p.car, p.level) : asset; };

/** a licence, short, and whether it is CC BY (the full text is its tooltip) */
export function licenceOf(c: Car): { short: string; ok: boolean; full: string } {
  const full = c.credits.licence || 'licence not known';
  let short = full.split(/\s*[(:;]/)[0].trim();
  if (/3d warehouse/i.test(full)) short = '3D Warehouse licence';
  else if (/sketchfab standard/i.test(full)) short = 'Sketchfab Standard';
  else short = short.replace(/^CC-(BY(?:-[A-Z]{2})*)-(\d(?:\.\d)?)$/i, 'CC $1 $2');
  return { short, ok: c.cc, full };
}

/** its author's name and page ("H_NMJ (https://sketchfab.com/h_nmj)") */
export function authorOf(c: Car): { name: string; url: string } {
  const a = c.credits.author.trim(), m = /^(.*?)\s*\((https?:\/\/[^)\s]+)\)$/.exec(a);
  return m ? { name: m[1], url: m[2] } : { name: a, url: '' };
}

// ------------------------------------------------------------------ placing

const V = new THREE.Vector3();

/** where the view looks, flat (three.js x, z) */
function viewDir(): { dx: number; dz: number } {
  const cam = host().camera;
  cam.getWorldDirection(V);
  // (straight down: the top of the screen is ahead)
  if (Math.hypot(V.x, V.z) < 0.05) V.set(0, 1, 0).applyQuaternion(cam.quaternion);
  const l = Math.hypot(V.x, V.z) || 1;
  return { dx: V.x / l, dz: V.z / l };
}

/** the point the middle of the view meets (ground, roof) when there is one within 3 km; else on the ground, `ahead`
 *  metres in front of the camera */
function viewPoint(ahead: number): THREE.Vector3 {
  const h = host(), r = h.canvas.getBoundingClientRect(), cam = h.camera.position;
  const p = h.pick(r.left + r.width / 2, r.top + r.height / 2);
  if (p && p.distanceTo(cam) < 3000) return p;
  const { dx, dz } = viewDir(), x = cam.x + dx * ahead, z = cam.z + dz * ahead;
  return new THREE.Vector3(x, h.terrain.heightAt(x, -z), z);
}

/** the turn that shows a car (its front +X) three quarters on to a camera looking along (dx, dz) */
const facing = (dx: number, dz: number): number => Math.atan2(dz, -dx) + 0.7;

/** a car's placement record at a point (three.js coordinates): on the ground, or on the roof the point is on */
function carRec(car: string, level: number, x: number, y: number, z: number, turn: number) {
  const lift = y - host().terrain.heightAt(x, -z);
  return {
    id: nextId('asset'), asset: carAsset(car, level), name: carName(car, level), x: +x.toFixed(2), y: +(-z).toFixed(2),
    dz: lift > 0.05 ? +lift.toFixed(2) : 0, turn: +turn.toFixed(4), scale: [1, 1, 1] as [number, number, number], fit: false as const,
  };
}

/** why a car cannot be shown now ('' when it can) */
export function carsBlocked(): string {
  return host().q.placedAssets > 0 ? '' : 'Placed assets are not drawn at this quality (Quality.placedAssets is 0)';
}

/** the camera to look, the way it looks now, at what is `w` metres across and `ht` high at a point (three.js), from as
 *  far as makes it `fill` of the view's width, a little above it */
function frame(p: THREE.Vector3, w: number, ht: number, fill: number): void {
  const h = host(), cam = h.camera, g = h.terrain.heightAt(p.x, -p.z);
  const t = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * Math.max(cam.aspect, 0.6);
  h.flyTo(p.x, -p.z, Math.max(0, p.y - g) + ht + 1.2, Math.max(5, w / (2 * fill * t)));
}

/** a car set down at a point (a drop into the view: there; else where the view looks, and the camera flies to it),
 *  selected; one undo takes it back */
export function placeCar(car: string, level = 0, at?: readonly number[]): void {
  const c = carById(car), len = c?.size[0] ?? 4.5;
  const p = at ? new THREE.Vector3(at[0], at[1], at[2]) : viewPoint(len * 2 + 6);
  const { dx, dz } = viewDir();
  const e = assetEntity(carRec(car, level, p.x, p.y, p.z, facing(dx, dz)));
  const s = useEditor.getState();
  s.addEntities([e], [e.id], `Add ${e.name}`);
  s.setStatus(`${e.name}: ${c ? `${c.levels[level]?.triangles.toLocaleString() ?? '?'} triangles, ` : ''}${c ? `${c.size[0]} m long` : 'loading'}`);
  if (!at) frame(p, len, c?.size[2] ?? 1.5, 0.4);
  whenLoaded([String(e.data.assetId)]);
}

/** the status bar says so when a car's model cannot be made (the drawer's own promise for it: nothing is loaded twice) */
function whenLoaded(assets: string[]): void {
  void host().placedAssets().then((d) => Promise.all(assets.map((a) => d.template(a).then((t) => (t ? '' : carModelName(a)))))).then((bad) => {
    const names = bad.filter(Boolean);
    if (names.length) useEditor.getState().setStatus(`${names.join(', ')}: the model did not load (the console has the loader's error)`);
  });
}

/** a car's levels of detail side by side across the view (full at the left), in a group of their own, selected; the
 *  camera flies to them */
export function placeCarLevels(car: string, at?: readonly number[]): void {
  const c = carById(car), n = c?.levels.length ?? 3, len = c?.size[0] ?? 4.5, gap = len + 1.5;
  const p = at ? new THREE.Vector3(at[0], at[1], at[2]) : viewPoint(gap * n + 6);
  const { dx, dz } = viewDir(), turn = facing(dx, dz);
  // (across the view: the camera's right, flat)
  const rx = -dz, rz = dx;
  const gid = nextId('group');
  const parent = entity({ id: gid, name: `${c?.title ?? car}: levels of detail`, kind: 'group', parentId: ASSETS, position: [p.x, p.y, p.z] });
  const kids: EntityBase[] = [];
  for (let k = 0; k < n; k++) {
    const o = (k - (n - 1) / 2) * gap, x = p.x + rx * o, z = p.z + rz * o;
    // (each on the ground where it is; filed in the group, so its numbers are the group's local ones)
    const e = assetEntity(carRec(car, k, x, host().terrain.heightAt(x, -z), z, turn), gid);
    kids.push({ ...e, position: [x - p.x, e.position[1] - p.y, z - p.z] });
  }
  const s = useEditor.getState();
  s.addEntities([parent, ...kids], [gid], `Add ${parent.name}`);
  s.setStatus(`${parent.name}: ${c ? c.levels.map((l, k) => `${LEVEL_NAMES[k] ?? k} ${l.triangles.toLocaleString()}`).join(', ') : 'loading'}`);
  if (!at) frame(p, gap * (n - 1) + len, c?.size[2] ?? 1.5, 0.7);
  whenLoaded(kids.map((k) => String(k.data.assetId)));
}

/** a placed car at another of its levels (its name follows, unless it was renamed); one undo step */
export function setCarLevel(e: EntityBase, level: number): void {
  const p = parseCar(String(e.data.assetId ?? ''));
  if (!p || p.level === level) return;
  const st = useEditor.getState();
  st.pushHistory('Level of detail');
  st.updateEntity(e.id, { ...(e.name === carName(p.car, p.level) ? { name: carName(p.car, level) } : {}), data: { ...e.data, assetId: carAsset(p.car, level) } });
  const n = carById(p.car)?.levels[level]?.triangles;
  st.setStatus(`${carName(p.car, level)}${n ? `: ${n.toLocaleString()} triangles` : ''}`);
  whenLoaded([carAsset(p.car, level)]);
}
