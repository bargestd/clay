import type { HairStyle } from '../hair/style';

/**
 * The library: every preset as a thumbnail card, in tabs (hair, beard, moustache,
 * sideburns, eyebrows) and, within a tab, in sections. Thumbnails are PNGs rendered
 * from the viewer itself by scripts/thumbs.mjs into public/thumbs/<tab>/<id>.png
 * (transparent: a card shows them on the current look's backdrop);
 * a card without one just shows its name.
 */
export interface LibraryItem {
  id: string;
  name: string;
  hint?: string;
  /** A thumbnail of its own (a data URL), for a style the user saved. */
  thumb?: string;
}

export interface LibrarySection {
  title: string;
  items: LibraryItem[];
}

export interface LibraryTab {
  id: string;
  title: string;
  sections: LibrarySection[];
  /** Apply a preset. */
  pick(id: string): void;
  /** The preset in use, if the current state matches one. */
  current(): string | null;
  /** Whether a card shows the "edited" dot. */
  edited?(id: string): boolean;
  /** Remove a style the user saved (its card has a ✕). */
  remove?(id: string): void;
}

/** Hair sections, in display order. A style not named here goes under "More". */
const HAIR_SECTIONS: Array<[string, string[]]> = [
  ['Afro & coils', ['afro', 'afro-fade', 'curly-top-fade', 'afro-taper', 'high-top-fade', 'curly-high-top', 'frohawk', 'waves-360', 'sponge-twists', 'twa', 'afro-big', 'curly-afro', 'tapered-natural']],
  ['Braids, twists & locs', ['box-braids', 'long-twists', 'twists-fade', 'cornrows', 'feed-in-cornrows', 'braided-fade', 'two-braids-fade', 'four-braids', 'locs-top-fade', 'short-locs-fade', 'freeform-locs', 'long-locs', 'loc-bob']],
  ['Ponytails, puffs, buns & knots', ['short-ponytail', 'long-ponytail', 'afro-puff', 'two-puffs', 'bantu-knots', 'high-bun-bangs']],
  ['Fades & short cuts', ['buzz-cut', 'crew-cut', 'french-crop', 'fringe-skin-fade', 'slick-back-undercut', 'textured-quiff', 'messy-textured-crop', 'textured-pompadour', 'swept-back-taper', 'short-curly-crop']],
  ['Medium', ['curtains', 'messy-medium', 'side-part-wave', 'layered-side-fringe', 'bowl-cut', 'middle-part-flow', 'surfer-layers', 'twist-out', 'silk-press', 'curly-bob', 'blunt-bob', 'lob-side-part']],
  ['Long', ['long-wavy-side-part', 'curly-shag-bangs', 'long-straight-centre', 'long-curly', 'long-wispy-bangs', 'half-up-slick', 'messy-waves']],
];

export function hairSections(styles: HairStyle[]): LibrarySection[] {
  const byId = new Map(styles.map((s) => [s.id, s]));
  const used = new Set<string>();
  const out: LibrarySection[] = [];
  for (const [title, ids] of HAIR_SECTIONS) {
    const items = ids.flatMap((id) => {
      const s = byId.get(id);
      if (!s) return [];
      used.add(id);
      return [{ id, name: s.name, hint: s.description }];
    });
    if (items.length) out.push({ title, items });
  }
  const rest = styles.filter((s) => !used.has(s.id)).map((s) => ({ id: s.id, name: s.name, hint: s.description }));
  if (rest.length) out.push({ title: 'More', items: rest });
  return out;
}

/** Items of a preset table ({ id: { name } }), in its own order. */
export function presetItems(presets: Record<string, { name: string }>): LibraryItem[] {
  return Object.entries(presets).map(([id, p]) => ({ id, name: p.name }));
}

