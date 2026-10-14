// How Layers is arranged, kept between sessions: the groups made with Group (and where they are filed), and which of
// the game's rows were filed in them. Saved in public/edits/world.json `layers`; laid back over the seeded scene when
// the editor opens. A building or plant of a block is not kept here (it is filed in its block, which is only there
// while isolated), nor a drawn road (it is saved whole, with its own parent).
import type { EntityBase } from '@sculptor/core/types';
import { localTransformUnder } from '@sculptor/state/sceneGraph';
import { host } from './host';

/** a group made in the editor (Clay's ids: `group_…`) */
const isUserGroup = (e: EntityBase) => e.kind === 'group' && e.id.startsWith('group_');
const kept = (e: EntityBase) => e.kind !== 'building' && e.kind !== 'plant' && e.kind !== 'block' && e.kind !== 'road' && e.kind !== 'bridge' && !e.data.view;

/** the saved groups and filings, over the seeded scene (in place) */
export function applyLayout(out: Record<string, EntityBase>): void {
  const l = host().worldEdits.data.layers;
  if (!l) return;
  // groups first, outermost first (a group filed in another needs it there)
  const groups = [...l.groups];
  for (let pass = 0; pass < 8 && groups.length; pass++) {
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (g.parentId && !out[g.parentId]) continue;
      out[g.id] = g;
      groups.splice(i, 1);
    }
  }
  for (const [id, parentId] of Object.entries(l.parents)) {
    const e = out[id];
    if (!e || !out[parentId] || e.parentId === parentId) continue;
    // its world placement stays: its numbers become the group's local ones
    const local = localTransformUnder(e, parentId, out);
    out[id] = { ...e, parentId, position: local.position, rotation: local.rotation };
  }
}

/** the groups and filings now, into the world edits (just before they are saved) */
export function saveLayout(entities: Record<string, EntityBase>): void {
  // (a group made among a block's buildings lives with the block's rows, while it is isolated: not kept)
  const inBlock = (e: EntityBase): boolean => {
    for (let p = e.parentId ? entities[e.parentId] : undefined, n = 0; p && n < 16; p = p.parentId ? entities[p.parentId] : undefined, n++) if (p.kind === 'block') return true;
    return false;
  };
  const groups = Object.values(entities).filter((e) => isUserGroup(e) && !inBlock(e));
  const parents: Record<string, string> = {};
  for (const e of Object.values(entities)) if (kept(e) && e.parentId && entities[e.parentId] && isUserGroup(entities[e.parentId])) parents[e.id] = e.parentId;
  const d = host().worldEdits.data;
  if (groups.length || Object.keys(parents).length) d.layers = { groups, parents }; else delete d.layers;
}
