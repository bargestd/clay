// A colour scheme for code, as Clay keeps one: small JSON, each part of code by a plain name, with what another language draws otherwise
// beside it. WebStorm's and IntelliJ's own files (.icls, an XML with some hundreds of keys) are read once, here, into that.
// A colour is written as "#rrggbb", then what else there is: "#0088ff i", "#f8f8f8 on #800f00", "#f82ef4 b", "#ffffff u".

export const ROLES = ['keyword', 'self', 'string', 'escape', 'number', 'constant', 'regexp', 'comment', 'doc', 'docTag', 'operator', 'braces', 'brackets', 'parens', 'comma', 'semicolon', 'dot',
  'function', 'call', 'method', 'staticMethod', 'property', 'global', 'local', 'parameter', 'class', 'interface', 'type', 'label', 'decorator', 'macro', 'tag', 'attribute', 'invalid', 'todo'] as const;
export type Role = typeof ROLES[number];
export const PARTS = ['text', 'back', 'caret', 'row', 'gutter', 'line', 'select', 'guide', 'brace', 'same', 'find', 'popup', 'error', 'warn'] as const;
export type Part = typeof PARTS[number];
type Marks = Partial<Record<Role, string>>;
export type Lang = 'js' | 'cpp' | 'rust' | 'json';
export interface Scheme { clay: 1; name: string; dark: boolean; from?: string; ui: Record<Part, string>; code: Marks; langs?: Partial<Record<Lang, Marks>> }

/** what a role is drawn as where a scheme says nothing of it */
const NEAR: Partial<Record<Role, Role>> = { self: 'keyword', escape: 'string', constant: 'number', regexp: 'string', doc: 'comment', docTag: 'doc', braces: 'operator', brackets: 'braces', parens: 'braces', comma: 'operator', semicolon: 'comma', dot: 'comma',
  call: 'function', method: 'call', staticMethod: 'method', global: 'local', interface: 'class', type: 'class', decorator: 'keyword', macro: 'constant', tag: 'keyword', attribute: 'property', todo: 'comment' };
export function markOf(s: Scheme, role: Role, lang?: Lang): string {
  for (let r: Role | undefined = role; r; r = NEAR[r]) { const c = (lang && s.langs?.[lang]?.[r]) ?? s.code[r]; if (c) return c; }
  return s.ui.text;
}
const HEX = /^#[0-9a-f]{6}$/i, MARK = /^(#[0-9a-f]{6})?(?: ?on (#[0-9a-f]{6}))?(?: ([biu]+))?$/i;
/** as CSS says it. Nothing but these forms gets through: a scheme may come from anybody */
export function cssOf(mark: string): Record<string, string> {
  const m = MARK.exec(mark.trim()), how = m?.[3] ?? '';
  return { ...(m?.[1] && { color: m[1] }), ...(m?.[2] && { backgroundColor: m[2] }), fontWeight: how.includes('b') ? '700' : '400', fontStyle: how.includes('i') ? 'italic' : 'normal', textDecoration: how.includes('u') ? 'underline' : 'none' };
}
/** what is wrong with it, or '' */
export function wrongWith(j: unknown): string {
  const s = j as Scheme | null, marks = (m: unknown): boolean => !!m && typeof m === 'object' && Object.entries(m).every(([k, v]) => (ROLES as readonly string[]).includes(k) && typeof v === 'string' && MARK.test(v.trim()) && !!v.trim());
  if (!s || typeof s !== 'object' || s.clay !== 1 || typeof s.name !== 'string' || !s.name.trim() || typeof s.dark !== 'boolean') return 'It is not a colour scheme of Clay’s';
  const p = PARTS.find((k) => !HEX.test(s.ui?.[k] ?? '')); if (p) return `Its “${p}” is not a colour such as #04111c`;
  return marks(s.code) && Object.values(s.langs ?? {}).every(marks) ? '' : 'One of its colours is not written as #rrggbb';
}

