// What is added to the editor from outside its core: by plugins (src/editor/plugins, docs/research/studio D10), those that come with Clay
// (src/editor/ext) among them, and by its own modules. Each `add…` gives back what takes it out again.
import { create } from 'zustand';
import type { ComponentType } from 'react';
import type { ToolId } from '@sculptor/core/types';
import type { Field } from './modules/settings';
import type { BrowseItem } from './frame/browse';

/** a section of the Assets panel */
/** (a category of the Assets window: its items, or a page that draws itself) */
export interface AssetSection { order: number; title: string; Component?: ComponentType; useItems?: () => BrowseItem[] }
/** a tool button in the toolbar's place group */
export interface ToolButton { id: ToolId; icon: string; name: string; hint?: string }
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

/** goes up when something was added or taken out: what lists them looks at it */
export const useAdded = create<{ n: number }>(() => ({ n: 0 }));
const told = (off: () => void) => { const say = (): void => useAdded.setState((s) => ({ n: s.n + 1 })); say(); return (): void => { off(); say(); }; };
const into = <T>(l: T[], x: T) => { l.push(x); return told(() => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }); };
const under = <K, V>(m: Map<K, V>, k: K, v: V) => { m.set(k, v); return told(() => { if (m.get(k) === v) m.delete(k); }); };

const assetSections: AssetSection[] = [];
const strokeTools = new Map<ToolId, StrokeTool>();
const toolBars = new Map<ToolId, ComponentType>();
const toolButtons: ToolButton[] = [];
const blockGroups: BlockGroup[] = [];
const statusControls: ComponentType[] = [];
const settingsFields = new Map<string, Field[]>();

export const addAssetSection = (s: AssetSection) => { const off = into(assetSections, s); assetSections.sort((a, b) => a.order - b.order); return off; };
export const assetSectionList = (): readonly AssetSection[] => assetSections;
/** the bar under the toolbar while `tool` is armed */
export const addToolBar = (tool: ToolId, C: ComponentType) => under(toolBars, tool, C);
export const toolBarFor = (tool: ToolId): ComponentType | undefined => toolBars.get(tool);
export const addToolButton = (b: ToolButton) => into(toolButtons, b);
export const addStrokeTool = (tool: ToolId, t: StrokeTool) => under(strokeTools, tool, t);
export const strokeToolFor = (tool: ToolId): StrokeTool | undefined => strokeTools.get(tool);
export const toolButtonList = (): readonly ToolButton[] => toolButtons;
export const addBlockGroup = (g: BlockGroup) => into(blockGroups, g);
export const blockGroupList = (): readonly BlockGroup[] => blockGroups;
/** a control in the status bar, beside quality and night */
export const addStatusControl = (C: ComponentType) => into(statusControls, C);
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
export const addSettingsField = (row: string, f: Field) => { const l = settingsFields.get(row) ?? []; settingsFields.set(row, l); return into(l, f); };
export const settingsFieldsFor = (row: string): Field[] => settingsFields.get(row) ?? [];
