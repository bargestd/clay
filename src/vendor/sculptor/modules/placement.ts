/**
 * Click-to-place for the "place" toolbox tools: when one is active, clicking the
 * terrain drops that entity at the click point, sitting above the surface — so
 * objects land where you click instead of always at the world origin (the lake).
 *
 * Accra Flight (src/editor): copied from flight-sim's src/sculptor/modules/placement.ts. The tools are the game's
 * (a plant, a footbridge, a building of the Buildings panel's kinds, an asset of Clay's library, a power line, a bridge, a tunnel, a text, an effect, a sound), and each is made by
 * the `createEntity` of the module that owns the tool's noun, which is the registry's contract already; an asset
 * places as Clay's asset browser places it (an arrangement is a group of pieces). Clay's own factories (rocks,
 * bridges, tunnels, sound…) are not here.
 */
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { registry } from '@sculptor/core/moduleRegistry';
import { placeArmedAsset } from '../../../editor/modules/placedAssets';
import { placeSubstation } from '../../../editor/modules/substations';
import { placeRail } from '../../../editor/modules/rail';

export const PLACE_TOOLS = new Set<ToolId>([
  'place.plant',
  'place.structure',
  'place.building',
  'place.asset',
  'place.powerline',
  'place.bridge',
  'place.tunnel',
  'place.text',
  'place.light',
  'place.substation',
  'place.rail',
  'place.fx',
  'place.sound',
  'place.streetlight',
  'place.signal',
  'place.flag',
  'place.splash',
  'place.hullhole',
  'place.sign',
  'place.gate',
  'place.drop',
  'place.waterfeature',
  'place.car',
  'place.person',
]);

/** the module that places for each tool (by the entity kind it owns) */
const TOOL_KIND: Partial<Record<ToolId, string>> = {
  'place.plant': 'plant',
  'place.structure': 'structure',
  'place.building': 'building',
  'place.powerline': 'powerline',
  'place.bridge': 'bridge',
  'place.tunnel': 'tunnel',
  'place.text': 'text',
  'place.light': 'light',
  'place.fx': 'fx',
  'place.sound': 'sound',
  // (Accra Flight: one module makes both; it reads the tool)
  'place.streetlight': 'pole',
  'place.signal': 'pole',
  'place.flag': 'flag',
  'place.splash': 'splashpoint',
  'place.hullhole': 'hullhole',
  'place.sign': 'sign',
  'place.gate': 'gate',
  'place.drop': 'drop',
  // (Accra Flight: the kinds placed; a water wall is drawn: src/editor/modules/waterFeatures.tsx)
  'place.waterfeature': 'waterfeature',
  'place.car': 'car',
  'place.person': 'person',
};

/** Create + add the entity for `tool` at a terrain world point (y = surface). */
export function placeAtPoint(tool: ToolId, x: number, y: number, z: number) {
  if (tool === 'place.substation') { placeSubstation([x, y, z]); return; }
  if (tool === 'place.rail') { placeRail([x, y, z]); return; }
  if (tool === 'place.asset') { placeArmedAsset([x, y, z]); return; }
  const kind = TOOL_KIND[tool];
  const mod = kind ? registry.all().find((m) => m.kind === kind || m.kinds?.includes(kind as never)) : undefined;
  const e = mod?.createEntity?.([x, y, z]);
  if (e) useEditor.getState().addEntity(e);
}
