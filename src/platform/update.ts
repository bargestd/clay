// A newer desktop Clay (wasm/clay-host update.rs). Each time Clay opens it looks by itself, quietly; if there is one, a card says so, here and
// on the start page alike. Nothing is fetched and nothing is changed until Update is pressed. In a browser there is nothing of it.
import { platform } from './index';
import './update.css';

export interface Said { can: boolean; now: string; stage: 'idle' | 'looking' | 'none' | 'found' | 'getting' | 'ready' | 'failed'; why: string; version: string; notes: string; got: number; size: number; auto: boolean }
let said: Said | null = null, card: HTMLElement | null = null, asked = false, showed = '', drawn = '';
const heard = new Set<(s: Said) => void>();
/** what is open is saved before Clay closes; false: it could not be */
let save: () => Promise<boolean> = async () => true;
export async function askUpdate(o?: object): Promise<Said> {
  const r = await fetch('/__update', o ? { method: 'POST', body: JSON.stringify(o) } : { cache: 'no-store' });
  if (!r.ok) throw new Error(await r.text() || `Clay said ${r.status}`);
  said = await r.json() as Said;
  draw();
  for (const f of heard) f(said);
  return said;
}
// (said once an opening: on the next page of the same window it is not said again)
const LATER = 'clay-update-later', put = (v: string) => { try { sessionStorage.setItem(LATER, v); } catch { /* said again, then */ } }, later = () => { try { return sessionStorage.getItem(LATER); } catch { return null; } };
const el = (tag: string, cls = '', text = ''): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const shut = (): void => { card?.remove(); card = null; drawn = showed = ''; };
/** the card, asked for by hand */
export function showUpdate(): void { if (!said) return; showed = said.version; drawn = ''; draw(); card?.querySelector('button')?.focus(); }
function draw(): void {
  const s = said;
  if (!s?.version || s.stage === 'none' || s.stage === 'idle') { if (s?.stage === 'none') shut(); return; }
  if (s.stage === 'looking' || (s.stage === 'failed' && !asked)) return;
  if (showed !== s.version) { if (later() === s.version) return; showed = s.version; }
  const full = s.stage === 'getting' ? Math.floor(100 * s.got / Math.max(1, s.size)) : 0, now = `${s.stage}${full}${s.why}`;
  if (card && drawn === now) return;
  drawn = now;
  const held = card?.contains(document.activeElement) ?? false, c = el('section', 'up-card');
  c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', `Clay ${s.version}`); c.setAttribute('aria-live', 'polite');
  const row = el('div', 'up-row'), press = (t: string, f: () => void, main = false): void => { const b = el('button', main ? 'up-main' : '', t) as HTMLButtonElement; b.type = 'button'; b.onclick = f; row.append(b); };
  const notNow = (): void => { put(s.version); shut(); }, get = (): void => { asked = true; void askUpdate({ do: 'get' }).then(() => soon(300)).catch(wrong); };
  if (s.stage === 'found') {
    c.append(el('b', '', `Clay ${s.version} is here`), el('p', '', `You have ${s.now}. Nothing is changed until you say so.`));
    const l = s.notes.split('\n').filter(Boolean);
    if (l.length) { const ul = el('ul'); for (const t of l) ul.append(el('li', '', t)); c.append(ul); }
    press('Update', get, true); press('Later', notNow);
  } else if (s.stage === 'getting') {
    const bar = el('div', 'up-bar'), i = el('i'); i.style.width = `${full}%`; bar.append(i);
    c.append(el('b', '', `Getting Clay ${s.version}`), el('p', '', `${full}%. You can go on working.`), bar); press('Hide', notNow);
  } else if (s.stage === 'ready') {
    c.append(el('b', '', `Clay ${s.version} is ready`), el('p', '', 'Restart now, and your work is saved first. Or it is put in place when you close Clay.'));
    press('Save and restart', () => void restart(), true); press('When I close Clay', notNow);
  } else { c.append(el('b', '', 'The update could not be had'), el('p', '', s.why)); press('Try again', get, true); press('Later', notNow); }
  c.append(row);
  if (card) card.replaceWith(c); else document.body.append(c);
  card = c;
  if (held) c.querySelector('button')?.focus();
}
function wrong(e: Error): void { const p = card?.querySelector('p'); if (p) p.textContent = e.message; }
async function restart(): Promise<void> {
  try { if (!await save()) throw new Error('What is open could not be saved, so Clay was not restarted.'); await askUpdate({ do: 'restart' }); } catch (e) { wrong(e as Error); }
}
let t = 0;
const soon = (ms: number): void => { clearTimeout(t); t = window.setTimeout(() => void look(), ms); };
async function look(): Promise<void> {
  const s = await askUpdate().catch(() => null);
  // (it looks a few seconds after Clay opens: until then it is asked often, then once a minute)
  soon(!s ? 60000 : !s.can ? 3.6e6 : s.stage === 'getting' ? 700 : s.stage === 'looking' || (s.stage === 'idle' && s.auto) ? 1500 : 60000);
}
let on = false;
/** `o.save`: how what is open here is saved. `o.hear`: told how it stands. Returns how to stop being told */
export function watchUpdate(o: { save?: () => Promise<boolean>; hear?: (s: Said) => void } = {}): () => void {
  if (o.save) save = o.save;
  if (o.hear) { heard.add(o.hear); if (said) o.hear(said); }
  if (!on) { on = true; void platform().then((p) => { if (p.kind !== 'web') void look(); }); }
  return () => { if (o.hear) heard.delete(o.hear); };
}
/** asked for by hand: it is said whatever comes of it */
export async function lookForUpdate(say: (t: string) => void): Promise<void> {
  try {
    say('Looking for a newer Clay…');
    let s = await askUpdate({ do: 'look' });
    while (s.can && s.stage === 'looking') { await new Promise((r) => setTimeout(r, 400)); s = await askUpdate(); }
    if (s.can && (s.stage === 'found' || s.stage === 'getting' || s.stage === 'ready')) { say(`Clay ${s.version} is here`); showUpdate(); } else say(!s.can ? s.why : s.stage === 'failed' ? `Clay could not look: ${s.why}` : `Clay ${s.now} is the newest`);
  } catch (e) { say(e instanceof Error ? e.message : String(e)); }
}
