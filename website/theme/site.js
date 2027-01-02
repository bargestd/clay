// The little a page does by itself: light or dark, finding, the list on a phone, copying code, and which part is being read.
const $ = (s, at = document) => at.querySelector(s), $$ = (s, at = document) => [...at.querySelectorAll(s)], up = document.body.dataset.up, root = document.documentElement;
$('[data-theme-switch]').onclick = () => {
  const dark = (root.dataset.theme ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')) === 'dark';
  root.dataset.theme = dark ? 'light' : 'dark'; try { localStorage.setItem('clay.site.theme', root.dataset.theme); } catch {}
};
if (!/Mac|iP/.test(navigator.platform)) for (const k of $$('kbd')) k.textContent = k.textContent.replace('⌘', 'Ctrl');

const side = $('details.side'), narrow = matchMedia('(max-width: 860px)'), fit = () => { if (side) side.open = !narrow.matches; };
fit(); narrow.addEventListener('change', fit);

for (const f of $$('figure.code')) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
  b.onclick = async () => { try { await navigator.clipboard.writeText($('code', f).textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Not copied'; } setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
  f.append(b);
}

const on = new Map($$('.on a').map((a) => [a.hash.slice(1), a]));
if (on.size) {
  const heads = [...on.keys()].map((id) => document.getElementById(id)), mark = () => {
    const end = innerHeight + scrollY >= root.scrollHeight - 4, h = end ? heads.at(-1) : heads.findLast((x) => x.getBoundingClientRect().top < 120);
    for (const [id, a] of on) a.toggleAttribute('data-on', id === h?.id);
  };
  addEventListener('scroll', mark, { passive: true }); mark();
}

const box = $('dialog.finder'), field = $('input', box), list = $('ul', box); let index, at = 0;
const open = async () => { box.showModal(); field.select(); index ??= await fetch(`${up}find.json`).then((r) => r.json()).catch(() => []); show(); };
function show() {
  const words = field.value.toLowerCase().split(/\s+/).filter(Boolean); at = 0; list.replaceChildren();
  if (!words.length) return;
  const hits = index.map((e) => {
    const t = e.t.toLowerCase(), h = e.h.toLowerCase(), x = e.x.toLowerCase(); let n = 0;
    for (const w of words) { const s = (h === w ? 12 : h.startsWith(w) ? 8 : h.includes(w) ? 6 : 0) + (t.includes(w) ? 4 : 0) + (x.includes(w) ? 1 : 0); if (!s) return null; n += s; }
    return { e, n };
  }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 12);
  for (const { e } of hits) {
    const li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span'), i = Math.max(0, e.x.toLowerCase().indexOf(words[0]) - 30);
    a.href = up + e.u; b.textContent = e.h || e.t; s.textContent = `${e.h ? `${e.t} · ` : ''}${i ? '…' : ''}${e.x.slice(i, i + 110)}`; a.append(b, s); a.onclick = () => box.close(); li.append(a); list.append(li);
  }
  if (!hits.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'Nothing found'; list.append(li); }
  light();
}
const light = () => $$('a', list).forEach((a, k) => { a.toggleAttribute('data-on', k === at); if (k === at) a.scrollIntoView({ block: 'nearest' }); });
field.oninput = show;
field.onkeydown = (e) => {
  const n = $$('a', list).length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (n) { at = (at + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; light(); } }
  else if (e.key === 'Enter') { e.preventDefault(); $$('a', list)[at]?.click(); }
};
box.onclick = (e) => { if (e.target === box) box.close(); };
$('[data-find]').onclick = open;
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!box.open) void open(); } });
