// Scripts under Properties: which are on a thing or on a block of the floor, and what can be set for each, drawn from what the script
// itself says can be set (its props).
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { loadScript, kindOf, valuesOf, type Kind, type Loaded, type On } from '../../script/files';
import { EVERY } from '../../script/run';
import { game } from '../game';
import { isAsset, recOf } from '../modules/placedAssets';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import type { Hook } from '../../data/worldEdits';
import { starterFor } from './starters';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, custom, group, type Item, type Items, note, row, section, select, slider, sub, text, toggle } from '../ui/panel/items';
import { onBlocks } from '../../script/stage';
import { MENU_ITEM, registerMenuProvider, type MenuItem } from '@sculptor/core/contextMenu';
import { menuAt } from '../ui/dockFloat';
import { iconOf } from '../code/fileIcons';
import { addLayerItems } from '../layerMenu';
import { moduleOf, setMore } from '../accra';
import { registry } from '@sculptor/core/moduleRegistry';
import { panelProps } from '../ui/panel/props';
import { GAME, hookName, hooksNow, KIND_OF, putHook } from './hooks';
import { add, listScriptsOnce, refresh, useScripts } from './play';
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
/** the script, and which of its own where that says more */
const nameOf = (o: On): string => { const f = o.file.replace(/\.\w+$/, ''); return o.name && o.name !== f ? `${f} · ${o.name}` : f; };

type Where = Kind['for'];
const WORD: Record<Where, string> = { thing: 'a thing', block: 'a block', area: 'an area', game: 'the whole game' };
/** those of the project's scripts that can be put there; on an area also those for any one thing */
const fitting = (got: Map<string, Loaded>, where: Where): On[] => [...got.values()].flatMap((l): On[] => [
  ...(l.thing && (where === 'thing' || where === 'area') ? [{ file: l.file }] : []),
  ...Object.entries(l.blocks).filter(([, k]) => k.for === where).map(([name]) => ({ file: l.file, name }))]);
