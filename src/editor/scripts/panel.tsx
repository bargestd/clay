// Scripts under Properties: which are on a thing or on a block of the floor, and what can be set for each, drawn from what the script
// itself says can be set (its props).
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { loadScript, kindOf, valuesOf, type Loaded, type On } from '../../script/files';
import { game } from '../game';
import { isAsset } from '../modules/placedAssets';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, custom, group, type Item, type Items, note, section, select, slider, sub, text, toggle } from '../ui/panel/items';
import { onBlocks } from '../../script/stage';
import { refresh, useScripts } from './play';
import { openScripts } from './Scripts';
import { ValuesHere } from './values';

/** every script of the project, read (their props are in them) */
function useLoaded(on: boolean): Map<string, Loaded> {
  const files = useScripts((s) => s.files), read = useScripts((s) => s.read), n = useScripts((s) => s.n), [got, setGot] = useState(new Map<string, Loaded>());
  useEffect(() => { if (on && !read) void refresh(); }, [on, read]);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void Promise.all(files.map(async (f) => [f, await loadScript(f)] as const)).then((l) => { if (live) setGot(new Map(l)); });
    return () => { live = false; };
  }, [on, files, n]);
  return got;
}
const nameOf = (o: On): string => `${o.file.replace(/\.(js|rs)$/, '')}${o.name ? ` · ${o.name}` : ''}`;

function items(on: On[], where: 'thing' | 'block', got: Map<string, Loaded>, put: (l: On[], label: string, live?: boolean) => void, things: { value: string; label: string }[], id = ''): Items {
  const could: On[] = [...got.values()].flatMap((l): On[] => (where === 'thing' ? (l.thing ? [{ file: l.file }] : []) : Object.keys(l.blocks).map((name) => ({ file: l.file, name }))));
  const out: Items = on.map((o, i): Item => {
    const l = got.get(o.file), kind = l && !l.bad ? kindOf(l, o) : null, v = kind ? valuesOf(kind, o.props) : {};
    const to = (k: string, x: number | string | boolean): On[] => on.map((q, j) => (j === i ? { ...q, props: { ...q.props, [k]: x } } : q));
    return sub(nameOf(o), [
      ...(!l || l.bad ? [note(l ? `It cannot run: ${l.bad instanceof Error ? l.bad.message : String(l.bad)}` : 'There is no such script in this project', { tone: 'warn' })]
        : !kind ? [note(`It is not for a ${where}`, { tone: 'warn' })]
          : Object.entries(kind.props).map(([k, p]): Item => {
            const label = `${p.label ?? k}${p.unit ? ` (${p.unit})` : ''}`, one = { hint: p.hint, key: `${i}${k}` }, step = (x: string | boolean) => put(to(k, x), p.label ?? k);
            if (p.type === 'number') { const at = Number(v[k]), lo = p.min ?? Math.min(0, at * 4), hi = p.max ?? Math.max(10, at * 4); return slider(label, at, [lo, hi, p.step ?? (hi - lo > 20 ? 1 : 0.01)], (x) => put(to(k, x), '', true), { ...one, history: p.label ?? k }); }
            if (p.type === 'yes') return toggle(label, v[k] === true, step, one);
            if (p.type === 'color') return color(label, String(v[k]), step, { key: one.key });
            if (p.type === 'choice') return select(label, String(v[k]), (p.list ?? []).map((x) => ({ value: x, label: x })), step, one);
            if (p.type === 'thing') return select(label, String(v[k]), [{ value: '', label: 'nothing' }, ...things], step, one);
            return text(label, String(v[k]), step, { key: one.key });
          })),
      // (while it plays: what it holds)
      id && custom(`${i}live`, () => <ValuesHere file={o.file} thing={id} nth={on.slice(0, i).filter((q) => q.file === o.file).length} />),
      buttons(button('Open', () => openScripts(o.file)), button('Take off', () => put(on.filter((_, j) => j !== i), `Take ${nameOf(o)} off`))),
    ], { key: `${i}${nameOf(o)}` });
  });
  if (could.length) out.push(select('Add', '', [{ value: '', label: 'a script…' }, ...could.map((o, i) => ({ value: String(i), label: nameOf(o) }))], (x) => { if (x) put([...on, could[+x]], `Put ${nameOf(could[+x])} on`); }, { key: 'add' }));
  else out.push(note(got.size ? `None of the project's scripts is for a ${where}.` : 'The project has no scripts yet.', { inline: true }), button('Scripts', () => openScripts()));
  return out;
}

/** a placed thing's; nothing where the world has no scripts (the city) */
export function useThingScripts(e: EntityBase): Item | null {
  const yes = !!game().scripts, got = useLoaded(yes), all = useEditor((s) => (yes ? s.entities : null));
  if (!yes || !all) return null;
  const on = Array.isArray(e.data.scripts) ? e.data.scripts as On[] : [];
  const things = Object.values(all).filter(isAsset).map((x) => ({ value: x.id.replace(/^asset:/, ''), label: x.name }));
  return section('Scripts', items(on, 'thing', got, (l, label, live) => (live ? setData(e.id, 'scripts', l) : setDataStep(e.id, 'scripts', l.length ? l : undefined, label)), things, e.id.replace(/^asset:/, '')));
}
/** the floor's blocks', one block at a time */
export function useBlockScripts(e: EntityBase, blocks: string[]): Item {
  const got = useLoaded(true), all = useEditor((s) => s.entities), at = useScripts((s) => s.block), key = blocks.includes(at) ? at : blocks[0], by = onBlocks(e.data.scripts);
  const put = (l: On[], label: string, live?: boolean): void => {
    const { [key]: _, ...rest } = by, next = l.length ? { ...rest, [key]: l } : rest, s = Object.keys(next).length ? JSON.stringify(next) : undefined;
    if (live) setData(e.id, 'scripts', s); else setDataStep(e.id, 'scripts', s, label);
  };
  const things = Object.values(all).filter(isAsset).map((x) => ({ value: x.id.replace(/^asset:/, ''), label: x.name }));
  return group('Scripts on blocks', [
    blocks.length > 1 && select('Block', key, blocks.map((b) => ({ value: b, label: `${b}${by[b]?.length ? ` · ${by[b].length}` : ''}` })), (b) => useScripts.setState({ block: b })),
    ...items(by[key] ?? [], 'block', got, put, things),
  ], { key: 'band:blockscripts' });
}
