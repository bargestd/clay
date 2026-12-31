// One of the editor's files in the repository (public/edits/world.json, city-edits.json) as this page knows it: what it held
// when the page read it, what the page holds now with every edit between as an operation (whose, which step of theirs, what
// parts: wasm/clay-doc), and which version it was. A Save goes only onto the version it says (the dev server checks:
// tools/guard.mjs). When somebody else has saved since, theirs is read, this page's changes are laid over it, and the two go
// in together; where both changed one part, whoever saves is asked. So a tab left open for a day cannot put back the past.
import type { Doc } from '../wasm/doc/clay_doc.js';
import type { Change } from './changes';
import { broughtBack, type FileName } from './kept';
import { SERVED } from '../core/served';

/** asked where both changed the same things: the changes of this page's to go in all the same, or null for no Save */
export type AskClash = (clashes: Change[]) => Promise<Change[] | null>;
export class NotSaved extends Error {}
/** nobody there to ask (a script): not saved */
export const noAsk: AskClash = (c) => { throw new NotSaved(`somebody else has changed ${c.length} of the same things since`); };

/** whose edits this page makes, and which step of theirs is being made: set by the editor (src/editor/steps.ts) */
export const editing = { by: 'me', step: 0, label: '' };
/** a part of the file: its name, and the thing in it */
export type Part = readonly string[];

// (no crypto on a page that is not localhost or https: such a page cannot save, and is told so)
export const versionOf = async (text: string): Promise<string> => !crypto.subtle ? '?' :
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const bare = (o: object): Record<string, unknown> => { const { savedAt: _, ...rest } = o as Record<string, unknown>; return rest; };
const list = (text: string): Change[] => JSON.parse(text) as Change[];

export class EditFile {
  private doc: Doc | null = null;
  private version = '';
  /** the parts changed since the document was last told: told at the end of a step, or when it is asked something. A slider
   *  dragged through sixty values a second is told once, as it was left */
  private due = new Map<string, Part>();
  /** the page read the file (the blank editor page never does: nothing of it is kept or saved) */
  ready = false;
  /** how many changes came back into this page as it loaded (src/data/kept.ts) */
  back = 0;
  /** `held`: the data as it is now. `loose`: whoever holds it does not say which parts it changes, so all are looked at */
  constructor(private readonly name: FileName, private readonly post: () => string, private readonly at: () => string, private readonly tidy: (raw: object) => object,
    private readonly held: () => object, private readonly loose = false) {}

  /** worked on by several at once (src/editor/live/room.ts): the room saves the file, and what is not sent yet is this page's */
  live = false;
  /** this page's copy, for the room to lay others' changes into */
  get copy(): Doc | null { return this.doc; }

  /** the file holds somebody else's changes that this page does not show */
  get behind(): boolean { return this.doc?.behind ?? false; }

  /** read: `text` the file's own ('' for none), `data` what the page goes on with. Returns it with the work to bring back */
  async read<T extends object>(text: string, data: T): Promise<T> {
    if (!__EDITOR__) return data;
    const m = await import('../wasm/doc/clay_doc.js');
    await m.default();
    this.doc = new m.Doc(JSON.stringify(data));
    if (SERVED) this.version = text ? await versionOf(text) : '';
    this.ready = true;
    const k = (await broughtBack())?.files[this.name];
    if (!k?.length) return data;
    this.doc.take(JSON.stringify(editing.by), 0, '"Unsaved work brought back"', JSON.stringify(k));
    // (what the file does not have already: a page left in the moment after a Save has kept what was saved)
    this.back = list(this.doc.changes()).length;
    return JSON.parse(this.doc.text()) as T;
  }

  /** these parts are not what they were */
  note(parts: readonly Part[]): void { if (this.doc) for (const p of parts) this.due.set(p.join('\n'), p); }

