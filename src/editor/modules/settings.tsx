// A row of the world's settings in Layers (the sky, the ground, the sea, the inland water, street life) whose
// Properties are fields of the running game. Its entity's `data` holds only what was changed: a field without a
// value shows the game's own, and taking a value away (an undo, Reset) puts the game's own back. Save writes the
// changes into public/edits/world.json `settings`, and the editor applies them again whenever the game starts.
import { useEffect, useState, type ReactNode } from 'react';
import type { EntityBase, EntityKind } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { onFrame } from '../frame';
import { setData, setDataStep } from '../ui/props';
import { button, color, custom, group, note, section, select, slider, text, toggle, type Item, type Items } from '../ui/panel/items';
import { settingsFieldsFor } from '../extensions';
import type { SettingValue } from '../../data/worldEdits';
import type { Inspection } from '../inspect';
import GraduatedSlider, { type GraduatedSliderMark } from '@sculptor/ui/GraduatedSliderView';
import { TIME_STOPS } from '../../vendor/atmosphere/timeAxis';
import { formatClock } from '../../vendor/atmosphere/sunPosition';

/** flight-sim's time-of-day stops as the slider's marks, and its day painted along the track (modules/sky/SkyModules.tsx) */
const TIME_MARKS: readonly GraduatedSliderMark[] = TIME_STOPS.map((stop) => ({ value: stop.timeOfDay, label: stop.label, hint: stop.description }));
const DAY_TRACK_GRADIENT = [
  'linear-gradient(90deg', '#0d1230 0%', '#141c46 18%', '#8a4a3a 25%', '#5f8fc0 33%', '#87b8dd 50%', '#5f8fc0 67%',
  '#a05a30 75%', '#141c46 82%', '#0d1230 100%)',
].join(', ');

export interface Field {
  k: string;
  label: string;
  /** 'time': a time of day (0 midnight .. 1), flight-sim's graduated slider with its stops */
  type: 'number' | 'bool' | 'choice' | 'color' | 'time' | 'text';
  min?: number;
  max?: number;
  step?: number;
  /** shown value = stored value × scale */
  scale?: number;
  options?: { value: string; label: string }[];
  /** the section it is shown in */
  group: string;
  /** made here and not a setting of a look (a floor's blocks, its scripts): Reset leaves it */
  made?: boolean;
  /** the game's value now, or undefined when this preset or device has no such thing (the field is hidden) */
  get(): SettingValue | undefined;
  /** show `v` in the game; `data` has the entity's other changed values */
  set(v: SettingValue, data: Record<string, unknown>): void;
  /** a choice that writes other fields too (a look's preset): done instead of storing the value as a step */
  pick?(v: SettingValue, e: EntityBase): void;
  /** a line under the control */
  hint?: string;
  /** shown only while this is so: what is set is kept and goes on being laid all the same */
  when?(): boolean;
}

export interface SettingsSpec {
  id: string;
  kind: EntityKind;
  name: string;
  title: string;
  fields: Field[];
  /** fields that come and go (those of the clouds picked), and everything the row says, each time any of it changes: whoever they are for takes them from there */
  more?: () => Field[];
  laid?: (data: Record<string, unknown>) => void;
  /** a line under the fields (what applies when, what this preset lacks) */
  note?: () => ReactNode;
  /** extra content at the end of the pane */
  extra?: (e: EntityBase) => ReactNode;
  /** the Layers eye: hide or show this part of the world while editing (a view only: nothing is saved, and leaving
   *  the editor shows it again) */
  view?: (hidden: boolean) => void;
  /** its eye is saved, not a view (the Sea: src/editor/modules/seaParts.tsx keeps it): whether it starts shut; play
   *  keeps it as it is set */
  shut?: () => boolean;
  /** how the row is looked at alone (src/editor/inspect.tsx) */
  inspect?: Inspection;
  /** the row it is filed under (the Sky's parts under the Sky) */
  parentId?: string;
  /** its fields saved under another row before (the sky's sun, clouds and backdrop under `sky`): taken from there */
  movedFrom?: string;
  /** its glyph in Layers, when not its kind's */
  icon?: string;
  /** the groups shown open (the rest start closed); all open without it */
  openGroups?: string[];
  /** the row is a group (Water bodies): its eye is the view, and what it holds keeps its own eyes */
  group?: boolean;
  /** what a group's section is for, by its name (what its fields do together): its title's tooltip */
  groupNotes?: Record<string, () => string>;
  /** the panel groups the sections are in (src/editor/ui/panel): each its title, the sections (the fields' groups) in
   *  it and, `label`, what a section is called there; sections in none of them go in a closed band at the end. None:
   *  one band named after the row, with every section */
  bands?: { title: string; tone?: 'selection' | 'plain'; open?: boolean; sections: string[]; label?: (section: string) => string }[];
  /** more of the pane after the bands (the Sea's outline), and before them (the Sea's What is here) */
  items?: (e: EntityBase) => Items;
  first?: (e: EntityBase) => Items;
  /** the sections shown on other rows' panes (the Sea's parts: src/editor/panels/seaPart.tsx), kept on this row */
  elsewhere?: readonly string[];
  /** data kept on the row and saved elsewhere by whoever puts it there (the blocks' names on the Floor: src/editor/blank/blocks.ts) */
  apart?: (k: string) => boolean;
}

