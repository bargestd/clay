// Code that is only read (the guide's pieces, the reference), in the colours of the scheme the code box has. Fetched with the code box's own parts.
import { cppLanguage } from '@codemirror/lang-cpp';
import { jsonLanguage } from '@codemirror/lang-json';
import { javascriptLanguage, typescriptLanguage } from '@codemirror/lang-javascript';
import { rustLanguage } from '@codemirror/lang-rust';
import { highlightCode } from '@lezer/highlight';
import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { schemeNow, useCodeSet } from './prefs';
import { cssOf, markOf, ROLES, type Lang, type Scheme } from './scheme';
import { WORDS } from './theme';
import { ZIG } from './zig';

const PARSERS = { js: javascriptLanguage.parser, ts: typescriptLanguage.parser, rs: rustLanguage.parser, zig: ZIG.parser, cpp: cppLanguage.parser, json: jsonLanguage.parser } as const;
const SCHEME: Record<string, Lang> = { js: 'js', ts: 'js', rs: 'rust', cpp: 'cpp', zig: 'rust', json: 'js' };
const kebab = (k: string): string => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** the same, a line at a time, for who lays the lines out themselves (../scripts/GitDiff.tsx) */
export function inkLines(text: string, lang: string): ReactNode[][] {
  const p = PARSERS[lang as keyof typeof PARSERS], out: ReactNode[][] = [[]];
  if (!p) return text.split('\n').map((x) => [x]);
  highlightCode(text, p.parse(text), WORDS, (t, c) => { const row = out[out.length - 1]; row.push(c ? <span key={row.length} className={c}>{t}</span> : t); }, () => out.push([]));
  return out;
}
/** the class of a language's words, and the scheme's colours for it */
export const inkOf = (lang: string): string => `ck-ink-${SCHEME[lang] ?? 'none'}`;
export const inkCss = (s: Scheme, lang: string): string => { const l = SCHEME[lang]; return l ? ROLES.map((r) => `.ck-ink-${l} .ck-${r}{${Object.entries(cssOf(markOf(s, r, l))).map(([k, v]) => `${kebab(k)}:${v}`).join(';')}}`).join('') : ''; };
/** `line`: one to be lit and brought into sight */
function Ink({ text, lang, line = 0, className }: { text: string; lang: string; line?: number; className?: string }) {
  const set = useCodeSet(), s = schemeNow(set), l = SCHEME[lang], at = useRef<HTMLPreElement>(null);
  const rows = useMemo(() => inkLines(text, lang), [text, lang]);
  useEffect(() => { at.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }); }, [line, text]);
  const css = useMemo(() => inkCss(s, lang), [s, lang]);
  return <pre ref={at} className={`ck-ink ck-ink-${l} ${className ?? ''}`} style={{ background: s.ui.back, color: s.ui.text, ['--ck-select' as string]: s.ui.select }}><style>{css}</style>{rows.map((r, i) => <span key={i} className={i + 1 === line ? 'on' : undefined}>{r}{i + 1 < rows.length ? '\n' : ''}</span>)}</pre>;
}
export default memo(Ink);
