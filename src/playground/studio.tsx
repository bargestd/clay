// Three ideas of docs/research/studio to try on the empty-floor editor (playground/studio.html, dev only; Kobina, 31 Dec
// 2026: "make the interactive page off of the dummy engine playground one"). The editor is the real one (./editor.ts); laid
// over it here: its list as a host of compact tabs (Scene entities, Drive, Project), blocks that are claimed, and a pretend
// teammate. A sketch to decide by: no server, nothing kept, and the editor's own code is not changed.
import * as THREE from 'three';
import { useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { EditorHost } from '../editor/host';
import { CompactTabbedView } from '../editor/ui/CompactTabbedView';
import { viewRect } from '../ui/viewport';
import './editor';
import { Room, type Edit, type Role } from './studioRoom';
import './studio.css';

const COLS = 4, ROWS = 3, SIZE = 40, FLOOR = 10, YOU = 'You', AMA = 'Ama';
const COLOUR: Record<string, string> = { [YOU]: '#e06a1c', [AMA]: '#3b82d6' };
const room = new Room({ [YOU]: 'owner', [AMA]: 'builder' });
const cells = Array.from({ length: COLS * ROWS }, (_, i) => `${'ABCD'[i % COLS]}${1 + Math.floor(i / COLS)}`);
const centre = (id: string): [number, number] => ['ABCD'.indexOf(id[0]) * SIZE - (COLS - 1) * SIZE / 2, (Number(id[1]) - 1) * SIZE - (ROWS - 1) * SIZE / 2];

let version = 0;
const ears = new Set<() => void>(), changed = (): void => { version++; for (const f of ears) f(); };
const useVersion = (): number => useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, () => version);

// ---- the list's tabs

interface Owned { id: number; name: string; from: string; link: boolean; used: number }
const owned: Owned[] = [{ id: 1, name: 'plank-floor.ktx2', from: 'Library', link: false, used: 3 }, { id: 2, name: 'old-sign.glb', from: 'Drive', link: true, used: 1 }];
const SAMPLE = ['kiosk.glb', 'kiosk-front.png', 'market-song.wav', 'notes.txt'];
const usable = (n: string): boolean => /\.(glb|gltf|png|jpe?g|webp|ktx2|hdr|exr|wav|mp3|ogg)$/i.test(n);

function Drive() {
  const [at, setAt] = useState<{ name: string; files: string[]; more: number } | null>(null), [why, setWhy] = useState('');
  useVersion();
  const pick = (window as unknown as { showDirectoryPicker?: () => Promise<{ name: string; entries(): AsyncIterable<[string, { kind: string }]> }> }).showDirectoryPicker;
  const open = async () => {
    try {
      const d = await pick!.call(window), files: string[] = [];
      let more = 0;
      for await (const [n, h] of d.entries()) if (h.kind === 'file' && !n.startsWith('.')) { if (files.length < 60) files.push(n); else if (++more > 5000) break; }
      setAt({ name: d.name, files: files.sort(), more }); setWhy('');
    } catch (e) { if ((e as Error).name !== 'AbortError') setWhy('That folder could not be opened.'); }
  };
  const files = at?.files ?? SAMPLE;
  const take = (name: string, link: boolean) => { owned.unshift({ id: Date.now(), name, from: at?.name ?? 'Sample folder', link, used: 0 }); changed(); };
  return (
    <div className="st-pane">
      <p>Files on this computer. None is part of the project until you import it.</p>
      {pick ? <button type="button" className="st-b" onClick={() => void open()}>Open a folder…</button> : <p>This browser cannot open a folder. The desktop app can.</p>}
      {why && <p>{why}</p>}
      <h3>{at?.name ?? 'Sample folder (made up)'}</h3>
      {files.map((n) => (
        <div className="st-row" key={n}><span title={n}>{n}</span>
          {usable(n) ? <><button type="button" className="st-b" onClick={() => take(n, false)}>Import</button><button type="button" className="st-b" title="Use it where it is, without copying it" onClick={() => take(n, true)}>Link</button></> : <small>not an asset</small>}
        </div>
      ))}
      {!files.length && <p>No files in this folder.</p>}
      {!!at?.more && <p>{at.more} more not listed here.</p>}
    </div>
  );
}
function Project() {
  useVersion();
  return (
    <div className="st-pane">
      <p>What this project owns. Names only here: no file was copied.</p>
      {owned.map((a) => (
        <div className="st-row" key={a.id}><span title={`${a.name}, from ${a.from}`}>{a.name}</span>
          <small className={a.link ? 'bad' : ''}>{a.link ? 'linked' : 'copied'}</small><small>{a.used ? `used ${a.used}×` : 'not used'}</small></div>
      ))}
    </div>
  );
}
function ListTabs({ at }: { at: HTMLElement }) {
  const [tab, setTab] = useState('scene');
  return <CompactTabbedView ariaLabel="The list" activeId={tab} onActiveChange={(id) => { setTab(id); at.classList.toggle('open', id !== 'scene'); }} tabs={[
    { id: 'scene', label: 'Scene entities', content: null }, { id: 'drive', label: 'Drive', content: <Drive /> }, { id: 'project', label: 'Project', content: <Project /> },
  ]} />;
}

