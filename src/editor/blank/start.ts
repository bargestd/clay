// The start screen (project.html with no project named): the projects there are, the city among them, and a new one. Plain page, no
// WebGL and no React: it is up at once.
import { platform } from '../../platform';
import './start.css';

/** folder: one opened from elsewhere on this machine */
interface Row { id: string; name: string; at: number; folder?: string }
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const when = (ms: number): string => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export async function startPage(said = ''): Promise<void> {
  document.title = 'Projects · Clay';
  const page = el('main', 'st'), head = el('h1'), mark = el('img');
  mark.src = `${import.meta.env.BASE_URL}icons/icon-32.png`; mark.width = mark.height = 24; mark.alt = '';
  head.append(mark, 'Projects');
  const form = el('form', 'st-new'), name = el('input'), go = el('button', '', 'New project'), note = el('p', 'st-note', said);
  name.placeholder = 'Name of the new project'; name.setAttribute('aria-label', 'Name of the new project'); name.maxLength = 60;
  note.setAttribute('role', 'status');
  form.append(name, go);
  const list = el('div', 'st-list');
  page.append(head, form, note, list);
  document.body.replaceChildren(page);
  const row = (title: string, sub: string, href: string): void => { const a = el('a', 'st-row'); a.href = href; a.append(el('b', '', title), el('span', '', sub)); list.append(a); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { name.focus(); note.textContent = 'Give it a name first'; return; }
    go.disabled = true;
    const r = await fetch('/__projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.value.trim() }) }).catch(() => null);
    if (r?.ok) { location.assign(`?p=${(await r.json() as Row).id}`); return; }
    note.textContent = r ? await r.text() : 'Clay did not answer';
    go.disabled = false;
  };
  const all = await fetch('/__projects').then((r) => (r.ok ? r.json() as Promise<Row[]> : [])).catch(() => []);
  for (const p of all) row(p.name, `${p.folder ?? `projects/${p.id}`} · saved ${when(p.at)}`, `?p=${p.id}`);
  // (the desktop apps do not carry the city)
  if ((await platform()).city) row('Accra', 'the city', import.meta.env.BASE_URL);
  name.focus();
}
