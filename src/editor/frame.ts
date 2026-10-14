// The editor's per-frame work, called from the game's frame loop through the host's frame hook. Each system adds
// one function; a tick must be a few uniforms or a matrix, never a walk over entities or an allocation (CLAUDE.md
// rule 6). Most register nothing until the editor is open.
type Tick = (dt: number) => void;
const ticks: Tick[] = [];

export function onFrame(fn: Tick): () => void {
  ticks.push(fn);
  return () => {
    const i = ticks.indexOf(fn);
    if (i >= 0) ticks.splice(i, 1);
  };
}

export function frameTick(dt: number): void {
  for (let i = 0; i < ticks.length; i++) ticks[i](dt);
}
