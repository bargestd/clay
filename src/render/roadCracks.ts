// Where the roads have cracked and how it looks (Kobina, 5 Dec 2026: "the cracks should be only in max 1, 2 places on a
// road and spaced very widely and occur in rare locations ... I should be able to control the apperance"). The road
// shader draws every crack, the alligator cracking, the potholes and a concrete slab's crack only in a road's few
// cracked places (roadMaterial.ts CRACK_SITE); these are its numbers. The Ground row's Road cracks section in the
// editor (src/editor/panels/ground.tsx) changes them live, Save keeps them in world.json `settings.ground` (as
// crackSpacing, crackChance, ...: savedKey), and the game applies them at start (main.ts), the shipped build too.
// Uniforms only: changing one compiles nothing.
import * as THREE from 'three';
import type { SettingValue } from '../data/worldEdits';

export interface CrackField { k: string; label: string; min: number; max: number; step: number; def: number; group: 'Where' | 'Look'; hint?: string }

/** the row's fields, in order, with the game's own values */
export const CRACK_FIELDS: readonly CrackField[] = [
  { k: 'spacing', label: 'Metres between cracked places (at least)', min: 40, max: 1500, step: 10, def: 320, group: 'Where',
    hint: 'A road is cut into stretches this long; a stretch holds at most one cracked place.' },
  { k: 'chance', label: 'Share of stretches with one', min: 0, max: 1, step: 0.01, def: 0.35, group: 'Where' },
  { k: 'length', label: 'Length of a cracked place (m)', min: 2, max: 60, step: 0.5, def: 14, group: 'Where' },
  { k: 'minWear', label: 'Only on roads worn past', min: 0, max: 1, step: 0.01, def: 0.3, group: 'Where',
    hint: 'Roads less worn than this (their wear, 0 new to 1 neglected) have few or none.' },
  { k: 'amount', label: 'How far gone', min: 0, max: 1, step: 0.01, def: 0.6, group: 'Look', hint: 'A hairline or two at 0, broken up at 1.' },
  { k: 'width', label: 'Width', min: 0.3, max: 3, step: 0.05, def: 1, group: 'Look' },
  { k: 'strength', label: 'Strength (dark, sunk)', min: 0, max: 1.5, step: 0.01, def: 1, group: 'Look' },
  { k: 'alligator', label: 'Alligator cracking', min: 0, max: 1, step: 0.01, def: 0.45, group: 'Look' },
  { k: 'potholes', label: 'Share of places with a pothole', min: 0, max: 1, step: 0.01, def: 0.25, group: 'Look' },
];
const DEF: Record<string, number> = Object.fromEntries(CRACK_FIELDS.map((f) => [f.k, f.def]));
/** a field's key among the Ground row's saved values */
export const savedKey = (k: string): string => 'crack' + k[0].toUpperCase() + k.slice(1);

export function crackUniforms(): { uCrackSite: { value: THREE.Vector4 }; uCrackLook: { value: THREE.Vector4 }; uCrackHole: { value: number } } {
  return {
    uCrackSite: { value: new THREE.Vector4(DEF.spacing, DEF.chance, DEF.length, DEF.minWear) },
    uCrackLook: { value: new THREE.Vector4(DEF.amount, DEF.width, DEF.strength, DEF.alligator) },
    uCrackHole: { value: DEF.potholes },
  };
}

type CrackU = ReturnType<typeof crackUniforms>;

/** a field's value now */
export function getCrack(u: CrackU, k: string): number {
  const s = u.uCrackSite.value, l = u.uCrackLook.value;
  switch (k) {
    case 'spacing': return s.x; case 'chance': return s.y; case 'length': return s.z; case 'minWear': return s.w;
    case 'amount': return l.x; case 'width': return l.y; case 'strength': return l.z; case 'alligator': return l.w;
    case 'potholes': return u.uCrackHole.value;
    default: return DEF[k] ?? 0;
  }
}

/** set one field (an unknown key or a value that is not a number is left alone) */
export function setCrack(u: CrackU, k: string, v: number): void {
  const f = CRACK_FIELDS.find((x) => x.k === k);
  if (!f || !Number.isFinite(v)) return;
  v = Math.min(f.max, Math.max(f.min, v));
  const s = u.uCrackSite.value, l = u.uCrackLook.value;
  switch (k) {
    case 'spacing': s.x = v; break; case 'chance': s.y = v; break; case 'length': s.z = v; break; case 'minWear': s.w = v; break;
    case 'amount': l.x = v; break; case 'width': l.y = v; break; case 'strength': l.z = v; break; case 'alligator': l.w = v; break;
    case 'potholes': u.uCrackHole.value = v; break;
  }
}

/** world.json's saved values (the Ground row's) over the game's own (what is not saved goes back to its default) */
export function applyRoadCracks(u: CrackU, saved: Record<string, SettingValue> | undefined): void {
  for (const f of CRACK_FIELDS) {
    const v = saved?.[savedKey(f.k)];
    setCrack(u, f.k, typeof v === 'number' ? v : f.def);
  }
}
