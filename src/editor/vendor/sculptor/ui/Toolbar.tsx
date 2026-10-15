// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/Toolbar.tsx. The groups are the game's: the
// transform tools (scale is X here, S flies backwards), the grid's blocks and isolation, the place tools for what the
// game can place (with Clay's own Road and Paint Road), Clay's terrain brushes, and Save into the world data instead of Clay's project file and
// GLB export.
import { useRef, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { Icon } from './icons';
import ToolGroupButton, { type GroupTool } from './ToolGroupButton';
import { ZOOM_ICON } from './zoomIcon';
import { useDismissOnOutside } from './useDismissOnOutside';
import { saveAll, downloadAll, exportGlb, openWorld } from '../../../actions';
import { toolButtonList } from '../../../extensions';

const TRANSFORM: { id: ToolId; label: string }[] = [
  { id: 'select', label: 'Select (V)' },
  { id: 'move', label: 'Move (M)' },
  { id: 'rotate', label: 'Turn (R)' },
  { id: 'scale', label: 'Stretch (X)' },
];

// terrain brushes shown as individual buttons (Clay's, with Clay's keys: P raise, L lower; [ and ] the radius)
const SCULPT: { id: ToolId; label: string }[] = [
  { id: 'sculpt.raise', label: 'Raise (P)' },
  { id: 'sculpt.lower', label: 'Lower (L)' },
  { id: 'sculpt.flatten', label: 'Flatten' },
  { id: 'sculpt.smooth', label: 'Smooth' },
  { id: 'sculpt.noise', label: 'Noise' },
  { id: 'sculpt.erosion', label: 'Erosion' },
];

// related tools housed in fly-out group buttons
const ROAD_GROUP: GroupTool[] = [
  { id: 'road.edit', label: 'Road', icon: 'road.edit' },
  { id: 'spline.road', label: 'Paint Road', icon: 'spline.road' },
  { id: 'place.structure', label: 'Footbridge', icon: 'place.structure' },
  { id: 'road.surface', label: 'Road surface', icon: 'road.surface' },
];
const INFRA_GROUP: GroupTool[] = [
  { id: 'place.bridge', label: 'Bridge', icon: 'place.bridge' },
  { id: 'place.tunnel', label: 'Tunnel', icon: 'place.tunnel' },
];
/**
 * Authored media, as opposed to terrain and structures — a sound emitter and a
 * text label are placed the same way and are read together.
 * (Clay's MEDIA_GROUP, as it is: Accra Flight's Effect tool, which works, keeps its own button beside it)
 */
const MEDIA_GROUP: GroupTool[] = [
  { id: 'place.sound', label: 'Sound Emitter', icon: 'place.sound' },
  { id: 'place.text', label: 'Text Label', icon: 'place.text' },
];

/** Accra Flight: the edit files (Clay's project Save/Load and its GLB export, as one menu) */
function FilesMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(open, ref, () => setOpen(false));
  const item = (label: string, title: string, run: () => void) => (
    <button type="button" className="ctx-item" title={title} onClick={() => { setOpen(false); run(); }}>{label}</button>
  );
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className={`tool wide ${open ? 'tool-active' : ''}`} title="The edit files: download, open, export GLB" onClick={() => setOpen(!open)}><Icon name="download" /> Files</button>
      {open && (
        <div className="status-dropup" style={{ top: 'calc(100% + 6px)', bottom: 'auto', width: 250, padding: 4 }}>
          {item('Download edit files', 'world.json and city-edits.json, as downloads', downloadAll)}
          {item('Open world file…', 'A world.json from disk replaces the world edits (saved as Save saves them), and the page loads again', openWorld)}
          {item('Export GLB', 'The isolated blocks (or the block in the middle of the view) as shapes and colours, for Blender; imported back (Assets → Import), it stands where it came from', exportGlb)}
        </div>
      )}
    </div>
  );
}

