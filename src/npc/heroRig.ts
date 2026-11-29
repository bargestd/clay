// The main character's painted skin weights (Kobina, 18 Nov 2026: "let's build a character rigging and posing tools for
// the full character editing modal"): which bones move each of his vertices, and by how much, where the People
// window's Rig mode has painted them otherwise than his pack has them (tools/npc/hero/build.py). Kept as a patch a level
// of his model: the changed vertices' numbers and their four bones and four shares, as base64 in the world edits'
// settings (`rig`: w0 his full level, w1 his light one, made from the full one's by the editor when it paints). A
// patch names the level it was made on (its vertices, and a sum of where the first of them stand): a pack built again
// with other vertices is left as it is, and the editor says so.
//
// Cost: in the game, once when his model loads and only where something was painted: the patch read (base64, about
// 13 characters a changed vertex) and its bytes written over the fetched ones before they are sent to the GPU. Nothing
// a frame, no memory kept. The editor keeps each level's weights as packed (8 bytes a vertex) to paint from and undo to.

/** what the settings hold: a patch a level, base64 (missing: as packed) */
export interface HeroWeightsSaved { w0?: string; w1?: string }

/** a level's weights as drawn: `si` four bones a vertex, `sw` four shares (of 255); `touch` after they change */
export interface WeightsView { level: number; nv: number; sig: number; si: Uint8Array; sw: Uint8Array; baseSi: Uint8Array; baseSw: Uint8Array; touch(): void }

let saved: HeroWeightsSaved = {};
/** the editor keeps what is drawn, to change it again (the game applies a patch once and keeps nothing) */
let retain = false;
const views = new Set<WeightsView>();
const waiting = new Set<{ level: number; nv: number; sig: number; si: Uint8Array; sw: Uint8Array; touch(): void }>();
const fns = new Set<() => void>();
/** levels whose saved patch was made on another pack (the editor's warning) */
export const staleWeights = new Set<number>();

/** the editor: keep each level's weights as packed, so a patch can be taken off and put on again */
export function retainHeroWeights(): void { retain = true; }

/** told when his weights change (returns the way to stop) */
export function onHeroWeights(f: () => void): () => void { fns.add(f); return () => { fns.delete(f); }; }

/** a level's mark: its vertices and a sum over where the first of them stand (a pack built again has another) */
export function weightsSig(nv: number, pos: Float32Array): number {
  const b = new Uint8Array(pos.buffer, pos.byteOffset, Math.min(pos.byteLength, 4096));
  let h = (2166136261 ^ nv) >>> 0;
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) >>> 0;
  return h;
}

