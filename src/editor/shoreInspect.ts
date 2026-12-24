// The shore's rows looked at one alone (src/editor/inspect.tsx; docs/research/sea-shore/06-editable.md): a sand patch, a wrack
// line, a track, a splash point with everything else laid on the beach out of the picture (src/editor/beachRows.ts), the sand
// itself staying, for they are in it; a hull hole seen square on. The camera is brought to it and flies free from there.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { View } from '../camera/freecam';
import { seededRows, shown } from './accra';
import { setBeachSolo } from './beachRows';
import { host } from './host';
import type { Inspection } from './inspect';

interface At { x: number; y: number; z: number }
/** a camera `far` metres from a place and `up` over it, on the side the camera is on now, looking at it */
export function seenFrom(at: At, far: number, up: number): View {
  const c = host().camera.position, dx = at.x - c.x, dz = at.z - c.z, l = Math.hypot(dx, dz), yaw = l > 0.5 ? Math.atan2(-dx, -dz) : host().cam.yaw;
  return { x: at.x + Math.sin(yaw) * far, y: at.y + up, z: at.z + Math.cos(yaw) * far, yaw, pitch: -Math.atan2(up, far) };
}
/** rows of the beach: `where` a row is looked at (its middle, how far off and how high), or why it cannot be */
export function beachInspection(is: (e: EntityBase) => boolean, where: (e: EntityBase) => { at: At; far: number; up: number; note?: string; solo?: string } | string): Inspection {
  return {
    order: () => seededRows(is).map((e) => e.id),
    async open(id) {
      const e = useEditor.getState().entities[id];
      if (!e) return 'It is gone.';
      if (!shown(e)) return 'It is hidden: turn its eye on to look at it.';
      const w = where(e);
      if (typeof w === 'string') return w;
      return { start: () => setBeachSolo(w.solo ?? id), stop: () => setBeachSolo(null), from: seenFrom(w.at, w.far, w.up), note: w.note };
    },
  };
}
