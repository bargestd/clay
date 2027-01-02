// The Markdown of Clay's own guides, made into a page: headings, lists, tables, code, notes, pictures. The same marks the Guide in the app
// reads (src/editor/scripts/Scripts.tsx), and a few more. What it does not know it leaves as text, so nothing is lost without being seen.
import { colour, esc } from './colour.mjs';

export const slug = (s) => s.toLowerCase().replace(/<[^>]+>|`/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const LANG = { js: 'js', ts: 'ts', rs: 'rust' };

/** opts.link(href): where a link goes from this page. opts.picture(src, alt): a picture's own markup */
export function markdown(text, opts = {}) {
  const heads = [], used = new Set(), link = opts.link ?? ((h) => h);
  const inline = (s) => {
    const kept = [], keep = (h) => `\u0001${kept.push(h) - 1}\u0001`;
    s = s.replace(/`([^`]+)`/g, (_, c) => keep(`<code>${esc(c)}</code>`)).replace(/<kbd>([^<]+)<\/kbd>/g, (_, k) => keep(`<kbd>${esc(k)}</kbd>`));
    s = esc(s).replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => keep(opts.picture ? opts.picture(src, alt) : `<img src="${src}" alt="${alt}">`))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => `<a href="${link(h)}">${t}</a>`).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    for (let was = ''; was !== s;) { was = s; s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => kept[i]); }
    return s;
  };
  const code = (info, body) => {
    const [l = '', file = ''] = info.trim().split(/\s+/);
    return `<figure class="code">${file ? `<figcaption>${esc(file)}</figcaption>` : ''}<pre tabindex="0"><code>${colour(body, LANG[l] ?? l)}</code></pre></figure>`;
  };
  const blocks = (lines) => {
    let out = '', i = 0;
    const isStart = (l) => /^(#{1,4} |```|\||> |[-*] |\d+\. |!\[)/.test(l);
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if (l.startsWith('```')) { const b = []; for (i++; i < lines.length && !lines[i].startsWith('```'); i++) b.push(lines[i]); i++; out += code(l.slice(3), b.join('\n')); }
      else if ((m = /^(#{1,4}) (.+)$/.exec(l))) {
        const n = m[1].length, t = inline(m[2]); let id = slug(m[2]); while (used.has(id)) id += '-2'; used.add(id);
        heads.push({ n, id, text: t.replace(/<[^>]+>/g, '') }); i++;
        out += n === 1 ? `<h1>${t}</h1>` : `<h${n} id="${id}"><a class="here" href="#${id}" aria-label="Link to ${esc(m[2].replace(/[`*]/g, ''))}"></a>${t}</h${n}>`;
      } else if (l.startsWith('|')) {
        const rows = []; for (; i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i].replace(/^\||\|\s*$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|'))));
        const [head, , ...body] = rows, named = head.some(Boolean);
        out += `<div class="wide" tabindex="0"><table>${named ? `<thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      } else if (l.startsWith('> ')) { const b = []; for (; i < lines.length && lines[i].startsWith('>'); i++) b.push(lines[i].replace(/^> ?/, '')); out += `<aside class="note">${blocks(b)}</aside>`; }
      else if (/^([-*]|\d+\.) /.test(l)) {
        const num = /^\d/.test(l), items = [], from = num ? parseInt(l, 10) : 1;
        while (i < lines.length && (num ? /^\d+\. / : /^[-*] /).test(lines[i])) {
          const first = lines[i].replace(/^([-*]|\d+\.) /, ''), b = [first]; let fence = false, deep = 0;
          for (i++; i < lines.length; i++) {
            const x = lines[i];
            if (/^\s*```/.test(x)) { if (!fence && !/^\s/.test(x) && !(lines.slice(i + 1).join('\n').match(/\n```\n+(\d+\. )/) && num)) break; fence = !fence; deep = x.length - x.trimStart().length; b.push(x.trimStart()); continue; }
            if (fence) { b.push(x.startsWith(' '.repeat(deep)) ? x.slice(deep) : x); continue; }
            if (/^\s+\S/.test(x)) { b.push(x.replace(/^ {2,3}/, '')); continue; }
            if (!x.trim() && lines.slice(i).find((y) => y.trim())?.match(/^(\s|```)/) && num) { b.push(''); continue; }
            break;
          }
          items.push(b);
          while (i < lines.length && !lines[i].trim() && (num ? /^\d+\. / : /^[-*] /).test(lines.slice(i).find((y) => y.trim()) ?? '')) i++;
        }
        const tag = num ? 'ol' : 'ul';
        out += `<${tag}${num && from > 1 ? ` start="${from}"` : ''}>${items.map((b) => `<li>${b.length === 1 ? inline(b[0]) : blocks(b).replace(/^<p>([\s\S]*?)<\/p>/, '$1')}</li>`).join('')}</${tag}>`;
      } else if (/^!\[[^\]]*\]\([^)]+\)$/.test(l)) { out += inline(l); i++; }
      else { const b = [l]; for (i++; i < lines.length && lines[i].trim() && !isStart(lines[i]); i++) b.push(lines[i]); out += `<p>${inline(b.join(' '))}</p>`; }
    }
    return out;
  };
  const html = blocks(text.replace(/\r/g, '').split('\n'));
  return { html, heads, title: heads.find((h) => h.n === 1)?.text ?? '' };
}
