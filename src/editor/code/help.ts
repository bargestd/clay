// What a code box knows of what is written in it, asked of the language server (./talk.ts) and drawn by CodeMirror: completion, mistakes,
// what a word is, what a call takes, the same word elsewhere, and the colours only meaning can give. Clay's own: short words that write a
// whole piece of a script, a colour's swatch, the lines that show how deep a line stands.
import { autocompletion, completeAnyWord, snippet, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { indentUnit, syntaxTree } from '@codemirror/language';
import { linter, type Diagnostic } from '@codemirror/lint';
import { Prec, RangeSetBuilder, StateEffect, StateField, type EditorState, type Extension, type Text } from '@codemirror/state';
import { Decoration, EditorView, hoverTooltip, showTooltip, ViewPlugin, WidgetType, type DecorationSet, type Tooltip, type ViewUpdate } from '@codemirror/view';
import { ask, helps, onHelp, pathOf, put, uriOf, words, type Edit, type Edits, type Pos, type Range } from './talk';

export const posOf = (d: Text, at: number): Pos => { const l = d.lineAt(at); return { line: l.number - 1, character: at - l.from }; };
export const offOf = (d: Text, p: Pos): number => { if (p.line >= d.lines) return d.length; const l = d.line(p.line + 1); return Math.min(l.to, l.from + p.character); };
const at = (path: string, s: EditorState, pos: number) => { put(path, s.doc.toString()); return { textDocument: { uri: uriOf(path) }, position: posOf(s.doc, pos) }; };

/** a few marks of the text it answers with: code in fences, plain lines, `code`. Never read as HTML */
export function written(md: string): HTMLElement {
  const e = document.createElement('div'); e.className = 'ck-note';
  for (const part of md.split(/(```[\s\S]*?```)/)) {
    if (!part.trim()) continue;
    const code = /^```\w*\n([\s\S]*?)\n?```$/.exec(part), b = document.createElement(code ? 'pre' : 'p');
    if (code) b.textContent = code[1]; else for (const [i, t] of part.trim().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_]{1,2}(\S[^*_]*)[*_]{1,2}/g, '$1').split('`').entries()) { const s = document.createElement(i % 2 ? 'code' : 'span'); s.textContent = t; b.append(s); }
    e.append(b);
  }
  return e;
}
const told = (d: unknown): string => (typeof d === 'string' ? d : (d as { value?: string } | undefined)?.value ?? '');

// ---- completion ----
interface Item { label: string; kind?: number; detail?: string; documentation?: unknown; sortText?: string; filterText?: string; insertText?: string; textEdit?: { newText: string; range?: Range; replace?: Range }; additionalTextEdits?: Edit[]; labelDetails?: { detail?: string; description?: string }; data?: unknown }
const KIND: Record<number, string> = { 2: 'method', 3: 'function', 4: 'class', 5: 'property', 6: 'variable', 7: 'class', 8: 'interface', 9: 'namespace', 10: 'property', 13: 'enum', 14: 'keyword', 17: 'text', 20: 'constant', 21: 'constant', 22: 'type', 25: 'type' };
export const changesOf = (d: Text, l: Edit[]) => l.map((e) => ({ from: offOf(d, e.range.start), to: offOf(d, e.range.end), insert: e.newText }));

