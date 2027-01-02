// "My music", the page of the game's settings where a player adds their own songs (src/game/screens/music.screen.json is the panel round it; the game's kit draws that, and this
// puts the songs into its box called "songs"). In the exported game as in this one: nothing here is the editor's. Loaded when the panel is first opened.
import { ACCEPT, library, size, type Added } from './library';
import { radioLevel } from '../../game/kit/settings';
import './radio.css';

const mk = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
const clock = (s: number): string => { const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`; };
const long = (s: number): string => (s < 90 ? `${Math.round(s)} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${(s / 3600).toFixed(1)} hours`);
/** (drawn here, thin, as the game's own signs are) */
const SIGN = { play: 'M5 3.2v9.6l7.6-4.8z', stop: 'M4.5 4.5h7v7h-7z', away: 'M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8', add: 'M8 3.2v9.6M3.2 8h9.6', folder: 'M2.2 12.6V3.9h3.9l1.4 1.7h6.3v7z' } as const;
function sign(k: keyof typeof SIGN): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI!, 'path') as SVGPathElement;
  s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', k === 'play' || k === 'stop' ? 'rm-sign rm-full' : 'rm-sign'); p.setAttribute('d', SIGN[k]); s.append(p);
  return s;
}

/** everything in what was dropped: the files, and the songs in the folders */
async function dropped(t: DataTransfer): Promise<File[]> {
  const out: File[] = [], top = [...t.items].map((i) => i.webkitGetAsEntry?.() ?? i.getAsFile());
  const file = (e: FileSystemFileEntry): Promise<File | null> => new Promise((ok) => e.file(ok, () => ok(null)));
  const walk = async (d: FileSystemDirectoryEntry, deep: number): Promise<void> => {
    const r = d.createReader();
    for (;;) {
      const some = await new Promise<FileSystemEntry[]>((ok) => r.readEntries(ok, () => ok([])));
      if (!some.length) return;
      for (const e of some) { if (e.isDirectory) { if (deep < 6) await walk(e as FileSystemDirectoryEntry, deep + 1); } else if (/\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(e.name)) { const f = await file(e as FileSystemFileEntry); if (f) out.push(f); } }
    }
  };
  for (const e of top) { if (!e) continue; if (e instanceof File) out.push(e); else if (e.isDirectory) await walk(e as FileSystemDirectoryEntry, 0); else { const f = await file(e as FileSystemFileEntry); if (f) out.push(f); } }
  return out;
}

/** the songs into a box of the panel; what it returns takes them out */
export function songsIn(host: HTMLElement): () => void {
  const el = mk('div', 'rm'), tools = mk('div', 'rm-tools'), say = mk('p', 'rm-say'), bad = mk('ul', 'rm-bad'), list = mk('ul', 'rm-list'), foot = mk('div', 'rm-foot'), room = mk('span', 'rm-room');
  const button = (text: string, k: keyof typeof SIGN | null, f: () => void, cls = ''): HTMLButtonElement => { const b = mk('button', `gs-button rm-button ${cls}`); b.type = 'button'; if (k) b.append(sign(k)); b.append(text); b.addEventListener('click', f); return b; };
  const pick = mk('input', ''), dir = mk('input', '');
  for (const i of [pick, dir]) { i.type = 'file'; i.multiple = true; i.hidden = true; i.addEventListener('change', () => { const f = [...(i.files ?? [])].filter((x) => i === pick || /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(x.name)); i.value = ''; if (f.length) void run((t) => library.add(f, t)); else if (i === dir) tell('There are no songs in that folder.'); }); }
  pick.accept = ACCEPT; dir.setAttribute('webkitdirectory', '');
  const files = button('Add songs', 'add', () => pick.click()), folder = button('Add a folder', 'folder', () => { if (library.links) void run((t) => library.link(t)); else dir.click(); });
  tools.append(files, folder, mk('span', 'rm-hint', 'or drop them here'), pick, dir);
  const allow = mk('div', 'rm-allow');
  allow.append(mk('span', '', 'The browser wants your word again before it reads your music folder.'), button('Allow', null, () => { void library.allow(); }));
  const all = button('Remove all', null, () => { if (all.dataset.sure) { delete all.dataset.sure; void library.clear().then(() => tell('All your songs are gone from this browser. The files on your disk were not touched.')); } else { all.dataset.sure = '1'; all.textContent = 'Sure?'; setTimeout(() => { delete all.dataset.sure; all.textContent = 'Remove all'; }, 3000); } }, 'rm-plain');
  say.setAttribute('role', 'status'); bad.setAttribute('role', 'alert'); list.setAttribute('aria-label', 'Your songs');
  foot.append(room, all);
  el.append(tools, allow, say, bad, list, foot);
  host.append(el);

  let gone = false, busy = false;
  const tell = (t: string): void => { say.textContent = t; say.hidden = !t; };
  const run = async (f: (tell: (n: number, of: number) => void) => Promise<Added | null>): Promise<void> => {
    if (busy) return;
    busy = true; files.disabled = folder.disabled = true; bad.replaceChildren(); bad.hidden = true;
    tell('Reading…');
    let r: Added | null = null;
    try { r = await f((n, of) => tell(of > 1 ? `Reading ${Math.min(n + 1, of)} of ${of}…` : 'Reading…')); } catch { tell('That could not be read.'); busy = false; files.disabled = folder.disabled = false; return; }
    busy = false; files.disabled = folder.disabled = false;
    if (gone) return;
    if (!r) { tell(''); return; }
    const n = r.added.length, parts = [n ? `${n} ${n === 1 ? 'song' : 'songs'} added.` : '', r.again ? `${r.again} ${r.again === 1 ? 'was' : 'were'} here already.` : ''].filter(Boolean);
    tell(parts.join(' ') || (r.failed.length ? '' : 'There were no songs in it.'));
    for (const x of r.failed.slice(0, 20)) { const li = mk('li', ''); li.append(mk('b', '', x.name), `: ${x.why}.`); bad.append(li); }
    if (r.failed.length > 20) bad.append(mk('li', '', `and ${r.failed.length - 20} more.`));
    bad.hidden = !r.failed.length;
  };

  // a song heard from the list: by itself, as the game stands still behind the menu
  let ear: HTMLAudioElement | null = null, heard = '', url = '';
  const hush = (): void => { ear?.pause(); if (url) URL.revokeObjectURL(url); url = heard = ''; };
  const hear = async (file: string): Promise<void> => {
    const was = heard;
    hush();
    if (was !== file) {
      const b = await library.blob(file);
      if (!b) tell('That song cannot be reached now.'); else { ear ??= new Audio(); ear.onended = () => { hush(); draw(); }; ear.volume = Math.min(1, radioLevel()); ear.src = url = URL.createObjectURL(b); heard = file; void ear.play().catch(() => { hush(); draw(); }); }
    }
    draw();
  };

  const draw = (): void => {
    const focus = (document.activeElement as HTMLElement | null)?.dataset.key, s = library.songs;
    list.replaceChildren(...s.map((t) => {
      const li = mk('li', 'rm-song'), p = mk('button', 'rm-play'), w = mk('span', 'rm-words'), x = mk('button', 'rm-away'), on = heard === t.file;
      p.type = x.type = 'button'; p.dataset.key = `p${t.file}`; x.dataset.key = `x${t.file}`;
      p.append(sign(on ? 'stop' : 'play')); p.setAttribute('aria-label', `${on ? 'Stop' : 'Hear'} ${t.title}`); p.addEventListener('click', () => void hear(t.file));
      w.append(mk('span', 'rm-title', t.title), mk('span', 'rm-by', [t.artist || 'Unknown artist', t.linked ? 'in your folder' : ''].filter(Boolean).join(' · ')));
      x.append(sign('away')); x.setAttribute('aria-label', `Remove ${t.title}`); x.title = 'Remove'; x.addEventListener('click', () => { if (heard === t.file) hush(); void library.remove(t.file); });
      li.append(p, w, mk('span', 'rm-long', clock(t.seconds)), x);
      if (on) li.classList.add('rm-on');
      return li;
    }));
    if (focus) list.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
    if (!s.length) list.append(mk('li', 'rm-none', 'No songs yet. MP3, M4A, AAC, OGG, Opus, FLAC and WAV files can be added.'));
    allow.hidden = !library.locked; all.hidden = !s.length;
    void library.room().then((r) => { room.textContent = s.length ? `${s.length} ${s.length === 1 ? 'song' : 'songs'}, ${long(s.reduce((a, t) => a + t.seconds, 0))}. ${r.used ? `${size(r.used)} kept in this browser` : 'They take no room here'}${r.free !== null ? `, ${size(r.free)} free` : ''}.` : r.free !== null ? `${size(r.free)} free in this browser.` : ''; });
  };
  tell(''); bad.hidden = true;
  const off = library.onChange(draw);
  draw();
  library.open().catch(() => tell('This browser keeps no files for the game here (a private window?), so songs cannot be added.'));

  // (the whole panel takes what is dropped; nothing dropped beside it may make the browser leave the game)
  const panel = host.closest<HTMLElement>('.gs-root') ?? el;
  let deep = 0;
  const over = (e: DragEvent): void => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; }, into = (e: DragEvent): void => { e.preventDefault(); deep++; el.classList.add('rm-drop'); }, outof = (): void => { if (--deep <= 0) { deep = 0; el.classList.remove('rm-drop'); } };
  const drop = (e: DragEvent): void => { e.preventDefault(); deep = 0; el.classList.remove('rm-drop'); if (e.dataTransfer) { const f = dropped(e.dataTransfer); void run(async (t) => library.add(await f, t)); } };
  panel.addEventListener('dragover', over); panel.addEventListener('dragenter', into); panel.addEventListener('dragleave', outof); panel.addEventListener('drop', drop);
  return () => { gone = true; hush(); off(); panel.removeEventListener('dragover', over); panel.removeEventListener('dragenter', into); panel.removeEventListener('dragleave', outof); panel.removeEventListener('drop', drop); el.remove(); };
}
