// The editor's movement (Kobina, 27 Dec 2026: "a lot of segmented controls but not animation on change ... sweet subtle
// animations to the UI ... run through app"). One place for all of it: what a part of the editor shows is still React's
// and the stylesheets'; this watches the page change and moves what changed.
//   - one of a few choices was lit and now its neighbour is: the lit ground slides from the one to the other;
//   - a menu, a tray, a window, a pane came: it fades in from the side it opens from; it went: it fades out;
//   - a section was opened: what is in it comes down into place.
// Only `translate`, `scale`, `opacity` and one small ground's `inset` move, never the layout, so the view is not resized.
// Nothing runs while nothing changes. "Less movement" (Settings), or the computer asking for it, stops all of it. The
// buttons' own states are motion.css.
import './motion.css';
import { useFrame } from './prefs';

const OUT = 'cubic-bezier(.2, .8, .2, 1)', EDITOR = '.clay, .ctx-root, .cbx-pop, .dfw';
/** what comes over the work: [which, where it comes from (x, y), its size then, ms] (the first that fits) */
const OVER: [string, number, number, number, number][] = [
  ['.fr-tray', -8, 0, 0.98, 170],
  ['.status-dropup, .fr-fly, .ctv-menu-up', 0, 8, 0.98, 160],
  ['.ctx-pane, .hist-menu, .chm-menu, .cbx-pop, .ctv-menu, .hier-filter-pop, .gx-search', 0, -5, 0.98, 130],
  ['.hint-pop', 0, 0, 1, 100],
  ['.fr-veil, .veh-ask-back', 0, 0, 1, 150],
  ['.fr-mod, .fr-fnd, .veh-ask, .veh-help, .dfw', 0, 8, 0.985, 190],
  ['.fr-low', 0, 14, 1, 190],
];
const OVER_ALL = OVER.map((o) => o[0]).join(', ');
/** what opens inside a pane */
const FOLD = '.section-content, .panel-group-body, .fr-dg';
const CHOICE = 'button, [role="radio"], [role="tab"]';

let calm = false;
const lit = (el: Element, cls = el.className): boolean => (el.closest('.fr-pal') ? / lit /.test(` ${cls} `) : / on /.test(` ${cls} `));

/** the grounds on their way: each by the choice it goes to */
const going = new Map<HTMLElement, Animation>();
/** the lit ground goes from `a` to `b` (from where it has got to, if it was still on its way to `a`) */
function slide(a: HTMLElement, b: HTMLElement): void {
  const group = a.parentElement === b.parentElement ? b.parentElement : b.closest<HTMLElement>('.fr-bar');
  if (!group || !group.contains(a)) return;
  let p: { left: number; top: number; right: number; bottom: number } = a.getBoundingClientRect();
  const q = b.getBoundingClientRect(), wide = p.right - p.left;
  if (going.has(a)) {
    const s = getComputedStyle(a, '::after'), n = (v: string) => parseFloat(v) || 0;
    p = { left: p.left + n(s.left), top: p.top + n(s.top), right: p.right - n(s.right), bottom: p.bottom - n(s.bottom) };
    going.get(a)!.cancel();
  }
  if (!wide || !q.width || q.height > 46 || q.width > 320) return;
  a.dataset.slide = b.dataset.slide = 'rest';
  const s = getComputedStyle(b), bg = s.backgroundColor, sh = s.boxShadow;
  const free = getComputedStyle(b, '::after').content;
  const rest = () => { going.delete(b); b.dataset.slide = 'rest'; delete group.dataset.slides; requestAnimationFrame(() => { delete b.dataset.slide; }); };
  requestAnimationFrame(() => { if (a.dataset.slide === 'rest') delete a.dataset.slide; });
  if ((free !== 'none' && free !== 'normal') || /, 0\)$|^transparent$/.test(bg)) { rest(); return; }
  b.style.setProperty('--slide-bg', bg);
  b.style.setProperty('--slide-sh', sh);
  b.dataset.slide = 'go';
  group.dataset.slides = '';
  const far = Math.hypot(p.left - q.left, p.top - q.top);
  const run = b.animate([{ inset: `${p.top - q.top}px ${q.right - p.right}px ${q.bottom - p.bottom}px ${p.left - q.left}px` }, { inset: '0px' }],
    { duration: Math.min(260, 170 + far * 0.35), easing: OUT, pseudoElement: '::after' });
  going.set(b, run);
  run.onfinish = () => { if (going.get(b) === run) rest(); };
  // (at once: the next slide starts in the same breath)
  const stop = run.cancel.bind(run);
  run.cancel = () => { run.onfinish = null; stop(); rest(); };
}

