// The grass (Kobina, 9 Nov 2026: "I want grass areas to be selectable for editing. add a group entity called grass with
// one in it for now for selecting all grass, for editing. individual grass entities should be selected on the canvas
// when we click on them"). The Grass group holds one row for now, All grass: the city's grass everywhere, whose settings
// (src/grass/settings.ts: distance tiers and density, height and bumpiness, new growth, varieties, the plants and
// flowers in it, wind, season) are its Properties (src/editor/panels/grass.tsx). A click on grass in the view picks it
// (the ground there is the grass class, or the sparse one, by the pipeline's classes), after whatever stands on it.
// Its eye hides the blades and the plants (the ground's grass shader stays). Saved in world.json `grass` (none while it
// is the defaults). The game draws it in src/render/grass.ts and grassPlants.ts.
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { grassOf, isDefaultGrass, type GrassRec } from '../../grass/settings';

export const GRASS_GROUP = 'g:grass';
export const GRASS_ALL = 'grass:all';
export const isGrass = (e: EntityBase) => e.kind === 'grass' && e.data.grass === true;
export const isGrassGroup = (e: EntityBase) => e.id === GRASS_GROUP;

/** a grass row's settings */
export const recOf = (e: EntityBase | undefined): GrassRec => grassOf(e?.data.rec as Partial<GrassRec> | undefined);

function rows(saved: GrassRec | undefined): EntityBase[] {
  const p = host().camera.position;
  return [
    entity({ id: GRASS_GROUP, name: 'Grass', kind: 'group', data: { undeletable: true } }),
    entity({ id: GRASS_ALL, name: 'All grass', kind: 'grass', parentId: GRASS_GROUP, position: [p.x, 0, p.z], data: { grass: true, undeletable: true, rec: grassOf(saved) } }),
  ];
}

/** the settings to the game */
function flush(e: EntityBase): void {
  const g = host().grass();
  if (!g) return;
  g.set(recOf(e));
  g.setEnabled(shown(e));
}

// ------------------------------------------------------------------ picking
/** grass under the pointer: the ground there is the grass class (2) or the sparse one (4) */
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const c = host().groundClassAt(g.x, -g.z);
  if (c === null || ((c & 15) !== 2 && (c & 15) !== 4)) return null;
  const e = useEditor.getState().entities[GRASS_ALL];
  if (!e || !shown(e) || e.locked) return null;
  // (below anything else's body: a road, a building, a lawn's landmark standing on it is picked first)
  return { entityId: GRASS_ALL, kind: 'grass', subject: { grass: GRASS_ALL }, specificity: MENU_HIT.BODY - 6, distance: probe.ray.origin.distanceTo(g) + 0.8 };
}

export function grassModule(): AccraModule {
  return {
    id: 'grass',
    title: 'Grass',
    kind: 'grass',
    seed: () => rows(host().worldEdits.data.grass),
    apply(e, prev) {
      if (!isGrass(e)) return;
      if (!prev || prev.data !== e.data || prev.visible !== e.visible) flush(e);
    },
    save() {
      const e = useEditor.getState().entities[GRASS_ALL], w = host().worldEdits.data;
      const rec = recOf(e);
      if (e && !isDefaultGrass(rec)) w.grass = rec; else delete w.grass;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isGrass(e) || parent?.id === GRASS_GROUP,
    gizmo: () => null,
    // (no box round all the city's grass)
    ownOutline: (e) => isGrass(e),
    contextMenu: { hitTest, provider: () => null },
  };
}

/** the Grass group's own row: its eye hides its rows' grass (each row's apply sees its parent hidden) */
export function grassGroupModule(): AccraModule {
  return {
    id: GRASS_GROUP,
    title: 'Grass',
    apply(e, prev) {
      if (prev && prev.visible !== e.visible) {
        const all = useEditor.getState().entities[GRASS_ALL];
        if (all) flush(all);
      }
    },
    duplicable: () => false,
  };
}
