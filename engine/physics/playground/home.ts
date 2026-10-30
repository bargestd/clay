// The engine's own playgrounds home (index.html): every page and each of its scenes, a link each. A game that hosts the
// engine lists the same pages in its own home (PAGES, pages.ts); this one stands alone, as the library's.
import { PAGES, slug } from './pages';
import '../src/ui/panel.css';
import './home.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const link = (href: string, cls: string, text: string): HTMLAnchorElement => {
  const a = el('a', cls, text);
  a.href = href;
  return a;
};

const home = document.getElementById('home')!;
const head = el('header', 'ph-head');
head.append(el('h1', '', 'Physics playgrounds'), el('p', '', 'One subject a page, and each scene on its own: its test, its read-outs and only the numbers that act on it.'));
home.append(head);
const grid = el('div', 'ph-grid');
for (const p of PAGES) {
  const card = el('section', `ph-card${p.href ? '' : ' off'}`);
  card.append(p.href ? link(p.href, 'ph-title', p.title) : el('span', 'ph-title', p.title), el('p', '', p.blurb));
  if (p.href && p.scenes.length) {
    const scenes = el('nav', 'ph-scenes');
    for (const s of p.scenes) scenes.append(link(`${p.href}#${slug(s)}`, '', s));
    card.append(scenes);
  }
  card.append(el('span', 'ph-state', p.state));
  grid.append(card);
}
home.append(grid);
