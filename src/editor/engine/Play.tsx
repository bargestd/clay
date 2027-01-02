// Playing from the editor: the arrow beside Play (from the middle of the view, a saved game, stop), "Play from here" on a
// right-click, and, once the game stops, the list of what was changed by hand while it ran, to keep or let go.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { MENU_ITEM, registerMenuProvider, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { menuAction } from '@sculptor/state/menuBuilders';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { viewRect } from '../../ui/viewport';
import { host } from '../host';
import { menuAt } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { PARAM_BY_KEY } from '../../game/graph/params';
import type { Touch } from '../../game/kit';
import { saves, slotName } from '../../game/kit/saves';
import { keepIn, type GraphAt } from './keep';
import { readUses } from './uses';

/** the player put at a point of the city, facing the way the view faces, and the game on */
export function playAt(p: { x: number; y: number; z: number }): void {
  const h = host(), g = h.game();
  if (!g) { useEditor.getState().setStatus('There is no game on this page'); return; }
  useEditor.getState().setEditing(false);
  g.kit.place({ x: p.x, y: p.y, z: p.z, heading: -h.cam.yaw });
  h.play();
}
function middle(): void {
  const p = host().pick(viewRect.x + viewRect.w / 2, viewRect.y + viewRect.h / 2);
  if (p) playAt(p); else useEditor.getState().setStatus('The middle of the view is the sky: look at the ground first');
}
export function registerPlayMenu(): void {
  registerMenuProvider({ id: 'engine.play', order: 1e6, provider: (ctx) => {
    if (!host().game()) return null;
    const p = host().pick(ctx.pointer.x, ctx.pointer.y) ?? groundPointUnder(ctx.ray);
    return p ? [{ id: 'play', items: [menuAction({ id: 'play.here', label: 'Play from here', icon: 'fr.play', run: () => playAt(p) })] }] : null;
  } });
}
export function playMenu(): MenuSection[] {
  const g = host().game(), on = !!g?.running, kept = saves(), n = g?.kit.touched.size ?? 0, none = g ? undefined : 'There is no game on this page';
  const a = (id: string, label: string, icon: string, run: () => void, disabled = none): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, icon, run, disabled });
  return [
    { id: 'from', items: [
      a('mid', 'Play from the middle of the view', 'fr.play', middle),
      { id: 'saved', kind: MENU_ITEM.SUBMENU, label: 'Play a saved game', icon: 'load', disabled: none ?? (kept.length ? undefined : 'Nothing is saved yet'),
        items: kept.map((s) => a(s.slot, `${slotName(s.slot)} · ${s.place}`, 'load', () => { useEditor.getState().setEditing(false); if (g!.kit.load(s.slot)) host().play(); })) },
    ] },
    { id: 'now', items: [
      a('keep', n ? `Keep what you changed (${n})` : 'Keep what you changed', 'save', () => ask(), none ?? (n ? undefined : 'Nothing was changed by hand while playing')),
      a('stop', 'Stop the game', 'fr.stop', () => g!.stop(), none ?? (on ? undefined : 'It is not running')),
    ] },
  ];
}
export function PlayMore() {
  return <button type="button" className="fr-ib en-more" aria-haspopup="menu" aria-label="More ways to play" {...tipAttrs({ name: 'More ways to play', hint: 'from the middle of the view, a saved game; stop; keep what you changed' })}
    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menuAt(playMenu(), { x: Math.round(r.right - 240), y: Math.round(r.bottom + 4) }); }}><Icon name="fr.menu" size={12} /></button>;
}

// ---- what was changed while playing
const useKeep = create<{ list: Touch[] }>(() => ({ list: [] }));
const ask = (): void => { const g = host().game(); if (g?.kit.touched.size) useKeep.setState({ list: [...g.kit.touched.values()] }); };
const show = (v: unknown): string => (typeof v === 'number' ? String(Number(v.toFixed(3))) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v === undefined ? '?' : Array.isArray(v) ? v.map((x) => Number((x as number).toFixed(1))).join(', ') : String(v));
const titleOf = (t: Touch, tunes: Map<string, string>): string => (t.kind === 'param' ? PARAM_BY_KEY.get(t.key)?.label ?? t.key : t.kind === 'tune' ? tunes.get(t.key) ?? t.key : t.key.replace('/', ': '));

