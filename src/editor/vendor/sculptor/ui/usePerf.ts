import { useEffect, useRef, useState } from 'react';
import { perfStats } from '@sculptor/viewport/perf';

/**
 * Reports the *actual* render FPS by sampling the render counter at `hz`. Returns
 * 0 when the scene is idle (render-on-demand → no frames). One low-frequency
 * timer per consumer — never a 60 Hz rAF.
 */
export function useRenderFps(hz = 4): number {
  const [fps, setFps] = useState(0);
  const lastRenders = useRef(perfStats.renders);
  const lastT = useRef(performance.now());
  useEffect(() => {
    const t = setInterval(() => {
      const now = performance.now();
      const dr = perfStats.renders - lastRenders.current;
      const dt = now - lastT.current;
      lastRenders.current = perfStats.renders;
      lastT.current = now;
      setFps(dt > 0 ? Math.round((dr * 1000) / dt) : 0);
    }, 1000 / hz);
    return () => clearInterval(t);
  }, [hz]);
  return fps;
}
