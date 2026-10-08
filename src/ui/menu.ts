// Fly-to search: a combobox that filters bookmarks, landmarks, authored buildings, areas and neighbourhoods as you type
// (WAI-ARIA combobox with a listbox popup), plus junctions, streets and public places once names.json has loaded and
// the areas named in the toolbox. `/` focuses it, arrows move, Enter flies, Escape closes.
import type { Bookmark, Landmark, Place } from '../data/manifest';
import { HERO_NAMES } from '../hero/names.gen';

export type Target =
  | { kind: 'bookmark'; b: Bookmark }
  | { kind: 'place'; p: Place };

interface Item { name: string; key: string; group: number; t: Target }

const GROUPS = ['Bookmark', 'Landmark', 'Building', 'Area', 'Neighbourhood', 'Named', 'Junction', 'Street', 'Place', 'Stop'];
/** groups for items added after start (Menu.add) */
export const MENU_GROUP = { named: 5, junction: 6, street: 7, place: 8, stop: 9, neighbourhood: 4 } as const;

export interface Menu {
  /** add searchable items (names.json, toolbox areas); `replaceGroup` drops that group's earlier items first */
  add(items: { name: string; group: number; t: Target }[], replaceGroup?: number): Promise<void>;
}
const MAX_RESULTS = 60;

/** lower case, accents stripped, punctuation as spaces: "Labadí Beach" -> "labadi beach" */
function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function buildMenu(input: HTMLInputElement, list: HTMLUListElement, bookmarks: Bookmark[], landmarks: Landmark[],
  places: Place[], onPick: (t: Target) => void): Menu {
  let items: Item[] = [];
  const add = (name: string, group: number, t: Target) => items.push({ name, key: norm(name), group, t });
  for (const b of bookmarks) add(b.name, 0, { kind: 'bookmark', b });
  const seen = new Set<string>();
  for (const l of landmarks) {
    if (l.x === null || l.y === null) continue;
    seen.add(l.name);
    add(l.name, 1, { kind: 'place', p: { n: l.name, t: 3, x: l.x, y: l.y } });
  }
  for (const p of places) {
    if (p.t === 3 && !seen.has(p.n)) { seen.add(p.n); add(p.n, 1, { kind: 'place', p }); }
    else if (p.t === 0) add(p.n, 3, { kind: 'place', p });
    else if (p.t === 1 || p.t === 2) add(p.n, 4, { kind: 'place', p });
  }
  // the authored buildings and hand-built models (M5 street by street; src/hero/names.gen.ts), framed like landmarks
  const seenKeys = new Set([...seen].map(norm));
  for (const h of HERO_NAMES) if (!seenKeys.has(norm(h.n))) add(h.n, 2, { kind: 'place', p: { n: h.n, t: 3, x: h.x, y: h.y } });

  let shown: Item[] = [];
  let active = -1;

  /** rank: exact, prefix, word prefix, all words found anywhere; then group, then name */
  const search = (q: string): Item[] => {
    const nq = norm(q);
    if (!nq) return items.filter((i) => i.group === 0).concat(items.filter((i) => i.group === 1).slice(0, 8));
    const words = nq.split(' ');
    const scored: { i: Item; s: number }[] = [];
    for (const i of items) {
      let s: number;
      if (i.key === nq) s = 0;
      else if (i.key.startsWith(nq)) s = 1;
      else if ((' ' + i.key).includes(' ' + nq)) s = 2;
      else if (words.every((w) => i.key.includes(w))) s = 3;
      else continue;
      scored.push({ i, s });
    }
    scored.sort((a, b) => a.s - b.s || a.i.group - b.i.group || a.i.name.localeCompare(b.i.name));
    return scored.slice(0, MAX_RESULTS).map((x) => x.i);
  };

  const render = () => {
    list.replaceChildren();
    shown.forEach((it, k) => {
      const li = document.createElement('li');
      li.id = `jump-opt-${k}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(k === active));
      const name = document.createElement('span');
      name.textContent = it.name;
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = GROUPS[it.group];
      li.append(name, tag);
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(k); });
      li.addEventListener('pointermove', () => { if (active !== k) { active = k; highlight(); } });
      list.appendChild(li);
    });
    if (!shown.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'No place matches';
      list.appendChild(li);
    }
  };

  const highlight = () => {
    [...list.children].forEach((el, k) => el.setAttribute('aria-selected', String(k === active)));
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `jump-opt-${active}`);
      (list.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const open = () => {
    shown = search(input.value);
    active = shown.length ? 0 : -1;
    render();
    highlight();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };

  const pick = (k: number) => {
    const it = shown[k];
    if (!it) return;
    close();
    input.value = '';
    input.blur();
    onPick(it.t);
  };

  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('blur', () => setTimeout(close, 0));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) { open(); return; }
      if (!shown.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
      highlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(active >= 0 ? active : 0);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      input.value = '';
      close();
      input.blur();
    }
    e.stopPropagation();          // typing never flies the camera
  });
  // "/" jumps to the search box from anywhere (unless already typing somewhere)
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (e.key === '/' && !(t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.isContentEditable))) {
      e.preventDefault();
      input.focus();
    }
  });
  close();
  return {
    async add(more, replaceGroup) {
      if (replaceGroup !== undefined) items = items.filter((i) => i.group !== replaceGroup);
      const have = new Set(items.map((i) => i.key + '|' + i.group));
      let t0 = performance.now();
      for (const m of more) {
        // a few milliseconds at a time: thousands of names arrive at once
        if (performance.now() - t0 > 4) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
        const key = norm(m.name);
        if (have.has(key + '|' + m.group)) continue;
        have.add(key + '|' + m.group);
        items.push({ name: m.name, key, group: m.group, t: m.t });
      }
    },
  };
}
