// What went wrong while the game ran: every error nobody caught, on the page and in its workers, kept on this computer
// with what was going on when it happened, for the editor's Errors window (src/editor/ui/Faults.tsx) and the command line
// (`errors`). Nothing is sent anywhere: a report is copied by the person who has it.
//
// A system says what it was doing with `did` ("a saved game loaded"): the last few go with each report. The same error
// again is counted, not kept twice. Cost: nothing until there is an error; `did` is a push into a list of twelve.
export interface Fault {
  /** what it said, and where it came from (the first lines of its stack) */
  text: string; stack: string;
  /** the page, or the worker by its name */
  from: string;
  first: number; last: number; count: number;
  /** what had been done just before, the oldest first */
  before: string[];
  /** where the view was, the quality, the browser: given by `faultPlace` */
  place: string;
}
const KEY = 'accra.faults', CAP = 60;
let list: Fault[] = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Fault[]; } catch { return []; } })();
const recent: string[] = [];
const subs = new Set<() => void>();
let where: () => string = () => '';
let unseen = 0, timer = 0;

export const faults = (): readonly Fault[] => list;
export const faultsUnseen = (): number => unseen;
export function onFaults(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
/** what the page is showing, asked for when something goes wrong */
export function faultPlace(f: () => string): void { where = f; }
/** something done, for the reports of what goes wrong after it */
export function did(what: string): void {
  recent.push(`${new Date().toTimeString().slice(0, 8)} ${what}`);
  if (recent.length > 12) recent.shift();
}
const tell = (): void => {
  for (const f of subs) f();
  // (a run of errors writes once a second, not once an error)
  if (!timer) timer = window.setTimeout(() => { timer = 0; keep(); }, 1000);
};
const keep = (): void => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window, or full */ } };

export function fault(from: string, e: unknown): void {
  const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e), now = Date.now();
  // (the browser's own, and harmless: a resize seen twice in a frame)
  if (/ResizeObserver loop/.test(text)) return;
  const stack = (e instanceof Error ? e.stack ?? '' : '').split('\n').filter((l) => !l.includes(text)).slice(0, 12).join('\n').replaceAll(location.origin, '');
  unseen++;
  const was = list.find((f) => f.text === text && f.from === from && f.stack === stack);
  if (was) { was.count++; was.last = now; list = [was, ...list.filter((f) => f !== was)]; tell(); return; }
  let place = '';
  try { place = where(); } catch { /* it is the place itself that is broken */ }
  list = [{ text, stack, from, first: now, last: now, count: 1, before: [...recent], place }, ...list].slice(0, CAP);
  tell();
}
export function faultsSeen(): void { if (unseen) { unseen = 0; for (const f of subs) f(); } }
export function clearFaults(): void { list = []; unseen = 0; keep(); for (const f of subs) f(); }
/** a report as text, to be sent by whoever has it */
export const faultText = (f: Fault): string => [f.text, `from: ${f.from}   times: ${f.count}   last: ${new Date(f.last).toLocaleString()}`, f.place && `where: ${f.place}`,
  f.stack, f.before.length ? `before it:\n${f.before.map((x) => `  ${x}`).join('\n')}` : ''].filter(Boolean).join('\n');

// a worker's uncaught errors, by its name: heard on every worker any system makes from now on, so none has to say so itself
const Plain = window.Worker;
window.Worker = class extends Plain {
  constructor(url: string | URL, o?: WorkerOptions) {
    super(url, o);
    this.addEventListener('error', (e) => fault(o?.name ? `the ${o.name} worker` : 'a worker', `${e.message || 'it could not start'}${e.filename ? ` (${e.filename.replace(location.origin, '')}:${e.lineno})` : ''}`));
  }
};
addEventListener('error', (e) => { if (e instanceof ErrorEvent) fault('page', e.error ?? e.message); });
addEventListener('unhandledrejection', (e) => fault('page', e.reason ?? 'a promise was refused without a reason'));
