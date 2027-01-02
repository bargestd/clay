// Tables of values: what the game knows in rows and columns (prices, weights, names), in src/game/tables/*.table.json,
// made in the editor's Tables window (src/editor/ui/Tables.tsx), read by the graphs' table nodes (graph/nodes.ts) and by
// code (cell). A row has a name of its own; a column has a type, which a cell must fit.
//
// Cost: a cell is two map lookups; nothing a frame, nothing at all where no table is read.
export type ColType = 'number' | 'whole' | 'yesno' | 'text' | 'choice';
export type Cell = number | boolean | string;
export interface Column { name: string; type: ColType; doc?: string; values?: string[] }
export interface TableFile {
  /** its id: lower case, dots and dashes (vehicle.prices) */
  table: string;
  title?: string;
  doc?: string;
  columns: Column[];
  /** each row's name and its cells by column */
  rows: { id: string; cells: Record<string, Cell> }[];
}

const files = import.meta.glob<TableFile>('../tables/*.table.json', { eager: true, import: 'default' });
let now: TableFile[] = Object.values(files);
let index = new Map<string, { file: TableFile; rows: Map<string, Record<string, Cell>> }>();
const reindex = (): void => { index = new Map(now.map((t) => [t.table, { file: t, rows: new Map(t.rows.map((r) => [r.id, r.cells])) }])); };
reindex();

export const tables = (): readonly TableFile[] => now;
export const tableOf = (id: string): TableFile | undefined => index.get(id)?.file;
/** all of them anew (one saved in the editor while the game runs) */
export function setTables(t: TableFile[]): void { now = t; reindex(); for (const f of subs) f(); }
const subs = new Set<() => void>();
/** told when they are (the panels that show a table's rows) */
export function onTables(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }

export const emptyCell = (c: Column): Cell => (c.type === 'yesno' ? false : c.type === 'text' ? '' : c.type === 'choice' ? c.values?.[0] ?? '' : 0);
/** a cell; what its column holds when it is empty (0, no, nothing) for a row, a column or a table that is not there */
export function cell(table: string, row: string, column: string): Cell {
  const t = index.get(table), v = t?.rows.get(row)?.[column];
  if (v !== undefined) return v;
  const c = t?.file.columns.find((x) => x.name === column);
  return c ? emptyCell(c) : 0;
}
export const hasRow = (table: string, row: string): boolean => index.get(table)?.rows.has(row) ?? false;
export const rowCount = (table: string): number => index.get(table)?.file.rows.length ?? 0;
export const rowAt = (table: string, k: number): string => index.get(table)?.file.rows[Math.floor(k)]?.id ?? '';

/** why a cell does not fit its column, or null */
export function misfit(c: Column, v: unknown): string | null {
  switch (c.type) {
    case 'number': return typeof v === 'number' && Number.isFinite(v) ? null : 'needs a number';
    case 'whole': return Number.isInteger(v) ? null : 'needs a whole number';
    case 'yesno': return typeof v === 'boolean' ? null : 'needs yes or no';
    case 'text': return typeof v === 'string' ? null : 'needs text';
    case 'choice': return typeof v === 'string' && (c.values ?? []).includes(v) ? null : `needs one of ${(c.values ?? []).join(', ') || 'its choices (it has none yet)'}`;
  }
}
export interface TableIssue { row?: string; column?: string; message: string }
export const TABLE_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
export const COLUMN_ID = /^[A-Za-z][A-Za-z0-9_]*$/;
/** everything wrong with a table, each with where */
export function checkTable(t: TableFile): TableIssue[] {
  const out: TableIssue[] = [], cols = new Set<string>(), rows = new Set<string>();
  if (!TABLE_ID.test(t.table ?? '')) out.push({ message: `a table's id is lower case, with dots and dashes, like "vehicle.prices", not "${t.table}"` });
  for (const c of t.columns ?? []) {
    if (!COLUMN_ID.test(c.name)) out.push({ column: c.name, message: `a column's name is letters, digits and _, starting with a letter, not "${c.name}"` });
    if (cols.has(c.name)) out.push({ column: c.name, message: `two columns are called "${c.name}"` });
    cols.add(c.name);
  }
  for (const r of t.rows ?? []) {
    if (!r.id.trim()) out.push({ row: r.id, message: 'a row needs a name' });
    if (rows.has(r.id)) out.push({ row: r.id, message: `two rows are called "${r.id}"` });
    rows.add(r.id);
    for (const c of t.columns) { const v = r.cells[c.name], m = v === undefined ? null : misfit(c, v); if (m) out.push({ row: r.id, column: c.name, message: `${r.id}, ${c.name}: ${m}` }); }
  }
  return out;
}

