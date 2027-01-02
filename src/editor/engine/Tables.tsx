// The Tables window: the game's tables of values (src/game/kit/tables.ts) as a sheet, in a tab beside the city. A cell takes
// only what its column's type allows; a spreadsheet's rows paste in, and a CSV goes out and comes back. The running game has
// each change at once; Save writes src/game/tables/<id>.table.json.
import { memo, useEffect, useMemo, useState, type ClipboardEvent, type KeyboardEvent as RKey } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { DocShell } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { useDoc } from '../frame/docs';
import { Palette, type PTool } from '../frame/Toolbox';
import { host } from '../host';
import { makeKit } from '../ui/dockFloat';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, custom, group, note, row, section, select, text, type Items } from '../ui/panel/items';
import { checkTable, COLUMN_ID, emptyCell, fromCsv, misfit, parseCsv, readCell, setTables, TABLE_ID, toCsv, type Cell, type ColType, type Column, type TableFile } from '../../game/kit/tables';
import { dirtyOf, filesOf } from './files';
import { FileBar, NameNew, Rows, Sure, useDocKeys } from './parts';
import { readUses, usesTable } from './uses';

const files = filesOf<TableFile>('tables', (all) => { const g = host().game(); if (g) g.kit.setTables(all); else setTables(all); });
const kit = makeKit('tables', layoutOf([[['column', 'table'], 'column']]));
export const openTables = (): void => { useEditor.getState().setEditing(true); files.use.setState({ open: true }); };
const close = (): void => files.use.setState({ open: false });

const TYPES: { value: ColType; label: string }[] = [{ value: 'number', label: 'Number' }, { value: 'whole', label: 'Whole number' }, { value: 'yesno', label: 'Yes or no' }, { value: 'text', label: 'Text' }, { value: 'choice', label: 'One of a list' }];
const save = (name: string, body: string, type: string): void => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([body], { type })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
const say = (v: Cell): string => (typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));

const patch = (r: number, c: string, v: Cell): void => files.edit((t) => ({ ...t, rows: t.rows.map((x, i) => (i === r ? { ...x, cells: { ...x.cells, [c]: v } } : x)) }), `cell:${r}:${c}`);
const freeRow = (t: TableFile, like = 'row'): string => { const has = new Set(t.rows.map((r) => r.id)); let n = 1; while (has.has(`${like}${n}`)) n++; return `${like}${n}`; };

/** a cell: what is typed is kept once it fits its column, and put back if it never does */
const CellIn = memo(function CellIn({ r, c, v }: { r: number; c: Column; v: Cell }) {
  const [t, setT] = useState<string | null>(null);
  if (c.type === 'yesno') return <input type="checkbox" className="en-check" data-r={r} data-c={c.name} aria-label={c.name} checked={!!v} onChange={(e) => patch(r, c.name, e.target.checked)} />;
  if (c.type === 'choice') return <select data-r={r} data-c={c.name} aria-label={c.name} value={String(v)} onChange={(e) => patch(r, c.name, e.target.value)}>{!(c.values ?? []).includes(String(v)) && <option>{String(v)}</option>}{(c.values ?? []).map((x) => <option key={x}>{x}</option>)}</select>;
  const bad = t !== null && readCell(c, t) === undefined;
  return <input className={`${c.type === 'text' ? '' : 'num'} ${bad ? 'bad' : ''}`} data-r={r} data-c={c.name} aria-label={c.name} title={bad ? misfit(c, null) ?? undefined : undefined} spellCheck={false}
    value={t ?? say(v)} onFocus={(e) => e.target.select()} onBlur={() => setT(null)}
    onChange={(e) => { setT(e.target.value); const x = readCell(c, e.target.value); if (x !== undefined) patch(r, c.name, x); }} />;
});

