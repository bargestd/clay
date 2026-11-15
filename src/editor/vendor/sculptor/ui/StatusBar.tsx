// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/StatusBar.tsx. It is the game's bar in play
// mode too: Fly-to search, the frame rate, quality, the Debug drop-up (labels, the trees, overlays, the copyright),
// and the switch into the editor. While editing: where you are (a pin whose drop-up shows it on hover), the readouts
// as icons in a row (frames a second, selected, the history's steps, edits not saved), the status line, the Blocks
// window and Isolate, and the view modes (Kobina, 15 Oct 2026: the bar cleaned up, the Play button gone: the toolbar has it;
// 21 Oct 2026: white box became a segmented control of three, textured, white box and normals, as round swatches);
// after the readouts, what is still being made (Kobina, 18 Oct 2026: src/editor/busy.ts).
import { useEditor } from '@sculptor/state/store';
import StatusToolbox from './StatusToolbox';
import { useRenderFps } from './usePerf';
import { Icon } from './icons';
import SearchBox from '../../../ui/SearchBox';
import { GameControls, LocationPin } from '../../../ui/GameStatus';
import { useTools, type ViewMode } from '../../../tools';
import { openBlocks } from '../../../blocksWindow';
import { useBusy } from '../../../busy';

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
    return 'click selects · Ctrl/⌘-click adds or takes out · drag orbits · right-drag pans · wheel zooms · Ctrl/⌘+Shift+0 frames the selection';
  }
  if (tool === 'blocks') return 'click a block · Ctrl/⌘-click adds or removes · Shift-click a range · Ctrl/⌘-drag a rectangle · I isolates';
  if (tool === 'area.draw') return 'click the corners · Enter or double-click closes · Esc cancels';
  return `${tool} — click to use · drag orbits · wheel zooms`;
};

/** Accra Flight (Kobina, 18 Oct 2026): what is still being made off the page (src/editor/busy.ts), after the readouts:
 *  a spinner, the oldest job's name and how many more (all of them in the tooltip) */
function BusyNote() {
  const jobs = useBusy();
  if (!jobs.length) return null;
  return (
    <span className="status-busy" role="status" title={jobs.join('\n')}>
      <i className="status-spin" aria-hidden="true" /> {jobs[0]}{jobs.length > 1 ? ` +${jobs.length - 1}` : ''}
    </span>
  );
}

const VIEW_MODES: { v: ViewMode; title: string }[] = [
  { v: 'textured', title: 'Textured: the city as the game draws it' },
  { v: 'white', title: 'White box: the city\'s models drawn plain, without their materials\' painting (faster while editing)' },
  { v: 'normals', title: 'Normals: the city\'s models coloured by which way their surfaces face' },
];

/** how the city's models are drawn while editing: three round swatches, one lit (src/editor/whitebox.ts) */
function ViewModes() {
  const mode = useTools((s) => s.viewMode);
  return (
    <span className="view-modes" role="radiogroup" aria-label="View mode">
      {VIEW_MODES.map(({ v, title }) => (
        <button key={v} type="button" role="radio" aria-checked={mode === v} aria-label={title} title={title}
          className={`view-mode ${mode === v ? 'on' : ''}`} onClick={() => useTools.getState().set({ viewMode: v })}>
          <i className={`view-ball ${v}`} aria-hidden="true" />
        </button>
      ))}
    </span>
  );
}

/** the Blocks window and Isolate, and the view modes (they were in the toolbar) */
function EditSwitches() {
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const isolate = useEditor((s) => s.isolate);
  const showWholeCity = useEditor((s) => s.showWholeCity);
  const tool = useEditor((s) => s.activeTool);
  return (
    <span className="gamectl">
      <button className={`status-tool-btn ${tool === 'blocks' ? 'on' : ''}`} title="Blocks (G): the city's map of 500 m blocks, to name, lock, pick and isolate them"
        onClick={openBlocks}>
        <Icon name="blocks" size={13} /> Blocks
      </button>
      <button className={`status-tool-btn ${isolated.length ? 'on' : ''}`} disabled={!isolated.length && !blocks.length}
        title={isolated.length ? `Show the whole city again (I) — ${isolated.length} block${isolated.length > 1 ? 's' : ''} isolated` : 'Isolate the picked blocks for editing (I)'}
        onClick={() => (isolated.length ? showWholeCity() : isolate(blocks))}>
        <Icon name="isolate" size={13} />
      </button>
      <ViewModes />
    </span>
  );
}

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
      {editing && <LocationPin />}
      <span className="status-stats">
        <span title="Frames a second"><Icon name="fps" size={13} /> <b style={{ color: fpsColor }}>{fps === 0 ? '…' : fps}</b></span>
        {editing && <span title="Selected"><Icon name="select" size={13} /> <b>{sel}</b></span>}
        {editing && <span title="History: the steps undo can take back"><Icon name="delta" size={12} /> <b>{past}</b></span>}
        {editing && dirty > 0 && <span title="Edits not saved yet (Ctrl+S saves)"><Icon name="unsaved" size={13} /> <b style={{ color: 'var(--warn)' }}>{dirty}</b></span>}
      </span>
      {editing && <BusyNote />}
      {status && <span className="status-msg">{status}</span>}
      <span className="push-right">{editing ? navigationHint(navMode, cam, tool) : ''}</span>
      {editing && <EditSwitches />}
      <GameControls />
      <StatusToolbox />
      {/* (into the editor; out of it is the toolbar's Play, or T) */}
      {!editing && (
        <button className="status-tool-btn status-edit" title="Edit the world in Clay (T)" onClick={() => setEditing(true)}>
          <img src={`${import.meta.env.BASE_URL}icons/icon-32.png`} width={14} height={14} alt="" style={{ borderRadius: 3 }} /> Edit
        </button>
      )}
    </div>
  );
}
