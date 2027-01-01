// The window's own bar (docs/research/studio D13): a desktop app without the system's title bar says how much room its window buttons
// need at the left end (`__clayBar`, px), and our top bar takes the title bar's place at the height it has on the web. The app
// says when the window fills the screen, where those buttons are gone (`data-full`). In a browser this does nothing.
export function ownBar(): void {
  const room = (globalThis as { __clayBar?: number }).__clayBar;
  if (!room) return;
  document.documentElement.dataset.bar = 'own';
  document.documentElement.style.setProperty('--win-l', `${room}px`);
}
/** what may be held to move the window: said for Tauri here, and for Electron in bar.css */
export const HOLD = { 'data-tauri-drag-region': 'deep' } as const;
export const NO_HOLD = { 'data-tauri-drag-region': 'false' } as const;
/** a page with no bar of its own at times (the city while it loads, and the game): a strip along the top that moves the window */
export function ownStrip(): void {
  ownBar();
  if (!document.documentElement.dataset.bar) return;
  const s = document.createElement('div');
  s.className = 'win-strip';
  for (const [k, v] of Object.entries(HOLD)) s.setAttribute(k, v);
  document.body.append(s);
}
/** what the app lets its page ask of the window it is in; none in a browser */
export type WindowAsk = 'min' | 'zoom' | 'full';
export const askWindow = (globalThis as { __clayWindow?: (what: WindowAsk) => void }).__clayWindow ?? null;
