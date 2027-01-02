// The Plugins window (docs/research/studio D10): a project's plugins in the list, the one picked to be read or written, and beside it what it
// is, what it asks for and may do, the guide and all a plugin can do (public/clay, the one text of both). Admins and owners put them in,
// allow them and write them; the others see what runs. The code box, the guide and the list are the Scripts window's.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { MAY, PLUGIN, covers } from '../../plugin/files';
import { NameNew, Rows, Sure, useDocKeys } from '../engine/parts';
import { DocShell, SaveButton } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { bringFront, useDoc } from '../frame/docs';
import { Code } from '../code/Code';
import { SchemePick } from '../code/SchemePick';
import { Guide, Reference, useText, useWrites } from '../scripts/Scripts';
import { button, buttons, custom, note, row, section, type Items } from '../ui/panel/items';
import { Panel } from '../ui/panel/Panel';
import { makeKit } from '../ui/dockFloat';
import { again, allow, dirtyPlugins, dirtyText, drop, openPart, PARTS, put, save, settle, switchOff, sync, type, usePlugins, type Entry, type Part, type State } from './store';
import '../scripts/scripts.css';

const kit = makeKit('plugins', layoutOf([[['about'], 'about'], [['guide', 'reference'], 'guide']]));
export const openPlugins = (): void => { if (usePlugins.getState().open) bringFront('plugins'); usePlugins.setState({ open: true }); void sync(); };
const close = (): void => usePlugins.setState({ open: false });
const SAYS: Readonly<Record<State, string>> = { runs: 'runs', off: 'off', asks: 'asks to run', wrong: 'cannot be used', stopped: 'stopped' };

/** the guide's first plugin, under a name of one's own */
const firstOf = (guide: string, id: string): Record<Part, string> | null => {
  const part = (f: string): string | undefined => new RegExp(`\`\`\`\\w+ row/${f}\\n([\\s\\S]*?)\\n\`\`\``).exec(guide)?.[1];
  const code = part('main.js'), json = part('plugin.json');
  return code && json ? { 'main.js': `${code}\n`, 'plugin.json': `${json.replace(/"id": "[^"]*"/, `"id": "${id}"`)}\n` } : null;
};

function about(e: Entry, writes: boolean): Items {
  const f = e.file, a = usePlugins.getState().allowed[e.id], asked = f ? [...f.permissions.map((p) => ({ k: p as string, t: MAY[p], had: !!a?.may.includes(p) })), ...f.network.map((h) => ({ k: h, t: `Send to and read from ${h}`, had: !!a?.network.includes(h) }))] : [];
  return [
    section(f?.name ?? e.id, [
      f?.about && note(f.about, { inline: true }),
      row('Now', `${SAYS[e.state]}${f ? `, version ${f.version}` : ''}`),
      ...e.bad.map((b, i) => note(`${b.line ? `Line ${b.line}: ` : ''}${b.text}`, { key: `bad${i}`, tone: 'warn', inline: true })),
    ]),
    f && section(a?.on ? 'It may' : 'It asks to', [
      ...asked.map((x) => note(`${x.t}${x.had || !a ? '' : ' (new)'}`, { key: x.k, inline: true })),
      !asked.length && note('Nothing. It can show tools and panels, and that is all.', { inline: true }),
      a?.trusted && note('Trusted: it runs in the page, as Clay itself does, and could reach whatever you can.', { inline: true }),
      e.state === 'runs' && !a?.trusted && note('Shut in: it reaches nothing but what it was allowed.', { inline: true }),
      !writes && note('Admins and owners allow plugins and turn them off.', { inline: true }),
      writes && buttons(
        (e.state === 'asks' || e.state === 'off') && button(e.state === 'asks' || !covers(a, f) ? 'Allow and run' : 'Turn on', () => void allow(f, a?.trusted)),
        (e.state === 'runs' || e.state === 'stopped') && button('Turn off', () => void switchOff(e.id)),
        e.state === 'stopped' && button('Start again', () => again(e.id))),
      writes && a?.on && !a.trusted && custom('trust', () => <Sure key={e.id} label="Trust it" ask="Press again: it could reach all you can" run={() => void allow(f, true)} />),
      writes && a?.trusted && button('Shut it in again', () => void allow(f)),
    ]),
  ];
}

