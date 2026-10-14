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
import { useTools } from '../../../tools';

const TRANSFORM: { id: ToolId; label: string }[] = [
  { id: 'select', label: 'Select (V)' },
  { id: 'move', label: 'Move (M)' },
  { id: 'rotate', label: 'Turn (R)' },
  { id: 'scale', label: 'Stretch (X)' },
];

// terrain brushes shown as individual buttons (Clay's; the game keeps P and L, so they have no keys here)
const SCULPT: { id: ToolId; label: string }[] = [
  { id: 'sculpt.raise', label: 'Raise' },
  { id: 'sculpt.lower', label: 'Lower' },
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

  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const isolate = useEditor((s) => s.isolate);
  const dirty = useEditor((s) => s.dirty);
  const setEditing = useEditor((s) => s.setEditing);
  const whiteBox = useTools((s) => s.whiteBox);

  return (
    <div className="toolbar">
      <span className="brand"><Icon name="globe" size={16} /> Accra Flight · Editor</span>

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
        <button className={`tool wide ${editActive('blocks') ? 'tool-active' : ''}`} title="Blocks (B): the city's map of 500 m blocks, to name, lock, pick and isolate them; in the view a click picks a block, Shift-click adds one, Shift-drag a rectangle" onClick={() => { setTool('blocks'); useTools.getState().set({ blocksOpen: true }); }}>
          <Icon name="blocks" /> Blocks
        </button>
        <button
          className={`tool ${isolated.length ? 'tool-active' : ''}`}
          title={isolated.length ? `Show the whole city again (I) — ${isolated.length} block${isolated.length > 1 ? 's' : ''} isolated` : 'Isolate the picked blocks for editing (I)'}
          disabled={!isolated.length && !blocks.length}
          onClick={() => isolate(isolated.length ? [] : blocks)}
        >
          <Icon name="isolate" />
        </button>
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
        <button className={`tool ${editActive('paint.texture') ? 'tool-active' : ''}`} title="Paint Ground: the ground classes (Clay's Paint Texture); Shift erases" onClick={() => setTool('paint.texture')}>
          <Icon name="paint.texture" />
        </button>
        <button className={`tool ${editActive('place.powerline') ? 'tool-active' : ''}`} title="Power Line: a run of the city's utility poles and cables; click the ground" onClick={() => setTool('place.powerline')}>
          <Icon name="place.powerline" />
        </button>
        <button className={`tool ${editActive('place.text') ? 'tool-active' : ''}`} title="Text: a label placed in the world (a gate's name, a sign, a note); click the ground" onClick={() => setTool('place.text')}>
          <Icon name="place.text" />
        </button>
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

      <div className="tool-group">
        <button className={`tool wide ${whiteBox ? 'tool-active' : ''}`} title="White box: the city's models drawn plain, without their materials' painting (faster while editing)" onClick={() => useTools.getState().set({ whiteBox: !whiteBox })}>
          <Icon name="whitebox" /> White box
        </button>
      </div>

      <div className="tool-group push-right">
        <button className={`tool wide ${dirty ? 'tool-active' : ''}`} title="Save into the world data (Ctrl+S)" onClick={() => void saveAll()}>
          <Icon name="save" /> {dirty ? 'Save' : 'Saved'}
        </button>
        <FilesMenu />
        <button className="tool wide" title="Close the editor (T)" onClick={() => setEditing(false)}><Icon name="close" /> Play</button>
      </div>
    </div>
  );
}