/** a typed cell from what was typed or pasted; undefined when it cannot be read as the column's type */
export function readCell(c: Column, s: string): Cell | undefined {
  const t = s.trim();
  if (c.type === 'text') return s;
  if (c.type === 'choice') return (c.values ?? []).find((v) => v.toLowerCase() === t.toLowerCase());
  if (c.type === 'yesno') return /^(yes|true|1|y)$/i.test(t) ? true : /^(no|false|0|n|)$/i.test(t) ? false : undefined;
  if (!t) return 0;
  // (a thousands comma is let through: a spreadsheet writes them)
  const n = Number(t.replace(/,(?=\d{3}\b)/g, ''));
  return !Number.isFinite(n) || (c.type === 'whole' && !Number.isInteger(n)) ? undefined : n;
}

// ---- CSV, as spreadsheets write and read it
const quote = (s: string): string => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function toCsv(t: TableFile): string {
  const say = (v: Cell) => quote(typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
  return [['row', ...t.columns.map((c) => c.name)].map(quote).join(','), ...t.rows.map((r) => [quote(r.id), ...t.columns.map((c) => say(r.cells[c.name] ?? emptyCell(c)))].join(','))].join('\r\n') + '\r\n';
}
export function parseCsv(s: string): string[][] {
  const out: string[][] = [];
  // (a spreadsheet's paste is split by tabs)
  const sep = s.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  let row: string[] = [], cur = '', q = false;
  const text = s.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && !cur) q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); cur = ''; if (row.some((x) => x)) out.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur.replace(/\r$/, ''));
  if (row.some((x) => x)) out.push(row);
  return out;
}
/** `t` with its rows from a CSV whose first line names the columns: known columns keep their type, new ones get the
 *  type all their cells can be read as; what could not be read is told and left empty */
export function fromCsv(t: TableFile, s: string): { table: TableFile; issues: TableIssue[] } {
  const [head, ...body] = parseCsv(s), issues: TableIssue[] = [];
  if (!head) return { table: t, issues: [{ message: 'there is nothing in it' }] };
  const names = head.slice(1).map((n, i) => n.trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^(?=\d|$)/, 'c') || `c${i + 1}`);
  const columns = names.map((name, k): Column => {
    const was = t.columns.find((c) => c.name === name);
    if (was) return was;
    const fits = (type: ColType) => body.every((r) => readCell({ name, type }, r[k + 1] ?? '') !== undefined);
    const yes = body.length > 0 && body.every((r) => /^(yes|no|true|false)$/i.test((r[k + 1] ?? '').trim()));
    return { name, type: !body.length ? 'text' : yes ? 'yesno' : fits('whole') ? 'whole' : fits('number') ? 'number' : 'text' };
  });
  const rows = body.map((r) => {
    const cells: Record<string, Cell> = {};
    columns.forEach((c, k) => {
      const v = readCell(c, r[k + 1] ?? '');
      if (v === undefined) issues.push({ row: r[0], column: c.name, message: `${r[0]}, ${c.name}: "${r[k + 1]}" ${misfit(c, null)}` });
      cells[c.name] = v ?? emptyCell(c);
    });
    return { id: r[0].trim(), cells };
  });
  return { table: { ...t, columns, rows }, issues };
}
