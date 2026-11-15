// The tools' keys, in one table (Kobina, 6 Nov 2026: "K : drop curb" and "the tools menus in dropdowns should show
// their shortcuts if they have"): the editor's hotkeys (vendor/sculptor/state/bootstrap.ts) set the tool a key names,
// and the toolbox shows the same key in each tool's tooltip and fly-out row (vendor/sculptor/ui/Toolbar.tsx,
// ToolGroupButton.tsx). A key added here is a key that works and is shown, both at once.
//
// The keys that are not tools stay where they act: J joins picked path nodes and Ctrl/⌘ K breaks them apart or away
// (src/editor/draw.ts), G opens the Blocks window, I isolates, O and H the camera's orbit and pan (gizmo.ts CAMERA_TOOLS).
import type { ToolId } from '@sculptor/core/types';
import { TRANSFORM_TOOLS } from './gizmo';

/** a tool's key, as shown (one letter, upper case) */
export const TOOL_KEYS: Partial<Record<ToolId, string>> = {
  ...Object.fromEntries(TRANSFORM_TOOLS.map((t) => [t.id, t.key.toUpperCase()])),
  'paint.texture': 'B',
  'sculpt.raise': 'P',
  'sculpt.lower': 'L',
  'sculpt.flatten': 'F',
  'sculpt.smooth': 'E',
  'place.drop': 'K',
  zoom: 'Z',
};

const BY_KEY = new Map<string, ToolId>(Object.entries(TOOL_KEYS).map(([id, k]) => [k!.toLowerCase(), id as ToolId]));
/** the tool a key (lower case, no modifier) sets, if any */
export const toolOfKey = (k: string): ToolId | undefined => BY_KEY.get(k);

/** Ctrl or ⌘, as this machine's keyboard says it */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/**
 * A toolbox label in parts: "Name (K): how it is used" or "Name: how it is used" or "Name". The key is the table's when
 * it has one (a key in the label alone is shown too, for the tools whose keys act elsewhere).
 */
export function labelParts(label: string, id?: string): { name: string; key?: string; hint?: string } {
  const m = /^([^:(—]+?)\s*(?:\(([^)]{1,12})\))?\s*(?:[:—]\s*([\s\S]*))?$/.exec(label);
  const name = (m?.[1] ?? label).trim(), inLabel = m?.[2]?.trim(), hint = m?.[3]?.trim() || undefined;
  return { name, key: (id && TOOL_KEYS[id as ToolId]) || inLabel, hint };
}
