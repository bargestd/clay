// The toolbox over the view's top left, and the camera's bar at its top right (Kobina, 26 Dec 2026). One button a tool
// or a family of them. A family's button is the tool of it used last: a click takes that tool in hand and opens the rest
// beside it, and while one family is open the pointer over another opens that one. The toolbox is dragged by a handle
// that shows only while its top edge is under the pointer (a double-click puts it back), and folds into more columns
// where the view is too low for one.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { Icon } from '@sculptor/ui/icons';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { ZOOM_ICON } from '@sculptor/ui/zoomIcon';
import { toolBlocked } from '../toolAvailability';
import { TOOL_KEYS } from '../toolKeys';
import { tipAttrs } from '../ui/ToolTip';
import { takeTool } from './commands';
import { keyOf, shown, useKeys } from './keys';
import { keyHere } from './docKeys';
import { openWide, setFrame, setLastTool, useFrame, useOpenNow } from './prefs';
import { KINDS, baseOf, kindNow } from './kinds';
import { useTools } from '../tools';
import { useAdded } from '../extensions';
import { ADAM, TOOLBOX, added, familyId, familyOf, loose, toolInfo } from './tools';

/** a click on a tool: Assets, Sounds and the buildings show what there is to place first, the rest are in hand at once */
function pick(id: string): void {
  if (baseOf(id) !== id) { takeTool(id); return; }
  if (toolBlocked(id as ToolId)) { takeTool(id); return; }
  if (id === 'place.asset') { toggleWide('assets'); return; }
  if (id === 'place.sound') { toggleWide('sound'); return; }
  if (id === 'place.building') { openWide('assets'); useOpenNow.setState({ page: 'Buildings' }); return; }
  takeTool(id);
}
/** (a second press on the button puts the bottom pane away again) */
function toggleWide(w: 'assets' | 'sound'): void {
  if (useOpenNow.getState().low === w) useOpenNow.setState({ low: null }); else openWide(w);
}

/** a tool's button; `off` says why it cannot be used now */
export interface PTool { id: string; name: string; icon: string; key?: string; hint?: string; off?: string; on: boolean; /** it opens a window or a tab in place of being held */ opens?: boolean; /** (its button, where a menu is opened by it) */ run: (at?: HTMLElement) => void }
/** a family of tools: its button opens them beside it */
export interface PFamily { id: string; name: string; icon: string; groups: [string, PTool[]][] }
export type PItem = PTool | PFamily | null;
export const isFamily = (x: PTool | PFamily): x is PFamily => 'groups' in x;

export function ToolButton({ t, side, lit }: { t: PTool; side?: 'right'; /** (the toolbox's one orange ground is on it) */ lit?: boolean }) {
  return (
    <button type="button" className={`fr-tl ${t.on ? 'on' : ''} ${lit ? 'lit' : ''} ${t.off ? 'off' : ''}`} aria-disabled={!!t.off} aria-pressed={t.on} onClick={(e) => t.run(e.currentTarget)}
      {...tipAttrs({ name: t.name, key: keyHere(t.key), hint: t.hint, off: t.off || undefined, side })}>
      <Icon name={t.icon} />
    </button>
  );
}