function items(on: On[], where: Where, got: Map<string, Loaded>, put: (l: On[], label: string, live?: boolean) => void, things: { value: string; label: string }[], id = ''): Items {
  const could = fitting(got, where);
  const out: Items = on.map((o, i): Item => {
    const l = got.get(o.file), kind = l && !l.bad ? kindOf(l, o) : null, v = kind ? valuesOf(kind, o.props) : {};
    const to = (k: string, x: number | string | boolean): On[] => on.map((q, j) => (j === i ? { ...q, props: { ...q.props, [k]: x } } : q));
    return sub(nameOf(o), [
      ...(!l || l.bad ? [note(l ? `It cannot run: ${l.bad instanceof Error ? l.bad.message : String(l.bad)}` : 'There is no such script in this project', { tone: 'warn' })]
        : !kind || !(kind.for === where || kind.for === 'thing' && where === 'area') ? [note(`It is not for ${WORD[where]}`, { tone: 'warn' })]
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
  else out.push(note(got.size ? `None of the project's scripts is for ${WORD[where]}.` : 'The project has no scripts yet.', { inline: true }), button('Scripts', () => openScripts()));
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

const modelName = (e: EntityBase): string => assetStore.get(String(e.data.assetId ?? ''))?.name ?? String(e.data.assetId ?? '');
/** where the scripts of a row are kept, and for what they have to be; null: a row that is a setting of the world, or a folder */
function spotOf(e: EntityBase): { key: string; where: Where; title: string } | null {
  if (e.id === GAME) return { key: GAME, where: 'game', title: 'Scripts on the whole game' };
  if (e.id in KIND_OF) return { key: `every ${KIND_OF[e.id]}`, where: KIND_OF[e.id] === 'area' ? 'area' : 'thing', title: 'Scripts on each of them' };
  if (isAsset(e)) return { key: `every asset:${recOf(e).asset}`, where: 'thing', title: `Scripts on every ${modelName(e)}` };
  return e.data.undeletable || e.kind === 'group' || moduleOf(e)?.id === e.id ? null : { key: e.id, where: e.kind === 'trigger' ? 'area' : 'thing', title: 'Scripts' };
}
/** the scripts of anything that is no placed model, under its own Properties: the game, a thing, each of a kind (a placed model's every copy too) */
export function useHooks(e: EntityBase): Items {
  const spot = game().scripts ? spotOf(e) : null, got = useLoaded(!!spot), all = useEditor((s) => (spot ? s.entities[GAME]?.data.hooks : null) as Record<string, Hook> | null | undefined);
  if (!spot || !useEditor.getState().entities[GAME]) return [];
  const on = all?.[spot.key]?.on ?? [], each = spot.key.startsWith('every '), asset = isAsset(e), things = Object.values(useEditor.getState().entities).filter(isAsset).map((x) => ({ value: x.id.replace(/^asset:/, ''), label: x.name }));
  const put = (l: On[], label: string, live?: boolean): void => putHook(spot.key, l, label, live, asset ? modelName(e) : undefined);
  const other = e.id === GAME ? Object.entries(all ?? {}).filter(([k]) => k !== GAME) : [];
  return [
    group(spot.title, [
      ...items(on, spot.where, got, put, things, each ? '' : spot.key),
      each && note(`It runs on those within ${EVERY.near} m of the player, the nearest ${EVERY.most} at most, and stops on those left behind.`, { inline: true }),
      e.id === GAME && note('A script here is on no one thing. It runs from the start of the game to its end: score, rules, missions.', { inline: true }),
    ], { key: 'band:scripts', open: on.length > 0 || !isAsset(e) }),
    other.length > 0 && group('Scripts on other things', other.map(([k, h]) => row(hookName(k, h), <span className="sc-there">{h.on.map((o) => nameOf(o)).join(', ')}{useEditor.getState().entities[k] && <button type="button" className="sc-line" onClick={() => useEditor.getState().select([k])}>Show</button>}
      <button type="button" className="sc-line" onClick={() => putHook(k, [], `Take the scripts off ${hookName(k, h)}`)}>Take off</button></span>, { key: k })), { key: 'band:others' }),
  ];
}
setMore(useHooks);
// (the folders that hold a kind have no pane of their own. Only the Inspector is told: the rows stay their own modules')
for (const id of Object.keys(KIND_OF)) if (id.startsWith('g:')) registry.register({ id, title: id, kind: '' as EntityBase['kind'], PropertiesComponent: panelProps(useHooks) });

/** "Add a script": on a row of the list or on what is under the pointer in the view. What can be put there is read first, so it is a menu of its own */
async function addMenu(e: EntityBase, at: { x: number; y: number }): Promise<void> {
  const asset = isAsset(e), spot = asset ? { key: '', where: 'thing' as const } : spotOf(e); if (!spot) return;
  await listScriptsOnce();
  const files = useScripts.getState().files, got = new Map(await Promise.all(files.map(async (f) => [f, await loadScript(f)] as const))), could = fitting(got, spot.where);
  const put = (o: On): void => {
    useEditor.getState().select([e.id]); const now = useEditor.getState().entities[e.id] ?? e;
    if (asset) setDataStep(e.id, 'scripts', [...(Array.isArray(now.data.scripts) ? now.data.scripts as On[] : []), o], `Put ${nameOf(o)} on`); else putHook(spot.key, [...(hooksNow()[spot.key]?.on ?? []), o], `Put ${nameOf(o)} on`);
    useEditor.getState().setStatus(`${nameOf(o)} is on ${e.name} now`);
  };
  const act = (id: string, label: string, run: () => void, icon?: string): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, icon });
  menuAt([
    ...(could.length ? [{ id: 'could', items: could.map((o, i) => act(`c${i}`, nameOf(o), () => put(o), iconOf(o.file))) }] : []),
    { id: 'new', items: [act('new', `A new script for ${spot.where === 'game' ? 'the game' : e.name}`, () => void (async () => {
      const base = (spot.where === 'game' ? 'rules' : e.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)) || 'script', had = new Set(files.map((f) => f.replace(/\.\w+$/, '')));
      let n = base, i = 2; while (had.has(n)) n = `${base}-${i++}`;
      const { text, name } = starterFor(spot.where, n);
      await add(`${n}.js`, text);
      if (useScripts.getState().files.includes(`${n}.js`)) { put({ file: `${n}.js`, ...(name && { name }) }); openScripts(`${n}.js`); }
    })(), 'plus')] },
  ], at);
}
const scriptItem = (e: EntityBase, at: { x: number; y: number }): MenuItem[] => (game().scripts && (isAsset(e) || spotOf(e)) ? [{ id: 'script', kind: MENU_ITEM.ACTION, label: 'Add a script…', icon: 'fr.code', run: () => void addMenu(e, at) }] : []);
addLayerItems(scriptItem);
registerMenuProvider({ id: 'scripts', order: 1e5, provider: (ctx) => {
  const e = ctx.hit?.entityId ? useEditor.getState().entities[ctx.hit.entityId] : undefined, l = e ? scriptItem(e, ctx.pointer) : [];
  return l.length ? [{ id: 'scripts', items: l }] : null;
} });
