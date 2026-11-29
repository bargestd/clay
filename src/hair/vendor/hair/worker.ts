// ACCRA: his `/// <reference lib="webworker" />` removed here (29 Nov 2026): in Accra's one program it made every global key and mouse event a plain Event (74 type errors); this file needs nothing from that lib
import { setHeadField } from '../head/headSdf';
import { setScalpConfig, type ScalpConfig } from '../head/scalp';
import { SdfGrid } from '../head/sdfGrid';
import type { CardMeshData } from './cards';
import { buildHair, growGuides, scalpCandidates, type GuideSet, type ScalpCandidates } from './generate';
import { applyGroom, cloneGuide, guideLines, type GroomOp, type GuideLines } from './groom';
import { resolveStyle, type StyleSettings } from './settings';
import type { HairStyle } from './style';
import { styleById } from './styles';

/** The head's distance field, as plain data so it can be posted to the worker. */
export interface FieldData {
  min: [number, number, number];
  cell: number;
  dims: [number, number, number];
  values: Float32Array;
}

export type WorkerRequest =
  | { type: 'init'; positions: Float32Array; field: FieldData }
  | { type: 'generate'; id: number; styleId: string; scalp: ScalpConfig; edits: GroomOp[]; settings?: StyleSettings };

export interface GenerateResponse {
  id: number;
  styleId: string;
  lods?: CardMeshData[];
  guides?: number;
  lines?: GuideLines;
  millis?: number;
  error?: string;
}

let positions: Float32Array | null = null;
let scalp: ScalpCandidates | null = null;
let scalpKey = '';

/**
 * Grown guides per style (most recently used last), and the groomed copy with the ids
 * of the edits already applied to it: a new edit only applies itself, while undo or a
 * different edit list replays from the grown guides.
 */
interface StyleState {
  base: GuideSet;
  current: GuideSet;
  applied: number[];
}
const states = new Map<string, StyleState>();
const MAX_STATES = 4;

const cloneSet = (s: GuideSet): GuideSet => ({ guides: s.guides.map(cloneGuide), lodCounts: s.lodCounts });

function stateFor(key: string, style: HairStyle): StyleState {
  let st = states.get(key);
  if (st) states.delete(key);
  else {
    const base = growGuides(style, scalp!);
    st = { base, current: cloneSet(base), applied: [] };
    while (states.size >= MAX_STATES) states.delete(states.keys().next().value!);
  }
  states.set(key, st);
  return st;
}

/** Hair generation runs off the main thread so the viewer keeps rendering. */
self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    positions = msg.positions;
    const f = msg.field;
    setHeadField(new SdfGrid(f.min, f.cell, f.dims, f.values));
    return;
  }
  const { id, styleId, edits } = msg;
  try {
    const t0 = performance.now();
    const baseStyle = styleById(styleId);
    if (!baseStyle) throw new Error(`unknown style ${styleId}`);
    if (!positions) throw new Error('worker not initialized');
    const key = JSON.stringify(msg.scalp);
    if (key !== scalpKey || !scalp) {
      setScalpConfig(msg.scalp);
      scalp = scalpCandidates(positions);
      scalpKey = key;
      states.clear();
    }
    // Settings (fade, texture, part, razor lines) change what grows, so they key the cache too.
    const style = resolveStyle(baseStyle, msg.settings);
    const st = stateFor(`${styleId}|${JSON.stringify(msg.settings ?? {})}`, style);
    const isExtension = edits.length >= st.applied.length && st.applied.every((v, i) => edits[i].id === v);
    if (isExtension) applyGroom(st.current.guides, edits.slice(st.applied.length));
    else {
      st.current = cloneSet(st.base);
      applyGroom(st.current.guides, edits);
    }
    st.applied = edits.map((op) => op.id);
    const lods = buildHair(style, st.current);
    const lines = guideLines(st.current.guides);
    const transfer: ArrayBuffer[] = [];
    for (const l of lods) {
      for (const a of [l.position, l.normal, l.tangent, l.uv, l.data, l.swing, l.held, l.ride, l.rest, l.index, l.centroids, l.ranges, l.layers]) transfer.push(a.buffer as ArrayBuffer);
    }
    for (const a of Object.values(lines)) transfer.push((a as Float32Array).buffer as ArrayBuffer);
    const res: GenerateResponse = { id, styleId, lods, lines, guides: st.current.guides.length, millis: performance.now() - t0 };
    (self as unknown as Worker).postMessage(res, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, styleId, error: String(err) } satisfies GenerateResponse);
  }
};
