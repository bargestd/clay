// A door: where a system of the engine plugs in, and where a developer's own goes in its place (CLAUDE.md "The engine gives kinds", 7 and 8). Ours come in by it too
// (`ours`), with nothing theirs does not have: an id, a name, what can be set, and a way to start that gives back what runs.
//
// Theirs is a named export of one of the project's scripts, made with the SDK (public/clay/script.js: `export const puffs = clouds({ ... })`), so it is written in the script
// editor, taken up as it is saved, kept in the project and sent out with an exported game like any script. A world says which it has and what is set for it, in one of its settings:
//   { "system": "puffs.js:puffs", "puffs.js:puffs.cover": 0.6 }       (none said: the first of ours)
// What is set for one is kept under its own name, so trying another loses nothing.
//
// The one that runs goes on until the next is ready, and stays if that one cannot run; what was wrong is in `bad`. Nothing here runs in a frame.
import { FILE, listScripts, loadScript, Placed, placeOf, valuesOf, type Prop } from '../script/files';

export type Values = Record<string, unknown>;
/** what runs: told of every change of what is set for it, and ended */
export interface Runs { set(v: Values): void; stop(): void }
export interface System<R extends Runs> { id: string; name: string; about?: string; props: Record<string, Prop>; /** of a script: its file */ file?: string; start(v: Values): R | Promise<R> }
/** an own system as its script gives it */
export interface Theirs { id: string; file: string; text?: string; what: Record<string, unknown>; props: Record<string, Prop> }
type Said = Readonly<Record<string, unknown>>;

export class Door<R extends Runs> {
  running: R | null = null;
  /** the one that runs, and the one asked for: not the same while it starts, or where it cannot */
  at = '';
  asked = '';
  bad: { id: string; text: string; file?: string; line?: number } | null = null;
  /** goes up with every other one that runs */
  version = 0;
  private readonly ours = new Map<string, System<R>>();
  private readonly theirs = new Map<string, System<R>>();
  private said: Said = {};
  /** what a script set while it played: over what the world says, until `letGo` */
  private over: Record<string, unknown> = {};
  private turn = 0;
  private sent = '';
  private readonly told = new Set<() => void>();

  /** kind: what a script's export is marked with (`clay.kind`); first: which of ours a world has that says nothing; make: one of theirs, checked and ready to start */
  constructor(readonly kind: string, private readonly first: string, private readonly make: (o: Theirs) => System<R>) {}

  add(...l: System<R>[]): this { for (const s of l) this.ours.set(s.id, s); return this; }
  on(f: () => void): () => void { this.told.add(f); return () => { this.told.delete(f); }; }
  private tell(): void { for (const f of this.told) f(); }

  /** those there are to pick from: ours, then the project's (once `find` or a world has read them) */
  get list(): System<R>[] { return [...this.ours.values(), ...this.theirs.values()]; }
  get(id: string): System<R> | undefined { return this.ours.get(id) ?? this.theirs.get(id); }

  /** what a world says: which one, and what is set */
  lay(said: Said = {}): Promise<void> { this.said = said; return this.go(); }
  /** set by a script, for as long as it plays */
  use(id: string): void { this.over.system = id; void this.go(); }
  put(prop: string, v: unknown): void { this.over[`${this.asked}.${prop}`] = v; void this.go(); }
  /** all that is set for the one that runs */
  values(s = this.get(this.at)): Values { return s ? this.valuesOf(s) : {}; }
  value(prop: string): unknown { const s = this.get(this.asked); return s && this.valuesOf(s)[prop]; }
  letGo(): void { if (Object.keys(this.over).length) { this.over = {}; void this.go(); } }

  private valuesOf(s: System<R>): Values {
    const all = { ...this.said, ...this.over }, set: Record<string, number | string | boolean> = {};
    for (const k of Object.keys(s.props)) { const v = all[`${s.id}.${k}`]; if (v !== undefined) set[k] = v as number; }
    return valuesOf(s, set);
  }

  private async read(file: string): Promise<void> {
    const l = await loadScript(file);
    for (const [id, s] of this.theirs) if (s.file === file) this.theirs.delete(id);
    if (l.bad) throw l.bad;
    for (const [name, o] of Object.entries(l.systems)) if (o.for === this.kind) {
      const id = `${file}:${name}`;
      this.theirs.set(id, this.make({ id, file, text: l.text, what: o.what as Record<string, unknown>, props: o.props }));
    }
  }
  /** every script of the project read, for the list of them (the editor) */
  async find(): Promise<void> {
    const files = await listScripts(), was = [...this.theirs.keys()].join();
    for (const [id, s] of this.theirs) if (!files.includes(s.file!)) this.theirs.delete(id);
    // (one that cannot be read is not in the list; where it is the one in use, `go` says what is wrong)
    await Promise.all(files.filter((f) => f.endsWith('.js')).map((f) => this.read(f).catch(() => {})));
    if ([...this.theirs.keys()].join() !== was) this.tell();
  }
  /** a script was saved, deleted or came from somebody else: the one in use is started again from it */
  async again(): Promise<void> { await this.find(); if (this.asked.includes(':')) { this.sent = ''; await this.go(true); } this.tell(); }

  private async go(anew = false): Promise<void> {
    const id = String({ ...this.said, ...this.over }.system || this.first), other = id !== this.asked;
    this.asked = id;
    if (!other && !anew) {
      const s = this.get(id);
      if (s && this.running && this.at === id) {
        const v = this.valuesOf(s), sent = JSON.stringify(v);
        if (sent !== this.sent) { this.sent = sent; this.running.set(v); this.version++; }
      }
      return;
    }
    const turn = ++this.turn;
    let next: R | null = null, file = '';
    try {
      [file] = id.split(':');
      if (!this.ours.has(id)) { if (!FILE.test(file)) throw new Error(`there is no “${id}”`); await this.read(file); }
      const s = this.get(id);
      if (!s) throw new Error(`there is no “${id.slice(file.length + 1)}” in ${file} any more`);
      const v = this.valuesOf(s);
      next = await s.start(v);
      if (turn !== this.turn) { next.stop(); return; }
      const was = this.running;
      this.running = next; this.at = id; this.bad = null; this.sent = JSON.stringify(v); this.version++;
      was?.stop();
      // (what was set while it started)
      void this.go();
    } catch (e) {
      if (turn !== this.turn) return;
      this.wrong(e, id, this.ours.has(id) ? undefined : file);
      // (nothing ran before it: the first of ours, rather than nothing)
      if (!this.running) { const s = this.ours.get(this.first); if (s) { this.running = await s.start(this.valuesOf(s)); this.at = s.id; this.version++; } }
    }
    this.tell();
  }

  /** the one that runs went wrong in a frame: it is ended, and said */
  fell(e: unknown): void {
    const id = this.at, was = this.running;
    this.running = null; this.at = ''; this.version++;
    try { was?.stop(); } catch { /* it has fallen already */ }
    this.wrong(e, id, id.includes(':') ? id.split(':')[0] : undefined); this.tell();
  }
  private wrong(e: unknown, id: string, file?: string): void {
    const at = e instanceof Placed ? { file: e.file, line: e.line } : placeOf(e);
    this.bad = { id, text: e instanceof Error ? e.message : String(e), file: at?.file || file, line: at?.line || undefined };
    console.error(`${this.kind} ${id}${this.bad.line ? `, line ${this.bad.line}` : ''}:`, e);
  }
}
