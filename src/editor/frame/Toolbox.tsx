// The toolbox over the view's top left, and the camera's bar at its top right (Kobina, 26 Dec 2026). One button a tool
// or a family of them; a family opens its tools beside it. It is dragged by a handle that shows only while its top edge
// is under the pointer (a double-click puts it back), and folds into more columns where the view is too low for one.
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
import { openWide, setFrame, useFrame, useOpenNow } from './prefs';
import { ADAM, TOOLBOX, added, loose, toolInfo, type Family } from './tools';

/** a click on a tool: Assets, Sounds and the buildings show what there is to place first, the rest are in hand at once */
function pick(id: string): void {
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

function Tool({ id, on }: { id: string; on: boolean }) {
  const t = toolInfo(id), why = id === ADAM ? '' : toolBlocked(id as ToolId);
  return (
    <button type="button" className={`fr-tl ${on ? 'on' : ''} ${why ? 'off' : ''}`} aria-disabled={!!why} aria-pressed={on} onClick={() => pick(id)}
      {...tipAttrs({ name: t.name, key: TOOL_KEYS[id as ToolId], hint: t.hint, off: why || undefined, side: 'right' })}>
      <Icon name={t.icon} />
    </button>
  );
}

const ADAM_ROW = { name: 'People (Adam)', icon: 'chm.human', hint: 'the game\'s people and characters, made and edited in a window of their own' };

/** a family's tools, beside its button: kept inside the view */
function Tray({ f, tool, close }: { f: Family; tool: string | null; close: () => void }) {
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
      {f.groups.map(([name, ids]) => (
        <div key={name}>
          <h6>{name}</h6>
          {ids.filter(added).map((id) => {
            const t = id === ADAM ? ADAM_ROW : toolInfo(id), why = id === ADAM ? '' : toolBlocked(id as ToolId), key = TOOL_KEYS[id as ToolId];
            return (
              <button key={id} type="button" role="menuitem" className={`${tool === id ? 'on' : ''} ${why ? 'off' : ''}`} aria-disabled={!!why} aria-label={t.name}
                title={why ? `Not available: ${why}` : t.hint} onClick={() => { if (why) return; close(); pick(id); }}>
                <Icon name={t.icon!} /><span>{t.name}</span>{key && <small>{key}</small>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function FamilyButton({ f, tool, open, setOpen }: { f: Family; tool: string | null; open: boolean; setOpen: (o: boolean) => void }) {
  const on = f.groups.some((g) => tool !== null && g[1].includes(tool));
  return (
    <span className="fr-fam">
      <button type="button" className={`fr-tl fam ${on ? 'on' : ''} ${open ? 'open' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        {...tipAttrs({ name: f.name, hint: on && tool ? `In hand: ${toolInfo(tool).name}` : undefined, side: 'right' })}>
        <Icon name={f.icon} />
      </button>
      {open && <Tray f={f} tool={tool} close={() => setOpen(false)} />}
    </span>
  );
}

export function Toolbox() {
  useKeys((s) => s.set);
  const tool = useEditor((s) => (s.navMode ? null : s.activeTool as string));
  const at = useFrame((s) => s.pal), size = useFrame((s) => s.size);
  const [open, setOpen] = useState<string | null>(null);
  const [cols, setCols] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(open !== null, ref, () => setOpen(null));

  const items: (string | Family | null)[] = [...TOOLBOX.filter((x) => typeof x !== 'string' || added(x)), ...loose()];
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
      el.style.top = `${Math.max(4, Math.min(at?.y ?? 12, view.clientHeight - high - 4))}px`;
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
      to = { x: Math.max(4, Math.min(ev.clientX - x0, view.clientWidth - el.offsetWidth - 4)), y: Math.max(4, Math.min(ev.clientY - y0, view.clientHeight - el.offsetHeight - 4)) };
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
    <div ref={ref} className="fr-pal toolbox" role="toolbar" aria-label="Tools" aria-orientation="vertical">
      <div className="fr-gtop">
        <div className="fr-grip" onPointerDown={drag} onDoubleClick={() => setFrame({ pal: null })} title="Drag to move the toolbox; double-click to put it back"><i /></div>
      </div>
      <div className={`fr-bar ${cols > 1 ? 'cols' : ''}`} style={{ '--n': cols } as CSSProperties}>
        {items.map((x, i) => (x === null ? <u key={i} /> : typeof x === 'string' ? <Tool key={x} id={x} on={tool === x} />
          : <FamilyButton key={x.id} f={x} tool={tool} open={open === x.id} setOpen={(o) => setOpen(o ? x.id : null)} />))}
      </div>
    </div>
  );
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