function fromB64(s: string): Uint8Array {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** a patch read: its level's mark and the changed vertices; null where it is not one */
export function readPatch(s: string | undefined): { nv: number; sig: number; n: number; at(k: number): number; si: Uint8Array; sw: Uint8Array } | null {
  if (!s) return null;
  try {
    const b = fromB64(s), dv = new DataView(b.buffer);
    if (b.length < 12) return null;
    const nv = dv.getUint32(0, true), sig = dv.getUint32(4, true), n = dv.getUint32(8, true), wide = nv > 65535, iw = wide ? 4 : 2;
    if (b.length !== 12 + n * (iw + 8)) return null;
    const o = 12 + n * iw;
    return { nv, sig, n, at: (k) => (wide ? dv.getUint32(12 + k * 4, true) : dv.getUint16(12 + k * 2, true)), si: b.subarray(o, o + n * 4), sw: b.subarray(o + n * 4, o + n * 8) };
  } catch { return null; }
}

/** the patch that makes `base` into `now` (the vertices any of whose eight bytes differ); '' where nothing does */
export function makePatch(nv: number, sig: number, baseSi: Uint8Array, baseSw: Uint8Array, si: Uint8Array, sw: Uint8Array): string {
  const ids: number[] = [];
  for (let v = 0; v < nv; v++) {
    const o = v * 4;
    if (si[o] !== baseSi[o] || si[o + 1] !== baseSi[o + 1] || si[o + 2] !== baseSi[o + 2] || si[o + 3] !== baseSi[o + 3]
      || sw[o] !== baseSw[o] || sw[o + 1] !== baseSw[o + 1] || sw[o + 2] !== baseSw[o + 2] || sw[o + 3] !== baseSw[o + 3]) ids.push(v);
  }
  if (!ids.length) return '';
  const wide = nv > 65535, iw = wide ? 4 : 2, n = ids.length;
  const b = new Uint8Array(12 + n * (iw + 8)), dv = new DataView(b.buffer);
  dv.setUint32(0, nv, true); dv.setUint32(4, sig, true); dv.setUint32(8, n, true);
  const o = 12 + n * iw;
  ids.forEach((v, k) => {
    if (wide) dv.setUint32(12 + k * 4, v, true); else dv.setUint16(12 + k * 2, v, true);
    b.set(si.subarray(v * 4, v * 4 + 4), o + k * 4);
    b.set(sw.subarray(v * 4, v * 4 + 4), o + n * 4 + k * 4);
  });
  return toB64(b);
}

/** a level's saved patch written over its weights (true: it was; false: none, or one made on another pack) */
function put(level: number, nv: number, sig: number, si: Uint8Array, sw: Uint8Array): boolean {
  const p = readPatch(level === 0 ? saved.w0 : saved.w1);
  staleWeights.delete(level);
  if (!p) return false;
  if (p.nv !== nv || p.sig !== sig) { staleWeights.add(level); return false; }
  for (let k = 0; k < p.n; k++) {
    const v = p.at(k);
    if (v >= nv) continue;
    si.set(p.si.subarray(k * 4, k * 4 + 4), v * 4);
    sw.set(p.sw.subarray(k * 4, k * 4 + 4), v * 4);
  }
  return true;
}

/** his weights as saved (the world edits' settings.rig, or the editor's row as it changes): every level drawn is made
 *  again from its pack's and the patch */
export function setHeroWeights(s: unknown): void {
  const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
  const next: HeroWeightsSaved = { w0: typeof o.w0 === 'string' ? o.w0 : undefined, w1: typeof o.w1 === 'string' ? o.w1 : undefined };
  const same = next.w0 === saved.w0 && next.w1 === saved.w1;
  saved = next;
  // (the game's model, loaded before the settings were: patched now, once)
  for (const w of waiting) { if (put(w.level, w.nv, w.sig, w.si, w.sw)) w.touch(); }
  waiting.clear();
  if (same) return;
  for (const v of views) {
    v.si.set(v.baseSi);
    v.sw.set(v.baseSw);
    put(v.level, v.nv, v.sig, v.si, v.sw);
    v.touch();
  }
  for (const f of fns) f();
}

/** a level of his model, just fetched (src/npc/hero.ts): its weights patched as saved. In the editor it is kept, to be
 *  painted and patched again; returns the way to let it go */
export function attachHeroWeights(level: number, nv: number, pos: Float32Array, si: Uint8Array, sw: Uint8Array, touch: () => void): () => void {
  const sig = weightsSig(nv, pos);
  if (!retain) {
    // (nothing saved yet: the settings may come after the model; patched when they do)
    if (!saved.w0 && !saved.w1) { const w = { level, nv, sig, si, sw, touch }; waiting.add(w); return () => { waiting.delete(w); }; }
    put(level, nv, sig, si, sw);
    return () => {};
  }
  const v: WeightsView = { level, nv, sig, si, sw, baseSi: si.slice(), baseSw: sw.slice(), touch };
  put(level, nv, sig, si, sw);
  views.add(v);
  return () => { views.delete(v); };
}

/** the levels drawn now (the editor's: the People window's and the game's own) */
export const heroWeightViews = (): ReadonlySet<WeightsView> => views;
