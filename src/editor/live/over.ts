// The others in the view, while a project is open together (./room.ts): where each looks from, with their name, a tag on what they have
// picked, and round every block somebody holds a line in their colour. Nothing is made until somebody else is there or a block is held.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { viewRect } from '../../ui/viewport';
import { worldOf } from '../accra';
import { onFrame } from '../frame';
import { host } from '../host';
import { nameOf, useRoom, type Person } from './room';

const COLOURS = ['#6ba6ff', '#4fc38a', '#b594ff', '#ff86bb', '#45c7cf', '#e0c04e', '#ff8576', '#a9cf55'];
/** a person's colour: by the order they came in, so that the first eight are never alike */
export function colourOf(id: string): string { const i = Object.keys(useRoom.getState().people).sort().indexOf(id); return COLOURS[Math.max(0, i) % COLOURS.length]; }
export const letters = (p: Person): string => p.name.split(/\s+/).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();

let box: HTMLDivElement | null = null, lines: THREE.LineSegments | null = null, tags = new Map<string, HTMLElement>(), started = false;
const v = new THREE.Vector3();

function tag(key: string, cls: string, text: string, colour: string): HTMLElement {
  let e = tags.get(key);
  if (!e) { e = document.createElement('div'); e.className = cls; box!.append(e); tags.set(key, e); }
  if (e.textContent !== text) e.textContent = text;
  if (e.style.getPropertyValue('--who') !== colour) e.style.setProperty('--who', colour);
  return e;
}
/** put over a point of the world (three's axes); out of sight where that is behind */
function put(e: HTMLElement, p: THREE.Vector3): void {
  p.project(host().camera);
  const seen = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
  e.style.display = seen ? '' : 'none';
  if (seen) e.style.transform = `translate(${((p.x + 1) / 2) * viewRect.w}px, ${((1 - p.y) / 2) * viewRect.h}px) translate(-50%, -100%)`;
}
function frame(): void {
  const s = useRoom.getState(), ed = useEditor.getState(), show = s.on && ed.editing, who = show ? Object.entries(s.at) : [];
  if (lines) lines.visible = show;
  if (!who.length) { if (tags.size) { for (const t of tags.values()) t.remove(); tags = new Map(); } return; }
  const parent = host().canvas.parentElement ?? document.body;
  if (!box) { box = document.createElement('div'); box.className = 'lv-over'; }
  if (box.parentElement !== parent) parent.append(box);
  const used = new Set<string>();
  for (const [id, a] of who) {
    const c = colourOf(id), name = nameOf(id);
    used.add(id);
    put(tag(id, 'lv-who', name, c), v.set(a.p[0], a.p[1], a.p[2]));
    for (const pick of a.sel) {
      const e = ed.entities[pick];
      if (!e || e.data.undeletable) continue;
      const w = worldOf(e), k = `${id}/${pick}`;
      used.add(k);
      put(tag(k, 'lv-pick', name, c), v.set(w.x, w.y, w.z));
    }
  }
  for (const [k, t] of tags) if (!used.has(k)) { t.remove(); tags.delete(k); }
}
function blocks(): void {
  const f = host().frame, size = f.chunk, l = Object.values(useRoom.getState().claims).filter((c) => c.holder && c.key.startsWith('block:'));
  const at: number[] = [], col: number[] = [], c = new THREE.Color(), [x0, y0] = f.detail;
  for (const b of l) {
    const [i, j] = b.key.slice(6).split(',').map(Number), t = 0.4;
    c.set(colourOf(b.holder!));
    const x = [x0 + i * size + t, x0 + (i + 1) * size - t], y = [y0 + j * size + t, y0 + (j + 1) * size - t], h = host().terrain.heightAt((x[0] + x[1]) / 2, (y[0] + y[1]) / 2) + 0.05;
    const p = [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]];
    for (let k = 0; k < 4; k++) for (const q of [p[k], p[(k + 1) % 4]]) { at.push(q[0], h, -q[1]); col.push(c.r, c.g, c.b); }
  }
  if (!lines) { if (!at.length) return; lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true })); lines.name = 'held blocks'; host().scene.add(lines); }
  lines.geometry.dispose();
  lines.geometry = new THREE.BufferGeometry();
  lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  lines.geometry.computeBoundingSphere();
  if (!at.length) { host().scene.remove(lines); lines.geometry.dispose(); (lines.material as THREE.Material).dispose(); lines = null; }
}
/** to where they stand, looking where they look */
export function goTo(id: string): void {
  const a = useRoom.getState().at[id];
  if (a) host().cam.flyTo({ x: a.p[0], y: a.p[1], z: a.p[2], yaw: a.yaw, pitch: a.pitch });
}
export function startOver(): void {
  if (started) return;
  started = true;
  onFrame(frame);
  useRoom.subscribe((s, was) => { if (s.claims !== was.claims || s.people !== was.people) blocks(); });
  blocks();
}
