// The game held still while one of the editor's windows covers the whole view (Kobina, 21 Oct 2026: "pause the game's
// drawing while the people or vehicles window (in fact every modal) is open"): the people and vehicles libraries, the
// city's blocks, the credits. Underneath them the game drew the whole city every frame and ran its traffic and its
// people, for nobody, while the window's own picture (its own renderer) had what was left of the GPU. Held, the frame
// loop draws and moves nothing (main.ts EditorHost.hold); let go, it carries on where it was.
import { useEffect } from 'react';
import { host } from './host';

/** hold the game still while `on` (a window that covers the view is open); `why` names the window */
export function useHoldGame(why: string, on: boolean): void {
  useEffect(() => {
    if (!on) return;
    host().hold(why, true);
    return () => host().hold(why, false);
  }, [why, on]);
}
