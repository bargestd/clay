// A plugin running (docs/research/studio D10): in the page if it is trusted, in its closed frame if not (./frame.ts). Either way it has the
// same face (./face.js), asks for the same things by name, and is refused what its plugin.json does not ask for. One that goes silent,
// or never stops asking, is stopped. This file knows nothing of the editor: what the names do is given to it (`Calls`).
import faceText from './face.js?raw';
import { makeClay } from './face.js';
import type { May, PluginFile } from './files';
import { FRAME, workerText } from './frame';

export type Calls = Record<string, (p: Running, ...args: never[]) => unknown>;
export interface Bad { text: string; line?: number }
/** what each thing asked for needs; what is not here needs nothing */
const NEEDS: Readonly<Record<string, May>> = {
  'world.things': 'world:read', 'world.picked': 'world:read', 'world.pick': 'world:read', 'world.heights': 'world:read', 'assets.list': 'world:read', on: 'world:read',
  'world.edit': 'world:edit', 'assets.add': 'assets:add',
};
const START = 10000, SILENT = 5000, MOST = 2000;
type Said = { c?: number; name?: string; args?: unknown[]; a?: number; v?: unknown; g?: number; up?: number; bad?: string; line?: number };

export class Running {
  /** what is undone when it stops */
  readonly off: (() => void)[] = [];
  over = false;
  private tell: ((id: string, args: unknown[]) => Promise<unknown>) | null = null;
  private asked = 0; private since = 0;
  /** `own`: it comes with Clay, and its tools are called what they are */
  constructor(readonly file: PluginFile, readonly trusted: boolean, readonly own: boolean, private readonly calls: Calls, private readonly bad: (b: Bad, over: boolean) => void) {}

  /** something it asks for */
  private async call(name: string, args: unknown[]): Promise<unknown> { return this.now(name, args); }
  private now(name: string, args: unknown[]): unknown {
    if (this.over) throw new Error('it was stopped');
    const t = performance.now();
    if (t - this.since > 1000) { this.since = t; this.asked = 0; }
    if (++this.asked > MOST) { this.stop(`it asked for more than ${MOST} things in a second`); throw new Error('it was stopped'); }
    const f = Object.hasOwn(this.calls, name) ? this.calls[name] : null, need = Object.hasOwn(NEEDS, name) ? NEEDS[name] : null;
    if (!f) throw new Error(`there is no ${name}`);
    if (need && !this.file.permissions.includes(need)) throw new Error(`it may not: “${need}” is not in the permissions of its plugin.json`);
    return (f as (p: Running, ...a: unknown[]) => unknown)(this, ...args);
  }
  /** one of its functions, run; what goes wrong in it is said, and gives nothing */
  async run(id: string, ...args: unknown[]): Promise<unknown> { return this.over ? undefined : this.tell?.(id, args); }

  /** in the page: at once, so that one that comes with Clay is there before the rest of the editor */
  startHere(main: (clay: never) => unknown, more: object = {}): unknown {
    const wrong = (e: unknown): void => { if (!this.over) this.bad({ text: e instanceof Error ? e.message : String(e), line: lineOf(e, this.file.id) }, false); };
    const face = makeClay((name: string, args: unknown[]) => { try { return Promise.resolve(this.now(name, args)); } catch (e) { return Promise.reject(e as Error); } }, this.file, wrong);
    this.tell = async (id, args) => { try { return await face.run(id, args); } catch (e) { wrong(e); return undefined; } };
    return main(Object.assign(face.clay, more) as never);
  }
  /** shut in: true once it has started, false if it could not */
  startShut(code: string): Promise<boolean> {
    return new Promise((done) => {
      const f = document.createElement('iframe'), waits = new Map<number, (v: unknown) => void>(), quiet = new Map<number, number>();
      let n = 0, up = false;
      const end = (ok: boolean): void => { if (!up) { up = true; clearTimeout(late); done(ok); } };
      const late = window.setTimeout(() => this.stop('it did not start in ten seconds'), START);
      const post = (m: unknown): void => f.contentWindow?.postMessage(m, '*');
      const hear = (e: MessageEvent): void => {
        if (e.source !== f.contentWindow || this.over) return;
        const m = e.data as Said | 'ready';
        if (m === 'ready') { post(workerText(faceText, code, { id: this.file.id, version: this.file.version })); return; }
        if (!m || typeof m !== 'object') return;
        if (typeof m.c === 'number') void this.call(String(m.name), Array.isArray(m.args) ? m.args : []).then((v) => post({ a: m.c, ok: true, v }), (x) => post({ a: m.c, ok: false, v: x instanceof Error ? x.message : String(x) }));
        else if (typeof m.g === 'number') { clearTimeout(quiet.get(m.g)); quiet.delete(m.g); }
        else if (typeof m.a === 'number') { waits.get(m.a)?.(m.v); waits.delete(m.a); }
        else if (typeof m.bad === 'string') this.bad({ text: m.bad.slice(0, 500), line: typeof m.line === 'number' ? m.line : undefined }, false);
        else if ('up' in m) end(!!m.up);
      };
      this.tell = (id, args) => new Promise((ok) => {
        const k = ++n;
        waits.set(k, ok);
        quiet.set(k, window.setTimeout(() => this.stop('it did not answer for five seconds'), SILENT));
        post({ d: k, f: id, args });
      });
      f.setAttribute('sandbox', 'allow-scripts');
      f.hidden = true;
      f.srcdoc = FRAME;
      addEventListener('message', hear);
      this.off.push(() => { removeEventListener('message', hear); for (const t of quiet.values()) clearTimeout(t); f.remove(); for (const w of waits.values()) w(undefined); end(false); });
      document.body.append(f);
    });
  }
  stop(why = ''): void {
    if (this.over) return;
    this.over = true;
    for (const f of this.off.splice(0).reverse()) f();
    if (why) this.bad({ text: `Stopped: ${why}` }, true);
  }
}
const lineOf = (e: unknown, id: string): number | undefined => { const s = e instanceof Error ? e.stack ?? '' : '', m = new RegExp(`/plugins/${id.replace('.', '\\.')}/main\\.js[^\\s:)]*:(\\d+)`).exec(s); return m ? +m[1] : undefined; };
