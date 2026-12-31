// A plugin's panel and its tool's options, drawn by Clay from what the plugin says is in them: the same items as Properties
// (src/editor/ui/panel/items.ts), each made here from its words and numbers alone. After anything in one is used, the plugin is asked again.
import { useEffect, useRef, useState } from 'react';
import type { Running } from '../../plugin/run';
import { ItemFields } from '../frame/BarFields';
import { button, color, note, row, section, select, slider, text, toggle, type Item, type Items } from '../ui/panel/items';
import { Panel } from '../ui/panel/Panel';
import { renew, useParts } from './parts';

type Raw = Record<string, unknown>;
const MOST = 300, str = (v: unknown, most = 200): string => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, most) : ''), num = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : or);

function useShown(p: Running, run: string): Items {
  const n = useParts((s) => s.n[p.file.id] ?? 0), [raw, setRaw] = useState<unknown[]>([]), [put, setPut] = useState<Record<string, unknown>>({}), busy = useRef(0);
  useEffect(() => {
    let on = true;
    if (run) void p.run(run).then((v) => { if (on && !busy.current) { setRaw(Array.isArray(v) ? v : []); setPut({}); } });
    return () => { on = false; };
  }, [p, run, n]);
  let left = MOST;
  const use = (key: string, f: unknown) => (v?: unknown): void => {
    const id = (f as { $f?: string } | undefined)?.$f;
    // (shown as set at once, until the plugin says what it made of it)
    if (v !== undefined) setPut((s) => ({ ...s, [key]: v }));
    if (!id) return;
    busy.current++;
    void p.run(id, ...(v === undefined ? [] : [v])).finally(() => { busy.current--; renew(p); });
  };
  const items = (l: unknown[], at: string, deep: number): Items => l.map((x, i): Item | null => {
    const o = x as Raw | null, key = `${at}${i}`, val = Object.hasOwn(put, key) ? put[key] : o?.value;
    if (!o || typeof o !== 'object' || left-- <= 0) return null;
    const label = str(o.label);
    switch (o.type) {
      case 'section': return deep < 3 ? section(str(o.title), items(Array.isArray(o.items) ? o.items : [], `${key}.`, deep + 1), { key }) : null;
      case 'slider': { const min = num(o.min, 0), max = Math.max(min + 1e-6, num(o.max, 100)), step = num(o.step, 0); return slider(label, num(val, min), [min, max, step > 0 ? step : (max - min) / 100], use(key, o.onChange), { key, history: false, suffix: str(o.unit, 12) ? ` ${str(o.unit, 12)}` : undefined, hint: str(o.hint) || undefined }); }
      case 'select': return select(label, str(val), (Array.isArray(o.options) ? o.options.slice(0, MOST) : []).map((q: unknown) => (typeof q === 'string' ? { value: q, label: q } : { value: str((q as Raw | null)?.value), label: str((q as Raw | null)?.label) })), use(key, o.onChange), { key });
      case 'toggle': return toggle(label, val === true, use(key, o.onChange), { key });
      case 'color': return color(label, /^#[0-9a-f]{6}$/i.test(str(val)) ? str(val) : '#ffffff', use(key, o.onChange), { key });
      case 'text': return text(label, str(val, 2000), use(key, o.onChange), { key, history: false });
      case 'button': return button(label, () => use(key, o.onClick)(), { key });
      case 'row': return row(label, str(o.value), { key });
      case 'note': return note(str(o.text, 2000), { key, inline: true });
      default: return null;
    }
  });
  return items(raw, '', 0);
}
const Shown = ({ p, run }: { p: Running; run: string }) => <Panel items={useShown(p, run)} body reorder={false} />;
export function PluginPane({ id }: { id: string }) {
  const at = useParts((s) => s.panels[id]);
  return at ? <Shown key={at.run} p={at.p} run={at.run} /> : <p className="hint">Its plugin is not running.</p>;
}
export function ToolFields({ p, name, run }: { p: Running; name: string; run: string }) {
  const items = useShown(p, run);
  return <><span className="to-name">{name}</span>{run && <ItemFields items={items} />}</>;
}
