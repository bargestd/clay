// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/StatusBar.tsx. It is the game's bar in play
// mode too: Fly-to search (moved here from the top of the page), where you are, the frame rate, quality, night and
// trees, the Debug and Credits drop-ups, and the switch into the editor. The editor's own readouts (tool, selection,
// history, the edits not yet saved) join it while editing.
import { useEditor } from '@sculptor/state/store';
import StatusToolbox from './StatusToolbox';
import { useRenderFps } from './usePerf';
import { Icon } from './icons';
import SearchBox from '../../../ui/SearchBox';
import { FlightLine, GameControls } from '../../../ui/GameStatus';

/**
 * The old hint read "LMB sculpt/paint · drag to orbit" for every tool, which stopped being
 * true once navigation was restricted to the dedicated camera tools — a drag no longer
 * orbits while a tool is active. Telling the user otherwise is worse than saying nothing.
 */
const navigationHint = (navMode: boolean, cameraMode: string, tool: string): string => {
  if (navMode) {
    return `${cameraMode} camera — drag to navigate · scroll to zoom`;
  }
  // Accra Flight: the game's mouse keeps the camera in every tool; a click (not a drag) is the tool's
  if (tool === 'select' || tool === 'move' || tool === 'rotate' || tool === 'scale') {
    return 'click selects · drag orbits · right-drag pans · wheel zooms · F flies to the selection';
  }
  if (tool === 'blocks') return 'click a block · Shift-click adds · Shift-drag a rectangle · I isolates';
  if (tool === 'area.draw') return 'click the corners · Enter or double-click closes · Esc cancels';
  return `${tool} — click to use · drag orbits · wheel zooms`;
};

export default function StatusBar() {
  const tool = useEditor((s) => s.activeTool);
  const navMode = useEditor((s) => s.navMode);
  const cam = useEditor((s) => s.cameraMode);
  const sel = useEditor((s) => s.selectedIds.length);
  const past = useEditor((s) => s.past.length);
  const editing = useEditor((s) => s.editing);
  const setEditing = useEditor((s) => s.setEditing);
  const status = useEditor((s) => s.status);
  const dirty = useEditor((s) => s.dirty);
  const fps = useRenderFps();
  // Tokens, not literals — the same `ok`/`warn` the world bridge reports in, and
  // the muted grey for "not rendering", which is a state rather than a fault.
  const fpsColor = fps >= 110 ? 'var(--ok)' : fps >= 58 ? 'var(--text)' : fps > 0 ? 'var(--warn)' : 'var(--muted)';

  return (
    <div className="statusbar">
      <SearchBox />
      <FlightLine />
      <span>FPS: <b style={{ color: fpsColor }}>{fps === 0 ? '…' : fps}</b></span>
      {editing && <span>Tool: <b>{navMode ? 'navigate' : tool}</b></span>}
      {editing && <span>Selected: <b>{sel}</b></span>}
      {editing && <span>History: <b>{past}</b></span>}
      {editing && dirty > 0 && <span>Unsaved: <b style={{ color: 'var(--warn)' }}>{dirty}</b></span>}
      {status && <span className="status-msg">{status}</span>}
      <span className="push-right">{editing ? navigationHint(navMode, cam, tool) : ''}</span>
      <GameControls />
      <StatusToolbox />
      <button className={`status-tool-btn status-edit ${editing ? 'on' : ''}`} title={editing ? 'Back to flying (T)' : 'Edit the world (T)'} onClick={() => setEditing(!editing)}>
        <Icon name={editing ? 'close' : 'move'} size={14} /> {editing ? 'Play' : 'Edit'}
      </button>
    </div>
  );
}