/** Sections of a preset table whose presets name their group ({ id: { name, group } }), in its own order. */
export function presetSections(presets: Record<string, { name: string; group: string }>): LibrarySection[] {
  const out: LibrarySection[] = [];
  for (const [id, p] of Object.entries(presets)) {
    let section = out.find((s) => s.title === p.group);
    if (!section) out.push((section = { title: p.group, items: [] }));
    section.items.push({ id, name: p.name });
  }
  return out;
}

/** `onShow` is told when the user turns to a tab (not when show() is called from code). */
export function buildLibrary(tabsEl: HTMLElement, body: HTMLElement, tabs: LibraryTab[], base: string, onShow?: (id: string) => void) {
  let active = tabs[0].id;
  const panes = new Map<string, HTMLElement>();
  const makeCard = (tab: LibraryTab, item: LibraryItem, own: boolean) => {
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.id = item.id;
    if (item.hint) card.title = item.hint;
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = item.thumb ?? `${base}thumbs/${tab.id}/${item.id}.png`;
    // No thumbnail rendered yet: the card is its name alone.
    img.addEventListener('error', () => img.remove());
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = item.name;
    const edited = document.createElement('span');
    edited.className = 'edited';
    edited.textContent = '●';
    edited.title = 'Edited';
    edited.hidden = true;
    card.append(img, name, edited);
    if (own && tab.remove) {
      const x = document.createElement('span');
      x.className = 'remove';
      x.textContent = '✕';
      x.title = 'Remove this style of yours';
      x.setAttribute('role', 'button');
      x.addEventListener('click', (e) => {
        e.stopPropagation();
        tab.remove!(item.id);
      });
      card.append(x);
    }
    card.addEventListener('click', () => {
      tab.pick(item.id);
      refresh();
    });
    return card;
  };
  for (const tab of tabs) {
    const b = document.createElement('button');
    b.setAttribute('role', 'tab');
    b.dataset.lib = tab.id;
    b.textContent = tab.title;
    b.addEventListener('click', () => {
      show(tab.id);
      onShow?.(tab.id);
    });
    tabsEl.append(b);
    const pane = document.createElement('div');
    pane.className = 'lib-pane';
    pane.dataset.lib = tab.id;
    // The user's own styles come first, once there are any.
    const own = document.createElement('div');
    own.className = 'own';
    own.hidden = true;
    pane.append(own);
    for (const section of tab.sections) {
      if (section.title) {
        const h = document.createElement('h3');
        h.textContent = section.title;
        pane.append(h);
      }
      const grid = document.createElement('div');
      grid.className = 'cards';
      for (const item of section.items) grid.append(makeCard(tab, item, false));
      pane.append(grid);
    }
    panes.set(tab.id, pane);
    body.append(pane);
  }
  function show(id: string) {
    active = id;
    tabsEl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('on', b.dataset.lib === id));
    for (const [k, pane] of panes) pane.hidden = k !== id;
  }
  /** Mark the cards in use and the edited ones. */
  function refresh() {
    for (const tab of tabs) {
      const current = tab.current();
      panes.get(tab.id)!.querySelectorAll<HTMLButtonElement>('.card').forEach((c) => {
        c.classList.toggle('on', c.dataset.id === current);
        (c.querySelector('.edited') as HTMLElement).hidden = !tab.edited?.(c.dataset.id!);
      });
    }
  }
  /** Show a tab's styles of the user's own (a "Yours" section at its top). */
  function setOwn(tabId: string, items: LibraryItem[]) {
    const tab = tabs.find((t) => t.id === tabId), pane = panes.get(tabId);
    if (!tab || !pane) return;
    const own = pane.querySelector<HTMLElement>('.own')!;
    own.replaceChildren();
    own.hidden = !items.length;
    if (items.length) {
      const h = document.createElement('h3');
      h.textContent = 'Yours';
      const grid = document.createElement('div');
      grid.className = 'cards';
      for (const item of items) grid.append(makeCard(tab, item, true));
      own.append(h, grid);
    }
    refresh();
  }
  show(active);
  refresh();
  return { show, refresh, setOwn };
}
