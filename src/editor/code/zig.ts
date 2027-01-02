// Zig, in the colours of a scheme (./theme.ts). CodeMirror has none of its own for it: this reads a line at a time, which is enough, as nothing in
// Zig goes on from one line into the next (a text of many lines has \\ before each).
import { type IndentContext, StreamLanguage } from '@codemirror/language';

const KEYS = new Set('addrspace align allowzero and anyframe anytype asm break callconv catch comptime const continue defer else enum errdefer error export extern fn for if inline linksection noalias noinline nosuspend opaque or orelse packed pub resume return struct suspend switch test threadlocal try union unreachable var volatile while'.split(' '));
const TYPES = /^(?:[iu]\d+|f(?:16|32|64|80|128)|[iu]size|c_\w+|bool|void|type|noreturn|any(?:error|opaque|type)|comptime_(?:int|float))$/, ATOMS = new Set(['true', 'false', 'null', 'undefined']);
interface State { /** what the last word was: what a name after it is */ was: string }

export const ZIG = StreamLanguage.define<State>({
  name: 'zig',
  startState: () => ({ was: '' }),
  token(s, state) {
    if (s.eatSpace()) return null;
    const was = state.was; state.was = '';
    if (s.match(/^\/\/[/!].*/)) return 'docComment';
    if (s.match(/^\/\/.*/)) return 'lineComment';
    if (s.match(/^\\\\.*/)) return 'string';
    if (s.match(/^@?"(?:[^"\\]|\\.)*"?/) || s.match(/^'(?:[^'\\]|\\.)*'?/)) return 'string';
    if (s.match(/^0[xbo][\da-fA-F_]+(?:\.[\da-fA-F_]+)?(?:[pP][+-]?\d+)?/) || s.match(/^\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?/)) return 'number';
    if (s.match(/^@\w+/)) return 'macroName';
    const word = (s.match(/^[A-Za-z_]\w*/) as RegExpMatchArray | null)?.[0];
    if (word) {
      state.was = word;
      if (was !== '.' && KEYS.has(word)) return 'keyword';
      if (was !== '.' && ATOMS.has(word)) return 'bool';
      if (TYPES.test(word)) return 'typeName.standard';
      if (was === 'fn') return 'variableName.function.definition';
      const call = s.match(/^\s*\(/, false);
      if (/^[A-Z]/.test(word)) return 'className';
      return was === '.' ? (call ? 'propertyName.function' : 'propertyName') : call ? 'variableName.function' : word === 'self' ? 'self' : 'variableName';
    }
    const c = s.next();
    if (c === '.') { state.was = '.'; return 'derefOperator'; }
    if (c === '{' || c === '}') return 'brace';
    if (c === '(' || c === ')') return 'paren';
    if (c === '[' || c === ']') return 'squareBracket';
    if (c === ',' || c === ';' || c === ':') return 'punctuation';
    return 'operator';
  },
  // (one step in after an open bracket, one out before a closing one)
  indent(_, after, given) {
    const cx = given as IndentContext & { pos: number }; let l = cx.lineAt(cx.pos, -1);
    while (l.from > 0 && (l.from >= cx.pos || !l.text.trim())) l = cx.lineAt(l.from - 1, -1);
    return Math.max(0, cx.countColumn(l.text, l.text.search(/\S|$/)) + (/[{([]\s*(?:\/\/.*)?$/.test(l.text) ? cx.unit : 0) - (/^\s*[})\]]/.test(after) ? cx.unit : 0));
  },
  languageData: { commentTokens: { line: '//' }, closeBrackets: { brackets: ['(', '[', '{', '"', "'"] }, indentOnInput: /^\s*\}$/, autocomplete: [...KEYS, ...ATOMS, 'bool', 'f64', 'u8', 'u32', 'usize', 'void'].map((label) => ({ label, type: 'keyword' })) },
});