  /** the document told of the parts that changed, as the step they were changed in */
  tell(): void {
    if (this.loose) return this.whole();
    if (!this.doc || !this.due.size) return;
    // (a thing in a part that is told whole is told with it)
    this.put([...this.due.values()].filter((p) => p.length === 1 || !this.due.has(p[0])));
    this.due.clear();
  }
  private put(parts: readonly Part[], by = editing.by): boolean {
    const d = this.held() as Record<string, unknown>;
    return this.doc!.edit(JSON.stringify(by), editing.step, JSON.stringify(editing.label), `[${parts.map((p) => {
      let v: unknown = d;
      for (const s of p) v = (v as Record<string, unknown> | undefined)?.[s];
      const t = JSON.stringify(v) as string | undefined;
      return `[${JSON.stringify(p)}${t === undefined ? '' : `,${t}`}]`;
    }).join()}]`);
  }
  /** all of it looked at: before a Save and as the page goes, so that nothing is lost, however it came into the data (and the
   *  file is written in the data's own order) */
  private whole(): void {
    if (!this.doc) return;
    if (!this.loose) this.tell();
    if (!this.loose) {
      // (put in all the same, and said: whoever changed it is to go through WorldEdits' own ways)
      if (this.put([[]], 'unsaid')) console.error(`${this.name}: changed without a word to the document`, (JSON.parse(this.doc.ops(0)) as { by: string; changes: Change[] }[]).filter((o) => o.by === 'unsaid').pop()?.changes.map((c) => c.path));
    } else this.put([[]]);
  }

  /** what this page has changed since it read or saved the file (`all`: every part looked at, not only those said to have changed) */
  changes(all = false): Change[] { if (!this.doc) return []; if (all) this.whole(); else this.tell(); return list(this.doc.changes()); }
  /** the data as it is with nothing edited: where it differs from the file (a field written another way), no change */
  untouched(): void { if (this.live) return; this.whole(); this.doc?.untouched(); }

  /** what of some changes the file as this page read it has changed too */
  clashes(c: Change[]): Change[] {
    if (!this.doc) return [];
    // (the same ones back, not copies: whoever asks tells them apart by which they are)
    const hit = new Set(list(this.doc.clashes(JSON.stringify(c))).map((x) => JSON.stringify(x.path)));
    return c.filter((x) => hit.has(JSON.stringify(x.path)));
  }

  /** saved elsewhere (a static build: this browser) */
  settled(): void { this.whole(); this.doc?.settled(); }

  /** saved into the repository, onto whatever is there now */
  async write(ask: AskClash): Promise<void> {
    const doc = this.doc;
    if (!doc) return;
    if (this.live) throw new NotSaved('this project is open together: it is saved as you work');
    this.whole();
    let changes = list(doc.begin());
    if (!changes.length) return doc.stop();
    try {
      if (this.version === '?') throw new NotSaved('this address cannot save. Open the editor at localhost');
      for (let turn = 0; turn < 6; turn++) {
        if (doc.behind) {
          const clash = this.clashes(changes);
          if (clash.length) {
            const keep = await ask(clash);
            if (!keep) throw new NotSaved('left as it was. Your changes are still here');
            const drop = new Set(clash.filter((c) => !keep.includes(c)));
            changes = changes.filter((c) => !drop.has(c));
          }
        }
        const body = doc.go(JSON.stringify(changes), String(Date.now()));
        let r: Response;
        try {
          r = await fetch(this.post(), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-onto': this.version }, body });
        } catch { throw new NotSaved('the dev server did not answer. Your changes are still here, and kept in this browser'); }
        if (r.ok) {
          this.version = await versionOf(body);
          doc.went();
          return;
        }
        if (r.status !== 409) throw new NotSaved(`the dev server said ${r.status}: ${(await r.text()).slice(0, 160)}`);
        const text = await (await fetch(this.at(), { cache: 'no-store' })).text();
        this.version = await versionOf(text);
        doc.found(JSON.stringify(bare(this.tidy(JSON.parse(text) as object))));
      }
      throw new NotSaved('the file changes again and again. Try once more in a moment');
    } finally { doc.stop(); }
  }
}