const light = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
/** a colour part of the way to another */
const mix = (a: string, b: string, t: number): string => `#${[16, 8, 0].map((s) => { const x = (parseInt(a.slice(1), 16) >> s) & 255, y = (parseInt(b.slice(1), 16) >> s) & 255; return Math.round(x + (y - x) * t).toString(16).padStart(2, '0'); }).join('')}`;

// JetBrains' keys for each role, the first that is there taken: after a language's own come the ones every language shares
const SHARED: Record<Role, string[]> = {
  keyword: ['DEFAULT_KEYWORD'], self: [], string: ['DEFAULT_STRING'], escape: ['DEFAULT_VALID_STRING_ESCAPE'], number: ['DEFAULT_NUMBER'], constant: ['DEFAULT_CONSTANT'], regexp: [],
  comment: ['DEFAULT_LINE_COMMENT', 'DEFAULT_BLOCK_COMMENT'], doc: ['DEFAULT_DOC_COMMENT'], docTag: ['DEFAULT_DOC_COMMENT_TAG'], operator: ['DEFAULT_OPERATION_SIGN'], braces: ['DEFAULT_BRACES'], brackets: ['DEFAULT_BRACKETS'], parens: ['DEFAULT_PARENTHS'],
  comma: ['DEFAULT_COMMA'], semicolon: ['DEFAULT_SEMICOLON'], dot: ['DEFAULT_DOT'], function: ['DEFAULT_FUNCTION_DECLARATION'], call: ['DEFAULT_FUNCTION_CALL'], method: ['DEFAULT_INSTANCE_METHOD'], staticMethod: ['DEFAULT_STATIC_METHOD'],
  property: ['DEFAULT_INSTANCE_FIELD'], global: ['DEFAULT_GLOBAL_VARIABLE'], local: ['DEFAULT_LOCAL_VARIABLE', 'DEFAULT_IDENTIFIER'], parameter: ['DEFAULT_PARAMETER'], class: ['DEFAULT_CLASS_NAME', 'DEFAULT_CLASS_REFERENCE'], interface: ['DEFAULT_INTERFACE_NAME'],
  type: ['DEFAULT_CLASS_REFERENCE'], label: ['DEFAULT_LABEL'], decorator: ['DEFAULT_METADATA'], macro: ['DEFAULT_PREDEFINED_SYMBOL'], tag: ['DEFAULT_TAG'], attribute: ['DEFAULT_ATTRIBUTE'], invalid: ['BAD_CHARACTER', 'DEFAULT_INVALID_STRING_ESCAPE'], todo: ['TODO_DEFAULT_ATTRIBUTES'],
};
const OWN: Record<Lang, Partial<Record<Role, string[]>>> = {
  js: { keyword: ['JS.KEYWORD'], self: ['JS.THIS_SUPER'], string: ['JS.STRING'], escape: ['JS.VALID_STRING_ESCAPE'], number: ['JS.NUMBER'], regexp: ['JS.REGEXP'], comment: ['JS.LINE_COMMENT', 'JS.BLOCK_COMMENT'], doc: ['JS.DOC_COMMENT'], docTag: ['JS.DOC_TAG'], operator: ['JS.OPERATION_SIGN'],
    braces: ['JS.BRACES'], brackets: ['JS.BRACKETS'], parens: ['JS.PARENTHS'], comma: ['JS.COMMA'], semicolon: ['JS.SEMICOLON'], dot: ['JS.DOT'], function: ['JS.GLOBAL_FUNCTION', 'JS.LOCAL_FUNCTION'], call: ['JS.GLOBAL_FUNCTION'], method: ['JS.INSTANCE_MEMBER_FUNCTION'], staticMethod: ['JS.STATIC_MEMBER_FUNCTION'],
    property: ['JS.INSTANCE_MEMBER_VARIABLE'], global: ['JS.GLOBAL_VARIABLE'], local: ['JS.LOCAL_VARIABLE'], parameter: ['JS.PARAMETER'], class: ['JS.CLASS'], interface: ['JS.INTERFACE', 'TS.INTERFACE'], type: ['JS.TYPE_ALIAS', 'TS.TYPE_ALIAS'], decorator: ['JS.DECORATOR', 'TS.DECORATOR'] },
  cpp: { keyword: ['OC.KEYWORD', 'OC.CPP_KEYWORD'], self: ['OC.SELFSUPERTHIS'], string: ['OC.STRING'], number: ['OC.NUMBER'], comment: ['OC.LINE_COMMENT', 'OC.BLOCK_COMMENT'], operator: ['OC.OPERATION_SIGN'], braces: ['OC.BRACES'], brackets: ['OC.BRACKETS'], parens: ['OC.PARENTHS'], comma: ['OC.COMMA'], semicolon: ['OC.SEMICOLON'], dot: ['OC.DOT'],
    function: ['OC.FUNCTION_DECLARATION', 'OC.FUNCTION'], call: ['OC.FUNCTION'], property: ['OC.STRUCT_FIELD', 'OC.PROPERTY'], global: ['OC.GLOBAL_VARIABLE'], local: ['OC.LOCAL_VARIABLE'], parameter: ['OC.PARAMETER'], class: ['OC.STRUCT_LIKE'], type: ['OC.TYPEDEF', 'OC.STRUCT_LIKE'], decorator: ['OC.DIRECTIVE'], macro: ['OC.MACRONAME'], label: ['OC.LABEL'], invalid: ['OC.BADCHARACTER'] },
  rust: { keyword: ['org.rust.KEYWORD'], self: ['org.rust.SELF_PARAMETER'], string: ['org.rust.STRING'], number: ['org.rust.NUMBER'], comment: ['org.rust.LINE_COMMENT'], doc: ['org.rust.DOC_COMMENT'], operator: ['org.rust.OPERATORS'], function: ['org.rust.FUNCTION'], call: ['org.rust.FUNCTION_CALL'], method: ['org.rust.METHOD_CALL', 'org.rust.METHOD'],
    property: ['org.rust.FIELD'], local: ['org.rust.VARIABLE'], parameter: ['org.rust.PARAMETER'], class: ['org.rust.STRUCT'], interface: ['org.rust.TRAIT'], type: ['org.rust.TYPE_ALIAS', 'org.rust.PRIMITIVE_TYPE'], decorator: ['org.rust.ATTRIBUTE'], macro: ['org.rust.MACRO'], label: ['org.rust.LIFETIME'] },
  json: { property: ['JSON.PROPERTY_KEY'], keyword: ['JSON.KEYWORD'], string: ['JSON.STRING'], number: ['JSON.NUMBER'] },
};

