/**
 * Seeds the scene graph the first time the editor opens + global hotkeys.
 *
 * Accra Flight (src/editor): copied from flight-sim's src/sculptor/state/bootstrap.ts. The seed is the game's own
 * world (src/editor/seed.ts: the sky, the ground, the water, street life, the structures, the named areas and the
 * hand-built models) instead of Clay's generated terrain, lake and forest, and the keys are the game's: the flight
 * keys (W A S D, Q E, Shift, + -) and N night, T editor stay theirs, and the dock toggles (T / N in Clay) are left to the
 * rails. Clay's brush keys are Clay's (Kobina, 15 Oct 2026): P raise, L lower, B paint (the game's P perf and L labels
 * give way while the editor is open; ` still shows the perf). The Blocks window is G (Kobina, 15 Oct 2026), which
 * closes it again; K, which opened it too, is the Dropped Kerb tool since 6 Nov 2026 (Kobina: "K : drop curb"). The
 * tools' keys are one table (src/editor/toolKeys.ts), which the toolbox shows in its tooltips and fly-outs. Kobina, 16 Oct 2026: F flatten, E smooth, S scale; while the editor is open the free
 * camera flies back on X (S is scale) and up on Space (E is smooth): src/camera/freecam.ts editorKeys. The fly camera
 * mode has no key now (its toolbar button).
 */
import { useEditor } from './store';
import { applyZoomCommand, getZoomApi, resolveZoomShortcut } from '@sculptor/viewport/zoomShortcut';
import { seedScene } from '../../../seed';
import { saveAll } from '../../../actions';
import { toggleBlocks } from '../../../blocksWindow';
import { toolOfKey } from '../../../toolKeys';
import { toolBlocked } from '../../../toolAvailability';
import { SCULPT_RADIUS_MAX } from '@sculptor/modules/terrain/sculpt';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function bootstrapScene() {
  const s = useEditor.getState();
  if (Object.keys(s.entities).length > 0) return;
  const entities = seedScene();
  useEditor.setState({ entities, order: Object.values(entities).filter((e) => !e.parentId).map((e) => e.id) });
}

// Accra Flight: the brushes go from half a metre (the sliders' bottom) to the sliders' top; [ and ] step by Clay's
// 4 m above 8 m, by half a metre below it (a 4 m step from 2 m would skip the small brushes)
const BRUSH_MIN = 0.5;
const BRUSH_MAX = SCULPT_RADIUS_MAX;
const BRUSH_STEP = 4;
const stepDown = (r: number) => (r > 8 ? r - BRUSH_STEP : r - 0.5);
const stepUp = (r: number) => (r >= 8 ? r + BRUSH_STEP : r + 0.5);

function isTyping() {
  const el = document.activeElement as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  );
}

let hotkeysInstalled = false;

/**
 * Global keyboard shortcuts, while the editor is open. Single-key bindings are
 * ignored while typing in a field; modifier combos (undo/redo/save) work everywhere.
 *
 *   V/M/R/S  select / move / rotate / scale (stretch)
 *   B paint ground · P raise · L lower · F flatten · E smooth (Clay's brush keys) · K dropped kerb
 *   (all of these from src/editor/toolKeys.ts)
 *   G the Blocks window, open and closed · I isolate the picked blocks (again: show the whole city)
 *   O / H / F  camera: orbit / pan(hand) / fly · Z zoom (scrubby)
 *   Ctrl+Shift+0 frame the selection
 *   [ / ]    brush radius  + / -
 *   Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y   undo / redo
 *   Ctrl+D duplicate · Ctrl+S save · Del delete · Esc deselect
 */
export function installHotkeys() {
  if (hotkeysInstalled) return; // survive StrictMode double-mount
  hotkeysInstalled = true;

  window.addEventListener('keydown', (e) => {
    const s = useEditor.getState();
    if (!s.editing) return;
    const meta = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();

    if (meta) {
      /**
       * Zoom first, and `preventDefault` on the *match* rather than on the
       * dispatch: the browser binds these same chords to page zoom, so a chord
       * aimed at the editor must be swallowed even in the moment before the
       * viewport has published its controls. Otherwise the first Ctrl+ after a
       * reload enlarges the toolbar instead of the world.
       *
       * Not behind `isTyping()`, and not behind the zoom tool being active —
       * these read as application-level zoom, the way they do everywhere else.
       */
      const zoom = resolveZoomShortcut(e);
      if (zoom) {
        e.preventDefault();
        applyZoomCommand(getZoomApi(), zoom);
        return;
      }
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); s.undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); s.redo(); }
      else if (k === 's') { e.preventDefault(); void saveAll(); }
      else if (k === 'd') { e.preventDefault(); s.duplicateEntities(s.selectedIds); }
      return;
    }

    if (isTyping()) return;

    // a tool's key (the transform tools, Clay's brushes, Zoom, Dropped Kerb: src/editor/toolKeys.ts); one this page
    // cannot use says why
    const tool = e.altKey ? undefined : toolOfKey(k);
    if (tool) {
      const why = toolBlocked(tool);
      if (why) s.setStatus(`Not available here: ${why}`); else s.setTool(tool);
      return;
    }
    switch (k) {
      // the grid
      case 'g': toggleBlocks(); break;
      case 'i': if (s.isolated.length) s.showWholeCity(); else s.isolate(s.blocks); break;
      // camera modes (Clay's keys; the game's own flight keys work in every mode: W A X D, Q down, Space up)
      case 'o': s.setCameraMode('orbit'); break;
      case 'h': s.setCameraMode('pan'); break;
      // brush radius — [ decreases, ] increases
      case '[': s.setBrush({ radius: clamp(stepDown(s.brush.radius), BRUSH_MIN, BRUSH_MAX) }); break;
      case ']': s.setBrush({ radius: clamp(stepUp(s.brush.radius), BRUSH_MIN, BRUSH_MAX) }); break;
      // selection
      case 'escape': s.select([]); s.setTool('select'); break;
      default:
        if (e.key === 'Delete' || e.key === 'Backspace') s.removeEntities(s.selectedIds);
    }
  });
}
