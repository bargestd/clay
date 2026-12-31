// The live road preview (Kobina, 4 Dec 2026: "when I make an edit I can't see it live ... if we're rendering all things
// from data, why can't I preview the road edit before saving ... meanwhile I see curbs, walls, even building edits
// live"). The city's roads are the pipeline's roads stage's (pipeline roads.py: the carriageways, junctions, kerbs,
// sidewalks, drains, markings, bridges, furniture), so a change to one is laid out by that stage. On the dev server it
// now runs on the roads round each edit as soon as the edit is made, before Save (tools/roads/live/serve.py, reached
// through tools/vite.roadlive.ts): the same code as the bake, on a window round the edit, its chunks compared with the
// live ones and those that differ written as road packs. The chunks it changes read their road data from those packs
// (the gen worker's roadLive), every other chunk from the live packs. Until a preview is in, the edits' ghosts show
// (src/editor/modules/cityRoads.tsx); once it is, they go. Save still bakes: the walls, the lane graph and the packs
// the game ships follow from that.
//
// Every TICK the edits on the page (the city edits whole, and the bridges drawn in the editor) are compared with the
// last seen; once they have stood SETTLE ms (a drag ended), they are sent. A newer document stops the answer to an older
// one. The edits as the page loaded them (the saved files) are not sent: the preview's server (1.2 GB, one a machine,
// which every session's dev server could ask for) starts with the first edit. Nothing runs where the dev server has no
// /__roadlive (a static build).
import { useEditor } from '@sculptor/state/store';
import type { LayerKind } from '../workers/protocol';
import { host } from './host';
import { bakedEdit } from '../roads/cityLook';
import { SERVED } from '../core/served';

const TICK = 300;
const SETTLE = 400;
const KINDS: LayerKind[] = ['roads', 'detail'];

let started = false;
let on = false;
/** the first document seen (the edits as loaded) is taken as sent */
let based = false;
let lastBody = '', lastChange = 0, sent = '', seq = 0;
let ctrl: AbortController | null = null;
/** the chunks a preview holds now ("ci,cj" -> its pack's URL) */
let current = new Map<string, string>();
/** the document the chunks on screen are for, once all of it is in */
let shown = '';
const subs = new Set<() => void>();

/** called when what the preview shows changes (the ghosts follow it) */
export function onRoadLive(f: () => void): () => void { subs.add(f); return () => subs.delete(f); }
const tell = () => { for (const f of subs) f(); };

/** whether the roads on screen are the edits as they are on the page now (their ghosts can go) */
export function roadLiveCurrent(): boolean {
  return on && shown !== '' && shown === lastBody && ctrl === null;
}

/** the edits the roads stage reads, as the page has them */
function body(): string {
  const h = host();
  const bridges = (h.worldEdits.data.bridges ?? []).filter((b) => !String(b.id).startsWith('city-'));
  // (a look is read at run time, src/roads/cityLook.ts: a slider of it lays nothing out again)
  const city = { ...h.cityEdits.data, roads: h.cityEdits.data.roads.map(bakedEdit).filter((r) => r !== null) };
  return JSON.stringify({ city, bridges });
}

const say = (s: string) => useEditor.getState().setStatus(s);

/** the preview starts asking (once; on the dev server only) */
export function startRoadLive(): void {
  if (started || !SERVED) return;
  started = true;
  fetch('/__roadlive', { cache: 'no-store' }).then((r) => r.ok ? r.json() as Promise<{ state: string }> : null).then((s) => {
    if (!s) return;
    on = true;
    setInterval(tick, TICK);
  }).catch(() => { /* no endpoint: no preview */ });
}

function tick(): void {
  let b: string;
  try { b = body(); } catch { return; }      // (no editor yet)
  const now = performance.now();
  if (!based) { based = true; lastBody = sent = b; return; }
  if (b !== lastBody) {
    const was = roadLiveCurrent();
    lastBody = b; lastChange = now;
    if (was) tell();                        // (the ghosts come back until the new one is in)
    return;
  }
  if (b !== sent && now - lastChange >= SETTLE) void send(b);
}

async function send(b: string): Promise<void> {
  sent = b;
  const me = ++seq;
  ctrl?.abort();
  const c = new AbortController();
  ctrl = c;
  const t0 = performance.now();
  let done = false;
  try {
    const r = await fetch('/__roadlive', { method: 'POST', body: b, signal: c.signal, headers: { 'Content-Type': 'application/json' } });
    if (!r.ok || !r.body) throw new Error(`${r.status} ${await r.text().catch(() => '')}`);
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim() || me !== seq) continue;
        const m = JSON.parse(line) as { partial?: boolean; ok?: boolean; superseded?: boolean; error?: string; chunks?: Record<string, string>; s?: number };
        if (m.partial && m.chunks) apply(m.chunks, false);
        else if (m.ok && m.chunks) {
          done = true;
          if (ctrl === c) ctrl = null;
          apply(m.chunks, true);
          shown = b;
          const n = Object.keys(m.chunks).length;
          say(n ? `Live roads: the edits laid out as the bake will, ${n} chunk${n === 1 ? '' : 's'} in ${((performance.now() - t0) / 1000).toFixed(1)} s (Save to keep them)`
            : 'Live roads: the roads on screen are the edits as they are');
          tell();
        } else if (m.error) say(`Live roads: ${m.error}`);
      }
    }
  } catch (e) {
    if (c.signal.aborted) return;
    console.warn('live roads', e);
    say(`Live roads: ${e instanceof Error ? e.message : String(e)}`);
    // (the dev server gone or restarting: asked again in a while; an answer that says what went wrong is not)
    setTimeout(() => { if (me === seq && sent === b) sent = ''; }, 5000);
  } finally {
    if (ctrl === c) ctrl = null;
    if (!done && me === seq) tell();
  }
}

/** the chunks of a preview's answer into the workers, and those that changed made again (`whole`: chunks it leaves out
 *  go back to the live packs) */
function apply(chunks: Record<string, string>, whole: boolean): void {
  const next = whole ? new Map<string, string>() : new Map(current);
  for (const k in chunks) next.set(k, `/__roadlive/pack/${chunks[k]}`);
  const touched: string[] = [];
  for (const [k, v] of next) if (current.get(k) !== v) touched.push(k);
  if (whole) for (const k of current.keys()) if (!next.has(k)) touched.push(k);
  current = next;
  if (!touched.length) return;
  const h = host();
  h.pool.setRoadLive({ type: 'roadLive', chunks: Object.fromEntries(current) });
  for (const k of touched) refreshChunk(k);
}

function refreshChunk(k: string): void {
  const h = host(), [ci, cj] = k.split(',').map(Number), [x0, y0, x1, y1] = h.frame.chunkBounds(ci, cj);
  h.streaming.refresh(KINDS, x0 + 1, y0 + 1, x1 - 1, y1 - 1);
}

/** a bake's road packs are going live (src/editor/reloadCanvas.tsx reloadPacks, before it makes their chunks again):
 *  every chunk back on the live packs, and the edits sent again at the next tick (to be laid out against the new ones) */
export function dropRoadLive(): void {
  if (!on) return;
  ctrl?.abort(); ctrl = null; seq++;
  const had = [...current.keys()];
  current = new Map(); shown = ''; sent = '';
  if (!had.length) return;
  host().pool.setRoadLive({ type: 'roadLive', chunks: {} });
  for (const k of had) refreshChunk(k);
  tell();
}
