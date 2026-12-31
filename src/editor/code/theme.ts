// A scheme (./scheme.ts) as CodeMirror draws it. The words' own colours come at once, from how the text is built (Lezer); what only
// the language server knows (a parameter, a local, a global) is laid over them a moment later (./help.ts), by the same classes.
import { bracketMatching, foldGutter, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tagHighlighter, tags as t, type Tag } from '@lezer/highlight';
import { cssOf, markOf, ROLES, type Lang, type Role, type Scheme } from './scheme';

const is = (role: Role, ...tag: Tag[]): { tag: Tag[]; class: string } => ({ tag, class: `ck-${role}` });
export const WORDS = tagHighlighter([
  is('keyword', t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.bool, t.null), is('self', t.self),
  is('string', t.string, t.special(t.string), t.character), is('escape', t.escape), is('number', t.number), is('regexp', t.regexp),
  is('comment', t.comment, t.lineComment, t.blockComment), is('doc', t.docComment),
  is('operator', t.operator, t.derefOperator, t.arithmeticOperator, t.logicOperator, t.bitwiseOperator, t.compareOperator, t.updateOperator, t.definitionOperator, t.typeOperator, t.controlOperator),
  is('braces', t.brace), is('brackets', t.squareBracket, t.angleBracket), is('parens', t.paren), is('comma', t.separator, t.punctuation), is('dot', t.derefOperator),
  is('function', t.function(t.definition(t.variableName)), t.function(t.definition(t.propertyName))), is('call', t.function(t.variableName)), is('method', t.function(t.propertyName)),
  is('property', t.propertyName, t.definition(t.propertyName), t.special(t.propertyName)), is('local', t.variableName, t.definition(t.variableName)), is('global', t.standard(t.variableName)), is('constant', t.constant(t.variableName), t.atom),
  is('class', t.className, t.definition(t.className)), is('type', t.typeName, t.standard(t.typeName), t.namespace), is('label', t.labelName), is('decorator', t.meta, t.annotation, t.processingInstruction), is('macro', t.macroName), is('tag', t.tagName), is('attribute', t.attributeName),
]);

export function themeOf(s: Scheme, lang: Lang, size: number, joined: boolean) {
  const u = s.ui, high = Math.round(size * 1.54);
  const words = Object.fromEntries(ROLES.map((r) => [`.ck-${r}`, cssOf(markOf(s, r, lang))]));
  const meant = Object.fromEntries(ROLES.map((r) => [`.cs-${r}, .cs-${r} [class]`, cssOf(markOf(s, r, lang))]));
  return [
    EditorView.theme({
      '&': { height: '100%', color: u.text, backgroundColor: u.back, fontSize: `${size}px` },
      '&.cm-focused': { outline: 'none' },
      '.cm-scroller': { fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: `${high}px`, fontVariantLigatures: joined ? 'normal' : 'none', overscrollBehavior: 'contain' },
      '.cm-content': { caretColor: u.caret, padding: '8px 0 40vh' },
      '.cm-line': { padding: '0 16px 0 6px' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: u.caret, borderLeftWidth: '2px' },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: u.select },
      '.cm-activeLine': { backgroundColor: u.row },
      '.cm-gutters': { backgroundColor: u.gutter, color: `color-mix(in srgb, ${u.line} 55%, ${u.gutter})`, border: 'none' },
      '.cm-activeLineGutter': { backgroundColor: 'transparent', color: u.line },
      '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: u.brace, outline: 'none' },
      '.ck-same, .cm-selectionMatch': { backgroundColor: u.same, borderRadius: '2px' },
      '.cm-searchMatch': { backgroundColor: u.find, outline: `1px solid color-mix(in srgb, ${u.find} 60%, ${u.text})` },
      '.cm-searchMatch-selected': { backgroundColor: `color-mix(in srgb, ${u.find} 55%, ${u.select})` },
      '.cm-tooltip': { backgroundColor: u.popup, color: u.text, border: `1px solid color-mix(in srgb, ${u.popup} 78%, ${u.text})` },
      '.ck-guide': { boxShadow: `inset 1px 0 0 ${u.guide}` },
      '.ck-unused, .ck-unused *': { color: `color-mix(in srgb, ${u.text} 45%, ${u.back}) !important` },
      '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: `underline wavy ${u.error} 1px`, textUnderlineOffset: '3px' },
      '.cm-lintRange-warning, .cm-lintRange-info': { backgroundImage: 'none', textDecoration: `underline wavy ${u.warn} 1px`, textUnderlineOffset: '3px' },
      '.ck-link, .ck-link *': { color: `${s.dark ? '#7ab8ff' : '#0969da'} !important`, textDecoration: 'underline !important', cursor: 'pointer' },
      // (what the word means goes over what it looks like, whichever is drawn inside the other)
      ...words, ...meant,
    }, { dark: s.dark }),
    syntaxHighlighting(WORDS),
  ];
}
export { bracketMatching, foldGutter };