function Sheet({ t, col, setCol, rows, setRows }: { t: TableFile; col: string; setCol(c: string): void; rows: number[]; setRows(r: number[]): void }) {
  const issues = useMemo(() => checkTable(t), [t]);
  const bad = new Set(issues.map((i) => `${i.row ?? ''}|${i.column ?? ''}`));
  const move = (e: RKey<HTMLElement>) => {
    const el = e.target as HTMLElement, r = Number(el.dataset.r), c = el.dataset.c;
    if (c === undefined || el.tagName === 'SELECT' || !(e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
    e.preventDefault();
    const to = r + (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1);
    (e.currentTarget.querySelector(`[data-r="${to}"][data-c="${CSS.escape(c)}"]`) as HTMLElement | null)?.focus();
  };
  // (several cells from a spreadsheet: laid from the cell it is pasted at, rows added below as they are needed)
  const paste = (e: ClipboardEvent<HTMLElement>) => {
    const s = e.clipboardData.getData('text/plain'), el = e.target as HTMLElement, c0 = el.dataset.c;
    if (c0 === undefined || !/[\t\n]/.test(s.trim())) return;
    e.preventDefault();
    const cells = parseCsv(s.includes('\t') ? s : s.replace(/,/g, '\t')), r0 = Number(el.dataset.r), at = c0 === '' ? -1 : t.columns.findIndex((c) => c.name === c0);
    (el as HTMLInputElement).blur?.();
    let lost = 0;
    files.edit((q) => {
      const out = q.rows.map((x) => ({ ...x, cells: { ...x.cells } }));
      cells.forEach((line, i) => {
        while (out.length <= r0 + i) out.push({ id: freeRow({ ...q, rows: out }), cells: Object.fromEntries(q.columns.map((c) => [c.name, emptyCell(c)])) });
        line.forEach((v, j) => {
          if (at + j === -1) { if (v.trim()) out[r0 + i].id = v.trim(); return; }
          const c = q.columns[at + j], x = c && readCell(c, v);
          if (x === undefined) lost++; else out[r0 + i].cells[c.name] = x;
        });
      });
      return { ...q, rows: out };
    });
    files.use.setState({ say: lost ? `${lost} pasted cell${lost === 1 ? '' : 's'} did not fit and ${lost === 1 ? 'was' : 'were'} left out` : '' });
  };
  /** Ctrl or ⌘ adds a row or takes it out, Shift takes all from the one picked before (rows have an order) */
  const pick = (r: number, e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
    if (e.shiftKey && rows.length) { const a = rows[rows.length - 1], d = a < r ? 1 : -1; setRows(Array.from({ length: Math.abs(r - a) + 1 }, (_, i) => r - d * i)); }
    else if (e.metaKey || e.ctrlKey) setRows(rows.includes(r) ? rows.filter((x) => x !== r) : [...rows, r]);
    else setRows([r]);
  };
  return (
    <div className="en-sheet" onKeyDown={move} onPaste={paste}>
      <table>
        <thead><tr><th className="en-n" /><th className="en-id">Row</th>
          {t.columns.map((c) => <th key={c.name} className={c.name === col ? 'on' : ''}><button type="button" title={c.doc || TYPES.find((x) => x.value === c.type)!.label} onClick={() => setCol(c.name)}>{c.name}<small>{TYPES.find((x) => x.value === c.type)!.label}</small></button></th>)}
        </tr></thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} className={rows.includes(i) ? 'on' : ''}>
              <td className="en-n"><button type="button" aria-label={`Row ${i + 1}`} aria-pressed={rows.includes(i)} onClick={(e) => pick(i, e)}>{i + 1}</button></td>
              <td className={`en-id ${bad.has(`${r.id}|`) ? 'bad' : ''}`}><input data-r={i} data-c="" aria-label="Its name" spellCheck={false} value={r.id} onChange={(e) => files.edit((q) => ({ ...q, rows: q.rows.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)) }), `id:${i}`)} /></td>
              {t.columns.map((c) => <td key={c.name} className={`${c.name === col ? 'on' : ''} ${bad.has(`${r.id}|${c.name}`) ? 'bad' : ''}`}><CellIn r={i} c={c} v={r.cells[c.name] ?? emptyCell(c)} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!t.rows.length && <p className="en-empty">No rows yet. Add one with + on the left, or open a CSV.</p>}
    </div>
  );
}

function Used({ id }: { id: string }) { const u = usesTable(id); return <div className="kv"><span>Graphs</span><b>{u.length ? u.join(', ') : 'None yet'}</b></div>; }

