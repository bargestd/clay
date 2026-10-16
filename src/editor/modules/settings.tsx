// A row of the world's settings in Layers (the sky, the ground, the sea, the inland water, street life) whose
// Properties are fields of the running game. Its entity's `data` holds only what was changed: a field without a
// value shows the game's own, and taking a value away (an undo, Reset) puts the game's own back. Save writes the
// changes into public/edits/world.json `settings`, and the editor applies them again whenever the game starts.
import { useEffect, useState, type ReactNode } from 'react';
import type { EntityBase, EntityKind } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Btn, Section } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { Color, Select, Toggle } from '@sculptor/ui/controls';
import { entity, type AccraModule } from '../accra';
import { host } from '../host';
import { onFrame } from '../frame';
import { setData, setDataStep, Note } from '../ui/props';
import { settingsFieldsFor } from '../extensions';
import type { SettingValue } from '../../data/worldEdits';
import GraduatedSlider, { type GraduatedSliderMark } from '@sculptor/ui/GraduatedSliderView';
import { TIME_STOPS } from '../vendor/atmosphere/timeAxis';
import { formatClock } from '../vendor/atmosphere/sunPosition';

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
  type: 'number' | 'bool' | 'choice' | 'color' | 'time';
  min?: number;
  max?: number;
  step?: number;
  /** shown value = stored value × scale */
  scale?: number;
  options?: { value: string; label: string }[];
  /** the section it is shown in */
  group: string;
  /** the game's value now, or undefined when this preset or device has no such thing (the field is hidden) */
  get(): SettingValue | undefined;
  /** show `v` in the game; `data` has the entity's other changed values */
  set(v: SettingValue, data: Record<string, unknown>): void;
}

export interface SettingsSpec {
  id: string;
  kind: EntityKind;
  name: string;
  title: string;
  fields: Field[];
  /** a line under the fields (what applies when, what this preset lacks) */
  note?: () => ReactNode;
  /** extra content at the end of the pane */
  extra?: (e: EntityBase) => ReactNode;
  /** the Layers eye: hide or show this part of the world while editing (a view only: nothing is saved, and leaving
   *  the editor shows it again) */
  view?: (hidden: boolean) => void;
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

  function Properties({ entity: e }: { entity: EntityBase }) {
    // the game's values change under the pane (the N key, a system loading): read them again now and then
    const [, tick] = useState(0);
    useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
    const groups = [...new Set(spec.fields.map((f) => f.group))];
    const changed = Object.keys(e.data).filter((k) => !META.has(k));
    return (
      <>
        {groups.map((g) => {
          const fields = spec.fields.filter((f) => f.group === g && f.get() !== undefined);
          if (!fields.length) return null;
          return (
            <Section key={g} title={g} defaultOpen={!spec.openGroups || spec.openGroups.includes(g)}>
              {fields.map((f) => <FieldControl key={f.k} f={f} e={e} />)}
            </Section>
          );
        })}
        {spec.note && <Note>{spec.note()}</Note>}
        {spec.extra?.(e)}
        <div className="btn-row">
          <Btn
            title="Take every change away: the game's own values come back"
            onClick={() => {
              if (!changed.length) return;
              const s = useEditor.getState();
              s.pushHistory(`Reset ${spec.name}`);
              const data: Record<string, unknown> = {};
              for (const k of Object.keys(e.data)) if (META.has(k)) data[k] = e.data[k];
              s.updateEntity(e.id, { data });
            }}
          >
            Reset {spec.name.toLowerCase()} ({changed.length} changed)
          </Btn>
        </div>
      </>
    );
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
      return [entity({ id: spec.id, name: spec.name, kind: spec.group ? 'group' : spec.kind, parentId: spec.parentId ?? null,
        data: { ...saved, undeletable: true, ...(spec.icon ? { icon: spec.icon } : {}), ...(spec.group ? { view: spec.id } : {}) } })];
    },
    apply,
    removed() { /* undeletable */ },
    viewHide(_e, hidden) { spec.view?.(hidden); },
    editing(on) {
      // the eye is the editor's view: play shows everything, and the editor its view again
      const e = useEditor.getState().entities[spec.id];
      if (e && !e.visible) spec.view?.(on);
    },
    save() {
      const e = useEditor.getState().entities[spec.id];
      if (!e) return;
      const out: Record<string, SettingValue> = {};
      for (const [k, v] of Object.entries(e.data)) if (!META.has(k)) out[k] = v as SettingValue;
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[spec.id] = out; else delete all[spec.id];
    },
    PropertiesComponent: Properties,
  };
}

function FieldControl({ f, e }: { f: Field; e: EntityBase }) {
  const v = (f.k in e.data ? e.data[f.k] : f.get()) as SettingValue;
  const label = f.k in e.data ? `${f.label} •` : f.label;
  if (f.type === 'number') {
    const sc = f.scale ?? 1;
    return (
      <HistorySlider
        label={label}
        history={f.label}
        value={Number(v) * sc}
        min={(f.min ?? 0) * sc}
        max={(f.max ?? 1) * sc}
        step={(f.step ?? 0.01) * sc}
        onChange={(x) => setData(e.id, f.k, x / sc)}
      />
    );
  }
  if (f.type === 'time') {
    return (
      <GraduatedSlider
        label={label}
        value={Number(v)}
        min={0}
        max={1}
        marks={TIME_MARKS}
        format={formatClock}
        trackBackground={DAY_TRACK_GRADIENT}
        onChange={(x) => setData(e.id, f.k, x)}
        onMarkSelect={(_, i) => setDataStep(e.id, f.k, TIME_STOPS[i].timeOfDay, f.label)}
        onEditStart={() => useEditor.getState().pushHistory(f.label)}
      />
    );
  }
  if (f.type === 'bool') return <Toggle label={label} value={v === true} onChange={(x) => setDataStep(e.id, f.k, x, f.label)} />;
  if (f.type === 'choice') return <Select label={label} value={String(v)} options={f.options ?? []} onChange={(x) => setDataStep(e.id, f.k, x, f.label)} />;
  return <Color label={label} value={String(v)} onChange={(x) => setDataStep(e.id, f.k, x, f.label)} />;
}

/** run `fn` at most every `ms`, the last call always landing */
export function coalesce(fn: () => void, ms: number): () => void {
  let t = 0, due = false, lastRun = 0;
  const run = () => { t = 0; due = false; lastRun = performance.now(); fn(); };
  return () => {
    if (t) { due = true; return; }
    const wait = Math.max(0, ms - (performance.now() - lastRun));
    if (wait === 0) run(); else { due = true; t = window.setTimeout(() => { if (due) run(); }, wait); }
  };
}
