// The start screen (project.html with no project named): the projects there are, the city among them, and a new one. Plain page, no
// WebGL and no React: it is up at once.
import { TARGETS } from '../../data/targets';
import { platform } from '../../platform';
import { HOLD } from '../../platform/bar';
import { watchUpdate } from '../../platform/update';
import './start.css';

/** folder: one opened from elsewhere on this machine. on: the other machine it is on */
interface Row { id: string; name: string; at: number; folder?: string; on?: string; /** one signs in there with Google */ google?: boolean }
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
  // (what it is for: changed later in Settings, Builds)
  const aims = el('fieldset', 'st-for'), boxes = TARGETS.map((t) => { const l = el('label'), b = el('input'); b.type = 'checkbox'; b.checked = t.id === 'web'; l.title = t.about; l.append(b, t.name); aims.append(l); return { id: t.id, b }; });
  aims.prepend(el('legend', '', 'Built for'));
  const list = el('div', 'st-list');
  // (an invitation to a project on another machine: src/editor/live, wasm/clay-host/src/far.rs)
  const join = el('form', 'st-new st-join'), way = el('input'), enter = el('button', '', 'Join');
  way.placeholder = 'Invited? Paste the invitation: clay://…'; way.setAttribute('aria-label', 'Invitation'); way.autocomplete = 'off';
  join.append(way, enter);
  join.onsubmit = async (e) => {
    e.preventDefault();
    if (!way.value.trim()) { way.focus(); return; }
    enter.disabled = true;
    await joinBy({ invite: way.value.trim() });
    enter.disabled = false;
  };
  /** in by an invitation; where they sign in with Google it is done in their own browser, and this waits for it */
  const joinBy = async (o: { invite: string } | { again: string }): Promise<void> => {
    note.textContent = 'Looking for that machine';
    let r = await fetch('/__join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }).catch(() => null);
    let said = r?.ok ? await r.json() as { id?: string; sign?: string } : null;
    if (said?.sign) {
      const a = el('a', '', 'Open that page again');
      a.href = said.sign; a.target = '_blank'; a.rel = 'noreferrer';
      note.replaceChildren('Sign in with Google in your browser, then come back here. ', a);
      while (r?.ok && !said?.id) { await new Promise((ok) => setTimeout(ok, 700)); r = await fetch('/__join').catch(() => null); said = r?.ok ? await r.json() as { id?: string } : null; }
    }
    if (said?.id) { location.assign(`?p=${said.id}`); return; }
    note.textContent = r ? await r.text() : 'Clay did not answer';
  };
  // (where the window has no bar of the system's: what it is moved by)
  const bar = el('div', 'st-bar');
  for (const [k, v] of Object.entries(HOLD)) bar.setAttribute(k, v);
  page.append(bar, head, form, aims, ...((await platform()).can.live ? [join] : []), note, list);
  document.body.replaceChildren(page);
  watchUpdate();
  const row = (title: string, sub: string, href: string): void => { const a = el('a', 'st-row'); a.href = href; a.append(el('b', '', title), el('span', '', sub)); list.append(a); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { name.focus(); note.textContent = 'Give it a name first'; return; }
    go.disabled = true;
    const r = await fetch('/__projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.value.trim(), targets: Object.fromEntries(boxes.filter((x) => x.b.checked).map((x) => [x.id, {}])) }) }).catch(() => null);
    if (r?.ok) { location.assign(`?p=${(await r.json() as Row).id}`); return; }
    note.textContent = r ? await r.text() : 'Clay did not answer';
    go.disabled = false;
  };
  const all = await fetch('/__projects').then((r) => (r.ok ? r.json() as Promise<Row[]> : [])).catch(() => []);
  for (const p of all) {
    row(p.name, p.on ? `on ${p.on}` : `${p.folder ?? `projects/${p.id}`} · saved ${when(p.at)}`, `?p=${p.id}`);
    if (!p.on) continue;
    const drop = el('button', 'st-drop', 'Forget'), line = list.lastElementChild!;
    drop.type = 'button'; drop.setAttribute('aria-label', `Forget ${p.name}`);
    drop.onclick = async (e) => { e.preventDefault(); if (drop.textContent === 'Forget') { drop.textContent = 'Forget it: you need a new invitation to come back'; return; } if ((await fetch(`/__join?id=${p.id}`, { method: 'DELETE' })).ok) line.remove(); };
    drop.onblur = () => { drop.textContent = 'Forget'; };
    if (p.google) {
      const sign = el('button', 'st-drop', 'Sign in again');
      sign.type = 'button'; sign.onclick = (e) => { e.preventDefault(); void joinBy({ again: p.id }); };
      line.append(sign);
    }
    line.append(drop);
  }
  // (the desktop apps do not carry the city)
  if ((await platform()).city) row('Accra', 'the city', import.meta.env.BASE_URL);
  name.focus();
}