function Doc({ front }: { front: boolean }) {
  const s = usePlugins(), e = s.list.find((x) => x.id === s.id), f = `${s.id}/${s.part}`, t = s.texts[f], [naming, setNaming] = useState(false), writes = useWrites(), guide = useText('plugins.md'), ref = useText('plugin.d.ts');
  const files = useRef<HTMLInputElement>(null), wrong = e?.bad ?? [];
  useDocKeys(front, null, close);
  useEffect(() => {
    if (!front) return;
    const k = (ev: KeyboardEvent): void => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); ev.stopImmediatePropagation(); void save(); } };
    addEventListener('keydown', k, true);
    return () => removeEventListener('keydown', k, true);
  }, [front]);
  const bring = async (l: FileList | null): Promise<void> => {
    const by = Object.fromEntries(await Promise.all(Array.from(l ?? []).map(async (x) => [x.name, await x.text()] as const))) as Partial<Record<Part, string>>;
    if (by['main.js'] === undefined || by['plugin.json'] === undefined) { usePlugins.setState({ note: 'A plugin is two files: pick its plugin.json and its main.js together' }); return; }
    let id = '';
    try { id = String((JSON.parse(by['plugin.json']) as { id?: unknown }).id); } catch { /* said below */ }
    if (!PLUGIN.test(id)) { usePlugins.setState({ note: 'Its plugin.json has no id such as ama.road-kit' }); return; }
    await put(id, by as Record<Part, string>);
  };
  return (
    <DocShell kit={kit} front={front} title="Plugins" icon="fr.plug" label="Plugins" className="en-doc" close={close}
      bar={<SaveButton dirty={dirtyText(t)} busy={s.busy} onSave={() => void save()} keys="⌘S" hint="Into the project. If it runs, it starts again with what is new" />}
      tool={{ icon: 'fr.plug', name: e?.file?.name ?? (s.id || 'Plugins') }} hint={writes ? 'A plugin adds tools and panels to the editor, for everybody in the project' : 'Admins and owners put plugins in. What runs is there for you too'}
      options={s.id ? <span className="sc-parts">{PARTS.map((p) => <button type="button" key={p} className={`gx-chip ${s.part === p ? 'on' : ''}`} aria-pressed={s.part === p} onClick={() => void openPart(s.id, p)}>{p}</button>)}</span> : undefined}
      list={{ title: `Plugins · ${s.list.length}`, icon: 'fr.plug', node: <div className="gx-pane">
        {naming && <NameNew title="New plugin" example="ama.row" note="You and what it is, with a dot between" close={() => setNaming(false)} issue={(id) => (!PLUGIN.test(id) ? 'Two names with a dot between: small letters, figures, dashes' : s.list.some((x) => x.id === id) ? 'There is one of that name' : '')}
          make={(id) => { const p = firstOf(guide, id); if (p) void put(id, p, true); }} />}
        <Rows on={s.id} pick={(id) => void openPart(id)} items={s.list.map((x) => ({ id: x.id, name: x.file?.name ?? x.id, sub: PARTS.some((p) => dirtyText(s.texts[`${x.id}/${p}`])) ? 'not saved' : x.state === 'runs' ? undefined : SAYS[x.state], bad: x.bad.length > 0 }))} />
        {!s.list.length && !naming && <p className="hint">No plugins yet.</p>}
        <input ref={files} type="file" accept=".json,.js" multiple hidden aria-label="A plugin's files" onChange={(ev) => { void bring(ev.target.files); ev.target.value = ''; }} />
      </div>, acts: writes ? <>
        <button type="button" className="fr-ib" aria-label="Add a plugin from its files" title="Add a plugin from its files" onClick={() => files.current?.click()}><Icon name="load" size={15} /></button>
        <button type="button" className="fr-ib" aria-label="A new plugin" title="A new plugin" onClick={() => setNaming(!naming)}><Icon name="plus" size={15} /></button></> : undefined }}
      tabs={{ about: { title: 'About', icon: 'fr.plug', node: e ? <Panel key={e.id} items={about(e, writes)} body reorder={false} /> : <p className="hint">Pick a plugin in the list.</p> },
        guide: { title: 'Guide', icon: 'sc.guide', node: <Guide text={guide} /> }, reference: { title: 'Reference', icon: 'tables', node: <Reference text={ref} /> } }}
      view={<main className="viewport-host en-view sc-view">
        {t ? <Code path={`plugins/${f}`} text={t.text} still={!writes} type={(x) => type(f, x)} bad={s.part === 'main.js' ? wrong : []} foot={<SchemePick />} />
          : <p className="en-empty">{s.note || (s.id ? '' : 'A plugin adds tools and panels to the editor. Make one with + in the list, or add one from its files; the guide is on the right.')}</p>}
        {t && (t.newer || wrong.length > 0 || s.note) && <div className="sc-foot" role="status">
          {t.newer && <p>Somebody else changed it since.<button type="button" className="fr-bt" onClick={() => void settle(f, 'theirs')}>Take theirs</button><button type="button" className="fr-bt" onClick={() => void settle(f, 'mine')}>Keep mine</button></p>}
          {wrong.map((b, i) => <p key={i} className="bad">{b.line ? `Line ${b.line}: ` : ''}{b.text}</p>)}
          {s.note && <p className="bad">{s.note}</p>}
        </div>}
      </main>}
      status={<><span>{t ? `${t.text.split('\n').length} lines` : ''}</span><span>{`${s.list.filter((x) => x.state === 'runs').length} running`}</span><span className="push-right">{e && writes && <Sure key={e.id} label="Delete the plugin" run={() => void drop(e.id)} />}</span></>} />
  );
}
export function PluginsDoc() {
  const open = usePlugins((s) => s.open), editing = useEditor((x) => x.editing), dirty = usePlugins(dirtyPlugins);
  const front = useDoc('plugins', open ? { title: 'Plugins', icon: 'fr.plug', kit, dirty, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
