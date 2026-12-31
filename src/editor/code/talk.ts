// The page's end of TypeScript's language server (clay-host's code.rs): one for all that is written, there while a code box is. Every
// script is told to it as it stands here, saved or not. Where there is none (an older Clay, a page with no clay-host) everything that asks
// gets nothing, and the box still has its colours, its keys and the words in it.
import { platform } from '../../platform';

export interface Pos { line: number; character: number }
export interface Range { start: Pos; end: Pos }
export interface Edit { range: Range; newText: string }
export interface Edits { changes?: Record<string, Edit[]>; documentChanges?: { textDocument: { uri: string }; edits: Edit[] }[] }
type Said = { id?: number | string; method?: string; params?: { items?: unknown[] }; result?: unknown; error?: { message: string } };
const TYPES = ['namespace', 'type', 'class', 'enum', 'interface', 'struct', 'typeParameter', 'parameter', 'variable', 'property', 'enumMember', 'function', 'method', 'decorator'];
const MODS = ['declaration', 'definition', 'readonly', 'static', 'deprecated', 'async', 'defaultLibrary', 'local'];
const CAN = {
  general: { positionEncodings: ['utf-16'] },
  workspace: { workspaceEdit: { documentChanges: true }, configuration: true },
  textDocument: {
    synchronization: {}, publishDiagnostics: { tagSupport: { valueSet: [1, 2] } }, diagnostic: { relatedInformation: false, tagSupport: { valueSet: [1, 2] } }, hover: { contentFormat: ['markdown'] }, definition: {}, references: {}, rename: { prepareSupport: true }, formatting: {}, documentHighlight: {},
    completion: { completionItem: { documentationFormat: ['markdown'], labelDetailsSupport: true, resolveSupport: { properties: ['documentation', 'detail', 'additionalTextEdits'] } }, contextSupport: true },
    signatureHelp: { signatureInformation: { documentationFormat: ['markdown'], parameterInformation: { labelOffsetSupport: true }, activeParameterSupport: true } },
    codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ['quickfix', 'refactor', 'source'] } }, resolveSupport: { properties: ['edit'] }, dataSupport: true },
    documentSymbol: { hierarchicalDocumentSymbolSupport: true },
    semanticTokens: { requests: { full: true }, tokenTypes: TYPES, tokenModifiers: MODS, formats: ['relative'] },
  },
};

/** a name renamed is renamed where it is made too, not given a second name there */
const WANTS = { preferences: { useAliasesForRenames: false } };

let news: EventSource | null = null, id = '', root = '', ready = false, count = 0, users = 0, ending = 0;
let legend = { types: TYPES, mods: MODS };
const texts = new Map<string, { text: string; v: number; told: boolean }>(), waiting = new Map<number, (r: unknown) => void>(), heard = new Set<() => void>();
let line: Promise<unknown> = Promise.resolve();
/** in order: a change must not come after what is asked about it */
const send = (m: { id?: number | string; method?: string; params?: unknown; result?: unknown }): void => {
  const to = id;
  line = line.then(async () => { if (to === id) { const r = await fetch(`/__code?id=${to}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', ...m }) }); if (!r.ok) lost(); } }).catch(lost);
};
const raw = <T>(method: string, params: unknown, ms = 8000): Promise<T | null> => new Promise((ok) => {
  const n = ++count, end = setTimeout(() => { waiting.delete(n); ok(null); }, ms);
  waiting.set(n, (r) => { clearTimeout(end); ok(r as T | null); });
  send({ id: n, method, params });
});
const lost = (): void => { ready = false; for (const f of waiting.values()) f(null); waiting.clear(); for (const t of texts.values()) t.told = false; };
export const uriOf = (path: string): string => `${root}/${path}`;
export const pathOf = (uri: string): string | null => (root && uri.startsWith(`${root}/`) ? decodeURIComponent(uri.slice(root.length + 1)) : null);
export const helps = (): boolean => ready;
export const words = (): typeof legend => legend;
/** told when it is there, or there again */
export const onHelp = (f: () => void): (() => void) => { heard.add(f); return () => heard.delete(f); };

function tell(path: string): void {
  const t = texts.get(path);
  if (!ready || !t || !path.endsWith('.js')) return;
  if (!t.told) send({ method: 'textDocument/didOpen', params: { textDocument: { uri: uriOf(path), languageId: 'javascript', version: t.v, text: t.text } } });
  else send({ method: 'textDocument/didChange', params: { textDocument: { uri: uriOf(path), version: t.v }, contentChanges: [{ text: t.text }] } });
  t.told = true;
}
/** what is in a script now (null: there is no such script) */
export function put(path: string, text: string | null): void {
  const t = texts.get(path);
  if (text === null) { if (t) { texts.delete(path); if (ready && t.told) send({ method: 'textDocument/didClose', params: { textDocument: { uri: uriOf(path) } } }); } return; }
  if (t && t.text === text) return;
  texts.set(path, { text, v: (t?.v ?? 0) + 1, told: t?.told ?? false });
  tell(path);
}
export const paths = (): string[] => [...texts.keys()];
export const textOf = (path: string): string => texts.get(path)?.text ?? '';
export const ask = <T>(method: string, params: unknown): Promise<T | null> => (ready ? raw<T>(method, params) : Promise.resolve(null));

async function hello(): Promise<void> {
  const r = await raw<{ capabilities: { semanticTokensProvider?: { legend: { tokenTypes: string[]; tokenModifiers: string[] } } } }>('initialize', { processId: null, rootUri: root, capabilities: CAN, workspaceFolders: [{ uri: root, name: 'project' }] }, 20000);
  if (!r) return;
  const l = r.capabilities.semanticTokensProvider?.legend;
  if (l?.tokenTypes.length) legend = { types: l.tokenTypes, mods: l.tokenModifiers };
  send({ method: 'initialized', params: {} });
  ready = true;
  for (const p of texts.keys()) tell(p);
  for (const f of heard) f();
}
/** held while something is written; what it gives back lets go. It ends a little after nobody holds it */
export function hold(): () => void {
  users++;
  clearTimeout(ending);
  if (!news) void platform().then((p) => {
    if (!p.can.code || news || !users) return;
    news = new EventSource('/__code');
    news.addEventListener('ready', (e) => { ({ id, root } = JSON.parse((e as MessageEvent<string>).data) as { id: string; root: string }); lost(); line = Promise.resolve(); void hello(); });
    news.addEventListener('error', lost);
    news.onmessage = (e: MessageEvent<string>) => {
      const m = JSON.parse(e.data) as Said;
      if (m.method) { if (m.id !== undefined) send({ id: m.id, result: m.method === 'workspace/configuration' ? (m.params?.items ?? []).map(() => WANTS) : null }); return; }
      const f = waiting.get(m.id as number); waiting.delete(m.id as number); f?.(m.error ? null : m.result ?? null);
    };
  });
  let held = true;
  return () => { if (!held) return; held = false; if (!--users) ending = window.setTimeout(() => { news?.close(); news = null; lost(); id = ''; }, 15000); };
}
