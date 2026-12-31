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
