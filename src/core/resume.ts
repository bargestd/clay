// A page reloaded while editing comes back editing, where it was (Kobina, 16 Oct 2026: "if the app/page is reloaded in
// edit mode, activate edit mode and take user to location they were before reloading"). As the page goes, the editor
// (src/editor/boot.tsx) keeps the view (the free camera's place and turn) and the tool in hand in this tab's session
// storage, or clears it when not editing; main.ts starts the camera there (before the city streams in round anywhere
// else), and the editor opens again once it has loaded. The view alone is kept past the tab too (`readLeft`): a project opened anew opens
// in the editor where it was last left (Kobina, 2 Jan 2027). Nothing of the editor is imported: main.ts reads it before the editor's chunk exists.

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
    if (r && sound(r.pose) && Date.now() - r.at < 12 * 3600e3) return r;
  } catch { /* no storage */ }
  return null;
}

const LEFT = (): string => ofProject('accra.editorLeft'), sound = (p: Resume['pose'] | undefined | null): p is Resume['pose'] => !!p && [p.x, p.y, p.z, p.yaw, p.pitch].every(Number.isFinite);
/** where this project's editor was last left, if it ever was */
export function readLeft(): Resume['pose'] | null {
  try { const p = JSON.parse(localStorage.getItem(LEFT()) ?? 'null') as Resume['pose'] | null; return sound(p) ? p : null; } catch { return null; }
}
export function writeLeft(p: Resume['pose']): void { try { if (sound(p)) localStorage.setItem(LEFT(), JSON.stringify(p)); } catch { /* no storage */ } }

/** keep it (or, with null, forget it) */
export function writeResume(r: Resume | null): void {
  try {
    if (r) sessionStorage.setItem(KEY(), JSON.stringify(r)); else sessionStorage.removeItem(KEY());
  } catch { /* no storage */ }
}
