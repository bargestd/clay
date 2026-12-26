// Extensions: editor features that ride on game systems which are not in every build (the vegetation, for one, is
// not committed while its models' licence is open). Each lives in src/editor/ext/<name>/index.ts, exports
// `register()`, and adds itself through the hooks below; the core editor never imports one, so it builds and runs
// without them. Found by Vite at build time (import.meta.glob): an extension that is not there is simply not loaded.
import type { ComponentType } from 'react';
import type { ToolId } from '@sculptor/core/types';
import type { Field } from './modules/settings';
import type { BrowseItem } from './frame/browse';

export interface Extension { register(): void }

/** a section of the Assets panel */
/** (a category of the Assets window: its items, or a page that draws itself) */
export interface AssetSection { order: number; title: string; Component?: ComponentType; useItems?: () => BrowseItem[] }
/** a tool button in the toolbar's place group */
export interface ToolButton { id: ToolId; icon: string; label: string }
/** a group a block opens into in Layers ("Plants"), materialised by `expand` */
export interface BlockGroup { key: string; title: string; expand(block: string): void }

/** a tool that works by dragging on the ground (a paint brush): the points are the ground under the pointer, in
 *  three.js coordinates; `erase` is Shift held */
export interface StrokeTool {
  begin(p: { x: number; y: number; z: number }, erase: boolean): void;
  move(p: { x: number; y: number; z: number }, erase: boolean): void;
  end(): void;
  /** the brush's radius (m), for the ring drawn round the pointer */
  radius(): number;
}

const assetSections: AssetSection[] = [];
const strokeTools = new Map<ToolId, StrokeTool>();
const toolBars = new Map<ToolId, ComponentType>();
const toolButtons: ToolButton[] = [];
const blockGroups: BlockGroup[] = [];
const statusControls: ComponentType[] = [];
const settingsFields = new Map<string, Field[]>();

export const addAssetSection = (s: AssetSection): void => { assetSections.push(s); assetSections.sort((a, b) => a.order - b.order); };
export const assetSectionList = (): readonly AssetSection[] => assetSections;
/** the bar under the toolbar while `tool` is armed */
export const addToolBar = (tool: ToolId, C: ComponentType): void => { toolBars.set(tool, C); };
export const toolBarFor = (tool: ToolId): ComponentType | undefined => toolBars.get(tool);
export const addToolButton = (b: ToolButton): void => { toolButtons.push(b); };
export const addStrokeTool = (tool: ToolId, t: StrokeTool): void => { strokeTools.set(tool, t); };
export const strokeToolFor = (tool: ToolId): StrokeTool | undefined => strokeTools.get(tool);
export const toolButtonList = (): readonly ToolButton[] => toolButtons;
export const addBlockGroup = (g: BlockGroup): void => { blockGroups.push(g); };
export const blockGroupList = (): readonly BlockGroup[] => blockGroups;
/** a control in the status bar, beside quality and night */
export const addStatusControl = (C: ComponentType): void => { statusControls.push(C); };
export const statusControlList = (): readonly ComponentType[] => statusControls;

/** a section of the Debug drop-up of a module's own (Street paths' layers): after Overlays, by `order` */
export interface DebugSection { order: number; title: string; Component: ComponentType; open?: boolean }
const debugSections: DebugSection[] = [];
export const addDebugSection = (s: DebugSection): void => {
  if (debugSections.some((o) => o.title === s.title)) return;
  debugSections.push(s);
  debugSections.sort((a, b) => a.order - b.order);
};
export const debugSectionList = (): readonly DebugSection[] => debugSections;
/** a field of a world-settings row (`sky`, `ground`, `sea`, `inland`, `life`) */
export const addSettingsField = (row: string, f: Field): void => { settingsFields.set(row, [...(settingsFields.get(row) ?? []), f]); };
export const settingsFieldsFor = (row: string): Field[] => settingsFields.get(row) ?? [];

let loaded = false;

/** every extension present in this build registers itself (once, before the core modules) */
export function loadExtensions(): void {
  if (loaded) return;
  loaded = true;
  const found = import.meta.glob<Extension>('./ext/*/index.ts', { eager: true });
  for (const k of Object.keys(found).sort()) found[k].register();
}
