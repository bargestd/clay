// A prefab copy's Properties, the Prefabs row's, and what a piece of an open copy has besides its own pane (src/editor/prefab/prefabs.ts).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { EntityBase } from '@sculptor/core/types';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { button, buttons, color, custom, group, note, row, section, select, slider, text, toggle, type Item, type Items } from '../ui/panel/items';
import { setData } from '../ui/props';
import { host, maybeHost } from '../host';
import { isPiece, wayOf, type Differs, type Piece, type PrefabRec, type Rec, type Setting } from '../../prefab/lay';
import { addSetting, closeCopy, copiesOf, copyOf, detach, dropMaster, fieldsOf, giveToPrefab, GROUP, isCopy, makeVariant, mastersOf, openCopy, putBack, setMaster, setSetting, usedBy, usePrefabs, valueAt } from '../prefab/prefabs';
import { listOf } from '../prefab/piecers';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import './prefab.css';

/** a field's name in words */
const WORDS: Readonly<Record<string, string>> = { dz: 'Lift', x: 'East', y: 'North', turn: 'Turn', scale: 'Size', size: 'Size', colour: 'Colour', at_m: 'Place', bearing_deg: 'Facing', lumens: 'Brightness', lux: 'Brightness', ring: 'Outline', hidden: 'Hidden', asset: 'Model', hook: 'Scripts', scripts: 'Scripts', lift: 'Height', name: 'Name', kelvin: 'Warmth', range_m: 'Reach' };
export const wordOf = (path: string): string => path.split('.').filter((k) => !/^\d+$/.test(k) && k !== 'props').map((k) => WORDS[k] ?? k.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()).map((t, i) => (i ? t : t[0].toUpperCase() + t.slice(1))).join(', ');
const brief = (v: unknown): string => (v === null || v === undefined ? 'none' : typeof v === 'number' ? String(+v.toFixed(2)) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'string' ? v : Array.isArray(v) && v.every((x) => typeof x === 'number') ? v.map((x) => +(x as number).toFixed(2)).join(', ') : 'changed');
const KIND: Readonly<Record<string, string>> = { assets: 'Model', lights: 'Light', triggers: 'Area', fx: 'Effect', sounds: 'Sound', texts: 'Text', cars: 'Car', people: 'Person', copies: 'Prefab' };
const nameOfRec = (list: string, r: Record<string, unknown>): string => String(r.name ?? r.text ?? (list === 'assets' ? assetStore.get(String(r.asset))?.name ?? r.asset : list === 'copies' ? mastersOf()[String(r.prefab)]?.name : undefined) ?? KIND[list] ?? list);
/** every piece a prefab's copy has, by the way down to it */
function piecesIn(m: PrefabRec | undefined, masters: Record<string, PrefabRec>, at = '', deep = 0): { way: string; p: Piece }[] {
  if (!m || deep > 6) return [];
  const own = m.pieces.flatMap((p) => [{ way: at + p.id, p }, ...(p.list === 'copies' ? piecesIn(masters[String(p.rec.prefab)], masters, `${at}${p.id}~`, deep + 1) : [])]);
  return [...(m.base ? piecesIn(masters[m.base], masters, at, deep + 1).filter((x) => !own.some((o) => o.way === x.way)) : []), ...own];
}

function field(s: Setting, v: unknown, put: (v: unknown, label: string | null) => void): Item {
  switch (s.kind) {
    case 'number': return slider(s.label, Number(v ?? 0), [Math.min(s.min ?? 0, Number(v ?? 0)), Math.max(s.max ?? 100, Number(v ?? 0)), s.step ?? 1], (x) => put(x, null), { key: s.key, history: s.label });
    case 'colour': return color(s.label, String(v ?? '#ffffff'), (x) => put(x, s.label), { key: s.key });
    case 'switch': return toggle(s.label, !!v, (x) => put(x, s.label), { key: s.key });
    case 'choice': return select(s.label, String(v ?? ''), (s.options ?? []).map((o) => ({ value: o, label: o })), (x) => put(x, s.label), { key: s.key });
    default: return text(s.label, String(v ?? ''), (x) => put(x, null), { key: s.key, history: s.label });
  }
}
export const settingsOf = (m: PrefabRec | undefined, masters: Record<string, PrefabRec>, deep = 0): Setting[] => {
  if (!m || deep > 6) return [];
  const own = m.settings ?? [], had = m.base ? settingsOf(masters[m.base], masters, deep + 1) : [];
  return [...had.filter((s) => !own.some((o) => o.key === s.key)).map((s) => (m.set && s.key in m.set ? { ...s, def: m.set[s.key] } : s)), ...own];
};