export function KeepChanges() {
  const { list } = useKeep(), [off, setOff] = useState<Set<string>>(new Set()), [say, setSay] = useState(''), [busy, setBusy] = useState(false);
  const cam = host().gameCamera, view = useSyncExternalStore(cam.on, cam.get);
  // (asked as the game stops; while it runs, from the Play menu)
  const [was, setWas] = useState(false);
  useEffect(() => { const on = view !== null; if (was && !on) { useEditor.getState().setEditing(true); ask(); } setWas(on); }, [view, was]);
  useEffect(() => { setOff(new Set()); setSay(''); }, [list]);
  const shut = () => useKeep.setState({ list: [] });
  useEffect(() => { if (!list.length) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); shut(); } e.stopPropagation(); }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, [list.length]);
  if (!list.length) return null;
  const id = (t: Touch) => `${t.kind}:${t.key}`, tunes = new Map((host().game()?.pg.info?.defs ?? []).map((d) => [d.key, d.label])), some = list.filter((t) => !off.has(id(t)));
  const keep = async () => {
    setBusy(true); setSay('');
    try {
      const r = await fetch('/__graphs');
      if (!r.ok) throw new Error('this page has no dev server to write the files');
      const all = ((await r.json()) as { file: string; graph?: GraphAt['graph'] }[]).flatMap((x) => (x.graph ? [{ file: x.file, graph: x.graph }] : [])), k = keepIn(all, some);
      for (const c of k.changed) {
        const p = await fetch('/__graphs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) }), j = (await p.json()) as { ok: boolean; error?: string; issues?: { message: string }[] };
        if (!j.ok) throw new Error(`${c.graph.graph}: ${j.error ?? j.issues?.[0]?.message ?? 'it does not compile'}`);
      }
      const g = host().game();
      for (const t of some) if (!k.lost.includes(t.key)) g?.kit.touched.delete(id(t));
      void readUses();
      if (k.lost.length) { setSay(`Kept, but for ${k.lost.join(', ')}: no graph has it any more`); useKeep.setState({ list: list.filter((t) => k.lost.includes(t.key)) }); }
      else { useEditor.getState().setStatus(`Kept ${some.length} change${some.length === 1 ? '' : 's'} in the game's graphs`); shut(); }
    } catch (e) { setSay(`Not kept: ${e instanceof Error ? e.message : String(e)}`); }
    setBusy(false);
  };
  return (
    <div className="en-scrim clay" onPointerDown={(e) => { if (e.target === e.currentTarget) shut(); }}>
      <div className="en-modal" role="dialog" aria-modal="true" aria-label="Keep what you changed while playing">
        <header><h3>Keep what you changed while playing?</h3><button type="button" className="fr-ib" aria-label="Close" onClick={shut}><Icon name="x" size={15} /></button></header>
        <div className="en-keep">
          {list.map((t) => <label key={id(t)}><input type="checkbox" className="en-check" checked={!off.has(id(t))} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(id(t))) n.add(id(t)); return n; })} />
            <span>{titleOf(t, tunes)}</span><small>{show(t.was)}</small><Icon name="fr.next" size={12} /><b>{show(t.now)}</b></label>)}
        </div>
        <p>What is ticked goes into the game's graphs, and every game starts with it from then on. What you moved or placed in the editor is kept by Save, as always.</p>
        <footer><span className="bad">{say}</span><button type="button" className="en-btn" onClick={() => { host().game()?.kit.touched.clear(); shut(); }}>Let them go</button>
          <button type="button" className="fr-go" disabled={!some.length || busy} onClick={() => void keep()}>{busy ? 'Keeping…' : `Keep ${some.length}`}</button></footer>
      </div>
    </div>
  );
}