/** the data keys that are not settings */
const META = new Set(['undeletable', 'icon', 'view']);

export function settingsModule(spec: SettingsSpec): AccraModule {
  // (and the fields extensions add to this row)
  spec = { ...spec, fields: [...spec.fields, ...settingsFieldsFor(spec.id)] };
  /** the game's own value of each field, taken just before it was first changed */
  const base = new Map<string, SettingValue>();
  /** what was last set, so a record that changed elsewhere does not set every field again */
  const last = new Map<string, SettingValue>();
  /** changes that could not be shown yet (their system had not loaded: the sea, street life) */
  let pending: EntityBase | null = null;

  const apply = (e: EntityBase) => {
    pending = null;
    spec.laid?.(e.data);
    for (const f of spec.fields) {
      const has = f.k in e.data;
      const now = f.get();
      if (now === undefined) { if (has) pending = e; continue; }
      if (has) {
        const v = e.data[f.k] as SettingValue;
        if (!base.has(f.k)) base.set(f.k, now);
        if (last.get(f.k) !== v) { f.set(v, e.data); last.set(f.k, v); }
      } else if (base.has(f.k)) {
        f.set(base.get(f.k)!, e.data);
        base.delete(f.k);
        last.delete(f.k);
      }
    }
  };
  // a system that loads after the editor (gpuocean, street life) takes its saved settings when it arrives
  let frames = 0;
  onFrame(() => {
    if (pending && ++frames % 60 === 0) apply(useEditor.getState().entities[spec.id] ?? pending);
  });

  /** the row's pane as config: its sections (the fields' groups) in their bands */
  function panel(e: EntityBase): Items {
    // the game's values change under the pane (the N key, a system loading): read them again now and then
    const [, tick] = useState(0);
    useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
    const all = [...spec.fields, ...(spec.more?.() ?? [])], shown = (g: string) => all.filter((f) => f.group === g && f.when?.() !== false && f.get() !== undefined);
    const groups = [...new Set(all.map((f) => f.group))].filter((g) => shown(g).length);
    const sectionOf = (g: string, title = g) => section(title, shown(g).map((f) => fieldItem(f, e)),
      { open: !spec.openGroups || spec.openGroups.includes(g), key: g, hint: spec.groupNotes?.[g]?.() || undefined });
    const bands = spec.bands ?? [{ title: spec.name, sections: groups }];
    const placed = new Set(bands.flatMap((b) => b.sections)), rest = groups.filter((g) => !placed.has(g) && !spec.elsewhere?.includes(g));
    const stays = (k: string): boolean => META.has(k) || spec.apart?.(k) || spec.fields.some((f) => f.k === k && f.made);
    const changed = Object.keys(e.data).filter((k) => !stays(k));
    return [
      ...(spec.first?.(e) ?? []),
      ...bands.map((b) => {
        const here = b.sections.filter((g) => groups.includes(g));
        return here.length > 0 && group(b.title, here.map((g) => sectionOf(g, b.label?.(g) ?? g)), { tone: b.tone ?? 'selection', open: b.open, key: `band:${b.title}` });
      }),
      rest.length > 0 && group('More', rest.map((g) => sectionOf(g)), { tone: 'plain', open: false, key: 'band:more' }),
      ...(spec.items?.(e) ?? []),
      spec.note && note(spec.note(), { inline: true }),
      spec.extra && custom('extra', () => spec.extra!(e)),
      button(`Reset ${spec.name.toLowerCase()} (${changed.length} changed)`, () => {
        if (!changed.length) return;
        const st = useEditor.getState();
        st.pushHistory(`Reset ${spec.name}`);
        const data: Record<string, unknown> = {};
        for (const k of Object.keys(e.data)) if (stays(k)) data[k] = e.data[k];
        st.updateEntity(e.id, { data });
      }, { title: "Take every change away: the game's own values come back" }),
    ];
  }

  return {
    id: spec.id,
    title: spec.title,
    kind: spec.kind,
    seed() {
      const all = host().worldEdits.data.settings, saved = { ...(all[spec.id] ?? {}) };
      // (fields saved under the row they used to be on)
      const old = spec.movedFrom ? all[spec.movedFrom] : undefined;
      if (old) for (const f of spec.fields) if (f.k in old && !(f.k in saved)) saved[f.k] = old[f.k];
      return [entity({ id: spec.id, name: spec.name, kind: spec.group ? 'group' : spec.kind, parentId: spec.parentId ?? null, visible: !spec.shut?.(),
        data: { ...saved, undeletable: true, ...(spec.icon ? { icon: spec.icon } : {}), ...(spec.group ? { view: spec.id } : {}) } })];
    },
    apply,
    ...(spec.inspect ? { inspect: () => spec.inspect! } : {}),
    removed() { /* undeletable */ },
    viewHide(_e, hidden) { spec.view?.(hidden); },
    editing(on) {
      // the eye is the editor's view: play shows everything, and the editor its view again
      if (spec.shut) return;
      const e = useEditor.getState().entities[spec.id];
      if (e && !e.visible) spec.view?.(on);
    },
    save() {
      const e = useEditor.getState().entities[spec.id];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(e.data)) if (!META.has(k) && !spec.apart?.(k)) out[k] = v as SettingValue;
      host().worldEdits.put('settings', spec.id, Object.keys(out).length ? out : undefined);
    },
    panel,
  };
}

