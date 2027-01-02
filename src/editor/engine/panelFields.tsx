// The Panels window's own fields: a formula or a text with what can be put into it on a menu, a name that is changed everywhere it is used, the When / Only if / Do
// of a part, and the rows and answers a panel is tried with.
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { Field } from '@sculptor/ui/controls';
import { formatsNow, formula, givenOf, nameKey, textOf, WAYS, type Row, type Val } from '../../game/kit/panel/formula';
import { ACTIONS, LIVE, STEPS, WHENS, type OwnValue, type Rule, type Sample, type Step, type StepKind, type When } from '../../game/kit/screens';
import { PARAMS } from '../../game/graph/params';
import { settings } from '../../game/kit/settings';
import { tableOf, tables } from '../../game/kit/tables';
import { MENU_SOUNDS } from '../../sound/menu';

/** what can be named where a field stands, by who has it */
export interface Names { groups: [who: string, names: { value: string; label: string }[]][]; /** those that can be set */ set: { value: string; label: string }[]; parts: string[]; panels: string[]; moves: string[]; /** the values that hold a row chosen */ picks: string[] }
export interface NamesOf { own: readonly OwnValue[]; picks: readonly { name: string; rows: string }[]; given?: readonly OwnValue[]; /** the list it is a row of */ rows?: string; sample?: Sample; asked: Iterable<string>; parts: string[]; panels: string[]; moves: string[] }
const columnsOf = (rows: string, sample?: Sample): string[] => { const k = nameKey(rows); return k.startsWith('table.') ? ['id', ...(tableOf(k.slice(6))?.columns.map((c) => c.name) ?? [])] : Object.keys(sample?.lists?.[k.slice(5)]?.[0] ?? { id: 1 }); };
export function namesOf(o: NamesOf): Names {
  const plain = (list: string[], pre = ''): { value: string; label: string }[] => list.map((n) => ({ value: pre + n, label: n })), game = new Set<string>([...Object.keys(o.sample?.values ?? {}), ...[...o.asked].filter((n) => n.startsWith('game.')).map((n) => n.slice(5))]);
  for (const n of Object.keys(LIVE)) game.delete(n); for (const p of PARAMS) game.delete(p.key);
  const picked = o.picks.filter((p) => !o.own.some((v) => v.name === p.name)), values = [...o.own.map((v) => v.name), ...picked.map((p) => p.name)];
  const sets = settings().map((s) => ({ value: `setting.${s.key}`, label: s.label })), params = PARAMS.map((p) => ({ value: `game.${p.key}`, label: p.label }));
  return {
    groups: ([
      ['This row', o.rows ? plain([...new Set([...columnsOf(o.rows, o.sample), 'n'])], 'item.') : []],
      ['This piece is given', plain((o.given ?? []).map((v) => v.name), 'in.')],
      ['This panel', plain(values, 'panel.')],
      ['The row chosen', o.picks.flatMap((p) => plain(columnsOf(p.rows, o.sample).filter((c) => c !== 'id').map((c) => `${p.name}.${c}`), 'panel.'))],
      ['The game gives', [...plain([...game].sort(), 'game.'), ...Object.keys(LIVE).map((n) => ({ value: `game.${n}`, label: `${n}: ${LIVE[n]}` }))]],
      ['The player\'s settings', sets], ['The game\'s values', params], ['Tables', tables().map((t) => ({ value: `count(table.${t.table})`, label: `how many in ${t.title ?? t.table}` }))],
    ] as Names['groups']).filter(([, l]) => l.length),
    set: [...plain((o.given ?? []).map((v) => v.name), 'in.'), ...plain(values, 'panel.'), ...sets, ...params], parts: o.parts, panels: o.panels, moves: o.moves, picks: o.picks.map((p) => p.name),
  };
}