/** what a copy has of its own, one line each, with its two ways out */
function Own({ id, lines }: { id: string; lines: { way: string; what: string; field?: string; value?: string; asleep?: boolean }[] }) {
  return <div className="pf-own">{lines.map((l) => <div key={`${l.way}.${l.field ?? ''}`} className={l.asleep ? 'asleep' : ''}>
    <span title={l.asleep ? 'The prefab has no such piece any more. Kept in case it comes back' : undefined}><b>{l.what}</b>{l.field ? ` ${wordOf(l.field)}` : ''}{l.value !== undefined ? <i>{l.value}</i> : null}</span>
    {!l.asleep && <button type="button" title="Give it to the prefab: every copy has it" aria-label="Give it to the prefab" onClick={() => giveToPrefab(id, l.way, l.field)}><Icon name="prefab" /></button>}
    <button type="button" title="Put it back as the prefab has it" aria-label="Put back" onClick={() => putBack(id, l.way, l.field)}><Icon name="undo" /></button>
  </div>)}</div>;
}
function differences(e: EntityBase): { way: string; what: string; field?: string; value?: string; asleep?: boolean }[] {
  const d = e.data as unknown as Differs & { prefab: string }, masters = mastersOf(), all = new Map(piecesIn(masters[d.prefab], masters).map((x) => [x.way, nameOfRec(x.p.list, x.p.rec)])), asleep = new Set(host().worldEdits.laying.asleep.get(copyOf(e).id) ?? []);
  for (const p of d.added ?? []) all.set(p.id, nameOfRec(p.list, p.rec));
  const what = (w: string): string => all.get(w) ?? 'A piece that is gone';
  return [
    ...(d.added ?? []).map((p) => ({ way: p.id, what: what(p.id), value: 'added' })),
    ...(d.removed ?? []).map((w) => ({ way: w, what: what(w), value: 'taken out', asleep: asleep.has(w) })),
    ...Object.entries(d.changes ?? {}).flatMap(([w, f]) => Object.entries(f).map(([k, v]) => ({ way: w, what: what(w), field: k, value: brief(v), asleep: asleep.has(w) }))),
  ];
}

export function prefabPanel(e: EntityBase): Items {
  const masters = (useEditor((s) => s.entities[GROUP]?.data.masters) as Record<string, PrefabRec> | undefined) ?? {}, { open, master } = usePrefabs();
  if (e.id === GROUP) return [group('Prefabs', [
    !Object.keys(masters).length && note('None yet. Pick some things, right-click one of them and choose Make a prefab: they become one, and every copy of it follows when it is changed.', { inline: true }),
    ...Object.entries(masters).map(([id, m]) => { const n = usedBy(id); return section(m.name, [
      text('Name', m.name, (v) => v.trim() && setMaster(id, { name: v }, null), { history: 'Prefab name' }),
      row('Pieces', String(piecesIn(m, masters).length)), row('In the world', String(n)), m.base && row('A variant of', masters[m.base]?.name ?? m.base),
      buttons(n > 0 && button('Pick them all', () => useEditor.getState().select(copiesOf(id).map((c) => c.id))), button('Delete', () => dropMaster(id))),
    ], { key: id, open: false }); }),
  ], { tone: 'selection', key: 'prefabs' })];
  if (!isCopy(e)) return [];
  const prefab = String(e.data.prefab), m = masters[prefab], d = e.data as Differs, inner = isPiece(e.id), isOpen = open === e.id, lines = inner ? [] : differences(e), set = settingsOf(m, masters), bad = host().worldEdits.laying.bad.get(e.id.slice(5));
  return [group(e.name, [
    section('Prefab', [
      row('Copy of', m?.name ?? prefab), !inner && row('In the world', `${usedBy(prefab)}`), m?.base && row('A variant of', masters[m.base]?.name ?? m.base),
      bad && note(bad, { inline: true, tone: 'warn' }),
      !inner && (isOpen ? buttons(button('Done', closeCopy, { active: true }), button(master ? 'Work on this copy only' : 'Work on the prefab', () => openCopy(e.id, !master)))
        : buttons(button('Open this copy', () => openCopy(e.id, false), { title: 'Change its pieces: for this copy only' }), button('Edit the prefab', () => openCopy(e.id, true), { title: 'Change its pieces: every copy follows' }))),
      inner && note(`A prefab within another. What is changed here is changed ${master ? 'in the outer prefab' : 'in this copy'}, not in ${m?.name ?? 'its own prefab'}.`, { inline: true }),
    ]),
    set.length > 0 && section('Settings', set.flatMap((s) => { const own = !!d.set && s.key in d.set; return [field(s, own ? d.set![s.key] : s.def, (v, label) => setSetting(e.id, s.key, v, label)), own && button(`${s.label}: as the prefab has it`, () => setSetting(e.id, s.key, undefined, s.label), { key: `${s.key}-back` })]; })),
    lines.length > 0 && section(`Its own changes (${lines.length})`, [custom('own', () => <Own id={e.id} lines={lines} />),
      buttons(button('Put all back', () => putBack(e.id)), button('Give all to the prefab', () => giveToPrefab(e.id)))]),
    !inner && section('Where it stands', [
      slider('Size', e.scale[0], [0.1, 10, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [v, v, v] }), { history: 'Size' }),
      slider('Lift (m)', Number(e.data.dz ?? 0), [-20, 120, 0.1], (v) => setData(e.id, 'dz', v), { history: 'Lift' }),
    ]),
    !inner && section('More', [buttons(button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])), button('Make a variant', () => makeVariant(e), { title: 'A prefab of its own that follows this one, with what this copy has differently' }), button('Detach', () => detach([e.id]), { title: 'Plain things of their own: they follow the prefab no more' }))], { open: false }),
    m?.settings && master && isOpen && section('The settings of the prefab', m.settings.flatMap((s, i) => {
      const put = (p: Partial<Setting>, label: string | null): void => setMaster(prefab, { settings: m.settings!.map((x, j) => (j === i ? { ...x, ...p } : x)) }, label);
      return [text('Name', s.label, (v) => put({ label: v }, null), { key: `${s.key}-n`, history: 'Setting name' }),
        select('Kind', s.kind, [['number', 'A number'], ['colour', 'A colour'], ['text', 'Words'], ['switch', 'On or off'], ['choice', 'One of a few']].map(([value, label]) => ({ value, label })), (v) => put({ kind: v as Setting['kind'] }, 'Setting kind'), { key: `${s.key}-k` }),
        s.kind === 'number' && slider('Least', s.min ?? 0, [-1000, 1000, 0.05], (v) => put({ min: v }, null), { key: `${s.key}-a`, history: 'Least', scrub: true }), s.kind === 'number' && slider('Most', s.max ?? 100, [-1000, 10000, 0.05], (v) => put({ max: v }, null), { key: `${s.key}-b`, history: 'Most', scrub: true }),
        s.kind === 'choice' && text('The choices, with commas', (s.options ?? []).join(', '), (v) => put({ options: v.split(',').map((x) => x.trim()).filter(Boolean) }, null), { key: `${s.key}-o`, history: 'Choices' }),
        button(`Take ${s.label} out`, () => setMaster(prefab, { settings: m.settings!.filter((_, j) => j !== i) }, `Take out ${s.label}`), { key: `${s.key}-x` })];
    }), { open: false }),
  ], { tone: 'selection', key: 'prefab' })];
}