/** a field as a pane item: its control, its value the row's change or else the game's own, marked • when changed */
export function fieldItem(f: Field, e: EntityBase): Item {
  const v = (f.k in e.data ? e.data[f.k] : f.get()) as SettingValue;
  const label = f.k in e.data ? `${f.label} •` : f.label;
  const o = { key: f.k, hint: f.hint };
  if (f.type === 'number') {
    const sc = f.scale ?? 1;
    return slider(label, Number(v) * sc, [(f.min ?? 0) * sc, (f.max ?? 1) * sc, (f.step ?? 0.01) * sc], (x) => setData(e.id, f.k, x / sc), { ...o, history: f.label });
  }
  if (f.type === 'time') {
    return custom(f.k, () => (
      <GraduatedSlider label={label} value={Number(v)} min={0} max={1} marks={TIME_MARKS} format={formatClock} trackBackground={DAY_TRACK_GRADIENT}
        onChange={(x) => setData(e.id, f.k, x)} onMarkSelect={(_, i) => setDataStep(e.id, f.k, TIME_STOPS[i].timeOfDay, f.label)}
        onEditStart={() => useEditor.getState().pushHistory(f.label)} />
    ));
  }
  if (f.type === 'bool') return toggle(label, v === true, (x) => setDataStep(e.id, f.k, x, f.label), o);
  if (f.type === 'text') return text(label, String(v), (x) => setDataStep(e.id, f.k, x, f.label), { key: f.k });
  if (f.type === 'choice') return select(label, String(v), f.options ?? [], (x) => (f.pick ? f.pick(x, e) : setDataStep(e.id, f.k, x, f.label)), o);
  return color(label, String(v), (x) => setDataStep(e.id, f.k, x, f.label), { key: f.k });
}

export { coalesce } from '../../core/coalesce';