/** a family's tools, beside its button: kept inside the view */
function Tray({ f, close }: { f: PFamily; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, view = el?.closest('.viewport-host')?.getBoundingClientRect(), b = el?.parentElement?.getBoundingClientRect();
    if (!el || !view || !b) return;
    const flip = b.left + b.width / 2 > view.left + view.width / 2;
    el.classList.toggle('flip', flip);
    el.style.maxWidth = `${Math.max(180, (flip ? b.left - view.left : view.right - b.right) - 20)}px`;
    el.style.maxHeight = `${view.height - 16}px`;
    const h = el.offsetHeight, top = Math.max(view.top + 8, Math.min(b.top - 8, view.bottom - 8 - h));
    el.style.top = `${top - b.top}px`;
  }, []);
  return (
    <div ref={ref} className="fr-tray" role="menu" aria-label={f.name}>
      {f.groups.map(([name, tools]) => (
        <div key={name}>
          <h6>{name}</h6>
          {tools.map((t) => (
            <button key={t.id} type="button" role="menuitem" className={`${t.on ? 'on' : ''} ${t.off ? 'off' : ''}`} aria-disabled={!!t.off} aria-label={t.name}
              title={t.off ? `Not available: ${t.off}` : t.hint} onClick={() => { if (t.off) return; close(); t.run(); }}>
              <Icon name={t.icon} /><span>{t.name}</span>{keyHere(t.key) && <small>{keyHere(t.key)}</small>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function FamilyButton({ f, open, any, setOpen }: { f: PFamily; open: boolean; /** (some family of the toolbox is open) */ any: boolean; setOpen: (o: boolean) => void }) {
  const tools = f.groups.flatMap((g) => g[1]), now = tools.find((t) => t.on), last = useFrame((s) => s.last[f.id]);
  // (the one in hand, or the one used last; a family not used yet shows its own icon)
  const face = now ?? tools.find((t) => t.id === last);
  // (however it was taken: its button, its key, Find any tool)
  useEffect(() => { if (now) setLastTool(f.id, now.id); }, [now?.id, f.id]);
  // (one open: the pointer over another opens it, at once going up or down the toolbox; going across, to a tool in the open
  // tray, only if it stays)
  const timer = useRef(0);
  const go = () => { clearTimeout(timer.current); timer.current = 0; setOpen(true); };
  const wait = () => { clearTimeout(timer.current); timer.current = window.setTimeout(go, 160); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = () => {
    clearTimeout(timer.current);
    timer.current = 0;
    if (open) { setOpen(false); return; }
    // (one that opens a window of its own is not opened by the way)
    if (face && !face.on && !face.off && !face.opens) face.run();
    setOpen(true);
  };
  return (
    <span className="fr-fam">
      <button type="button" className={`fr-tl fam ${now ? 'on' : ''} ${open || (now && !any) ? 'lit' : ''}`} aria-haspopup="menu" aria-expanded={open} data-family={f.id} onClick={click}
        onPointerEnter={(e) => { if (any && !open && e.pointerType !== 'touch') wait(); }}
        onPointerMove={(e) => { if (timer.current && Math.abs(e.movementX) <= Math.abs(e.movementY)) go(); }}
        onPointerLeave={() => { clearTimeout(timer.current); timer.current = 0; }}
        {...(any ? { 'aria-label': f.name } : tipAttrs({ name: face ? face.name : f.name, key: keyHere(face?.key), hint: face ? `${f.name}: click for the others` : undefined, side: 'right' }))}>
        <Icon name={face?.icon ?? f.icon} />
      </button>
      {open && <Tray f={f} close={() => setOpen(false)} />}
    </span>
  );
}

/** the toolbox: the city's and every document's (`off`: it waits, and why) */
export function Palette({ items, className = '', off }: { items: PItem[]; className?: string; off?: string }) {
  const at = useFrame((s) => s.pal), size = useFrame((s) => s.size);
  const [open, setOpen] = useState<string | null>(null);
  const [cols, setCols] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(open !== null, ref, () => setOpen(null));
  const n = items.filter((x) => x !== null).length, lines = items.length - n;
  // as many columns as the view's height asks for, and inside it wherever it was dragged to
  useEffect(() => {
    const el = ref.current, view = el?.closest('.viewport-host');
    if (!el || !view) return;
    const fit = () => {
      const h = view.clientHeight - 24, w = view.clientWidth;
      let c = 1;
      while (c < 4 && Math.ceil(n / c) * (size + 2) + lines * (c > 1 ? 9 : 7) + 10 > h) c++;
      setCols(c);
      const pw = c * (size + 2) + 8, high = Math.ceil(n / c) * (size + 2) + lines * (c > 1 ? 9 : 7) + 10;
      el.style.left = `${Math.max(4, Math.min(at?.x ?? 12, w - pw - 4))}px`;
      el.style.top = `${Math.max(12, Math.min(at?.y ?? 12, view.clientHeight - high - 4))}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(view);
    return () => ro.disconnect();
  }, [at, size, n, lines]);

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (e.button !== 0 || !el) return;
    e.preventDefault();
    const grip = e.currentTarget, x0 = e.clientX - el.offsetLeft, y0 = e.clientY - el.offsetTop, view = el.closest('.viewport-host')!;
    let to: { x: number; y: number } | null = null;
    grip.setPointerCapture(e.pointerId);
    grip.classList.add('mv');
    setOpen(null);
    const move = (ev: PointerEvent) => {
      to = { x: Math.max(4, Math.min(ev.clientX - x0, view.clientWidth - el.offsetWidth - 4)), y: Math.max(12, Math.min(ev.clientY - y0, view.clientHeight - el.offsetHeight - 4)) };
      el.style.left = `${to.x}px`; el.style.top = `${to.y}px`;
    };
    const up = () => {
      grip.classList.remove('mv');
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
      if (to) setFrame({ pal: to });
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  };

  return (
    <div ref={ref} className={`fr-pal toolbox ${className} ${off ? 'wait' : ''}`} role="toolbar" aria-label="Tools" aria-orientation="vertical" aria-disabled={!!off} title={off} onPointerDown={(e) => e.stopPropagation()}>
      <div className="fr-gtop">
        <div className="fr-grip" onPointerDown={drag} onDoubleClick={() => setFrame({ pal: null })} title="Drag to move the toolbox; double-click to put it back"><svg viewBox="0 0 14 6" aria-hidden="true">{[1, 5, 9, 13].map((x) => <g key={x}><circle cx={x} cy="1" r="1" /><circle cx={x} cy="5" r="1" /></g>)}</svg></div>
      </div>
      <div className={`fr-bar ${cols > 1 ? 'cols' : ''}`} style={{ '--n': cols } as CSSProperties}>
        {items.map((x, i) => (x === null ? <u key={i} /> : isFamily(x) ? <FamilyButton key={x.id} f={x} open={open === x.id} any={open !== null} setOpen={(o) => setOpen(o ? x.id : null)} />
          : <ToolButton key={x.id} t={x} side="right" lit={x.on && open === null} />))}
      </div>
    </div>
  );
}

const ADAM_ROW = { name: 'People (Adam)', icon: 'chm.human', hint: 'the game\'s people and characters, made and edited in a tab of their own' };

/** the toolbox's tools as they stand, top to bottom: drawn here, and the desktop apps' Tools menu (./menus.ts) */
export function toolItems(s: { navMode: boolean; activeTool: string }, now = useTools.getState()): PItem[] {
  const tool = s.navMode ? null : s.activeTool;
  const one = (id: string): PTool => {
    const base = baseOf(id), of = base === id ? undefined : KINDS[base];
    if (of) {
      const t = toolInfo(id), next = kindNow(base, now) === id.slice(base.length + 1);
      // (the tool's own key takes the kind it would make next)
      return { id, name: t.name, icon: t.icon, hint: t.hint, key: next ? TOOL_KEYS[base as ToolId] : undefined, off: toolBlocked((of.act ? 'place.bridge' : base) as ToolId) || undefined, on: !of.act && next && tool === base, opens: !!of.act,
        run: () => { if (!of.act) setLastTool(familyId(id), id); takeTool(id); } };
    }
    const t = id === ADAM ? ADAM_ROW : toolInfo(id);
    return { id, name: t.name, icon: t.icon!, hint: t.hint, key: TOOL_KEYS[id as ToolId], off: id === ADAM ? undefined : toolBlocked(id as ToolId) || undefined, on: tool === id, opens: id === ADAM || id === 'place.building', run: () => { if (familyOf(id)) setLastTool(familyId(id), id); pick(id); } };
  };
  const items = [...TOOLBOX.filter((x) => typeof x !== 'string' || added(x)), ...loose()].map((x): PItem => (x === null ? null : typeof x === 'string' ? one(x)
    : { id: x.id, name: x.name, icon: x.icon, groups: x.groups.map(([name, ids]): [string, PTool[]] => [name, ids.filter(added).map(one)]).filter((g) => g[1].length) }))
    // (a family with none of its tools here, and a line with nothing over it, are not shown)
    .filter((x) => !x || !('groups' in x) || x.groups.length).filter((x, i, l) => x || (i > 0 && l[i - 1]));
  return items;
}
export function Toolbox() {
  useAdded((s) => s.n);
  useKeys((s) => s.set);
  const navMode = useEditor((s) => s.navMode), activeTool = useEditor((s) => s.activeTool as string);
  return <Palette items={toolItems({ navMode, activeTool }, useTools())} />;
}

const CAMERAS = [
  { id: 'orbit', name: 'Orbit', hint: 'drag orbits' }, { id: 'pan', name: 'Pan', hint: 'drag pans' },
  { id: 'fly', name: 'Fly', hint: 'drag looks round, W A X D fly, Space and Q up and down' },
] as const;

export function CameraBar() {
  useKeys((s) => s.set);
  const nav = useEditor((s) => s.navMode), mode = useEditor((s) => s.cameraMode), zoom = useEditor((s) => !s.navMode && s.activeTool === 'zoom');
  const setMode = useEditor((s) => s.setCameraMode);
  return (
    <div className="fr-bar h fr-cam" role="toolbar" aria-label="Camera">
      {CAMERAS.map((c) => (
        <button key={c.id} type="button" className={`fr-tl ${nav && mode === c.id ? 'on' : ''}`} aria-pressed={nav && mode === c.id} onClick={() => setMode(c.id)}
          {...tipAttrs({ name: `${c.name} Camera`, key: shown(keyOf(c.id)) || undefined, hint: c.hint })}><Icon name={c.id} /></button>
      ))}
      <button type="button" className={`fr-tl ${zoom ? 'on' : ''}`} aria-pressed={zoom} onClick={() => takeTool('zoom')}
        {...tipAttrs({ name: 'Zoom', key: TOOL_KEYS.zoom, hint: toolInfo('zoom').hint })}><Icon name={ZOOM_ICON} /></button>
    </div>
  );
}