/** a colour as JetBrains writes it: without its leading noughts, and with a see-through part at times */
const padded = (v: string | null | undefined): string => (v && /^[0-9a-f]{1,8}$/i.test(v) ? `#${(v.length > 6 ? v.slice(0, -2).padStart(6, '0') : v.padStart(6, '0')).toLowerCase()}` : '');
type Attr = { base: string; v: Record<string, string> };

/** An .icls file. (TypeScript, not Rust: the XML is read by the browser's own parser, and what is left is a table looked up once.) */
export function fromIcls(xml: string, rest: Scheme): Scheme {
  const d = new DOMParser().parseFromString(xml, 'text/xml'), root = d.documentElement;
  if (d.querySelector('parsererror') || root.tagName !== 'scheme') throw new Error('It is not a colour scheme saved by WebStorm or IntelliJ (.icls)');
  const colors = new Map<string, string>(), attrs = new Map<string, Attr>();
  for (const o of root.querySelectorAll(':scope > colors > option')) colors.set(o.getAttribute('name') ?? '', padded(o.getAttribute('value')));
  for (const o of root.querySelectorAll(':scope > attributes > option')) attrs.set(o.getAttribute('name') ?? '', { base: o.getAttribute('baseAttributes') ?? '', v: Object.fromEntries([...o.querySelectorAll(':scope > value > option')].map((x) => [x.getAttribute('name') ?? '', x.getAttribute('value') ?? ''])) });
  const attr = (k: string, deep = 0): Record<string, string> | null => { const a = attrs.get(k); return !a ? null : Object.keys(a.v).length || !a.base || deep > 8 ? a.v : attr(a.base, deep + 1); };
  const mark = (keys: string[]): string => {
    for (const k of keys) {
      const a = attr(k); if (!a) continue;
      const fg = padded(a.FOREGROUND), bg = padded(a.BACKGROUND), t = Number(a.FONT_TYPE ?? 0), how = `${t & 1 ? 'b' : ''}${t & 2 ? 'i' : ''}${a.EFFECT_TYPE === '1' && a.EFFECT_COLOR ? 'u' : ''}`;
      if (fg || bg) return [fg, bg && `on ${bg}`, how].filter(Boolean).join(' ');
    }
    return '';
  };
  const T = attr('TEXT') ?? {}, back = padded(T.BACKGROUND) || (/darcula|dark/i.test(root.getAttribute('parent_scheme') ?? '') ? '#2b2b2b' : '#ffffff'), dark = light(back) < 0.5, text = padded(T.FOREGROUND) || (dark ? '#bababa' : '#000000');
  const c = (k: string, or: string): string => colors.get(k) || or, a = (k: string, part: string, or: string): string => padded(attr(k)?.[part]) || or;
  const code = Object.fromEntries(ROLES.map((r) => [r, mark(SHARED[r])]).filter(([, v]) => v)) as Marks;
  // (what it says nothing of came from the scheme it was made from, which is not in the file: from one of ours, if as dark)
  if (rest.dark === dark) for (const r of ['keyword', 'string', 'number', 'comment'] as Role[]) code[r] ??= rest.code[r];
  const langs = Object.fromEntries((Object.keys(OWN) as Lang[]).map((l) => [l, Object.fromEntries(Object.entries(OWN[l]).map(([r, k]) => [r, mark(k)]).filter(([r, v]) => v && v !== code[r as Role]))]).filter(([, m]) => Object.keys(m).length)) as Scheme['langs'];
  return { clay: 1, name: (root.getAttribute('name') ?? 'Imported').replace(/^_@user_/, '').replace(/ copy( \d+)?$/i, '').slice(0, 40) || 'Imported', dark, from: 'icls',
    ui: { text, back, caret: c('CARET_COLOR', text), row: c('CARET_ROW_COLOR', mix(back, text, 0.05)), gutter: c('GUTTER_BACKGROUND', back), line: c('LINE_NUMBERS_COLOR', mix(back, text, 0.45)), select: c('SELECTION_BACKGROUND', mix(back, text, 0.2)), guide: c('INDENT_GUIDE', mix(back, text, 0.15)),
      brace: a('MATCHED_BRACE_ATTRIBUTES', 'BACKGROUND', mix(back, text, 0.25)), same: a('IDENTIFIER_UNDER_CARET_ATTRIBUTES', 'BACKGROUND', mix(back, text, 0.15)), find: a('TEXT_SEARCH_RESULT_ATTRIBUTES', 'BACKGROUND', dark ? '#5f5f00' : '#ffe959'),
      popup: c('LOOKUP_COLOR', c('DOCUMENTATION_COLOR', mix(back, text, 0.06))), error: a('ERRORS_ATTRIBUTES', 'EFFECT_COLOR', dark ? '#ff6767' : '#d1242f'), warn: a('WARNING_ATTRIBUTES', 'ERROR_STRIPE_COLOR', dark ? '#ebc700' : '#9a6700') },
    code, ...(langs && Object.keys(langs).length && { langs }) };
}
