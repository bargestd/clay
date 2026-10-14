/**
 * Keep the browser's performance-entry buffer from growing without bound in development.
 *
 * React 19.2 ships "Performance Tracks": in dev it calls `performance.measure()` around
 * render and commit work so the browser's timeline can show React's own phases. React Three
 * Fiber's reconciler does the same. Nothing ever drains that buffer, and the editor renders
 * continuously — measured **~1,050 entries per second while merely idle**, far more while
 * orbiting.
 *
 * Each entry retains a structured-cloned `detail` payload, so the buffer is not just long,
 * it is heavy. Left alone it ends as:
 *
 *     Uncaught DataCloneError: Failed to execute 'measure' on 'Performance':
 *     Data cannot be cloned, out of memory.
 *
 * — thrown from inside `performance.measure` itself, which then leaves React's scheduler in
 * a broken state ("Should not already be working") and takes the editor down. Reported after
 * placing a bridge and orbiting for a few seconds.
 *
 * This trims the buffer once it passes a threshold rather than clearing on a timer, so a
 * recent window survives for anyone actually inspecting the timeline, while the total stays
 * bounded. Production builds emit no such entries, so this is a no-op there and is not
 * installed at all.
 */

/** Entries tolerated before a trim. ~10 s of idle churn; still cheap to hold. */
const BUFFER_LIMIT = 10_000;

/** How often to check. Cheap: `getEntriesByType('measure').length` is a length read. */
const CHECK_INTERVAL_MS = 2_000;

export const installDevPerformanceBufferTrim = (): (() => void) => {
  // `import.meta.env.DEV` is statically replaced, so the whole body is dropped from a
  // production bundle.
  if (!import.meta.env.DEV || typeof performance === 'undefined') {
    return () => undefined;
  }
  if (typeof performance.clearMeasures !== 'function') {
    return () => undefined;
  }

  const timer = setInterval(() => {
    if (performance.getEntriesByType('measure').length < BUFFER_LIMIT) {
      return;
    }
    // Marks accumulate alongside measures and are the other half of the payload.
    performance.clearMeasures();
    performance.clearMarks?.();
  }, CHECK_INTERVAL_MS);

  return () => clearInterval(timer);
};