// ---- the blocks and the teammate

const picked = new Set<string>(['B2']);
let away = false, held: Edit | null = null;
const boxes = new Map<string, THREE.Mesh>();
/** a box put in a block, or the one there turned: the edit people make here */
function touch(who: string, block: string): void {
  const m = boxes.get(block);
  const e = room.begin(who, m ? `turned the box in ${block}` : `put a box in ${block}`, [block]);
  if (who === AMA && away) { held = e; return; }
  if (room.send(e)) show(block, who);
}
let show: (block: string, who: string) => void = () => { /* before the view is up */ };

function Card() {
  useVersion();
  const role = room.roles[YOU], sel = [...picked], act = (f: () => unknown) => () => { f(); changed(); };
  const click = (id: string, add: boolean) => { if (!add) { const only = picked.size === 1 && picked.has(id); picked.clear(); if (!only) picked.add(id); } else if (!picked.delete(id)) picked.add(id); changed(); };
  return (
    <section className="st-card" aria-label="Claimed blocks">
      <div className="st-grid">
        {cells.map((id) => { const h = room.claims.get(id)?.holder; return <button type="button" key={id} className="st-cell" aria-pressed={picked.has(id)} aria-label={`Block ${id}, ${h ? `held by ${h}` : 'open'}`} style={h ? { background: COLOUR[h] } : undefined} onClick={(e) => click(id, e.metaKey || e.ctrlKey)}>{id}</button>; })}
        <small style={{ gridColumn: '1/-1', color: 'var(--fr-t3)' }}>Ctrl or ⌘ click adds</small>
      </div>
      <div>
        <div className="st-acts" role="group" aria-label="Your role"><span>You are</span>
          {(['owner', 'builder', 'viewer'] as Role[]).map((r) => <button type="button" key={r} className="st-b" aria-pressed={role === r} onClick={act(() => { room.roles[YOU] = r; })}>{r[0].toUpperCase() + r.slice(1)}</button>)}</div>
        <div className="st-acts">
          <button type="button" className="st-b" onClick={act(() => room.claim(YOU, sel))}>Claim</button>
          <button type="button" className="st-b" onClick={act(() => room.release(YOU, sel))}>Release</button>
          <button type="button" className="st-b" onClick={act(() => sel.forEach((b) => touch(YOU, b)))}>Change something</button>
          <button type="button" className="st-b" onClick={act(() => room.force(YOU, sel))}>Force release</button>
          <button type="button" className="st-b" onClick={act(() => room.force(YOU, sel, AMA))}>Give to Ama</button>
          <button type="button" className="st-b" aria-pressed={away} onClick={act(() => {
            away = !away;
            if (away) { touch(AMA, 'C2'); room.log.unshift('Ama lost the connection in the middle of a change to C2. The claim stays.'); }
            else { room.log.unshift('Ama is back.'); if (held && room.send(held)) show(held.blocks[0], AMA); held = null; }
          })}>Ama offline</button>
        </div>
        <div className="st-log" role="log">{room.log.map((t, i) => <div key={room.log.length - i}>{t}</div>)}</div>
      </div>
    </section>
  );
}

