// The Blocks panel's map: the whole city, north up, with the 500 m grid of blocks over it, where the camera is and
// which way it looks, and the blocks picked (filled), isolated (outlined) and edited (a dot). A click picks a block,
// Shift-click adds or takes one away, Shift-drag picks a rectangle, a double-click isolates the block and flies there;
// a drag moves the map and the wheel zooms it. Hovering a block outlines it in the view as well.
// The map itself is one image painted in the editor's worker (src/gen/mapPainter.ts); this draws it with the grid and
// marks on a 2D canvas, again only when something it shows changed (the camera is looked at four times a second).
import { useCallback, useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { cityMap } from '../blockData';
import { blockAt, blockBounds, hoverBlock } from '../modules/blocks';
import { blockLabel, blockOwnLabel, isLocked } from '../blockMeta';
import { useTools } from '../tools';

export { blockPlace } from '../blockMeta';

const MIN_MPP = 4, MAX_MPP = 120;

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

interface View { cx: number; cy: number; mpp: number }

export function BlockMap({ onIsolate }: { onIsolate?: () => void } = {}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [size, setSize] = useState({ w: 280, h: 210 });
  const [hover, setHover] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const view = useRef<View | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean; shift: boolean; cx: number; cy: number; ex: number; ey: number } | null>(null);
  const camKey = useRef('');
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const dirty = useEditor((s) => s.dirty);
  const setBlocks = useEditor((s) => s.setBlocks);
  const isolate = useEditor((s) => s.isolate);
  const version = useTools((s) => s.blocksVersion);

  useEffect(() => { let live = true; void cityMap().then((m) => { if (live) setImg(m); }); return () => { live = false; }; }, []);

  // the canvas fills its box: four by three in a side dock, the dock's height in a wide one (editor.css)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(120, Math.floor(el.clientWidth)), h: Math.max(90, Math.floor(el.clientHeight)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const camera = () => {
    const c = host().camera, d = c.getWorldDirection(DIR);
    return { x: c.position.x, y: -c.position.z, dx: d.x, dy: -d.z };
  };

  const draw = useCallback(() => {
    const cv = canvas.current;
    if (!cv) return;
    const h = host(), f = h.frame, [X0, Y0, X1, Y1] = f.detail;
    const dpr = Math.min(2, devicePixelRatio || 1), W = size.w, H = size.h;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const cam = camera();
    const v = (view.current ??= { cx: cam.x, cy: cam.y, mpp: 500 / 24 });
    if (follow) { v.cx = cam.x; v.cy = cam.y; }
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#17191d';
    ctx.fillRect(0, 0, W, H);
    const sx = (x: number) => (x - v.cx) / v.mpp + W / 2, sy = (y: number) => -(y - v.cy) / v.mpp + H / 2;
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
      const k = `${i},${j}`, own = blockOwnLabel(k), locked = all[k]?.locked === true;
      const x = sx(X0 + i * f.chunk) + 4, y = sy(Y0 + (j + 1) * f.chunk) + 3;
      if (bpx >= 46) {
        ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.92)';
        ctx.fillText(clip(ctx, blockLabel(k), bpx - 8), x, y);
        ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText(locked ? `${k}  🔒` : k, x, y + 13);
      } else if (bpx >= 16 && (own || locked)) {
        ctx.font = '600 10px system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.9)';
        ctx.fillText(locked ? `🔒 ${own}` : own, x - 2, y - 1);
      }
    }
    ctx.shadowBlur = 0;
    // edited blocks: a dot
    ctx.fillStyle = '#ffd24a';
    for (const k of Object.keys(h.worldEdits.data.blocks)) {
      if (!blockEditsLine(k)) continue;
      const [x, y, w, hh] = rect(k);
      ctx.beginPath(); ctx.arc(x + w / 2, y + hh / 2, Math.max(2, Math.min(5, w / 6)), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,104,8,0.38)';
    for (const k of blocks) { const [x, y, w, hh] = rect(k); ctx.fillRect(x, y, w, hh); }
    ctx.strokeStyle = '#f06808';
    ctx.lineWidth = 2;
    for (const k of isolated) { const [x, y, w, hh] = rect(k); ctx.strokeRect(x + 1, y + 1, w - 2, hh - 2); }
    // the rectangle being dragged out
    const d = drag.current;
    if (d && d.shift && d.moved) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.strokeRect(Math.min(d.x, d.ex) + 0.5, Math.min(d.y, d.ey) + 0.5, Math.abs(d.ex - d.x), Math.abs(d.ey - d.y));
      ctx.setLineDash([]);
    }
    if (hover) { const [x, y, w, hh] = rect(hover); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, hh - 1.5); }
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
      setFollow(false);
      draw();
    };
    cv.addEventListener('wheel', wheel, { passive: false });
    return () => cv.removeEventListener('wheel', wheel);
  }, [draw]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect(), v = view.current!;
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    return { mx, my, x: v.cx + (mx - r.width / 2) * v.mpp, y: v.cy - (my - r.height / 2) * v.mpp };
  };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !view.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    drag.current = { x: p.mx, y: p.my, ex: p.mx, ey: p.my, moved: false, shift: e.shiftKey, cx: view.current.cx, cy: view.current.cy };
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const p = local(e), d = drag.current, v = view.current;
    if (!d || !v) { setHover(blockAt(p.x, p.y)); return; }
    d.ex = p.mx; d.ey = p.my;
    if (!d.moved && Math.hypot(p.mx - d.x, p.my - d.y) < 4) return;
    d.moved = true;
    if (!d.shift) { v.cx = d.cx - (p.mx - d.x) * v.mpp; v.cy = d.cy + (p.my - d.y) * v.mpp; setFollow(false); }
    draw();
  };
  const onUp = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current, v = view.current;
    drag.current = null;
    if (!d || !v) return;
    const p = local(e);
    if (!d.moved) {
      const k = blockAt(p.x, p.y);
      if (k) setBlocks([k], e.shiftKey);
      else if (!e.shiftKey) setBlocks([]);
      return;
    }
    if (d.shift) {
      // the blocks the rectangle touches
      const r = canvas.current!.getBoundingClientRect();
      const ax = v.cx + (Math.min(d.x, d.ex) - r.width / 2) * v.mpp, bx = v.cx + (Math.max(d.x, d.ex) - r.width / 2) * v.mpp;
      const ay = v.cy - (Math.max(d.y, d.ey) - r.height / 2) * v.mpp, by = v.cy - (Math.min(d.y, d.ey) - r.height / 2) * v.mpp;
      const f = host().frame, keys: string[] = [];
      const i0 = Math.max(0, Math.floor((ax - f.detail[0]) / f.chunk)), i1 = Math.min(f.chunksX - 1, Math.floor((bx - f.detail[0]) / f.chunk));
      const j0 = Math.max(0, Math.floor((ay - f.detail[1]) / f.chunk)), j1 = Math.min(f.chunksY - 1, Math.floor((by - f.detail[1]) / f.chunk));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) keys.push(`${i},${j}`);
      const cur = new Set(useEditor.getState().blocks);
      setBlocks([...cur, ...keys.filter((k) => !cur.has(k))]);
    }
    draw();
  };
  const onDouble = (e: RMouseEvent<HTMLCanvasElement>) => {
    const p = local(e), k = blockAt(p.x, p.y);
    if (!k) return;
    setBlocks([k]);
    if (isLocked(k)) { useEditor.getState().setStatus('That block is locked: unlock it to edit it'); return; }
    isolate([k]);
    onIsolate?.();
  };

  const zoom = (f: number) => { if (!view.current) return; view.current.mpp = Math.min(MAX_MPP, Math.max(MIN_MPP, view.current.mpp * f)); draw(); };
  const fit = () => {
    const f = host().frame, [X0, Y0, X1, Y1] = f.detail;
    view.current = { cx: (X0 + X1) / 2, cy: (Y0 + Y1) / 2, mpp: Math.min(MAX_MPP, Math.max((X1 - X0) / size.w, (Y1 - Y0) / size.h)) };
    setFollow(false);
    draw();
  };
  const here = () => { const c = camera(), k = blockAt(c.x, c.y); if (k) setBlocks([k]); setFollow(true); };

  const info = hover ?? (blocks.length === 1 ? blocks[0] : null);
  return (
    <div className="block-map">
      <div className="bm-bar">
        <button type="button" className={`mini-btn ${follow ? 'on' : ''}`} title="Keep the camera in the middle of the map" onClick={() => setFollow(!follow)}>Follow</button>
        <button type="button" className="mini-btn" title="The whole city" onClick={fit}>City</button>
        <button type="button" className="mini-btn" title="Pick the block the camera is over" onClick={here}>Here</button>
        <span className="bm-gap" />
        <button type="button" className="mini-btn" title="Zoom out" onClick={() => zoom(1.4)}>−</button>
        <button type="button" className="mini-btn" title="Zoom in" onClick={() => zoom(1 / 1.4)}>+</button>
      </div>
      <div className="bm-canvas" ref={wrap}>
        <canvas
          ref={canvas}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={() => { if (!drag.current) setHover(null); }}
          onDoubleClick={onDouble}
        />
      </div>
      <div className="bm-info">
        {info
          ? <><b>{blockLabel(info) || `Block ${info}`}</b> · {info}{isLocked(info) ? ' · locked' : ''}{blockEditsLine(info) ? ` · edited: ${blockEditsLine(info)}` : ''}{isolated.includes(info) ? ' · isolated' : ''}</>
          : blocks.length ? `${blocks.length} blocks picked` : img ? 'Click a block to pick it' : 'Painting the map…'}
      </div>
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
