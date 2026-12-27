// One of the editor's files in the repository (public/edits/world.json, city-edits.json) as this page knows it: what it held
// when the page read it, and which version that was. A Save goes only onto the version it says (the dev server checks:
// tools/guard.mjs). When somebody else has saved since, theirs is read, this page's changes are laid over it, and the two go
// in together; where both changed one part, whoever saves is asked. So a tab left open for a day cannot put back the past.
import { changesOf, clashesOf, layOver, same, type Change } from './changes';
import { broughtBack, type FileName } from './kept';

/** asked where both changed the same things: the changes of this page's to go in all the same, or null for no Save */
export type AskClash = (clashes: Change[]) => Promise<Change[] | null>;
export class NotSaved extends Error {}
/** nobody there to ask (a script): not saved */
export const noAsk: AskClash = (c) => { throw new NotSaved(`somebody else has changed ${c.length} of the same things since`); };

// (no crypto on a page that is not localhost or https: such a page cannot save, and is told so)
const versionOf = async (text: string): Promise<string> => !crypto.subtle ? '?' :
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const bare = (o: object): Record<string, unknown> => { const { savedAt: _, ...rest } = o as Record<string, unknown>; return rest; };

export class EditFile {
  /** the data as last read or saved by this page: what its changes are counted from */
  private base: unknown = {};
  /** the file as it is, where it holds more than this page does (somebody else's, saved in with ours); null: the same */
  private theirs: unknown = null;
  private version = '';
  private noise = new Map<string, Change>();
  /** the page read the file (the blank editor page never does: nothing of it is kept or saved) */
  ready = false;
  /** how many changes came back into this page as it loaded (src/data/kept.ts) */
  back = 0;
  constructor(private readonly name: FileName, private readonly post: string, private readonly tidy: (raw: object) => object) {}

  /** the file holds somebody else's changes that this page does not show */
  get behind(): boolean { return this.theirs !== null; }

  /** read: `text` the file's own ('' for none), `data` what the page goes on with. Returns it with the work to bring back */
  async read<T extends object>(text: string, data: T): Promise<T> {
    if (!__EDITOR__) return data;
    this.base = JSON.parse(JSON.stringify(data));
    this.theirs = null;
    if (import.meta.env.DEV) this.version = text ? await versionOf(text) : '';
    this.ready = true;
    const k = (await broughtBack())?.files[this.name];
    if (!k?.length) return data;
    this.back = k.length;
    return JSON.parse(JSON.stringify(layOver(k, data))) as T;
  }

  /** what this page has changed since it read or saved the file */
  changes(data: object): Change[] {
    const all = changesOf(this.base, bare(data));
    return this.noise.size ? all.filter((c) => { const n = this.noise.get(JSON.stringify(c.path)); return !n || !same(n.now, c.now); }) : all;
  }
  /** the data as it is with nothing edited: where it differs from the file (a field written another way), no change */
  untouched(data: object): void { this.noise = new Map(JSON.parse(JSON.stringify(changesOf(this.base, bare(data)).map((c) => [JSON.stringify(c.path), c]))) as [string, Change][]); }

  /** what of some changes the file as this page read it has changed too */
  clashes(c: Change[]): Change[] { return clashesOf(c, this.theirs ?? this.base); }

  /** saved elsewhere (a static build: this browser) */
  settled(data: object): void { this.base = JSON.parse(JSON.stringify(bare(data))); }

  /** saved into the repository, onto whatever is there now */
  async write(data: object, ask: AskClash): Promise<void> {
    const mine = JSON.parse(JSON.stringify(bare(data))) as object;
    let changes = this.changes(mine);
    if (!changes.length) return;
    if (this.version === '?') throw new NotSaved('this address cannot save. Open the editor at localhost');
    for (let turn = 0; turn < 6; turn++) {
      let out: unknown = mine;
      if (this.theirs) {
        const clash = clashesOf(changes, this.theirs);
        if (clash.length) {
          const keep = await ask(clash);
          if (!keep) throw new NotSaved('left as it was. Your changes are still here');
          const drop = new Set(clash.filter((c) => !keep.includes(c)));
          changes = changes.filter((c) => !drop.has(c));
        }
        out = layOver(changes, this.theirs);
      }
      const body = JSON.stringify({ ...(out as object), savedAt: Date.now() }, null, 1) + '\n';
      let r: Response;
      try {
        r = await fetch(this.post, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-onto': this.version }, body });
      } catch { throw new NotSaved('the dev server did not answer. Your changes are still here, and kept in this browser'); }
      if (r.ok) {
        this.version = await versionOf(body);
        this.theirs = this.theirs && changesOf(mine, out).length ? out : null;
        this.base = mine;
        return;
      }
      if (r.status !== 409) throw new NotSaved(`the dev server said ${r.status}: ${(await r.text()).slice(0, 160)}`);
      const text = await (await fetch(`${import.meta.env.BASE_URL}edits/${this.name}.json`, { cache: 'no-store' })).text();
      this.version = await versionOf(text);
      this.theirs = bare(this.tidy(JSON.parse(text) as object));
    }
    throw new NotSaved('the file changes again and again. Try once more in a moment');
  }
}
