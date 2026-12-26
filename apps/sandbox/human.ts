// The Adam window on a page of its own (PLAN.md Phase 4): the same window as in Clay's editor (src/editor/human/
// clay.tsx), without the game under it, for quick checks and the editor shots. Clay's editor store is here too (its
// undo history, its dirty count); the keys Clay's editor would give it are given here: Ctrl/⌘ Z undo, Ctrl/⌘ Shift Z
// and Ctrl/⌘ Y redo, Ctrl/⌘ S save. Save writes settings.humans the way Clay's Save does in the sandbox: the world
// edits as served (Clay's world.json with the overlay's settings.humans) with the characters in, POSTed to /__world,
// which keeps settings.humans alone, in data/edits/world.overlay.json (tools/sandbox-server.mjs).
//
// Ctrl/⌘ Shift S is the window's own (Save As). Clay's context menu host is mounted here as Clay's App mounts it (the
// characters' rows' menu, the Save button's).
//
// window.__human: the editor, its stores (the Expression and Pose modes' too), save(), and skinRgb (a DNA tone's colour), for
// tools/human/editor_shots.mjs and the other checks.
import { createElement, Fragment, useState } from 'react';
import { ContextMenuHost } from '@sculptor/ui/ContextMenu';
import { createRoot } from 'react-dom/client';
import { useEditor } from '@sculptor/state/store';
import { registerAccraIcons } from '../../src/editor/icons';
import { registerFrameIcons } from '../../src/editor/frame/icons';
import { HUMANS, HumanEditor, charactersOf, humansRow, useHuman } from '../../src/editor/human/model';
import { skinRgb } from '../../src/human/skin';
import { HumanWindow } from '../../src/editor/human/HumanWindow';
import { useExpr } from '../../src/editor/human/expr';
import { usePose } from '../../src/editor/human/pose';
import { closeAdam, humansModule, openAdam } from '../../src/editor/human/clay';
import { setHost, type EditorHost } from '../../src/editor/host';
import '@sculptor/styles.css';
import '@sculptor/ui/hierarchy.css';
import '../../src/editor/editor.css';
import { setWind } from '../../src/core/wind';

registerAccraIcons();
registerFrameIcons();

async function saved(): Promise<Record<string, string>> {
  const r = await fetch('/edits/world.json', { cache: 'no-store' });
  if (!r.ok) return {};
  const w = (await r.json()) as { settings?: Record<string, Record<string, unknown>> };
  return Object.fromEntries(Object.entries(w.settings?.[HUMANS] ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

/** the characters as Save last wrote them (Save As puts the one it came from back to its saved text) */
let savedChars: Record<string, string> = {};

/** Save: the world edits with the characters in, POSTed as Clay's Save posts them */
async function save(): Promise<void> {
  const st = useEditor.getState();
  st.setStatus?.('Saving…');
  const r = await fetch('/edits/world.json', { cache: 'no-store' });
  const world = (r.ok ? await r.json() : { v: 1, settings: {}, blocks: {}, landmarks: {} }) as { settings: Record<string, unknown> };
  const out = charactersOf(useEditor.getState().entities[HUMANS]);
  world.settings ??= {};
  if (Object.keys(out).length) world.settings[HUMANS] = out; else delete world.settings[HUMANS];
  const p = await fetch('/__world', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(world) });
  if (!p.ok) throw new Error(`save: ${p.status} ${await p.text()}`);
  savedChars = out;
  useEditor.getState().markSaved();
  useHuman.setState({ status: 'saved to data/edits/world.overlay.json' });
}

/** the stand-in for Clay's game, as Clay's editor sees it (src/editor/host.ts): Clay's editor modules that the window
 *  imports reach for it (draw.ts follows the store's selection). Its world edits hold the bridge check's settings */
const stand = {
  settings: {} as Record<string, Record<string, unknown>>,
  holds: [] as string[],
};
setHost({ worldEdits: { data: { settings: stand.settings } }, hold: (why: string, on: boolean) => stand.holds.push(`${why}:${on}`) } as unknown as EditorHost);

async function main(): Promise<void> {
  // (the window on its own is a studio: still air until its status bar's Wind is checked; in Clay's editor it has the
  // world's one wind, src/core/wind.ts)
  setWind({ speed: 0 });
  const chars = await saved();
  savedChars = chars;
  useEditor.setState({ entities: { [HUMANS]: humansRow(chars) }, order: [HUMANS], editing: true });
  useEditor.getState().markSaved();
  const editor = new HumanEditor();

  function Page() {
    const [open, setOpen] = useState(true);
    if (!open) return createElement('div', { id: 'reopen' }, createElement('button', { type: 'button', className: 'tool wide', onClick: () => setOpen(true) }, 'Open Adam'));
    return createElement(Fragment, null,
      createElement(HumanWindow, { editor, onClose: () => setOpen(false), save, saved: () => savedChars, saveTo: 'data/edits/world.overlay.json (settings.humans)' }),
      createElement(ContextMenuHost));
  }
  createRoot(document.getElementById('human')!).render(createElement(Page));

  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    const st = useEditor.getState();
    if (k === 'z' && !e.shiftKey) st.undo();
    else if ((k === 'z' && e.shiftKey) || k === 'y') st.redo();
    else if (k === 's' && !e.shiftKey) void save();
    else return;
    e.preventDefault();
  });

  await editor.ready();
  /** Clay's editor path without Clay's game (which the sandbox does not run here): the humans module's seed and save
   *  against the stand-in host's world edits, and the window opened by openAdam() as Clay's Assets button opens it */
  const bridge = { ...stand, install(): void { /* installed at the start */ }, module: humansModule, open: openAdam, close: closeAdam };
  Object.assign(window, { __human: { editor, useHuman, useEditor, useExpr, usePose, save, bridge, skinRgb, ready: true } });
}

declare global { interface Window { __human?: { editor: HumanEditor; ready: boolean } } }
void main();
