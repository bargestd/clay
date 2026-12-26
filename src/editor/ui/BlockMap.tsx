// The Blocks window's map: the whole city, north up, with the 500 m grid of blocks over it, where the camera is and
// which way it looks, and the blocks picked (filled), isolated (outlined) and edited (a dot). Only the city is drawn:
// the grid's corners outside the city's data cannot be picked and are cut out, so the map is the city's own shape on
// the window's backdrop. A click picks a block, Ctrl/⌘-click adds or takes one away, Shift-click picks the range from
// the block clicked before (clickBlock), Ctrl/⌘-drag adds a rectangle (never Shift: CLAUDE.md "Editor input"), a double-click isolates the block and flies
// there; a drag moves the map and the wheel zooms it. Hovering a block outlines it in the view as well. The window
// works it through `api` (its toolbox and keys).
// The map itself is one image painted in the editor's worker (src/gen/mapPainter.ts); this draws it with the grid and
// marks on a 2D canvas, again only when something it shows changed (the camera is looked at four times a second).
import { useCallback, useEffect, useRef, useState, type MouseEvent as RMouseEvent, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react';
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { cityMap } from '../blockData';
import { blockAt, blockBounds, blockPickable, cityRegions, clickBlock, hoverBlock } from '../modules/blocks';
import { blockLabel, blockOwnLabel, isLocked } from '../blockMeta';
import { useTools } from '../tools';

export { blockPlace } from '../blockMeta';

const MIN_MPP = 4, MAX_MPP = 120;
/** a block's width on the map when it opens: wide enough for the blocks' names */
const OPEN_BLOCK_PX = 48;

/** what a block's edits come to, in a few words ('' for none) */
export function blockEditsLine(key: string): string {
  const e = host().worldEdits.data.blocks[key];
  if (!e) return '';
  const nb = Object.keys(e.buildings ?? {}).length, np = (e.plants?.added?.length ?? 0) + (e.plants?.removed?.length ?? 0);
  const parts: string[] = [];
  if (nb) parts.push(`${nb} building${nb === 1 ? '' : 's'}`);
  if (np) parts.push(`${np} plant change${np === 1 ? '' : 's'}`);
  return parts.join(', ');
}

/** what the window does to the map */
export interface BlockMapApi {
  /** zoom about the middle: below 1 in, above 1 out */
  zoom(f: number): void;
  /** the whole city */
  fit(): void;
  /** these blocks in the middle (zoomed in to them when they are small on the map) */
  centreOn(keys: string[]): void;
}

interface View { cx: number; cy: number; mpp: number }

/** a small lock on the map, its top left at x, y */
function padlock(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillRect(x, y + 4, 8, 5.5);
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x + 4, y + 4, 2.4, Math.PI, 0); ctx.stroke();
}

