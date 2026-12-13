// Adam in Clay's editor, through the hooks Clay already has for its own extensions (no Clay file changes):
// - registerAccra: the `humans` row (under Street life in Layers) holds the characters, id → the DNA's canonical JSON
//   text. Clay's undo history snapshots it, and Save calls this module's save(), which writes it to the world edits'
//   settings.humans (ui-spec.md §7). In the sandbox that POST keeps settings.humans alone, in data/edits
//   (tools/sandbox-server.mjs); Clay's own world.json is never written.
// - addAssetSection: "Open Adam" in the Assets panel; the row's pane has the button too.
// - The window is a React root of its own on <body> (`fmod` is fixed, over Clay's #ui), shown while the editor is open,
//   with the game held still under it (useHoldGame), as the People window is.
// Imported by the sandbox's street page before Clay's main.ts, so the module is registered before the editor seeds.
import { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { registerAccra, type AccraModule } from '../accra';
import { host } from '../host';
import { saveAll } from '../actions';
import { addAssetSection } from '../extensions';
import { useHoldGame } from '../hold';
import { button, custom, note, type Items } from '../ui/panel/items';
import { HUMANS, HumanEditor, charactersOf, humansRow } from './model';
import { HumanWindow } from './HumanWindow';

const useOpen = create<{ open: boolean }>(() => ({ open: false }));
let root: Root | null = null;

/** open the window (from the Assets panel, the row's pane, or a script) */
export function openAdam(): void {
  if (!root) {
    const el = document.createElement('div');
    el.id = 'adam';
    document.body.appendChild(el);
    root = createRoot(el);
    root.render(<AdamRoot />);
  }
  useOpen.setState({ open: true });
}

export function closeAdam(): void { useOpen.setState({ open: false }); }

function AdamRoot() {
  const open = useOpen((s) => s.open);
  const editing = useEditor((s) => s.editing);
  const shown = open && editing;
  useHoldGame('adam', shown);
  return shown ? <Shown /> : null;
}

/** the window and its worker, made when it opens and let go when it shuts */
function Shown() {
  const [editor] = useState(() => new HumanEditor());
  useEffect(() => () => editor.dispose(), [editor]);
  return <HumanWindow editor={editor} onClose={closeAdam} save={saveAll} saved={savedHumans} saveTo="the world edits (settings.humans)" />;
}

/** the characters as Save last wrote them: the world edits' settings.humans (humansModule's save) */
function savedHumans(): Record<string, string> {
  const saved = (host().worldEdits.data.settings[HUMANS] ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

function count(): number { return Object.keys(charactersOf(useEditor.getState().entities[HUMANS])).length; }

function AssetSection() {
  const n = useEditor((s) => Object.keys(charactersOf(s.entities[HUMANS])).length);
  return (
    <div className="chm-asset">
      <p className="veh-note">{n ? `${n} character${n === 1 ? '' : 's'}` : 'No characters yet'}: parametric people, made in a window of their own.</p>
      <button type="button" className="tool wide" onClick={openAdam}>Open Adam</button>
    </div>
  );
}

function pane(): Items {
  const n = count();
  return [
    note(`Adam's characters: ${n || 'none yet'}. Each is a DNA (age, sex, build, proportions, face); Save writes them to the world edits.`, { inline: true }),
    custom('chm-open', () => <button type="button" className="tool wide" onClick={openAdam}>Open Adam</button>),
  ];
}

export function humansModule(): AccraModule {
  return {
    id: HUMANS, title: 'Adam',
    seed() {
      const saved = (host().worldEdits.data.settings[HUMANS] ?? {}) as Record<string, unknown>;
      const texts = Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
      return [{ ...humansRow(texts), parentId: 'life' }];
    },
    // (the window follows the row itself: model.ts subscribes to it)
    apply() { /* nothing in the game shows the characters yet (Phase 10 puts them on the street) */ },
    removed() { /* undeletable */ },
    save() {
      const e = useEditor.getState().entities[HUMANS];
      if (!e) return;
      const out = charactersOf(e);
      const all = host().worldEdits.data.settings;
      if (Object.keys(out).length) all[HUMANS] = out; else delete all[HUMANS];
    },
    panel: pane,
  };
}

let registered = false;
/** register the row and the Assets section: before Clay's editor mounts */
export function registerAdam(): void {
  if (registered) return;
  registered = true;
  registerAccra(humansModule());
  addAssetSection({ order: 5, title: 'Adam', Component: AssetSection });
}

declare global { interface Window { __adamEditor?: { open(): void; close(): void } } }
window.__adamEditor = { open: openAdam, close: closeAdam };
