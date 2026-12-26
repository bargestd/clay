// The editor's own Entities and Properties on the surf page (playground/surf.html, src/playground/surf.ts), with the
// Sea's rows alone in them: the same modules, panes and Inspect as the editor's, over a host that has only what they
// ask for, so the Sea's parts can be tried and shot with no city in the way (Kobina, 22 Dec 2026: "test in isolation").
// Nothing is saved: `record()` gives what Save would write. A click in the view picks as the editor's click does.
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Redo2, Undo2, Waves } from 'lucide-react';
import * as THREE from 'three';
import { menuContributions } from '@sculptor/core/contextMenu';
import Hierarchy from '@sculptor/ui/Hierarchy';
import Inspector from '@sculptor/ui/Inspector';
import ToolOptions from '@sculptor/ui/ToolOptions';
import { ContextMenuHost } from '@sculptor/ui/ContextMenu';
import { bootstrapScene } from '@sculptor/state/bootstrap';
import { useEditor } from '@sculptor/state/store';
import type { Quality } from '../core/quality';
import type { Frame } from '../geo/frame';
import type { WorldEditsData } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';
import { accraModules, registerAccra, setPanes } from '../editor/accra';
import { frameTick } from '../editor/frame';
import { setHost, type EditorHost } from '../editor/host';
import { registerAccraIcons } from '../editor/icons';
import { Interaction } from '../editor/interaction';
import { inspect, InspectBar, inspectDone, inspecting, inspectStep } from '../editor/inspect';
import { settingsModule } from '../editor/modules/settings';
import { seaLifeGroupModule, seaLifeModule } from '../editor/modules/seaLife';
import { seaObjectModules } from '../editor/modules/seaObjects';
import { seaPartsModule } from '../editor/modules/seaParts';
import { seaRow } from '../editor/panels/sea';
import { seaLifePanel } from '../editor/panels/seaLife';
import { seaObjectsPanel } from '../editor/panels/seaObjects';
import { hereNow, seaPartPanel } from '../editor/panels/seaPart';
import { installSync } from '../editor/sync';
import type { GpuSea } from '../render/gpuocean';
import type { SeaLife } from '../render/seaLife';
import type { TerrainRenderer } from '../render/terrain';
import type { Ocean } from '../render/water/ocean';
import type { SeaShape } from '../sea/shape';
import { measureView, viewRect } from '../ui/viewport';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '@sculptor/ui/hierarchy.css';
import '../editor/editor.css';
import './surfEditor.css';

interface Page {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; q: Quality;
  terrain: TerrainSampler; terrainR: TerrainRenderer; cam: object; world: WorldEditsData; shapeSeaBed: EditorHost['shapeSeaBed'];
  shape: SeaShape | null; hour: () => number; overlay: THREE.Scene; nav: { enabled: boolean }; grid: Frame;
  sea: () => GpuSea | null; ocean: () => Ocean | null; plane: THREE.Mesh; seaLife: () => Promise<SeaLife>;
  frame: (f: (dt: number) => void) => void; views: string[]; goto: (view: string) => void;
}

