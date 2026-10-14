// The scene graph the editor opens on: what each module seeds (the world's settings as rows of their own, the
// placed structures, the named areas). Blocks add their buildings and plants when isolated. Clay lists the end of the
// record at the top of Layers, so the record is filled from the last module to the first: the sky ends up on top.
import type { EntityBase } from '@sculptor/core/types';
import { accraModules } from './accra';
import { applyLayout } from './layout';

export function seedScene(): Record<string, EntityBase> {
  const out: Record<string, EntityBase> = {};
  for (const m of [...accraModules()].reverse()) for (const e of (m.seed?.() ?? []).reverse()) out[e.id] = e;
  // (and the groups made in Layers, with what was filed in them)
  applyLayout(out);
  return out;
}
