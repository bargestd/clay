// Reads what Clay's own files declare, for the pages that are made from them: a .d.ts file, and what is public in clay.rs, clay.zig and
// clay.hpp. Small on purpose: it knows the marks those files use, and stops with an error at one it does not, so nothing is left out unseen.

/** where the text, comment or bracket that begins at i ends */
function past(s, i) {
  const c = s[i], open = '([{', shut = ')]}';
  if (s.startsWith('//', i)) { const e = s.indexOf('\n', i); return e < 0 ? s.length : e; }
  if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); if (e < 0) throw new Error('a comment without its end'); return e + 2; }
  if (c === "'" || c === '"' || c === '`') { let k = i + 1; while (k < s.length && s[k] !== c) k += s[k] === '\\' ? 2 : 1; return k + 1; }
  if (open.includes(c)) { let k = i + 1; while (k < s.length && !shut.includes(s[k])) k = past(s, k); if (k >= s.length) throw new Error(`no end to ${s.slice(i, i + 60)}`); return k + 1; }
  return i + 1;
}
export const said = (c) => c.replace(/^\/\*\*?|\*\/$/g, '').split('\n').map((l) => l.replace(/^\s*\* ?/, '').trim()).join(' ').replace(/\s+/g, ' ').trim();

/** the parts of a body, in order: { doc, text, inside }: `inside` is what its last braces hold. A part ends at ; or at the brace that closes it */
function parts(s, top) {
  const out = []; let i = 0, doc = '', from = -1, at = 0;
  const end = (to) => { if (from >= 0) out.push({ doc, text: s.slice(from, to).trim(), inside: at ? s.slice(at, s.lastIndexOf('}', to)) : '' }); doc = ''; from = -1; at = 0; };
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (from < 0 && s.startsWith('//', i)) { i = past(s, i); continue; }
    if (from < 0 && s.startsWith('/**', i)) { const e = past(s, i); doc = said(s.slice(i, e)); i = e; continue; }
    if (from < 0 && s[i] === ';') { i++; continue; }
    if (s[i] === ';') { end(i); i++; continue; }
    if (from < 0) from = i;
    if (s[i] === '{') { const e = past(s, i); at = i + 1; i = e; if (top && /^(export )?(class|interface)\b/.test(s.slice(from))) end(i); continue; }
    i = past(s, i);
  }
  end(s.length); return out;
}

/** a .d.ts file: [{ kind, name, doc, text, members }]. A member: { name, doc, text, type, call, still, maybe, members } */
export function typescript(file) {
  const member = (p) => {
    const m = /^(static )?(readonly )?('[^']+'|[\w$]+)(\?)?\s*(?=[:(<])/.exec(p.text); if (!m) throw new Error(`what is this? ${p.text.slice(0, 90)}`);
    const rest = p.text.slice(m[0].length), call = rest[0] !== ':', group = !call && /^:\s*\{[\s\S]*\}$/.test(rest) && /\n/.test(rest) && !/=>/.test(rest.slice(0, 4));
    return { name: m[3].replace(/'/g, ''), doc: p.doc, text: p.text, type: call ? '' : rest.slice(1).trim(), call, still: !!m[1], fixed: !!m[2], maybe: !!m[4], members: group ? parts(p.inside).map(member) : null };
  };
  return parts(file, true).map((p) => {
    const m = /^(?:export )?(class|interface|function|const|type) ([\w$]+)/.exec(p.text); if (!m) throw new Error(`what is this? ${p.text.slice(0, 90)}`);
    return { kind: m[1], name: m[2], doc: p.doc, text: p.text, members: m[1] === 'class' || m[1] === 'interface' || (m[1] === 'const' && p.inside) ? parts(p.inside).map(member) : null };
  });
}

/** the calls of a struct in clay.rs, clay.zig or clay.hpp: Map of its name to { doc, text } */
export function calls(file, lang, head) {
  const at = file.indexOf(head); if (at < 0) throw new Error(`${lang}: no ${head}`);
  const open = file.indexOf('{', at + head.length - 1), body = file.slice(open + 1, past(file, open) - 1), lines = body.split(lang === 'cpp' ? /^private:/m : '\u0000')[0].split('\n'), out = new Map();
  let doc = '';
  for (const l of lines) {
    const t = l.trim(), c = /^\/\*\* (.*?)(?: \*\/)?$/.exec(t) ?? /^\/\/\/ (.*)$/.exec(t);
    if (c) { doc = doc && t.startsWith('///') && lang === 'zig' ? `${doc} ${c[1]}` : c[1]; continue; }
    const f = lang === 'rust' ? /^(?:pub )?(fn (\w+)\(.*?\)(?: -> [^{;]+?)?)\s*[{;]/.exec(t) : lang === 'zig' ? /^(pub fn (\w+)\(.*\) [^{]+?) \{/.exec(t) : /^((?:static )?[\w:<>& ]+?[ &]~?(\w+)\((?:[^()]|\([^()]*\))*\)(?: const)?)(?: &&)? \{/.exec(t);
    if (f && !/^    (fn|\s)/.test(lang === 'rust' && !head.includes('trait') ? l : '') && l.startsWith('    ') && l[4] !== ' ') out.set(f[2], { doc, text: f[1].replace(/^pub /, '').replace(/\/\*(\w+)\*\//g, '$1').replace(/\b_(me|dt|event|data|kept)\b/g, '$1') });
    if (t && !t.startsWith('}')) doc = '';
  }
  if (!out.size) throw new Error(`${lang}: nothing in ${head}`);
  return out;
}
/** the public fields of a struct with what is said of each: [{ names, doc }] */
export function fields(file, head) {
  const at = file.indexOf(head), open = file.indexOf('{', at), out = []; if (at < 0) throw new Error(`no ${head}`); let doc = '';
  for (const l of file.slice(open + 1, past(file, open) - 1).split('\n')) { const t = l.trim(), c = /^\/\*\* (.*?) \*\/$/.exec(t), f = /^pub (\w+): ([^,]+),/.exec(t); if (c) doc = c[1]; else if (f) { if (doc) out.push({ names: [f[1]], doc, type: f[2] }); else out.at(-1).names.push(f[1]); doc = ''; } }
  return out;
}
