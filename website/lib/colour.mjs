// Code in colour: notes, texts, numbers, words of the language, and what is called. Enough for every language Clay's pages show.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const JS = 'import export default from class extends static const let var function return if else for of in while new this true false null undefined async await type interface readonly void string number boolean any unknown typeof keyof';
const WORDS = {
  js: JS, ts: JS, json: 'true false null', bash: 'npm node git cargo rustup cd',
  rust: 'use struct impl for fn let mut self Self pub const in if else match return true false as mod trait enum loop while',
  zig: 'const var pub fn struct comptime return if else for while true false orelse try void f64 usize self',
  cpp: 'using namespace struct void double auto for if else return static const std true false include int bool',
};
export { esc };
export function colour(code, lang) {
  const words = new Set((WORDS[lang] ?? '').split(' ')), hash = lang === 'bash';
  if (!WORDS[lang]) return esc(code);
  const re = new RegExp(`(${hash ? '#[^\\n]*' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'})|("(?:[^"\\\\\\n]|\\\\.)*"${lang === 'rust' ? '' : "|'(?:[^'\\\\\\n]|\\\\.)*'"}|\`(?:[^\`\\\\]|\\\\.)*\`)|(\\b\\d[\\d_.]*\\b)|([A-Za-z_$][\\w$]*)(?=(\\s*[(!]?))`, 'g');
  let out = '', at = 0;
  for (const m of code.matchAll(re)) {
    out += esc(code.slice(at, m.index)); at = m.index + m[0].length;
    const c = m[1] ? 'n' : m[2] ? (lang === 'json' && /^\s*:/.test(code.slice(at)) ? 'f' : 's') : m[3] ? 'd' : words.has(m[4]) ? 'w' : /^\s*[(!]$/.test(m[5] ?? '') && !/^\s/.test(m[5]) ? 'f' : '';
    out += c ? `<i class="${c}">${esc(m[0])}</i>` : esc(m[0]);
  }
  return out + esc(code.slice(at));
}
