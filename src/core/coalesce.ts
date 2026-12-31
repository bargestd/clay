/** run `fn` at most every `ms`, the last call always landing */
export function coalesce(fn: () => void, ms: number): () => void {
  let t = 0, due = false, lastRun = 0;
  const run = () => { t = 0; due = false; lastRun = performance.now(); fn(); };
  return () => {
    if (t) { due = true; return; }
    const wait = Math.max(0, ms - (performance.now() - lastRun));
    if (wait === 0) run(); else { due = true; t = window.setTimeout(() => { if (due) run(); }, wait); }
  };
}