export function BlockMap({ api, follow, onFollow, onHover, onIsolate }: {
  api: MutableRefObject<BlockMapApi | null>;
  follow: boolean;
  onFollow: (on: boolean) => void;
  onHover?: (key: string | null) => void;
  onIsolate?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const view = useRef<View | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean; box: boolean; cx: number; cy: number; ex: number; ey: number } | null>(null);
  const camKey = useRef('');
  /** `follow` as it is now: a pan or zoom stops it before the state that says so has come back round */
  const following = useRef(follow);
  following.current = follow;
  const unfollow = useCallback(() => { following.current = false; onFollow(false); }, [onFollow]);
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const dirty = useEditor((s) => s.dirty);
  const isolate = useEditor((s) => s.isolate);
  const version = useTools((s) => s.blocksVersion);

  useEffect(() => { let live = true; void cityMap().then((m) => { if (live) setImg(m); }); return () => { live = false; }; }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.floor(el.clientWidth), h: Math.floor(el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { onHover?.(hover); }, [hover, onHover]);

  const camera = () => {
    const c = host().camera, d = c.getWorldDirection(DIR);
    return { x: c.position.x, y: -c.position.z, dx: d.x, dy: -d.z };
  };

  const draw = useCallback(() => {
    const cv = canvas.current;
    if (!cv || !size.w || !size.h) return;
    const h = host(), f = h.frame, [X0, Y0, X1, Y1] = f.detail;
    const dpr = Math.min(2, devicePixelRatio || 1), W = size.w, H = size.h;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const cam = camera();
    const v = (view.current ??= { cx: cam.x, cy: cam.y, mpp: f.chunk / OPEN_BLOCK_PX });
    if (following.current) { v.cx = cam.x; v.cy = cam.y; }
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = (x: number) => (x - v.cx) / v.mpp + W / 2, sy = (y: number) => -(y - v.cy) / v.mpp + H / 2;
    // only the city: everything below is drawn inside its rectangles, and the grid's other corners are left out
    ctx.save();
    ctx.beginPath();
    for (const r of cityRegions()) ctx.rect(sx(r[0]), sy(r[3]), (r[2] - r[0]) / v.mpp, (r[3] - r[1]) / v.mpp);
    ctx.fillStyle = '#20242a';
    ctx.fill();
    ctx.clip();
    if (img) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, sx(X0), sy(Y1), (X1 - X0) / v.mpp, (Y1 - Y0) / v.mpp);
    }
    // the grid (every block when they are big enough to aim at, else every pack of them), light on a dark edge so it
    // reads over the city and the sea alike
    const bpx = f.chunk / v.mpp, step = bpx >= 7 ? 1 : f.chunksPerPack;
    ctx.beginPath();
    for (let i = 0; i <= f.chunksX; i += step) { const x = Math.round(sx(X0 + i * f.chunk)) + 0.5; ctx.moveTo(x, sy(Y1)); ctx.lineTo(x, sy(Y0)); }
    for (let j = 0; j <= f.chunksY; j += step) { const y = Math.round(sy(Y0 + j * f.chunk)) + 0.5; ctx.moveTo(sx(X0), y); ctx.lineTo(sx(X1), y); }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    const rect = (k: string) => { const [x0, y0, x1, y1] = blockBounds(k); return [sx(x0), sy(y1), (x1 - x0) / v.mpp, (y1 - y0) / v.mpp] as const; };
    // locked blocks: hatched
    const all = h.worldEdits.data.blocks;
    ctx.strokeStyle = 'rgba(20,20,24,0.55)'; ctx.lineWidth = 1;
    for (const k of Object.keys(all)) {
      if (!all[k].locked) continue;
      const [x, y, w, hh] = rect(k);
      ctx.fillStyle = 'rgba(20,20,24,0.35)'; ctx.fillRect(x, y, w, hh);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip(); ctx.beginPath();
      for (let d = -hh; d < w; d += 6) { ctx.moveTo(x + d, y + hh); ctx.lineTo(x + d + hh, y); }
      ctx.stroke(); ctx.restore();
    }
    // the blocks' names: every block's when they are big enough, else only those named in the editor; and the locks
    const i0 = Math.max(0, Math.floor((v.cx - (W / 2) * v.mpp - X0) / f.chunk)), i1 = Math.min(f.chunksX - 1, Math.floor((v.cx + (W / 2) * v.mpp - X0) / f.chunk));
    const j0 = Math.max(0, Math.floor((v.cy - (H / 2) * v.mpp - Y0) / f.chunk)), j1 = Math.min(f.chunksY - 1, Math.floor((v.cy + (H / 2) * v.mpp - Y0) / f.chunk));
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 3;
    ctx.textBaseline = 'top';
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = `${i},${j}`;
      if (!blockPickable(k)) continue;
      const own = blockOwnLabel(k), locked = all[k]?.locked === true;
      const x = sx(X0 + i * f.chunk) + 4, y = sy(Y0 + (j + 1) * f.chunk) + 3;
      if (bpx >= 46) {
        ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.92)';
        ctx.fillText(clip(ctx, blockLabel(k), bpx - 8), x, y);
        ctx.font = '10px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText(k, x, y + 13);
        if (locked) padlock(ctx, x + ctx.measureText(k).width + 7, y + 13);
      } else if (bpx >= 16 && (own || locked)) {
        ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.9)';
        if (locked) padlock(ctx, x - 2, y);
        ctx.fillText(own, locked ? x + 9 : x - 2, y - 1);
      }
    }
    ctx.shadowBlur = 0;
    // edited blocks: a dot
    ctx.fillStyle = '#ffd24a';
    for (const k of Object.keys(all)) {
      if (!blockEditsLine(k)) continue;
      const [x, y, w, hh] = rect(k);
      ctx.beginPath(); ctx.arc(x + w / 2, y + hh / 2, Math.max(2, Math.min(5, w / 6)), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,104,8,0.38)';
    for (const k of blocks) { const [x, y, w, hh] = rect(k); ctx.fillRect(x, y, w, hh); }
    ctx.strokeStyle = '#f06808';
    ctx.lineWidth = 2;
    for (const k of isolated) { const [x, y, w, hh] = rect(k); ctx.strokeRect(x + 1, y + 1, w - 2, hh - 2); }
    if (hover) { const [x, y, w, hh] = rect(hover); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, hh - 1.5); }
    ctx.restore();
    // the rectangle being dragged out
    const d = drag.current;
    if (d && d.box && d.moved) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(d.x, d.ex) + 0.5, Math.min(d.y, d.ey) + 0.5, Math.abs(d.ex - d.x), Math.abs(d.ey - d.y));
      ctx.setLineDash([]);
    }
    // the camera: a dot and the way it looks
    const px = sx(cam.x), py = sy(cam.y), n = Math.hypot(cam.dx, cam.dy) || 1, ux = cam.dx / n, uy = -cam.dy / n;
    ctx.fillStyle = 'rgba(127,168,201,0.35)';
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.lineTo(px + (ux * 0.94 - uy * 0.34) * 34, py + (uy * 0.94 + ux * 0.34) * 34);
    ctx.lineTo(px + (ux * 0.94 + uy * 0.34) * 34, py + (uy * 0.94 - ux * 0.34) * 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fa8c9'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    camKey.current = `${Math.round(cam.x / v.mpp)},${Math.round(cam.y / v.mpp)},${Math.round(Math.atan2(cam.dy, cam.dx) * 20)}`;
  }, [img, size, blocks, isolated, dirty, hover, follow, version]);

  useEffect(() => { draw(); }, [draw]);
  // the camera moves under the map: redraw when it has moved a pixel or turned
  useEffect(() => {
    const t = setInterval(() => {
      const cam = camera(), v = view.current;
      if (!v) return;
      const k = `${Math.round(cam.x / v.mpp)},${Math.round(cam.y / v.mpp)},${Math.round(Math.atan2(cam.dy, cam.dx) * 20)}`;
      if (k !== camKey.current) draw();
    }, 250);
    return () => clearInterval(t);
  }, [draw]);
  // the 3D outline goes with the hover
  useEffect(() => { hoverBlock(hover); }, [hover]);
  useEffect(() => () => hoverBlock(null), []);

  // what the window's toolbox and keys do
  useEffect(() => {
    api.current = {
      zoom: (k) => {
        const v = view.current;
        if (!v) return;
        v.mpp = Math.min(MAX_MPP, Math.max(MIN_MPP, v.mpp * k));
        draw();
      },
      fit: () => {
        const f = host().frame, [X0, Y0, X1, Y1] = f.detail;
        if (!size.w || !size.h) return;
        view.current = { cx: (X0 + X1) / 2, cy: (Y0 + Y1) / 2, mpp: Math.min(MAX_MPP, Math.max((X1 - X0) / size.w, (Y1 - Y0) / size.h) * 1.02) };
        unfollow();
        draw();
      },
      centreOn: (keys) => {
        if (!keys.length || !size.w) return;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const k of keys) { const b = blockBounds(k); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
        const v = (view.current ??= { cx: 0, cy: 0, mpp: host().frame.chunk / OPEN_BLOCK_PX });
        v.cx = (x0 + x1) / 2; v.cy = (y0 + y1) / 2;
        // in to them while they are small, never out
        v.mpp = Math.max(MIN_MPP, Math.min(v.mpp, Math.max((x1 - x0) / (size.w * 0.6), (y1 - y0) / (size.h * 0.6), host().frame.chunk / OPEN_BLOCK_PX)));
        unfollow();
        draw();
      },
    };
    return () => { api.current = null; };
  }, [api, draw, size, unfollow]);

  // the wheel zooms about the pointer (a listener of its own: React's is passive and cannot stop the page scrolling)
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      if (!v) return;
      const r = cv.getBoundingClientRect(), mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2;
      const wx = v.cx + mx * v.mpp, wy = v.cy - my * v.mpp;
      v.mpp = Math.min(MAX_MPP, Math.max(MIN_MPP, v.mpp * Math.exp(e.deltaY * 0.0015)));
      v.cx = wx - mx * v.mpp; v.cy = wy + my * v.mpp;
      unfollow();
      draw();
    };
    cv.addEventListener('wheel', wheel, { passive: false });
    return () => cv.removeEventListener('wheel', wheel);
  }, [draw, unfollow]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect(), v = view.current!;
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    return { mx, my, x: v.cx + (mx - r.width / 2) * v.mpp, y: v.cy - (my - r.height / 2) * v.mpp };
  };
  const pickableAt = (x: number, y: number) => { const k = blockAt(x, y); return blockPickable(k) ? k : null; };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !view.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    drag.current = { x: p.mx, y: p.my, ex: p.mx, ey: p.my, moved: false, box: e.ctrlKey || e.metaKey, cx: view.current.cx, cy: view.current.cy };
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!view.current) return;
    const p = local(e), d = drag.current, v = view.current;
    if (!d) { setHover(pickableAt(p.x, p.y)); return; }
    d.ex = p.mx; d.ey = p.my;
    if (!d.moved && Math.hypot(p.mx - d.x, p.my - d.y) < 4) return;
    if (!d.moved && !d.box) setPanning(true);
    d.moved = true;
    if (!d.box) { v.cx = d.cx - (p.mx - d.x) * v.mpp; v.cy = d.cy + (p.my - d.y) * v.mpp; unfollow(); }
    draw();
  };
  const onUp = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current, v = view.current;
    drag.current = null;
    setPanning(false);
    if (!d || !v) return;
    const p = local(e);
    if (!d.moved) { clickBlock(blockAt(p.x, p.y), e.shiftKey, e.ctrlKey || e.metaKey); return; }
    if (d.box) {
      // the blocks the rectangle touches
      const r = canvas.current!.getBoundingClientRect();
      const ax = v.cx + (Math.min(d.x, d.ex) - r.width / 2) * v.mpp, bx = v.cx + (Math.max(d.x, d.ex) - r.width / 2) * v.mpp;
      const ay = v.cy - (Math.max(d.y, d.ey) - r.height / 2) * v.mpp, by = v.cy - (Math.min(d.y, d.ey) - r.height / 2) * v.mpp;
      const f = host().frame, keys: string[] = [];
      const i0 = Math.max(0, Math.floor((ax - f.detail[0]) / f.chunk)), i1 = Math.min(f.chunksX - 1, Math.floor((bx - f.detail[0]) / f.chunk));
      const j0 = Math.max(0, Math.floor((ay - f.detail[1]) / f.chunk)), j1 = Math.min(f.chunksY - 1, Math.floor((by - f.detail[1]) / f.chunk));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = `${i},${j}`; if (blockPickable(k)) keys.push(k); }
      const s = useEditor.getState(), cur = new Set(s.blocks);
      s.setBlocks([...s.blocks, ...keys.filter((k) => !cur.has(k))]);
    }
    draw();
  };
  const onDouble = (e: RMouseEvent<HTMLCanvasElement>) => {
    const p = local(e), k = pickableAt(p.x, p.y);
    if (!k) return;
    useEditor.getState().setBlocks([k]);
    if (isLocked(k)) { useEditor.getState().setStatus('That block is locked: unlock it to edit it'); return; }
    isolate([k]);
    onIsolate?.();
  };

  return (
    <div className="bgrid-map" ref={wrap}>
      <canvas
        ref={canvas}
        style={{ cursor: panning ? 'grabbing' : hover ? 'pointer' : 'grab' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => { if (!drag.current) setHover(null); }}
        onDoubleClick={onDouble}
        onContextMenu={(e) => e.preventDefault()}
      />
      {!img && <div className="bgrid-wait">Painting the map…</div>}
    </div>
  );
}

const DIR = new THREE.Vector3();

/** `text` cut to fit `w` pixels */
function clip(ctx: CanvasRenderingContext2D, text: string, w: number): string {
  if (ctx.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}