const stop = (e: { stopPropagation(): void }): void => e.stopPropagation();
/** a formula; or (`says`) a text with values in it. What is wrong is under it as it is typed */
export function Formula({ label, value, set, names, says, hint, rows, bare }: { label: string; value: string; set(v: string): void; names: Names; says?: boolean; hint?: string; rows?: boolean; /** no label beside it, for a line of its own */ bare?: boolean }): ReactNode {
  const wrong = value && (says ? value.includes('{') && textOf(value).wrong : formula(value).wrong);
  const put = (v: string): void => { if (!v) return; if (v.startsWith('|')) { set(value.replace(/\}([^}]*)$/, ` ${v}}$1`)); return; } const x = says ? `{${v}}` : v; set(says ? `${value}${value && !/\s$/.test(value) ? ' ' : ''}${x}` : value.trim() ? `${value.trimEnd()} ${x}` : x); };
  const field = (
    <span className={`en-fx ${wrong ? 'bad' : ''}`}>
      {rows ? <textarea rows={2} value={value} aria-label={label} placeholder={hint} spellCheck={false} onChange={(e) => set(e.target.value)} /> : <input type="text" value={value} aria-label={label} placeholder={hint} spellCheck={false} autoComplete="off" onChange={(e) => set(e.target.value)} />}
      <span className="en-fx-add" title="Put a value in"><Icon name="plus" size={13} />
        <select aria-label={`Put a value into ${label}`} value="" onChange={(e) => put(e.target.value)} onClick={stop}>
          <option value="">Put in a value</option>
          {names.groups.map(([g, l]) => <optgroup key={g} label={g}>{l.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</optgroup>)}
          {says ? value.includes('}') && <optgroup label="Write the last one as">{Object.keys(formatsNow()).map((f) => <option key={f} value={`| ${f}`}>{f}</option>)}</optgroup>
            : <optgroup label="Work out">{['if( , , )', 'min( , )', 'max( , )', 'round( )', 'sum( , )', 'count( )'].map((f) => <option key={f}>{f}</option>)}</optgroup>}
        </select>
      </span>
    </span>
  );
  const body = <div className="en-fx-of">{bare ? field : <Field label={label}>{field}</Field>}{wrong && <small className="en-wrong">{wrong}</small>}</div>;
  return body;
}
/** a name, taken when it is finished: Enter, or going elsewhere */
export function Name({ label, value, set, issue, bare, hint }: { label: string; value: string; set(v: string): void; issue?(v: string): string; bare?: boolean; hint?: string }): ReactNode {
  const [t, setT] = useState(value); useEffect(() => setT(value), [value]);
  const v = t.trim(), bad = v !== value ? issue?.(v) ?? '' : '', done = (): void => { if (v === value) return; if (bad) setT(value); else set(v); };
  const i = <input type="text" value={t} aria-label={label} placeholder={hint} spellCheck={false} autoComplete="off" onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } if (e.key === 'Escape') { setT(value); e.stopPropagation(); } }} />;
  return <div className="en-fx-of">{bare ? <span className="en-fx">{i}</span> : <Field label={label}>{i}</Field>}{bad && <small className="en-wrong">{bad}</small>}</div>;
}
/** something that can be taken away again, with what it is made of */
export function Kept({ children, drop, name }: { children: ReactNode; drop(): void; name: string }): ReactNode { return <div className="en-kept"><div>{children}</div><button type="button" className="fr-ib" aria-label={`Take out: ${name}`} title="Take it out" onClick={drop}><Icon name="x" size={12} /></button></div>; }
export const Pick = ({ label, value, options, set, none }: { label: string; value: string; options: readonly (string | { value: string; label: string })[]; set(v: string): void; /** what stands there while none is picked */ none?: string }): ReactNode => {
  const l = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{(none !== undefined || !l.some((o) => o.value === value)) && <option value={l.some((o) => o.value === value) ? '' : value}>{value && !l.some((o) => o.value === value) ? `${value} (not there)` : none ?? ''}</option>}{l.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
};
const Num = ({ label, value, set, unit }: { label: string; value: number; set(v: number): void; unit?: string }): ReactNode => { const [t, setT] = useState<string | null>(null); return <span className="en-num"><input type="text" inputMode="decimal" aria-label={label} value={t ?? String(value)} onFocus={(e) => e.target.select()} onBlur={() => setT(null)} onChange={(e) => { setT(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(v)) set(v); }} />{unit && <i>{unit}</i>}</span>; };

// ---- When / Only if / Do
const at = <T,>(l: readonly T[], i: number, v: T): T[] => l.map((x, j) => (j === i ? v : x)), clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
const begun = (k: StepKind, n: Names): Step => ({ do: k, ...({ sound: { name: MENU_SOUNDS[0] }, wait: { secs: 1 }, if: { is: '', then: [], else: [] }, ask: { then: [], else: [] }, set: { name: n.set[0]?.value }, open: { name: n.panels[0] }, show: { name: n.parts[0] }, hide: { name: n.parts[0] }, focus: { name: n.parts[0] }, move: { name: n.parts[0], how: { how: n.moves[0] ?? '' } }, act: { name: 'resume' } } as Partial<Record<StepKind, Partial<Step>>>)[k] });
function StepRow({ s, set, drop, up, down, names }: { s: Step; set(s: Step): void; drop(): void; up?(): void; down?(): void; names: Names }): ReactNode {
  const put = (q: Partial<Step>): void => set(clean({ ...s, ...q })), f = (label: string, k: 'to' | 'is', hint: string): ReactNode => <Formula bare label={label} value={s[k] ?? ''} hint={hint} set={(v) => put({ [k]: v })} names={names} />;
  const own = names.set.filter((n) => /^(panel|in)\./.test(n.value));
  return (
    <li className="en-step">
      <div className="en-step-head">
        <Pick label="Do" value={s.do} options={Object.entries(STEPS).map(([value, label]) => ({ value, label }))} set={(v) => set(begun(v as StepKind, names))} />
        {up && <button type="button" className="fr-ib" aria-label="Earlier" title="Earlier" onClick={up}><Icon name="en.up" size={12} /></button>}{down && <button type="button" className="fr-ib" aria-label="Later" title="Later" onClick={down}><Icon name="en.down" size={12} /></button>}
        <button type="button" className="fr-ib" aria-label="Take this step out" title="Take it out" onClick={drop}><Icon name="x" size={12} /></button>
      </div>
      {s.do === 'set' && <div className="en-line"><Pick label="Which value" value={s.name ?? ''} options={names.set} none="Which value" set={(v) => put({ name: v })} /><em>to</em>{f('To what', 'to', 'panel.amount + 1')}</div>}
      {s.do === 'open' && <Pick label="Which panel" value={s.name ?? ''} options={names.panels} none="Which panel" set={(v) => put({ name: v })} />}
      {s.do === 'close' && <Pick label="Which panel" value={s.name ?? ''} options={names.panels} none="This panel" set={(v) => put({ name: v || undefined })} />}
      {(s.do === 'show' || s.do === 'hide' || s.do === 'focus' || s.do === 'move') && <div className="en-line"><Pick label="Which part" value={s.name ?? ''} options={names.parts} none={names.parts.length ? 'Which part' : 'Name a part first'} set={(v) => put({ name: v })} />{s.do === 'move' && <Pick label="How" value={s.how?.how ?? ''} options={names.moves} none="How" set={(v) => put({ how: { ...s.how, how: v } })} />}</div>}
      {s.do === 'sound' && <Pick label="Which sound" value={s.name ?? ''} options={MENU_SOUNDS} none="Which sound" set={(v) => put({ name: v })} />}
      {s.do === 'wait' && <Num label="How long" value={s.secs ?? 0} set={(v) => put({ secs: v })} unit="s" />}
      {s.do === 'act' && <Pick label="What" value={s.name ?? ''} options={Object.entries(ACTIONS).filter(([k]) => k && k !== 'close' && k !== 'open:').map(([k, label]) => ({ value: k.endsWith(':') ? `${k}auto` : k, label }))} set={(v) => put({ name: v })} />}
      {(s.do === 'tell' || s.do === 'ask') && <>
        <div className="en-line"><Name bare label="The message" hint="The message: buy" value={s.name ?? ''} set={(v) => put({ name: v })} /><em>with</em>{f('With', 'to', 'nothing')}</div>
        {names.picks.length > 0 && <div className="en-line"><em>and the row</em><Pick label="The row that goes with it" value={s.row ?? ''} options={names.picks.map((p) => ({ value: `panel.${p}`, label: `chosen into ${p}` }))} none="It stands in" set={(v) => put({ row: v || undefined })} /></div>}
      </>}
      {s.do === 'ask' && <div className="en-line"><em>yes or no into</em><Pick label="The answer into" value={s.into ?? ''} options={own} none="Nothing" set={(v) => put({ into: v || undefined })} /><em>words into</em><Pick label="Its words into" value={s.say ?? ''} options={own} none="Nothing" set={(v) => put({ say: v || undefined })} /></div>}
      {s.do === 'if' && f('If', 'is', 'panel.amount > 3')}
      {(s.do === 'if' || s.do === 'ask') && <><h6>{s.do === 'ask' ? 'If yes' : 'Then'}</h6><Steps list={s.then ?? []} set={(l) => put({ then: l })} names={names} /><h6>{s.do === 'ask' ? 'If no' : 'Else'}</h6><Steps list={s.else ?? []} set={(l) => put({ else: l })} names={names} /></>}
    </li>
  );
}
function Steps({ list, set, names }: { list: readonly Step[]; set(l: Step[]): void; names: Names }): ReactNode {
  const swap = (i: number, j: number): void => { const l = [...list]; [l[i], l[j]] = [l[j], l[i]]; set(l); };
  return (
    <ol className="en-steps">
      {list.map((s, i) => <StepRow key={i} s={s} names={names} set={(v) => set(at(list, i, v))} drop={() => set(list.filter((_, j) => j !== i))} up={i ? () => swap(i, i - 1) : undefined} down={i < list.length - 1 ? () => swap(i, i + 1) : undefined} />)}
      <li className="en-add"><select aria-label="Add a step" value="" onChange={(e) => { if (e.target.value) set([...list, begun(e.target.value as StepKind, names)]); }}><option value="">{list.length ? 'And then…' : 'Do…'}</option>{Object.entries(STEPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></li>
    </ol>
  );
}
export function Rules({ list, set, names, whens }: { list: readonly Rule[]; set(l: Rule[] | undefined): void; names: Names; /** what can set one off here */ whens: readonly When[] }): ReactNode {
  const put = (i: number, q: Partial<Rule>): void => { const r = { ...list[i], ...q }; for (const k of Object.keys(r) as (keyof Rule)[]) if (r[k] === undefined || r[k] === '') delete r[k]; set(at(list, i, r)); }, opts = whens.map((w) => ({ value: w, label: WHENS[w] }));
  return (
    <div className="en-rules">
      {list.map((r, i) => (
        <section key={i} className="en-rule" aria-label={`Rule ${i + 1}`}>
          <div className="en-line"><b>When</b><Pick label="When" value={r.when} options={opts} set={(v) => put(i, { when: v as When, secs: v === 'every' ? r.secs ?? 1 : undefined, is: v === 'true' || v === 'change' ? r.is : undefined })} />
            {r.when === 'every' && <Num label="How often" value={r.secs ?? 1} set={(v) => put(i, { secs: v })} unit="s" />}
            <button type="button" className="fr-ib" aria-label="Delete the rule" title="Delete the rule" onClick={() => { const l = list.filter((_, j) => j !== i); set(l.length ? l : undefined); }}><Icon name="delete" size={13} /></button></div>
          {(r.when === 'true' || r.when === 'change') && <Formula bare label={r.when === 'true' ? 'What becomes so' : 'What changes'} value={r.is ?? ''} hint={r.when === 'true' ? 'game.time <= 0' : 'its own value'} set={(v) => put(i, { is: v })} names={names} />}
          <div className="en-line"><b>Only if</b><Formula bare label="Only if" value={r.if ?? ''} hint="always" set={(v) => put(i, { if: v })} names={names} /></div>
          <b>Do</b><Steps list={r.do} set={(l) => put(i, { do: l })} names={names} />
        </section>
      ))}
      <select aria-label="Add a rule" className="en-addrule" value="" onChange={(e) => { if (e.target.value) set([...list, { when: e.target.value as When, ...(e.target.value === 'every' ? { secs: 1 } : {}), do: [] }]); }}><option value="">Add: when…</option>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </div>
  );
}

// ---- values of its own, and what it is tried with
const read = (t: string): string | number | boolean => (t === 'yes' ? true : t === 'no' ? false : t.trim() && Number.isFinite(Number(t)) ? Number(t) : t), write = (v: Val): string => (v === undefined ? '' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
export function OwnValues({ list, set, rename, what }: { list: readonly OwnValue[]; set(l: OwnValue[] | undefined, step?: string): void; rename(from: string, to: string): void; /** value, setting */ what: string }): ReactNode {
  const free = (): string => { let n = 1; while (list.some((v) => v.name === `${what}${n > 1 ? n : ''}`)) n++; return `${what}${n > 1 ? n : ''}`; };
  return (
    <div className="en-own">
      {list.map((v, i) => (
        <div key={i} className="en-line">
          <Name bare label="Its name" value={v.name} set={(n) => rename(v.name, n)} issue={(n) => (!/^[A-Za-z_]\w*$/.test(n) ? 'Letters, digits and _' : list.some((x) => x.name === n) ? 'There is one of that name' : '')} />
          <Pick label="What it holds" value={v.kind} options={[{ value: 'number', label: 'Number' }, { value: 'text', label: 'Text' }, { value: 'yesno', label: 'Yes or no' }]} set={(k) => set(at(list, i, { ...v, kind: k as OwnValue['kind'], value: k === 'number' ? 0 : k === 'yesno' ? false : '' }))} />
          {v.kind === 'yesno' ? <Pick label="It starts as" value={v.value ? 'yes' : 'no'} options={['yes', 'no']} set={(x) => set(at(list, i, { ...v, value: x === 'yes' }))} /> : v.kind === 'number' ? <Num label="It starts as" value={Number(v.value) || 0} set={(x) => set(at(list, i, { ...v, value: x }), `own${i}`)} /> : <span className="en-fx"><input type="text" aria-label="It starts as" value={String(v.value)} placeholder="empty" onChange={(e) => set(at(list, i, { ...v, value: e.target.value }), `own${i}`)} /></span>}
          <button type="button" className="fr-ib" aria-label={`Delete ${v.name}`} title="Delete it" onClick={() => { const l = list.filter((_, j) => j !== i); set(l.length ? l : undefined); }}><Icon name="x" size={12} /></button>
        </div>
      ))}
      <button type="button" className="en-btn" onClick={() => set([...list, { name: free(), kind: 'number', value: 0 }])}>Add a {what}</button>
    </div>
  );
}
const rowsText = (l: readonly Row[] | undefined): string => { const c = [...new Set((l ?? []).flatMap((r) => Object.keys(r)))]; return c.length ? [c.join('\t'), ...l!.map((r) => c.map((k) => write(r[k])).join('\t'))].join('\n') : ''; };
function readRows(t: string): Row[] { const lines = t.split('\n').filter((l) => l.trim()), cut = (l: string): string[] => l.split(lines[0]?.includes('\t') ? '\t' : ',').map((x) => x.trim()), c = cut(lines[0] ?? ''); return lines.slice(1).map((l, i) => { const v = cut(l), r = Object.fromEntries(c.map((k, j) => [k, read(v[j] ?? '')])) as Row; r.id = write(r.id) || `row${i + 1}`; return r; }); }
/** taken when it is finished */
function Area({ label, value, set, hint, rows = 3 }: { label: string; value: string; set(v: string): void; hint?: string; rows?: number }): ReactNode { const [t, setT] = useState(value); useEffect(() => setT(value), [value]); return <label className="en-area"><span>{label}</span><textarea rows={rows} wrap="off" spellCheck={false} value={t} placeholder={hint} onChange={(e) => setT(e.target.value)} onBlur={() => { if (t !== value) set(t); }} /></label>; }
/** what the game would give it, as the panel asks for it */
export function SampleOf({ s, wants, set }: { s: Sample; wants: { names: Set<string>; lists: Set<string>; messages: Set<string> }; set(s: Sample, step?: string): void }): ReactNode {
  const names = [...new Set([...[...wants.names].filter((n) => n.startsWith('game.')).map((n) => n.slice(5)), ...Object.keys(s.values ?? {})])].sort(), lists = [...new Set([...[...wants.lists].filter((n) => n.startsWith('game.')).map((n) => n.slice(5)), ...Object.keys(s.lists ?? {})])], messages = [...new Set([...wants.messages, ...Object.keys(s.answers ?? {})])];
  const answer = (m: string, q: Partial<NonNullable<Sample['answers']>[string]>): void => set({ ...s, answers: { ...s.answers, [m]: clean({ ...s.answers?.[m], ...q }) } }, `answer${m}${Object.keys(q)[0]}`);
  return (
    <div className="en-own">
      {names.map((n) => <Field key={n} label={n}><input type="text" value={write(s.values?.[n])} placeholder="not given" spellCheck={false} onChange={(e) => { const v = { ...s.values }; if (e.target.value === '') delete v[n]; else v[n] = read(e.target.value); set({ ...s, values: v }, `value${n}`); }} /></Field>)}
      {lists.map((n) => <Area key={n} label={`Rows of ${n}: names on the first line`} rows={5} hint={'id, name, price\nrope, Rope, 12'} value={rowsText(s.lists?.[n])} set={(t) => set({ ...s, lists: { ...s.lists, [n]: readRows(t) } })} />)}
      {messages.map((m) => { const a = s.answers?.[m] ?? {}; return (
        <section key={m} className="en-rule" aria-label={`Answer to ${m}`}><b>Told or asked “{m}”</b>
          <Field label="Yes when"><input type="text" value={a.yes ?? ''} placeholder="always" spellCheck={false} onChange={(e) => answer(m, { yes: e.target.value })} /></Field>
          <Field label="Then it says"><input type="text" value={a.words ?? ''} onChange={(e) => answer(m, { words: e.target.value })} /></Field><Field label="If no it says"><input type="text" value={a.no ?? ''} onChange={(e) => answer(m, { no: e.target.value })} /></Field>
          <Area label="What is different after a yes, a line each" rows={2} hint="cash = cash - item.price" value={Object.entries(a.set ?? {}).map(([k, v]) => `${k} = ${v}`).join('\n')} set={(t) => { const o = Object.fromEntries(t.split('\n').flatMap((l) => { const i = l.indexOf('='); return i > 0 ? [[l.slice(0, i).trim(), l.slice(i + 1).trim()]] : []; })); answer(m, { set: Object.keys(o).length ? o : undefined }); }} />
        </section>); })}
      {!names.length && !lists.length && !messages.length && <p className="hint">It asks nothing of the game.</p>}
    </div>
  );
}
/** what a copy of a piece is given */
export function Given({ list, now, set, names }: { list: readonly OwnValue[]; now: Record<string, Val>; set(v: Record<string, Val> | undefined, step?: string): void; names: Names }): ReactNode {
  const put = (k: string, v: Val): void => { const o = { ...now }; if (v === undefined) delete o[k]; else o[k] = v; set(Object.keys(o).length ? o : undefined, `given${k}`); };
  return <>{list.map((g) => { const v = now[g.name]; return (
    <div key={g.name} className="en-given">{g.kind === 'yesno' && (v === undefined || typeof v === 'boolean') ? <Field label={g.name}><Pick label={g.name} value={write(v ?? g.value)} options={['yes', 'no', { value: '{', label: 'A formula' }]} set={(x) => put(g.name, x === '{' ? '{}' : x === 'yes')} /></Field>
      : <Formula says label={g.name} hint={write(g.value) || 'empty'} value={write(v)} names={names} set={(x) => put(g.name, x === '' ? undefined : g.kind === 'number' && !x.includes('{') ? read(x) : x)} />}{v !== undefined && givenOf(v).wrong && <small className="en-wrong">{givenOf(v).wrong}</small>}</div>); })}</>;
}
/** how a way of writing comes out */
export const waysAs = Object.entries(WAYS).map(([value, w]) => ({ value, label: `${w.says} · ${w.doc}` }));