function Doc({ front }: { front: boolean }) {
  const s = files.use(), t = s.list.find((k) => k.file === s.file)?.data;
  const [col, setCol] = useState(''), [rows, setRows] = useState<number[]>([]), [naming, setNaming] = useState(false);
  useEffect(() => { void files.load(); void readUses(); }, []);
  useEffect(() => { setRows([]); setCol(''); }, [s.file]);
  const c = t?.columns.find((x) => x.name === col);
  const setC = (f: (c: Column) => Column, step?: string) => files.edit((q) => ({ ...q, columns: q.columns.map((x) => (x.name === col ? f(x) : x)) }), step);
  const addRow = () => t && files.edit((q) => ({ ...q, rows: [...q.rows, { id: freeRow(q), cells: Object.fromEntries(q.columns.map((x) => [x.name, emptyCell(x)])) }] }));
  const addCol = () => {
    if (!t) return;
    let n = 1; while (t.columns.some((x) => x.name === `value${n}`)) n++;
    const made: Column = { name: `value${n}`, type: 'number' };
    files.edit((q) => ({ ...q, columns: [...q.columns, made], rows: q.rows.map((r) => ({ ...r, cells: { ...r.cells, [made.name]: 0 } })) }));
    setCol(made.name);
  };
  const dropRows = () => { if (!rows.length) return; files.edit((q) => ({ ...q, rows: q.rows.filter((_, i) => !rows.includes(i)) })); setRows([]); };
  const dupRows = () => { if (rows.length) files.edit((q) => { const out = [...q.rows]; for (const i of [...rows].sort((a, b) => a - b)) out.push({ id: freeRow({ ...q, rows: out }, q.rows[i].id), cells: { ...q.rows[i].cells } }); return { ...q, rows: out }; }); };
  const shift = (d: number) => { const i = rows[0]; if (!t || rows.length !== 1 || i + d < 0 || i + d >= t.rows.length) return; files.edit((q) => { const r = [...q.rows]; [r[i], r[i + d]] = [r[i + d], r[i]]; return { ...q, rows: r }; }); setRows([i + d]); };
  /** the column's type changed: what can be read as the new one is kept */
  const retype = (type: ColType) => files.edit((q) => {
    const was = q.columns.find((x) => x.name === col)!, got = [...new Set(q.rows.map((r) => say(r.cells[col] ?? '')).filter(Boolean))];
    const next: Column = { name: was.name, type, ...(was.doc ? { doc: was.doc } : {}), ...(type === 'choice' ? { values: was.values ?? got.slice(0, 40) } : {}) };
    return { ...q, columns: q.columns.map((x) => (x.name === col ? next : x)), rows: q.rows.map((r) => ({ ...r, cells: { ...r.cells, [col]: readCell(next, say(r.cells[col] ?? emptyCell(was))) ?? emptyCell(next) } })) };
  });
  const rename = (name: string) => {
    if (!t || !COLUMN_ID.test(name) || t.columns.some((x) => x.name === name)) { files.use.setState({ say: `A column cannot be called "${name}": letters, digits and _, and not one there already` }); return; }
    files.edit((q) => ({ ...q, columns: q.columns.map((x) => (x.name === col ? { ...x, name } : x)), rows: q.rows.map((r) => { const { [col]: v, ...rest } = r.cells; return { ...r, cells: { ...rest, [name]: v ?? emptyCell(c!) } }; }) }));
    setCol(name);
  };
  const open = () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.tsv,text/csv';
    i.onchange = () => { void i.files?.[0]?.text().then((x) => { let said = ''; files.edit((q) => { const r = fromCsv(q, x); said = r.issues.length ? `${r.issues.length} cells could not be read: ${r.issues[0].message}` : `${r.table.rows.length} rows read`; return r.table; }); files.use.setState({ say: said }); }); };
    i.click();
  };
  const issues = t ? checkTable(t) : [];
  useDocKeys(front, files, close, (_e, k) => { if ((k === 'delete' || k === 'backspace') && rows.length) { dropRows(); return true; } return false; });
  const B = (id: string, name: string, icon: string, run: () => void, off?: string): PTool => ({ id, name, icon, on: false, run, off: t ? off : 'Make or open a table first' });

  const colItems: Items = !t ? [note('Pick a table, or make one with + in the list.', { inline: true })] : !c ? [note('Click a column\'s name to set its type.', { inline: true })] : [group(c.name, [
    text('Name', c.name, (v) => { if (v !== c.name) rename(v.trim()); }),
    select('Holds', c.type, TYPES, (v) => retype(v as ColType)),
    c.type === 'choice' && custom('values', () => <label className="en-field"><span>Its list, one a line</span><textarea rows={5} defaultValue={(c.values ?? []).join('\n')} key={`${s.file}${c.name}`} onChange={(e) => setC((x) => ({ ...x, values: e.target.value.split('\n').map((v) => v.trim()).filter(Boolean) }), 'values')} /></label>),
    text('What it is', c.doc ?? '', (v) => setC((x) => ({ ...x, doc: v || undefined }), 'doc')),
    buttons(button('Move left', () => files.edit((q) => { const i = q.columns.findIndex((x) => x.name === col), a = [...q.columns]; if (i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]]; return { ...q, columns: a }; })),
      button('Move right', () => files.edit((q) => { const i = q.columns.findIndex((x) => x.name === col), a = [...q.columns]; if (i < a.length - 1) [a[i + 1], a[i]] = [a[i], a[i + 1]]; return { ...q, columns: a }; }))),
    custom('drop', () => <Sure label="Delete the column" run={() => { files.edit((q) => ({ ...q, columns: q.columns.filter((x) => x.name !== col), rows: q.rows.map((r) => { const { [col]: _, ...cells } = r.cells; return { ...r, cells }; }) })); setCol(''); }} />),
  ], { tone: 'selection', key: 'col' })];
  const tableItems: Items = !t ? [] : [
    group(t.title || t.table, [
      row('Its id', t.table), text('Title', t.title ?? '', (v) => files.edit((q) => ({ ...q, title: v || undefined }), 'title')), text('What it is for', t.doc ?? '', (v) => files.edit((q) => ({ ...q, doc: v || undefined }), 'doc')),
      row('Size', `${t.rows.length} rows, ${t.columns.length} columns`),
      buttons(button('Open a CSV', open, { title: 'Its first line names the columns, its first column the rows; the rows here are replaced (Undo puts them back)' }), button('Download as CSV', () => save(`${t.table}.csv`, toCsv(t), 'text/csv'))),
      custom('drop', () => <Sure label="Delete the table" run={() => files.drop(s.file)} />),
    ], { tone: 'selection', key: 'table' }),
    section('What reads it', [custom('used', () => <Used id={t.table} />), note(<>In a graph: “Table cell”, with the table <b>{t.table}</b>, a row's name and a column's. In code: <code>cell('{t.table}', row, column)</code>.</>, { inline: true })]),
    section(issues.length ? `Issues · ${issues.length}` : 'Issues', [custom('issues', () => <ul className="gx-issues">{issues.map((i, k) => <li key={k} className="error" onClick={() => { if (i.column) setCol(i.column); }}>{i.message}</li>)}{!issues.length && <li className="ok">Nothing wrong with it.</li>}</ul>)]),
  ];
  return (
    <DocShell kit={kit} front={front} title="Tables" icon="tables" label="Tables" className="en-doc" close={close} bar={<FileBar files={files} hint="Written into src/game/tables" />}
      tool={{ icon: 'tables', name: t ? t.title || t.table : 'Tables' }} hint="Enter goes down, Tab across · rows copied in a spreadsheet paste in · a row's number picks it"
      list={{ title: `Tables · ${s.list.length}`, icon: 'tables', node: <div className="gx-pane">
        {naming && <NameNew title="New table" example="vehicle.prices" close={() => setNaming(false)} issue={(id) => (!TABLE_ID.test(id) ? 'Lower case letters, digits, dots and dashes' : s.list.some((k) => k.data.table === id) ? 'There is one of that name' : '')}
          make={(id) => files.add(`${id}.table.json`, { table: id, columns: [{ name: 'value', type: 'number' }], rows: [{ id: 'row1', cells: { value: 0 } }] })} />}
        <Rows on={s.file} pick={(f) => files.use.setState({ file: f })} items={s.list.map((k) => ({ id: k.file, name: k.data.title || k.data.table, sub: `${k.data.rows.length} rows`, bad: checkTable(k.data).length > 0 }))} />
        {!s.list.length && !naming && <p className="hint">No tables yet.</p>}
      </div>, acts: <button type="button" className="fr-ib" aria-label="A new table" title="A new table" onClick={() => setNaming(!naming)}><Icon name="plus" size={15} /></button> }}
      tabs={{ column: { title: 'Column', icon: 'en.column', node: <Panel body items={colItems} /> }, table: { title: 'Table', icon: 'tables', node: <Panel body items={tableItems} /> } }}
      view={<main className="viewport-host en-view">
        {t ? <Sheet key={s.file} t={t} col={col} setCol={setCol} rows={rows} setRows={setRows} /> : <p className="en-empty">{s.say || 'A table keeps what the game knows in rows and columns: prices, speeds, names. Make one with + in the list.'}</p>}
        <Palette items={[B('row', 'Add a row', 'plus', addRow), B('col', 'Add a column', 'en.column', addCol), null, B('dup', 'Duplicate the rows', 'duplicate', dupRows, rows.length ? undefined : 'Pick rows by their numbers first'),
          B('up', 'Move the row up', 'en.up', () => shift(-1), rows.length === 1 ? undefined : 'Pick one row'), B('down', 'Move the row down', 'en.down', () => shift(1), rows.length === 1 ? undefined : 'Pick one row'),
          B('del', 'Delete the rows', 'delete', dropRows, rows.length ? undefined : 'Pick rows by their numbers first')]} />
      </main>}
      status={<><span>{t ? `${t.rows.length} rows · ${t.columns.length} columns` : ''}</span><span className={issues.length ? 'bad' : ''}>{issues.length ? `${issues.length} issue${issues.length === 1 ? '' : 's'}` : ''}</span><span className="push-right gx-msg">{s.say}</span></>} />
  );
}
export function TablesDoc() {
  const s = files.use(), editing = useEditor((x) => x.editing);
  const front = useDoc('tables', s.open ? { title: 'Tables', icon: 'tables', kit, dirty: dirtyOf(s), own: true, close } : null);
  return s.open && editing ? <Doc front={front} /> : null;
}