/** over the view while a copy is open: which, whose its changes are, and the way out (mounted once: src/editor/boot.tsx) */
export function PrefabBar() {
  const { open, master } = usePrefabs(), e = useEditor((s) => (open ? s.entities[open] : undefined)), box = maybeHost()?.canvas.parentElement;
  useEditor((s) => s.entities[GROUP]);
  if (!e || !box) return null;
  const prefab = String(e.data.prefab), n = usedBy(prefab), name = mastersOf()[prefab]?.name ?? e.name;
  return createPortal(
    <div className="clay inspect">
      <div className="inspect-bar" role="toolbar" aria-label="Open prefab">
        <span className="inspect-icon"><Icon name="prefab" size={16} /></span>
        <span className="inspect-name"><b>{master ? name : e.name}</b><small>{master ? `Every copy follows (${n})` : 'This copy only'}</small></span>
        <span className="inspect-levels" role="group" aria-label="Whose the changes are">
          <button type="button" aria-pressed={!master} onClick={() => openCopy(e.id, false)}>This copy</button>
          <button type="button" aria-pressed={master} onClick={() => openCopy(e.id, true)}>The prefab</button>
        </span>
        <span className="inspect-go"><button type="button" className="inspect-done" onClick={closeCopy}>Done</button></span>
      </div>
    </div>, box);
}

/** on a piece of the open copy, under its own pane: whose it is, what this copy has of its own of it, and its fields that the prefab gives a name */
export function pieceItems(e: EntityBase): Items {
  const [at, setAt] = useState(''), { open, master } = usePrefabs(), top = useEditor((s) => (open && isPiece(e.id) ? s.entities[open] : undefined)), masters = mastersOf();
  if (!top || !isPiece(e.id)) return [];
  const list = listOf(e), way = wayOf(e.id), prefab = String(top.data.prefab), m = masters[prefab];
  const rec = host().worldEdits.laying.piecesOf(copyOf(top).id).get(list!)?.find((r: Rec) => wayOf(r.id) === way), own = (top.data as Differs).changes?.[way];
  const had = new Set((m?.settings ?? []).flatMap((s) => s.to.filter(([w]) => w === way).map(([, p]) => p))), could = rec ? fieldsOf(rec).filter((f) => !had.has(f.path)) : [], on = could.find((f) => f.path === at) ?? could[0];
  return [group(`Piece of ${top.name}`, [
    note(master ? `Changes go to ${m?.name}: all ${usedBy(prefab)} copies follow.` : 'Changes are this copy\'s own.', { inline: true }),
    own && custom('own', () => <Own id={top.id} lines={Object.entries(own).map(([k, v]) => ({ way, what: e.name, field: k, value: brief(v) }))} />),
    master && on && section('Give a field a name', [
      select('Field', on.path, could.map((f) => ({ value: f.path, label: `${wordOf(f.path)}: ${brief(f.value)}` })), setAt),
      button('Make it a setting', () => addSetting(prefab, wordOf(on.path), way, on.path, valueAt(rec, on.path) as string | number | boolean), { title: 'Each copy can then set it by name, without being opened' }),
    ], { open: false }),
  ], { key: 'band:piece' })];
}