export async function start(p: Page): Promise<object> {
  const w = { data: p.world };
  const h: Partial<EditorHost> = {
    renderer: p.renderer, scene: p.scene, overlay: p.overlay, camera: p.camera, canvas: p.canvas, q: p.q, terrain: p.terrain,
    cam: p.cam as EditorHost['cam'], nav: p.nav as unknown as EditorHost['nav'], frame: p.grid, worldEdits: w as unknown as EditorHost['worldEdits'],
    terrainR: () => p.terrainR, gpuSea: p.sea, ocean: p.ocean, seaPlane: () => p.plane, seaLife: p.seaLife, shapeSeaBed: p.shapeSeaBed, seaShape: () => p.shape, hour: p.hour, setTerrain: () => {}, pick: () => null,
    setFrameHook: (f) => p.frame(f ?? (() => {})),
  };
  setHost(h as EditorHost);
  registerAccraIcons();
  setPanes({ sealife: seaLifePanel, 'g:sealife': seaLifePanel, seaparts: seaPartPanel,
    ...Object.fromEntries(['surf', 'rip', 'boatrun', 'waterlook', 'seabar', 'seabed', 'rockshelf', 'harbour', 'wavestyles', 'g:wavestyles'].map((k) => [k, seaObjectsPanel])) });
  registerAccra(settingsModule(seaRow()));
  registerAccra(seaLifeModule());
  registerAccra(seaLifeGroupModule());
  registerAccra(seaPartsModule());
  seaObjectModules().forEach(registerAccra);
  bootstrapScene();
  useEditor.getState().setEditing(true);
  installSync();
  h.setFrameHook!(frameTick);

  // the editor's own mouse (src/editor/interaction.ts): picking, a path's nodes, the Draw tools
  const measure = () => measureView(p.canvas);
  measure();
  addEventListener('resize', () => requestAnimationFrame(measure));
  new Interaction();
  /** what a click at (x, y) on the page would pick */
  const pick = (x: number, y: number): string | null => {
    const caster = new THREE.Raycaster();
    caster.setFromCamera(new THREE.Vector2(((x - viewRect.x) / viewRect.w) * 2 - 1, 1 - ((y - viewRect.y) / viewRect.h) * 2), p.camera);
    let best: { entityId: string | null; specificity: number; distance?: number } | null = null;
    for (const c of menuContributions()) {
      const s = useEditor.getState(), t = c.hitTest?.({ pointer: { x, y }, ray: caster.ray, selection: s.selectedIds, tool: s.activeTool });
      if (t && (!best || t.specificity > best.specificity || (t.specificity === best.specificity && (t.distance ?? Infinity) < (best.distance ?? Infinity)))) best = t;
    }
    return best?.entityId ?? null;
  };
  addEventListener('keydown', (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
    const s = useEditor.getState(), k = e.key.toLowerCase(), meta = e.ctrlKey || e.metaKey;
    if (meta && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); }
    else if (meta && k === 'y') { e.preventDefault(); s.redo(); }
    // (nothing is saved here: the browser's own Save is not opened by habit either)
    else if (meta && k === 's') { e.preventDefault(); s.setStatus('Nothing on this page is saved'); }
    else if (k === 'delete' || k === 'backspace') s.removeEntities(s.selectedIds);
    else if (k === 'escape') { if (s.activeTool !== 'select') s.setTool('select'); else s.select([]); }
  });

  const box = document.createElement('div');
  document.body.appendChild(box);
  createRoot(box).render(<><SurfPanel views={p.views} goto={p.goto} /><InspectBar /><ContextMenuHost /><SurfTool /></>);
  return {
    store: useEditor, inspect, inspectDone, inspectStep, inspecting, pick, here: hereNow,
    /** what Save would write for the Sea */
    record: () => { for (const m of accraModules()) m.save?.(); return JSON.parse(JSON.stringify(w.data)) as WorldEditsData; },
  };
}

/** the options of a tool that has some (a brush), over the view: selecting is the panel's own */
function SurfTool() {
  const idle = useEditor((e) => e.activeTool === 'select');
  return idle ? null : <div className="surf-tool clay"><ToolOptions /></div>;
}

function SurfPanel({ views, goto }: { views: string[]; goto: (v: string) => void }) {
  const past = useEditor((s) => s.past.length), next = useEditor((s) => s.future.length), status = useSyncExternalStore(useEditor.subscribe, () => useEditor.getState().status);
  const s = useEditor.getState();
  return (
    <aside className="clay pg-panel veh-float surf-panel" aria-label="The sea">
      <div className="veh-float-head pg-head">
        <a className="pg-home" href="/playground.html" title="Back to every playground"><ArrowLeft size={14} /> Home</a>
        <span className="pg-title"><Waves size={14} /> Sea</span>
        <span className="surf-acts">
          <button className="veh-ghost" title="Undo" disabled={!past} onClick={() => s.undo()}><Undo2 size={15} /></button>
          <button className="veh-ghost" title="Redo" disabled={!next} onClick={() => s.redo()}><Redo2 size={15} /></button>
          <select aria-label="Go to a view" value="" onChange={(e) => { if (e.target.value) goto(e.target.value); }}>
            <option value="">View…</option>
            {views.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </span>
      </div>
      <div className="surf-tree"><Hierarchy /></div>
      <div className="surf-props"><Inspector /></div>
      {status && <p className="surf-status" role="status">{status}</p>}
    </aside>
  );
}
