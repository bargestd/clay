// What the editor is still making off the page (Kobina, 18 Oct 2026: "if something like this is being processed, show
// an indicator in the status bar after the stats"): a water body's layers, the inland water, the sea's outline or bed,
// a planted area, a settlement. `busy` files a job by what it is making while its promise is pending; the status bar
// shows the oldest one's name and how many more, once a job has run for SHOW_AFTER ms (a brush stroke's quick jobs
// never show). Nothing here runs per frame: a change of the list, and one timer a job.
import { useSyncExternalStore } from 'react';

const SHOW_AFTER = 250;

interface Job { label: string; shown: boolean }
const jobs = new Map<number, Job>();
const subs = new Set<() => void>();
let next = 1;
let now: readonly string[] = [];

function emit(): void {
  now = [...jobs.values()].filter((j) => j.shown).map((j) => j.label);
  for (const f of subs) f();
}

/** files `p` under `label` ("Water body: Weija") until it settles; returns `p` */
export function busy<T>(label: string, p: Promise<T>): Promise<T> {
  const id = next++, job: Job = { label, shown: false };
  jobs.set(id, job);
  const t = window.setTimeout(() => { job.shown = true; emit(); }, SHOW_AFTER);
  const done = () => { clearTimeout(t); jobs.delete(id); if (job.shown) emit(); };
  p.then(done, done);
  return p;
}

/** the jobs that have run long enough to show, oldest first */
export function useBusy(): readonly string[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => now);
}
