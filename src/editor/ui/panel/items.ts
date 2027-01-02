// What a Properties pane or a dock tab is made of, as data (Kobina, 18 Oct 2026: "organise the properties panel as the
// Road entity dock panel is, with panel groups, sections, inner sections; based on config, since the config is
// composable"). A pane is a list of items: panel groups (bands, collapsible) holding sections (collapsible) holding
// inner sections (a heading) holding fields, with notes, rows and buttons among them. A module's pane is a function of
// the selected entity returning such a list (Panel.tsx draws it), so panes compose: the Roads tab and a road's
// Properties are one builder (src/editor/panels/roads.tsx), the Sea's sections and a water body's are the same calls.
// Falsy entries are skipped, so a list reads `cond && item`.
import type { ReactNode } from 'react';

export type Tone = 'info' | 'tip' | 'warn';
export interface Option { value: string; label: string }

interface Base {
  /** stable identity among its siblings (default: its kind and title or label) */
  key?: string;
}
/** a band of sections doing one kind of job: adding to the world (create), the thing selected (selection), or a
 *  subject of its own (plain); collapsible */
export interface GroupItem extends Base {
  type: 'group'; title: string; tone?: 'create' | 'selection' | 'plain'; open?: boolean; items: Items;
  /** its head in a colour of its own, the band tinted with it (a CSS colour: a bridge's road, set apart from the
   *  bridge's own bands; Kobina, 12 Nov 2026: "head, colored for distinction") */
  hue?: string;
}
/** a titled run of controls, collapsible; `card` on a raised surface; `wide` one row of its own in a wide dock; `hint`
 *  what it is for, as its title's tooltip */
export interface SectionItem extends Base { type: 'section'; title: string; open?: boolean; wide?: boolean; card?: boolean; hint?: string; items: Items }
/** an inner section: a heading over its own fields inside a section */
export interface SubItem extends Base { type: 'sub'; title: string; items: Items }
export interface SliderItem extends Base {
  type: 'slider'; label: string; value: number; min: number; max: number; step?: number;
  /** the undo step a drag opens (default: the label; false: none, for what is not of the world) */
  history?: string | false;
  /** what it does: its label's tooltip (every field's `hint` is; Kobina, 18 Oct 2026: descriptions as tooltips) */
  hint?: string;
  /** its unit: after the number in Kobina's scrub field (a range of few steps: src/editor/ui/ScrubField.tsx
   *  `fitsScrub`), in brackets after the label on Clay's slider; and the scrub field's decimals (default: the step's) */
  suffix?: string;
  precision?: number;
  /** drawn as Kobina's scrub field (the Scrubby slider) whatever its range (Kobina, 12 Nov 2026: the rivers' settings,
   *  every one that was a slider and a number box in the fountain project's panel); otherwise only a range of few
   *  steps is (ScrubField.tsx `fitsScrub`) */
  scrub?: boolean;
  onChange(v: number): void;
}
/** a switch: label at the left, the switch at the right edge; the label switches it too */
export interface SwitchItem extends Base { type: 'switch'; label: string; value: boolean; mixed?: boolean; /** not available now (its hint says why) */ disabled?: boolean; title?: string; hint?: string; onChange(v: boolean): void }
/** a check box before its label; the label checks it too */
export interface CheckItem extends Base { type: 'check'; label: string; value: boolean; hint?: string; onChange(v: boolean): void }
/** (`kinds`: a tool whose kinds these are, src/editor/frame/kinds.ts: picture tiles in a pane, a button with the kind's icon in the options bar) */
export interface SelectItem extends Base { type: 'select'; label: string; value: string; options: Option[]; hint?: string; kinds?: string; onChange(v: string): void }
export interface ColorItem extends Base { type: 'color'; label: string; value: string; onChange(v: string): void }
export interface TextItem extends Base { type: 'text'; label: string; value: string; history?: string | false; onChange(v: string): void }
export interface ButtonItem extends Base { type: 'button'; label: ReactNode; title?: string; active?: boolean; onClick(): void }
/** buttons side by side */
export interface ButtonsItem extends Base { type: 'buttons'; items: ButtonItem[] }
/** prose: folded into a glyph on its section's title row (Clay's InfoCard), or `inline` a line of its own */
export interface NoteItem extends Base { type: 'note'; text: ReactNode; tone?: Tone; inline?: boolean }
/** a read-out: a name and its value */
export interface RowItem extends Base { type: 'row'; label: string; value: ReactNode }
export interface DividerItem extends Base { type: 'divider' }
/** the pane's content under compact tabs (src/editor/ui/CompactTabbedView.tsx; Kobina, 18 Dec 2026: "add compact tabs
 *  support to the properties dock tab so that entities can organise their settings tab content using them"). `key`
 *  names the kind of pane: the tab open is kept under it, so the next building picked opens on the same tab. A tab
 *  with nothing in it is left out */
