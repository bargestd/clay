// The names of Fly-to in the worker: what each entry is stays here, its names and the ranking are in Rust (wasm/accra-search), handed over once as one text.
import { Names } from '../wasm/search/accra_search.js';
import { GROUP, norm, type SearchHit, type SearchItem } from './engine';

export class SearchIndex {
  private readonly names = new Names();
  /** by the number Rust knows them under */
  private items: SearchItem[] = [];

  /** more of them; `instead`: in place of a kind's earlier ones. One entry a name and kind, but a fuel station is one each, however many share a name */
  add(list: readonly SearchItem[], instead?: number): void {
    if (instead !== undefined) this.items = Array.from(this.names.without(instead), (i) => this.items[i]);
    if (!list.length) return;
    const text = list.map((i) => [i.name, ...(i.also ?? []), ...(i.words ?? [])].map(norm).join('\t')).join('\n');
    this.names.add(text, Uint8Array.from(list, (i) => i.group), Float64Array.from(list, (i) => i.x), Float64Array.from(list, (i) => i.y),
      Uint8Array.from(list, (i) => Math.min(255, i.name.length)), Uint8Array.from(list, (i) => +(i.group === GROUP.fuel)));
    this.items.push(...list);
  }

  get size(): number { return this.names.size; }

  /** the best `limit` matches for `query`, best first; `x, y` is the camera (local metres) */
  search(query: string, x: number, y: number, limit = 60): SearchHit[] {
    const r = this.names.search(norm(query), x, y, limit), out: SearchHit[] = [];
    for (let k = 0; k < r.length; k += 3) {
      const { also, words: _, ...i } = this.items[r[k]], form = r[k + 2];
      out.push({ ...i, tier: r[k + 1], ...(form > 0 && form <= (also?.length ?? 0) ? { as: also![form - 1] } : {}) });
    }
    return out;
  }
}