const kind = (el: Element) => OVER.find((o) => el.matches(o[0]));
const gone = new WeakSet<Node>();
/** where the last tray opened: the next one comes from that side */
let tray = 0;
function come(el: HTMLElement, swap: boolean): void {
  const k = kind(el);
  if (!k) return;
  let [, x, y, , ms] = k;
  if (k[0] === '.fr-tray') {
    const top = el.parentElement!.getBoundingClientRect().top;
    if (el.classList.contains('flip')) x = -x;
    if (swap) { x = 0; y = Math.sign(tray - top) * 14; ms = 150; }
    tray = top;
  }
  el.animate([{ opacity: swap ? 0.35 : 0, translate: `${x}px ${y}px`, scale: swap ? 1 : k[3] }, { opacity: 1, translate: '0px 0px', scale: 1 }], { duration: ms, easing: OUT });
}
/** React has let go of it: it is put back where it was for as long as it takes to fade */
function go(el: HTMLElement, from: Node, next: Node | null): void {
  const k = kind(el);
  if (!k || el.isConnected || !from.isConnected) return;
  const tops = [el, ...el.querySelectorAll('*')].map((e) => [e, scrolls.get(e) ?? 0] as const).filter((t) => t[1]);
  gone.add(el);
  el.inert = true;
  el.style.pointerEvents = 'none';
  from.insertBefore(el, next?.parentNode === from ? next : null);
  for (const [e, t] of tops) e.scrollTop = t;
  const run = el.animate([{ opacity: 1 }, { opacity: 0, translate: `${k[1] / 2}px ${k[2] / 2}px`, scale: k[3] }], { duration: 100, easing: 'ease-in', fill: 'forwards' });
  run.onfinish = run.oncancel = () => el.remove();
}
const scrolls = new WeakMap<Element, number>();

function changed(list: MutationRecord[]): void {
  const off: HTMLElement[] = [], on: HTMLElement[] = [], came: HTMLElement[] = [], went: [HTMLElement, Node, Node | null][] = [], seen = new Set<Node>();
  for (const m of list) {
    const el = m.target as HTMLElement;
    if (m.type === 'attributes') {
      if (seen.has(el) || !el.matches(CHOICE)) continue;
      seen.add(el);
      const was = m.attributeName === 'class' ? lit(el, m.oldValue ?? '') : m.oldValue === 'true', is = m.attributeName === 'class' ? lit(el) : el.getAttribute('aria-selected') === 'true';
      if (was !== is && el.closest(EDITOR)) (is ? on : off).push(el);
      continue;
    }
    for (const n of m.addedNodes) if (n instanceof HTMLElement && !gone.has(n)) {
      if (n.matches(OVER_ALL)) came.push(n);
      else if (n.matches(FOLD)) { if (n.isConnected) n.animate([{ opacity: 0, translate: '0px -5px' }, { opacity: 1, translate: '0px 0px' }], { duration: 160, easing: OUT }); }
      for (const c of n.querySelectorAll<HTMLElement>(OVER_ALL)) came.push(c);
    }
    for (const n of m.removedNodes) if (n instanceof HTMLElement && !gone.has(n) && n.matches(OVER_ALL)) went.push([n, el, m.nextSibling]);
  }
  if (calm) return;
  // (one tray for another, one hover name for another: the new one is there at once)
  const swap = (el: Element, all: readonly Element[]) => all.some((o) => o !== el && kind(o) === kind(el));
  const left = went.map((w) => w[0]);
  for (const [el, from, next] of went) if (!swap(el, came)) go(el, from, next);
  for (const el of new Set(came)) if (el.isConnected && el.closest(`${EDITOR}, .hint-pop`)) { if (!(swap(el, left) && el.matches('.hint-pop'))) come(el, swap(el, left)); }
  for (const b of on) {
    const a = off.find((o) => o.parentElement === b.parentElement) ?? (b.closest('.fr-pal') ? off.find((o) => o.closest('.fr-bar') === b.closest('.fr-bar')) : undefined);
    if (a) slide(a, b);
  }
  // (one that is not lit any more, and nothing beside it is)
  for (const a of off) going.get(a)?.cancel();
}

let started = false;
/** once a page: with the editor (boot.tsx), or with the first window of a page that has only that (DocShell.tsx) */
export function startMotion(): void {
  if (started) return;
  started = true;
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  const set = () => { calm = less.matches || useFrame.getState().calm; document.documentElement.toggleAttribute('data-calm', calm); };
  set();
  useFrame.subscribe(set);
  less.addEventListener('change', set);
  document.addEventListener('scroll', (e) => { if (e.target instanceof HTMLElement) scrolls.set(e.target, e.target.scrollTop); }, { capture: true, passive: true });
  new MutationObserver(changed).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-selected'], attributeOldValue: true });
}
