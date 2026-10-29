// The freeze frame (the status bar's pause): the scene's clock stops, so nothing in it moves (the water, the street
// life, the birds, the sea life, the trees and grass in the wind, the rain, the clouds, the signals), while the camera,
// the streaming and the HUD keep the real clock. gpuocean's debug pause, for the whole game. Not kept: a reload runs.
let on = false;
const subs = new Set<(on: boolean) => void>();

export const frozen = (): boolean => on;

export function setFrozen(v: boolean): void {
  if (v === on) return;
  on = v;
  for (const f of subs) f(v);
}

/** told when it changes; returns what stops it telling */
export function onFrozen(f: (on: boolean) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}
