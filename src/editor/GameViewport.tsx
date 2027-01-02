// Clay's viewport, holding the game's own canvas instead of an R3F one. On mount it moves the canvas, the label
// layer, the HUD, the perf overlay, the touch buttons and the minimap into the viewport's box, so the docks shrink the view rather
// than cover it, and from then on tells the game whenever that box changes size. It also installs the editor's mouse
// (src/editor/interaction.ts), the sync of entities to the game (src/editor/sync.ts) and the hooks Clay's own code
// reaches the viewport through (`__gwmPick`, the zoom API behind its "Frame selection" rows), gives the canvas
// the armed tool's cursor, and puts the view gizmo in the view's corner.
import { useEffect, useRef } from 'react';
import { useEditor } from '@sculptor/state/store';
import { ZOOM_API_KEY, type ZoomApi } from '@sculptor/viewport/zoomShortcut';
import { cursorFor } from '@sculptor/ui/cursors';
import { pathCursor } from './pathCursor';
import { host } from './host';
import { Interaction } from './interaction';
import { installSteps } from './steps';
import { installSync } from './sync';
import { flyToSelection } from './actions';
import { ViewGizmo } from './ui/ViewGizmo';

/** the page's own title, as it is when the editor first opens over it (a project names its page as it opens) */
let own: string | null = null;
let gameIcon: string | null = null;
function setTabLook(editing: boolean): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (link && gameIcon === null) gameIcon = link.href;
  own ??= document.title;
  document.title = !editing ? own : own.endsWith(' · Clay') ? own : `Clay · ${own}`;
  if (link) link.href = editing ? `${import.meta.env.BASE_URL}icons/favicon.ico` : gameIcon ?? link.href;
}

export default function GameViewport() {
  const ref = useRef<HTMLDivElement>(null);
  const tool = useEditor((s) => s.activeTool);
  const editing = useEditor((s) => s.editing);

  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const h = host();
    for (const id of ['c', 'labels', 'top', 'touch', 'perf', 'minimap', 'meter']) {
      const el = document.getElementById(id);
      if (el) box.appendChild(el);
    }
    let pending = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => h.resize());
    });
    ro.observe(box);
    h.resize();
    installSteps();
    installSync();
    void import('./watch').then((m) => m.watchFiles());
    const ix = new Interaction();
    const w = globalThis as Record<string, unknown>;
    w.__gwmPick = (x: number, y: number) => {
      const p = h.pick(x, y);
      return p ? [p.x, p.y, p.z] : null;
    };
    const zoom: ZoomApi = {
      stepIn: () => { const c = h.camera.position; h.flyTo(c.x, -c.z, Math.max(20, (c.y - h.terrain.heightAt(c.x, -c.z)) * 0.6), 300); },
      stepOut: () => { const c = h.camera.position; h.flyTo(c.x, -c.z, (c.y - h.terrain.heightAt(c.x, -c.z)) * 1.6, 900); },
      fitSelection: () => flyToSelection(),
      fitWorld: () => h.flyTo(0, 0, 9000, 14000),
      fitPoint: (p, r = 50) => h.flyTo(p[0], -p[2], Math.max(40, r * 1.2), Math.max(120, r * 3)),
    };
    w[ZOOM_API_KEY] = zoom;
    return () => {
      ro.disconnect();
      ix.dispose();
      delete w.__gwmPick;
      delete w[ZOOM_API_KEY];
    };
  }, []);

  // (an element that is never seen: its parent, Clay's `.viewport-host`, is the box the canvas fills)
  // Each tool's cursor is Clay's, its toolbar glyph baked into a cursor (src/vendor/sculptor/ui/cursors.ts),
  // here in an effect rather than during a render (it renders the glyph to markup: a render inside a render breaks
  // React's hooks); the canvas takes it through a CSS variable, so the camera's own cursors win while it drags.
  const navMode = useEditor((s) => s.navMode);
  const cameraMode = useEditor((s) => s.cameraMode);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    box.dataset.tool = editing ? tool : '';
    // (the page, while editing, is Clay: its name and its icon in the tab; the game's again on Play)
    setTabLook(editing);
    // (a tool that lays nodes on the ground has Kobina's pointer, its tip the point a click takes: src/editor/pathCursor.ts)
    if (editing) box.style.setProperty('--tool-cursor', (!navMode && pathCursor(tool)) || cursorFor(tool, navMode, cameraMode));
    else box.style.removeProperty('--tool-cursor');
  }, [tool, editing, navMode, cameraMode]);

  // (and the view gizmo in the view's corner while editing: src/editor/ui/ViewGizmo.tsx)
  return <><div ref={ref} hidden />{editing && <ViewGizmo />}</>;
}
