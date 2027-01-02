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
import { inText } from '../../../platform/appMenu';
import { useEditor } from './store';
import { applyZoomCommand, getZoomApi, resolveZoomShortcut } from '@sculptor/viewport/zoomShortcut';
import { seedScene } from '../../../editor/seed';
import { frontDoc } from '../../../editor/frame/docs';
import { run } from '../../../editor/frame/commands';
import { actionOf, comboOf } from '../../../editor/frame/keys';
import { closeModal, useOpenNow } from '../../../editor/frame/prefs';

export function bootstrapScene() {
  const s = useEditor.getState();
  if (Object.keys(s.entities).length > 0) return;
  const entities = seedScene();
  useEditor.setState({ entities, order: Object.values(entities).filter((e) => !e.parentId).map((e) => e.id) });
}

function isTyping() {
  const el = document.activeElement as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  );
}

const DOC_KEYS = new Set(['save', 'undo', 'redo', 'list', 'settings']);
let hotkeysInstalled = false;

/**
 * Global keyboard shortcuts, while the editor is open. Single keys are ignored while typing in a field; the ones with
 * Ctrl or ⌘ work everywhere. Which key does what is the keymap (src/editor/frame/keys.ts), shown and changed in
 * Settings; the zoom chords and Esc are fixed.
 */
export function installHotkeys() {
  if (hotkeysInstalled) return; // survive StrictMode double-mount
  hotkeysInstalled = true;

  window.addEventListener('keydown', (e) => {
    const s = useEditor.getState();
    if (!s.editing) return;
    const meta = e.ctrlKey || e.metaKey;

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
    }

    // (everything else is the keymap's: src/editor/frame/keys.ts, changed in Settings; what each does, commands.ts)
    const combo = comboOf(e);
    // (undo and redo while one types are the text's own, as in every app; the desktop apps' menu does the same: src/platform/appMenu.ts)
    if (meta && inText() && /^(undo|redo)$/.test(actionOf(combo) ?? '')) return;
    // (a document in front has keys of its own: only the frame's and the shared history's are for here)
    if (frontDoc()) {
      const at = actionOf(combo);
      if (useOpenNow.getState().modal) { if (combo === 'Esc' && !isTyping()) closeModal(); }
      else if (at && DOC_KEYS.has(at)) { e.preventDefault(); run(at); }
      return;
    }
    if (combo === 'Esc') {
      if (isTyping()) return;
      if (useOpenNow.getState().modal) { closeModal(); return; }
      s.select([]); s.setTool('select');
      return;
    }
    // (a key alone belongs to a field being typed in; one with Ctrl or ⌘ works everywhere, but undo and redo: above)
    if (!meta && isTyping()) return;
    const at = actionOf(combo);
    if (!at) return;
    // (a window of the frame over the view: the tools' single keys wait for it to close)
    if (!meta && useOpenNow.getState().modal) return;
    if (meta) e.preventDefault();
    run(at);
  });
}