function view(host: EditorHost): void {
  const g = new THREE.Group(), plane = new THREE.PlaneGeometry(SIZE - 1, SIZE - 1).rotateX(-Math.PI / 2), cube = new THREE.BoxGeometry(9, 9, 9);
  const tiles = cells.map((id) => {
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, depthWrite: false })), [x, z] = centre(id);
    m.position.set(x, FLOOR + 0.1, z);
    g.add(m);
    return m;
  });
  show = (block, who) => {
    let m = boxes.get(block);
    if (m) m.rotation.y += Math.PI / 5;
    else { m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial()); const [x, z] = centre(block); m.position.set(x, FLOOR + 4.5, z); boxes.set(block, m); g.add(m); }
    (m.material as THREE.MeshStandardMaterial).color.set(COLOUR[who]);
  };
  const mate = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: COLOUR[AMA] }));
  g.add(mate);
  host.scene.add(g);
  const tag = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'st-tag' }));
  tag.style.background = COLOUR[AMA];
  let drawn = -1, card: HTMLElement | null = null;
  const p = new THREE.Vector3(), [cx, cz] = centre('C2');
  const tick = (now: number): void => {
    requestAnimationFrame(tick);
    if (drawn !== version) {
      drawn = version;
      cells.forEach((id, i) => { const h = room.claims.get(id)?.holder, m = tiles[i].material; m.color.set(h ? COLOUR[h] : '#ffffff'); m.opacity = (h ? 0.32 : 0.05) + (picked.has(id) ? 0.14 : 0); });
    }
    // (in the middle of the view, clear of the toolbox where there is room)
    if (card ??= document.querySelector<HTMLElement>('.st-card')) card.style.left = `${Math.round(viewRect.x + viewRect.w / 2 + Math.min(26, Math.max(0, (viewRect.w - 480) / 2)))}px`;
    if (!away) mate.position.set(cx + Math.sin(now / 1900) * 13, FLOOR + 14, cz + Math.cos(now / 1300) * 11);
    p.copy(mate.position).setY(mate.position.y + 5).project(host.camera);
    const sx = viewRect.x + (p.x + 1) / 2 * viewRect.w, sy = viewRect.y + (1 - p.y) / 2 * viewRect.h;
    tag.hidden = p.z > 1 || sx < viewRect.x || sx > viewRect.x + viewRect.w - 60 || sy < viewRect.y || sy > viewRect.y + viewRect.h - 20;
    tag.textContent = away ? 'Ama (away)' : 'Ama';
    tag.style.transform = `translate(${sx + 8}px, ${sy}px)`;
  };
  requestAnimationFrame(tick);
  room.claim(AMA, ['C2', 'D2']);
  touch(AMA, 'C2');
  setInterval(() => { if (!away && !document.hidden && room.claims.get('C2')?.holder === AMA) { touch(AMA, 'C2'); changed(); } }, 6000);
  host.cam.set(host.cam.viewOf(0, 0, 25, 75, 95));
  changed();
}

const wait = setInterval(() => {
  const api = (window as unknown as { __accra?: { editor?: { open: boolean; host: EditorHost } } }).__accra?.editor, list = document.querySelector<HTMLElement>('.fr-list');
  if (!api?.open || !list) return;
  clearInterval(wait);
  view(api.host);
  createRoot(document.body.appendChild(document.createElement('div'))).render(<Card />);
  // (the list can be shut and opened again: the tabs go in with it)
  const put = (): void => {
    const l = document.querySelector<HTMLElement>('.fr-list');
    if (!l || l.querySelector('.st-list')) return;
    const at = document.createElement('div');
    at.className = 'st-list';
    l.classList.add('st-host');
    l.insertBefore(at, l.querySelector('.dock-group-body'));
    createRoot(at).render(<ListTabs at={at} />);
  };
  put();
  new MutationObserver(put).observe(document.getElementById('ui')!, { childList: true, subtree: true });
}, 100);
