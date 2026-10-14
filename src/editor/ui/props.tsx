// The Properties pane's fields: Clay's controls (src/editor/vendor/sculptor/ui/controls.tsx) bound to one key of an
// entity's `data`. A drag is one undo step (Clay's HistorySlider opens it on the first move), a switch or a choice is
// one; every change replaces the entity's record, and the sync hands it to its module, which shows it in the game.
import type { ReactNode } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { HistoryTextField } from '@sculptor/ui/HistoryTextField';
import { Color, Select, Toggle } from '@sculptor/ui/controls';

/** write `data[k] = v` into the latest record of entity `id` (no history step: the caller opened one) */
export function setData(id: string, k: string, v: unknown): void {
  const s = useEditor.getState();
  const cur = s.entities[id];
  if (!cur) return;
  s.updateEntity(id, { data: { ...cur.data, [k]: v } });
}

/** the same, as one undo step */
export function setDataStep(id: string, k: string, v: unknown, label: string): void {
  useEditor.getState().pushHistory(label);
  setData(id, k, v);
}

export function NumberProp({ e, k, label, min, max, step = 0.01, scale = 1 }: {
  e: EntityBase; k: string; label: string; min: number; max: number; step?: number;
  /** shown value = stored value × scale (metres shown as km, a share as %) */
  scale?: number;
}) {
  const v = Number(e.data[k] ?? min);
  return (
    <HistorySlider label={label} value={v * scale} min={min * scale} max={max * scale} step={step * scale} onChange={(x) => setData(e.id, k, x / scale)} />
  );
}

export function BoolProp({ e, k, label }: { e: EntityBase; k: string; label: string }) {
  return <Toggle label={label} value={e.data[k] === true} onChange={(v) => setDataStep(e.id, k, v, label)} />;
}

export function ChoiceProp({ e, k, label, options }: { e: EntityBase; k: string; label: string; options: { value: string; label: string }[] }) {
  return <Select label={label} value={String(e.data[k] ?? '')} options={options} onChange={(v) => setDataStep(e.id, k, v, label)} />;
}

export function ColorProp({ e, k, label }: { e: EntityBase; k: string; label: string }) {
  return <Color label={label} value={String(e.data[k] ?? '#ffffff')} onChange={(v) => setDataStep(e.id, k, v, label)} />;
}

export function TextProp({ e, k, label }: { e: EntityBase; k: string; label: string }) {
  return <HistoryTextField key={e.id + k} label={label} history={label} value={String(e.data[k] ?? '')} onChange={(v) => setData(e.id, k, v)} />;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="kv"><span>{label}</span><b>{children}</b></div>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="hint">{children}</p>;
}