async function known(c: CompletionContext, path: string): Promise<CompletionResult | null> {
  const w = c.matchBefore(/[\w$]*/), before = c.state.sliceDoc((w?.from ?? c.pos) - 1, w?.from ?? c.pos), trig = /[.'"/]/.test(before) ? before : undefined;
  if (!c.explicit && !trig && w?.from === w?.to) return null;
  if (/Comment|TemplateString|RegExp/.test(syntaxTree(c.state).resolveInner(c.pos, -1).name)) return null;
  const r = await ask<{ items: Item[] } | Item[]>('textDocument/completion', { ...at(path, c.state, c.pos), context: trig && w?.from === w?.to ? { triggerKind: 2, triggerCharacter: trig } : { triggerKind: 1 } });
  if (!r || c.aborted) return null;
  const items = Array.isArray(r) ? r : r.items, from = w?.from ?? c.pos;
  if (!items.length) return null;
  return {
    from, validFor: /^[\w$]*$/,
    options: items.map((i): Completion => {
      const e = i.textEdit, range = e?.replace ?? e?.range, text = e?.newText ?? i.insertText ?? i.label, call = (i.kind === 2 || i.kind === 3) && /^[\w$]+$/.test(text);
      let full: Promise<Item | null> | null = null;
      const more = (): Promise<Item | null> => (full ??= ask<Item>('completionItem/resolve', i));
      return {
        label: i.filterText && !range ? i.filterText : i.label, displayLabel: i.label, detail: i.labelDetails?.description ?? i.labelDetails?.detail, type: KIND[i.kind ?? 0] ?? 'text', boost: Math.max(-90, 20 - 2 * (parseInt(i.sortText ?? '', 10) || 15)),
        info: async () => { const m = await more(), t = [m?.detail && `\`\`\`\n${m.detail}\n\`\`\``, told(m?.documentation)].filter(Boolean).join('\n\n'); return t ? written(t) : null; },
        apply(view, _c, a, to) {
          const s = range ? Math.min(a, offOf(view.state.doc, range.start)) : a, inside = /^(Import|Export)/.test(syntaxTree(view.state).resolveInner(a, -1).parent?.name ?? ''), braces = call && !inside && view.state.sliceDoc(to, to + 1) !== '(';
          view.dispatch({ changes: { from: s, to, insert: text + (braces ? '()' : '') }, selection: { anchor: s + text.length + (braces ? 1 : 0) }, userEvent: 'input.complete', scrollIntoView: true });
          // (what it needs besides: an import at the top)
          if (i.data !== undefined) void more().then((m) => { if (m?.additionalTextEdits?.length) view.dispatch({ changes: changesOf(view.state.doc, m.additionalTextEdits), userEvent: 'input.complete' }); });
        },
      };
    }),
  };
}
/** Clay's live templates: a short word, then Tab or Enter */
const SHORT: [word: string, about: string, text: string][] = [
  ['script', 'a script for a thing', "import { Script, prop } from 'clay/script';\n\nexport default class ${Name} extends Script {\n  static props = { ${speed}: prop.number(${1}) };\n\n  update(dt) {\n    ${}\n  }\n}"],
  ['block', 'a script for a block', "import { onBlock } from 'clay/script';\n\nexport const ${name} = onBlock({\n  load(block) {\n    ${}\n  },\n});"],
  ['game', 'a script for the whole game', "import { onGame } from 'clay/script';\n\nexport const ${name} = onGame({\n  start() {\n    ${}\n  },\n});"],
  ['area', 'a script for an area', "import { onArea } from 'clay/script';\n\nexport const ${name} = onArea({\n  enter(who) {\n    ${}\n  },\n});"],
  ['near', 'when the player comes near', "this.on('player:near', () => {\n  ${}\n}, { within: ${3} });"], ['far', 'when the player goes away', "this.on('player:far', () => {\n  ${}\n});"],
  ['after', 'once, in so many seconds', 'this.after(${1}, () => {\n  ${}\n});'], ['every', 'again and again', 'this.every(${1}, () => {\n  ${}\n});'],
  ['say', 'a line on the screen', "this.world.say('${text}');"], ['log', 'a line in the console', 'console.log(${});'],
  ['fori', 'for, counting', 'for (let ${i} = 0; ${i} < ${n}; ${i}++) {\n  ${}\n}'], ['iter', 'for each of a list', 'for (const ${one} of ${list}) {\n  ${}\n}'], ['ife', 'if and else', 'if (${so}) {\n  ${}\n} else {\n}'],
];
function short(c: CompletionContext): CompletionResult | null {
  const w = c.matchBefore(/[a-z]+/), n = syntaxTree(c.state).resolveInner(c.pos, -1).name;
  if (!w || w.from === w.to || /String|Comment|Property/.test(n) || /[.\w$]/.test(c.state.sliceDoc(w.from - 1, w.from))) return null;
  return { from: w.from, validFor: /^[a-z]*$/, options: SHORT.map(([label, detail, text]) => ({ label, detail, type: 'snippet', boost: -5, apply: snippet(text) })) };
}

// ---- mistakes ----
interface Wrong { range: Range; severity?: number; code?: number | string; message: string; tags?: number[] }
export interface Fault { line?: number; text: string; on?: string; /** it runs all the same */ soft?: boolean }
/** (a name that is not there is wrong however it runs; the rest may still be meant) */
const SURE = new Set([2304, 2307, 2339, 2551, 2552]);
const faultsNow = StateEffect.define<Fault[]>();
const faults = StateField.define<Fault[]>({ create: () => [], update: (v, tr) => { for (const e of tr.effects) if (e.is(faultsNow)) return e.value; return v; } });
export const showFaults = (f: Fault[]) => faultsNow.of(f);
const checked = StateEffect.define<null>();
/** what went wrong as it ran, or was built, at its line */
const ran = (view: EditorView): Diagnostic[] => {
  const out: Diagnostic[] = [], d = view.state.doc;
  for (const f of view.state.field(faults)) if (f.line && f.line <= d.lines) { const l = d.line(f.line), a = l.from + /^\s*/.exec(l.text)![0].length; out.push({ from: a, to: l.to, severity: f.soft ? 'warning' : 'error', message: f.on ? `${f.text} (on ${f.on})` : f.text, source: 'Play' }); }
  return out;
};
const mistakes = (path: string) => linter(async (view) => {
  const d = view.state.doc, r = await ask<{ items?: Wrong[] }>('textDocument/diagnostic', { textDocument: at(path, view.state, 0).textDocument });
  if (view.state.doc !== d) return [];
  const out = (r?.items ?? []).flatMap((w): Diagnostic[] => {
    const from = offOf(d, w.range.start), to = Math.max(from, offOf(d, w.range.end)), code = Number(w.code);
    if (w.tags?.includes(1)) return [{ from, to, severity: 'hint', message: w.message, markClass: 'ck-unused' }];
    return (w.severity ?? 1) > 2 ? [] : [{ from, to, severity: code < 2000 || SURE.has(code) ? 'error' : 'warning', message: w.message }];
  });
  out.push(...ran(view));
  return out;
}, { delay: 300, needsRefresh: (u) => u.transactions.some((t) => t.effects.some((e) => e.is(checked) || e.is(faultsNow))) });

// ---- what a word is, and what a call takes ----
const about = (path: string) => hoverTooltip(async (view, pos) => {
  const r = await ask<{ contents: unknown; range?: Range }>('textDocument/hover', at(path, view.state, pos)), t = told(r?.contents);
  if (!r || !t || /^```\w*\nany\n```\s*$/.test(t)) return null;
  const d = view.state.doc;
  return { pos: r.range ? offOf(d, r.range.start) : pos, end: r.range ? offOf(d, r.range.end) : pos, above: true, create: () => ({ dom: written(t) }) };
}, { hoverTime: 450 });

const tipNow = StateEffect.define<Tooltip | null>();
const tip = StateField.define<Tooltip | null>({ create: () => null, update(v, tr) { for (const e of tr.effects) if (e.is(tipNow)) return e.value; return v && tr.docChanged ? { ...v, pos: tr.changes.mapPos(v.pos) } : v; }, provide: (f) => showTooltip.from(f) });
interface Sig { signatures: { label: string; documentation?: unknown; parameters?: { label: string | [number, number]; documentation?: unknown }[]; activeParameter?: number }[]; activeSignature?: number; activeParameter?: number }
let sigN = 0;
export async function takes(view: EditorView, path: string): Promise<void> {
  const n = ++sigN, pos = view.state.selection.main.head, r = await ask<Sig>('textDocument/signatureHelp', at(path, view.state, pos));
  if (n !== sigN) return;
  const s = r?.signatures[r.activeSignature ?? 0];
  if (!s) { if (view.state.field(tip, false)) view.dispatch({ effects: tipNow.of(null) }); return; }
  const p = s.parameters?.[s.activeParameter ?? r?.activeParameter ?? 0], [a, b] = !p ? [0, 0] : typeof p.label === 'string' ? [s.label.indexOf(p.label), s.label.indexOf(p.label) + p.label.length] : p.label;
  const dom = (): HTMLElement => {
    const e = document.createElement('div'), pre = document.createElement('pre'), on = document.createElement('b'); e.className = 'ck-note ck-sig';
    on.textContent = s.label.slice(a, b); pre.append(s.label.slice(0, a), on, s.label.slice(b)); e.append(pre);
    const t = told(p?.documentation) || told(s.documentation); if (t) e.append(written(t));
    return e;
  };
  view.dispatch({ effects: tipNow.of({ pos, above: true, create: () => ({ dom: dom() }) }) });
}
export const shutTip = (view: EditorView): boolean => { if (!view.state.field(tip, false)) return false; sigN++; view.dispatch({ effects: tipNow.of(null) }); return true; };
const calls = (path: string) => EditorView.updateListener.of((u) => {
  let typed = ''; for (const t of u.transactions) if (t.isUserEvent('input')) t.changes.iterChanges((_a, _b, _c, _d, i) => { typed += i.toString(); });
  if (/[(,]/.test(typed) || (u.state.field(tip) && (u.docChanged || u.selectionSet))) queueMicrotask(() => void takes(u.view, path));
});

// ---- the colours of meaning ----
const role = (type: string, m: Set<string>): string => {
  switch (type) {
    case 'variable': return m.has('local') ? 'local' : 'global';
    case 'function': return m.has('declaration') ? 'function' : 'call';
    case 'method': case 'member': return m.has('static') ? 'staticMethod' : 'method';
    case 'parameter': case 'property': case 'class': case 'interface': case 'decorator': return type;
    case 'enumMember': return 'constant';
    case 'enum': case 'struct': return 'class';
    default: return 'type';
  }
};
const marks = new Map<string, Decoration>(), mark = (c: string): Decoration => { let d = marks.get(c); if (!d) marks.set(c, d = Decoration.mark({ class: c })); return d; };
const inked = StateEffect.define<DecorationSet>(), samed = StateEffect.define<DecorationSet>();
const drawnBy = (eff: typeof inked) => StateField.define<DecorationSet>({ create: () => Decoration.none, update(v, tr) { for (const e of tr.effects) if (e.is(eff)) return e.value; return tr.docChanged ? v.map(tr.changes) : v; }, provide: (f) => EditorView.decorations.from(f) });
const meaning = (path: string) => ViewPlugin.fromClass(class {
  due = 0; near = 0; off: () => void;
  constructor(readonly view: EditorView) { this.off = onHelp(() => { this.ink(0); view.dispatch({ effects: checked.of(null) }); }); if (helps()) this.ink(0); }
  update(u: ViewUpdate): void { if (u.docChanged) this.ink(120); if (u.docChanged || u.selectionSet) this.same(); }
  ink(ms: number): void {
    clearTimeout(this.due);
    this.due = window.setTimeout(async () => {
      const d = this.view.state.doc, r = await ask<{ data: number[] }>('textDocument/semanticTokens/full', { textDocument: at(path, this.view.state, 0).textDocument });
      if (!r || this.view.state.doc !== d) return;
      const b = new RangeSetBuilder<Decoration>(), l = words(); let line = 0, ch = 0;
      for (let i = 0; i + 4 < r.data.length; i += 5) {
        const [dl, dc, len, t, m] = r.data.slice(i, i + 5); line += dl; ch = dl ? dc : ch + dc;
        const a = offOf(d, { line, character: ch });
        if (len && a + len <= d.length) b.add(a, a + len, mark(`cs-${role(l.types[t], new Set(l.mods.filter((_, k) => m & (1 << k))))}`));
      }
      this.view.dispatch({ effects: inked.of(b.finish()) });
    }, ms);
  }
  same(): void {
    clearTimeout(this.near);
    this.near = window.setTimeout(async () => {
      const s = this.view.state, h = s.selection.main, r = h.empty && s.wordAt(h.head) ? await ask<{ range: Range }[]>('textDocument/documentHighlight', at(path, s, h.head)) : null;
      if (this.view.state.doc !== s.doc || this.view.state.selection !== s.selection) return;
      const l = (r ?? []).map((x) => mark('ck-same').range(offOf(s.doc, x.range.start), offOf(s.doc, x.range.end))).filter((x) => x.to > x.from);
      this.view.dispatch({ effects: samed.of(Decoration.set(l.length > 1 ? l : [], true)) });
    }, 160);
  }
  destroy(): void { this.off(); clearTimeout(this.due); clearTimeout(this.near); }
});

// ---- guides and swatches ----
class Swatch extends WidgetType {
  constructor(readonly c: string) { super(); }
  override eq(o: Swatch): boolean { return o.c === this.c; }
  override toDOM(view: EditorView): HTMLElement {
    const i = document.createElement('input'); i.type = 'color'; i.className = 'ck-swatch'; i.value = this.c; i.tabIndex = -1; i.disabled = view.state.readOnly; i.setAttribute('aria-label', `The colour ${this.c}`);
    i.onchange = () => { const p = view.posAtDOM(i); if (view.state.sliceDoc(p, p + 7).toLowerCase() === this.c) view.dispatch({ changes: { from: p, to: p + 7, insert: i.value }, userEvent: 'input' }); };
    return i;
  }
  override ignoreEvent(): boolean { return true; }
}
const seen = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(v: EditorView) { this.decorations = this.look(v); }
  update(u: ViewUpdate): void { if (u.docChanged || u.viewportChanged) this.decorations = this.look(u.view); }
  look(v: EditorView): DecorationSet {
    const b = new RangeSetBuilder<Decoration>(), step = v.state.tabSize; let last = -1;
    for (const { from, to } of v.visibleRanges) for (let p = from; p <= to;) {
      const l = v.state.doc.lineAt(p); p = l.to + 1;
      if (l.number === last) continue; last = l.number;
      const deep = /^ */.exec(l.text)![0].length;
      for (let c = step; c < deep; c += step) b.add(l.from + c, l.from + c + 1, mark('ck-guide'));
      if (l.length < 2000) for (const m of l.text.matchAll(/(?<=['"`])#[0-9a-f]{6}(?=['"`])/gi)) b.add(l.from + m.index, l.from + m.index, Decoration.widget({ widget: new Swatch(m[0].toLowerCase()), side: 1 }));
    }
    return b.finish();
  }
}, { decorations: (x) => x.decorations });

// ---- asked for by a key ----
export interface Place { path: string; from: Pos; to: Pos }
type Loc = { uri: string; range: Range } | { targetUri: string; targetSelectionRange: Range };
const placeOf = (l: Loc): Place | null => { const uri = 'uri' in l ? l.uri : l.targetUri, r = 'uri' in l ? l.range : l.targetSelectionRange, path = pathOf(uri); return path ? { path, from: r.start, to: r.end } : null; };
export const madeAt = async (v: EditorView, path: string, pos: number): Promise<Place[]> => { const r = await ask<Loc | Loc[]>('textDocument/definition', at(path, v.state, pos)); return (Array.isArray(r) ? r : r ? [r] : []).flatMap((l) => placeOf(l) ?? []); };
export const usedAt = async (v: EditorView, path: string, pos: number): Promise<Place[]> => ((await ask<Loc[]>('textDocument/references', { ...at(path, v.state, pos), context: { includeDeclaration: true } })) ?? []).flatMap((l) => placeOf(l) ?? []);
export async function renameable(v: EditorView, path: string, pos: number): Promise<string | null> {
  const r = await ask<Range | { range: Range; placeholder?: string }>('textDocument/prepareRename', at(path, v.state, pos)); if (!r) return null;
  const g = 'range' in r ? r.range : r, name = v.state.sliceDoc(offOf(v.state.doc, g.start), offOf(v.state.doc, g.end));
  // (the server would put a name in place of `this` everywhere)
  return /^(this|super|import|default)$/.test(name) ? null : name;
}
export const editsOf = (e: Edits | null): [string, Edit[]][] => [...Object.entries(e?.changes ?? {}), ...(e?.documentChanges ?? []).map((d): [string, Edit[]] => [d.textDocument.uri, d.edits])].flatMap(([u, l]) => { const p = pathOf(u); return p ? [[p, l]] : []; });
export const renamed = (v: EditorView, path: string, pos: number, newName: string) => ask<Edits>('textDocument/rename', { ...at(path, v.state, pos), newName });
export async function tidied(v: EditorView, path: string): Promise<boolean> {
  const d = v.state.doc, l = await ask<Edit[]>('textDocument/formatting', { textDocument: at(path, v.state, 0).textDocument, options: { tabSize: v.state.tabSize, insertSpaces: v.state.facet(indentUnit) !== '\t', trimTrailingWhitespace: true } });
  if (!l || v.state.doc !== d) return false;
  if (l.length) v.dispatch({ changes: changesOf(d, l), userEvent: 'format' });
  return true;
}
export interface Fix { title: string; edit?: Edits; data?: unknown; kind?: string; command?: unknown; disabled?: unknown }
export async function fixes(v: EditorView, path: string): Promise<Fix[]> {
  const s = v.state, h = s.selection.main, l = s.doc.lineAt(h.head), doc = at(path, s, 0).textDocument, all = (await ask<{ items?: Wrong[] }>('textDocument/diagnostic', { textDocument: doc }))?.items ?? [];
  const a = posOf(s.doc, h.from), b = posOf(s.doc, h.to), here = all.filter((w) => w.range.start.line <= l.number - 1 && w.range.end.line >= l.number - 1);
  const near = await meant(v, path, all, h.head), more = ((await ask<Fix[]>('textDocument/codeAction', { textDocument: doc, range: here.length && h.empty ? here[0].range : { start: a, end: b }, context: { diagnostics: here } })) ?? []).filter((x) => (x.edit || x.data !== undefined) && !x.disabled);
  return [...near, ...more];
}
/** letters to change to make one word of the other, up to 3 */
function apart(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let was = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const now = [i]; for (let k = 1; k <= b.length; k++) now[k] = Math.min(was[k] + 1, now[k - 1] + 1, was[k - 1] + (a[i - 1].toLowerCase() === b[k - 1].toLowerCase() ? 0 : 1)); was = now; }
  return Math.min(3, was[b.length]);
}
/** a name that is not there, and the ones there it may have been meant for (the server does not say them yet) */
async function meant(v: EditorView, path: string, all: Wrong[], pos: number): Promise<Fix[]> {
  const d = v.state.doc, w = all.find((x) => [2304, 2339, 2551, 2552].includes(Number(x.code)) && offOf(d, x.range.start) <= pos && offOf(d, x.range.end) >= pos); if (!w) return [];
  const name = d.sliceString(offOf(d, w.range.start), offOf(d, w.range.end)), r = await ask<{ items?: { label: string }[] } | { label: string }[]>('textDocument/completion', { textDocument: at(path, v.state, 0).textDocument, position: w.range.start, context: { triggerKind: 1 } });
  const l = [...new Set((Array.isArray(r) ? r : r?.items ?? []).map((x) => x.label))].map((x) => [x, apart(name, x)] as const).filter(([x, n]) => n < Math.min(3, x.length)).sort((a, b) => a[1] - b[1]).slice(0, 3);
  return l.map(([x]) => ({ title: `Change it to ${x}`, edit: { changes: { [uriOf(path)]: [{ range: w.range, newText: x }] } } }));
}
export const fixOf = async (f: Fix): Promise<Edits | null> => f.edit ?? (await ask<Fix>('codeAction/resolve', f))?.edit ?? null;
export interface Sym { name: string; kind: number; range: Range; selectionRange: Range; children?: Sym[]; deep?: number }
export async function outline(path: string): Promise<Sym[]> {
  const flat = (l: Sym[], deep: number): Sym[] => l.flatMap((x) => [{ ...x, deep }, ...flat(x.children ?? [], deep + 1)]);
  return flat((await ask<Sym[]>('textDocument/documentSymbol', { textDocument: { uri: uriOf(path) } })) ?? [], 0).filter((s) => s.selectionRange);
}

/** for what the server does not know (Rust, C++): what the compiler said, and the words in it */
export const plainHelp = (): Extension => [faults, linter(ran, { delay: 50, needsRefresh: (u) => u.transactions.some((t) => t.effects.some((e) => e.is(faultsNow))) }), autocompletion()];
export const helpOn = (path: string): Extension => [
  faults, tip, drawnBy(inked), Prec.low(drawnBy(samed)), meaning(path), seen, mistakes(path), about(path), calls(path),
  autocompletion({ override: [(c) => known(c, path), short, (c) => (helps() ? null : completeAnyWord(c))], activateOnTypingDelay: 40, maxRenderedOptions: 60, icons: true }),
];
