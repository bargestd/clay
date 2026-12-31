// A page reloaded while editing comes back editing, where it was (Kobina, 16 Oct 2026: "if the app/page is reloaded in
// edit mode, activate edit mode and take user to location they were before reloading"). As the page goes, the editor
// (src/editor/boot.tsx) keeps the view (the free camera's place and turn) and the tool in hand in this tab's session
// storage, or clears it when not editing; main.ts starts the camera there (before the city streams in round anywhere
// else), and the editor opens again once it has loaded. A new tab, or a page left in play, starts as before. Nothing of the
// editor is imported: main.ts reads it before the editor's chunk exists.

import { ofProject } from '../data/project';

export interface Resume {
  /** the free camera: position (three.js coordinates) and turn (radians) */
  pose: { x: number; y: number; z: number; yaw: number; pitch: number };
  /** the tool in hand */
  tool?: string;
  /** when it was kept (ms): older than half a day is not resumed */
  at: number;
}

const KEY = (): string => ofProject('accra.editorResume');

/** the editing session this tab left by reloading, if any */
export function readResume(): Resume | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(KEY()) ?? 'null') as Resume | null;
    const p = r?.pose;
    if (r && p && [p.x, p.y, p.z, p.yaw, p.pitch].every(Number.isFinite) && Date.now() - r.at < 12 * 3600e3) return r;
  } catch { /* no storage */ }
  return null;
}

/** keep it (or, with null, forget it) */
export function writeResume(r: Resume | null): void {
  try {
    if (r) sessionStorage.setItem(KEY(), JSON.stringify(r)); else sessionStorage.removeItem(KEY());
  } catch { /* no storage */ }
}