export interface TabsItem extends Base { type: 'tabs'; key: string; tabs: (TabItem | false | null | undefined)[] }
export interface TabItem { id: string; label: string; icon?: ReactNode; /** its tooltip */ title?: string; items: Items }
/** anything else (a list dragged to reorder, a picker): a component of its own */
export interface CustomItem extends Base { type: 'custom'; key: string; render(): ReactNode }

export type Item = GroupItem | SectionItem | SubItem | SliderItem | SwitchItem | CheckItem | SelectItem | ColorItem | TextItem | ButtonItem
  | ButtonsItem | NoteItem | RowItem | DividerItem | TabsItem | CustomItem;
export type Items = (Item | false | null | undefined | 0 | '')[];

// ------------------------------------------------------------------ builders (the config in one line each)
/** what a builder takes besides its positional arguments `K` */
type O<T, K extends keyof T> = Omit<T, 'type' | K>;

export const group = (title: string, items: Items, o: O<GroupItem, 'title' | 'items'> = {}): GroupItem => ({ type: 'group', title, items, ...o });
export const section = (title: string, items: Items, o: O<SectionItem, 'title' | 'items'> = {}): SectionItem => ({ type: 'section', title, items, ...o });
export const sub = (title: string, items: Items, o: O<SubItem, 'title' | 'items'> = {}): SubItem => ({ type: 'sub', title, items, ...o });
export const slider = (label: string, value: number, [min, max, step]: [number, number, number?], onChange: (v: number) => void,
  o: O<SliderItem, 'label' | 'value' | 'min' | 'max' | 'step' | 'onChange'> = {}): SliderItem => ({ type: 'slider', label, value, min, max, step, onChange, ...o });
export const toggle = (label: string, value: boolean, onChange: (v: boolean) => void, o: O<SwitchItem, 'label' | 'value' | 'onChange'> = {}): SwitchItem =>
  ({ type: 'switch', label, value, onChange, ...o });
export const check = (label: string, value: boolean, onChange: (v: boolean) => void, o: O<CheckItem, 'label' | 'value' | 'onChange'> = {}): CheckItem =>
  ({ type: 'check', label, value, onChange, ...o });
export const select = (label: string, value: string, options: Option[], onChange: (v: string) => void,
  o: O<SelectItem, 'label' | 'value' | 'options' | 'onChange'> = {}): SelectItem => ({ type: 'select', label, value, options, onChange, ...o });
export const color = (label: string, value: string, onChange: (v: string) => void, o: O<ColorItem, 'label' | 'value' | 'onChange'> = {}): ColorItem =>
  ({ type: 'color', label, value, onChange, ...o });
export const text = (label: string, value: string, onChange: (v: string) => void, o: O<TextItem, 'label' | 'value' | 'onChange'> = {}): TextItem =>
  ({ type: 'text', label, value, onChange, ...o });
export const button = (label: ReactNode, onClick: () => void, o: O<ButtonItem, 'label' | 'onClick'> = {}): ButtonItem => ({ type: 'button', label, onClick, ...o });
export const buttons = (...items: (ButtonItem | false | null | undefined)[]): ButtonsItem => ({ type: 'buttons', items: items.filter(Boolean) as ButtonItem[] });
export const note = (text: ReactNode, o: O<NoteItem, 'text'> = {}): NoteItem => ({ type: 'note', text, ...o });
export const row = (label: string, value: ReactNode, o: O<RowItem, 'label' | 'value'> = {}): RowItem => ({ type: 'row', label, value, ...o });
export const divider = (): DividerItem => ({ type: 'divider' });
export const tabs = (key: string, list: TabsItem['tabs']): TabsItem => ({ type: 'tabs', key, tabs: list });
export const tab = (id: string, label: string, items: Items, o: Omit<TabItem, 'id' | 'label' | 'items'> = {}): TabItem => ({ id, label, items, ...o });
export const custom = (key: string, render: () => ReactNode): CustomItem => ({ type: 'custom', key, render });

/** an entity's pane: its items, for the selected entity */
export type PanelOf<E> = (e: E) => Items;