export default function Toolbar() {
  const activeTool = useEditor((s) => s.activeTool);
  const navMode = useEditor((s) => s.navMode);
  const setTool = useEditor((s) => s.setTool);
  const cameraMode = useEditor((s) => s.cameraMode);
  const setCameraMode = useEditor((s) => s.setCameraMode);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const duplicate = useEditor((s) => s.duplicateEntities);
  const remove = useEditor((s) => s.removeEntities);
  const selectedIds = useEditor((s) => s.selectedIds);
  const editActive = (id: string) => !navMode && activeTool === id;

  const dirty = useEditor((s) => s.dirty);
  const setEditing = useEditor((s) => s.setEditing);

  return (
    <div className="toolbar">
      {/* Accra Flight: the editor is Clay, with Clay's icon (public/icons; Kobina, 15 Oct 2026) */}
      <span className="brand"><img src={`${import.meta.env.BASE_URL}icons/icon-32.png`} width={18} height={18} alt="" style={{ borderRadius: 4 }} /> Clay</span>

      <div className="tool-group">
        {TRANSFORM.map((t) => (
          <button key={t.id} className={`tool ${editActive(t.id) ? 'tool-active' : ''}`} title={t.label} onClick={() => setTool(t.id)}>
            <Icon name={t.id} />
          </button>
        ))}
      </div>

      <div className="tool-group">
        {SCULPT.map((t) => (
          <button key={t.id} className={`tool ${editActive(t.id) ? 'tool-active' : ''}`} title={t.label} onClick={() => setTool(t.id)}>
            <Icon name={t.id} />
          </button>
        ))}
      </div>

      <div className="tool-group">
        {/* (what extensions add: the plant tools) */}
        {toolButtonList().map((b) => (
          <button key={b.id} className={`tool ${editActive(b.id) ? 'tool-active' : ''}`} title={b.label} onClick={() => setTool(b.id)}>
            <Icon name={b.icon} />
          </button>
        ))}
        <button className={`tool ${editActive('place.building') ? 'tool-active' : ''}`} title="Place Building: the Buildings panel's kinds, Clay's and Accra's; click the ground" onClick={() => setTool('place.building')}>
          <Icon name="place.building" />
        </button>
        <button className={`tool ${editActive('paint.texture') ? 'tool-active' : ''}`} title="Paint Ground (B): the ground classes (Clay's Paint Texture); Shift erases" onClick={() => setTool('paint.texture')}>
          <Icon name="paint.texture" />
        </button>
        <button className={`tool ${editActive('wall.draw') ? 'tool-active' : ''}`} title="Draw Wall: click along the ground (a point snaps to a wall's corner), Enter or a double-click ends it" onClick={() => setTool('wall.draw')}>
          <Icon name="wall.draw" />
        </button>
        <button className={`tool ${editActive('place.aquatic') ? 'tool-active' : ''}`} title="Fishing Beach: click round the beach and the water off it, Enter or a double-click closes it; canoes drawn up and afloat, fish smokers, umbrellas" onClick={() => setTool('place.aquatic')}>
          <Icon name="place.aquatic" />
        </button>
        <button className={`tool ${editActive('place.water') ? 'tool-active' : ''}`} title="Lake: click round its shore, Enter or a double-click closes it (a lake, a pond, a lagoon)" onClick={() => setTool('place.water')}>
          <Icon name="place.water" />
        </button>
        <button className={`tool ${editActive('place.settlement') ? 'tool-active' : ''}`} title="Settlement: click round it, Enter or a double-click closes it; lanes and plots laid out in one of the city's patterns, built like its own buildings" onClick={() => setTool('place.settlement')}>
          <Icon name="settlement" />
        </button>
        <button className={`tool ${editActive('place.vegetation') ? 'tool-active' : ''}`} title="Plant Area: click round it, Enter or a double-click closes it; trees and shrubs scattered inside (kept off water, buildings and roads)" onClick={() => setTool('place.vegetation')}>
          <Icon name="vegetation" />
        </button>
        <button className={`tool ${editActive('spline.river') ? 'tool-active' : ''}`} title="River: click along its course from its source, Enter or a double-click ends it (a river, a stream, a drain)" onClick={() => setTool('spline.river')}>
          <Icon name="spline.river" />
        </button>
        <button className={`tool ${editActive('place.powerline') ? 'tool-active' : ''}`} title="Power Line: a run of the city's utility poles and cables; click the ground" onClick={() => setTool('place.powerline')}>
          <Icon name="place.powerline" />
        </button>
        <button className={`tool ${editActive('place.fx') ? 'tool-active' : ''}`} title="Effect: smoke, fire, dust, a fountain's spray or steam; click the ground" onClick={() => setTool('place.fx')}>
          <Icon name="place.fx" />
        </button>
        <ToolGroupButton tools={MEDIA_GROUP} defaultToolId="place.sound" title="Sound & Text" />
        <button className={`tool ${editActive('place.asset') ? 'tool-active' : ''}`} title="Place Asset: the asset armed in the Assets panel (Clay's library); click the ground" onClick={() => setTool('place.asset')}>
          <Icon name="place.asset" />
        </button>
        <ToolGroupButton tools={ROAD_GROUP} defaultToolId="road.edit" title="Roads" />
        <ToolGroupButton tools={INFRA_GROUP} defaultToolId="place.bridge" title="Bridges" />
        <button className={`tool ${editActive('area.draw') ? 'tool-active' : ''}`} title="Name an area: click its corners, Enter or double-click to close it" onClick={() => setTool('area.draw')}>
          <Icon name="area.draw" />
        </button>
      </div>

      <div className="tool-group">
        <button className="tool" title="Undo (Ctrl+Z)" onClick={undo}><Icon name="undo" /></button>
        <button className="tool" title="Redo (Ctrl+Y)" onClick={redo}><Icon name="redo" /></button>
        <button className="tool" title="Duplicate (Ctrl+D)" onClick={() => duplicate(selectedIds)} disabled={!selectedIds.length}><Icon name="duplicate" /></button>
        <button className="tool" title="Delete (Del)" onClick={() => remove(selectedIds)} disabled={!selectedIds.length}><Icon name="delete" /></button>
      </div>

      <div className="tool-group">
        <button className={`tool ${navMode && cameraMode === 'orbit' ? 'tool-active' : ''}`} title="Orbit Camera (O): drag orbits" onClick={() => setCameraMode('orbit')}><Icon name="orbit" /></button>
        <button className={`tool ${navMode && cameraMode === 'pan' ? 'tool-active' : ''}`} title="Pan Camera (H): drag pans" onClick={() => setCameraMode('pan')}><Icon name="pan" /></button>
        <button className={`tool ${navMode && cameraMode === 'fly' ? 'tool-active' : ''}`} title="Fly Camera (F): drag looks round, W A S D fly" onClick={() => setCameraMode('fly')}><Icon name="fly" /></button>
        {/* Zoom sits with orbit/pan/fly because that is where a user looks for it, but it is
            a `setTool` and not a `setCameraMode`: it owns its own drag. */}
        <button className={`tool ${editActive('zoom') ? 'tool-active' : ''}`} title="Zoom (Z) — drag right/up to zoom in · click to step in · ⌥click to step out" onClick={() => setTool('zoom')}>
          <Icon name={ZOOM_ICON} />
        </button>
      </div>

      <div className="tool-group push-right">
        <button className={`tool wide ${dirty ? 'tool-active' : ''}`} title="Save into the world data (Ctrl+S)" onClick={() => void saveAll()}>
          <Icon name="save" /> {dirty ? 'Save' : 'Saved'}
        </button>
        <FilesMenu />
        {/* Accra Flight: Play is a filled green play glyph, no fill or border round it (Kobina, 15 Oct 2026) */}
        <button className="tool tool-play" title="Play (T): close Clay" aria-label="Play" onClick={() => setEditing(false)}><Icon name="play" size={18} /></button>
      </div>
    </div>
  );
}
