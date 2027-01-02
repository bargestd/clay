// The Blocks window's map: the whole city, or a project's own ground (src/editor/blockSource.ts), north up, with the grid of blocks over it, where the camera is and
// which way it looks, and the blocks picked (filled), isolated (outlined) and edited (a dot). Only the city is drawn:
// the grid's corners outside the city's data cannot be picked and are cut out, so the map is the city's own shape on
// the window's backdrop. A click picks a block, Ctrl/⌘-click adds or takes one away, Shift-click picks the range from
// the block clicked before (clickBlock), Ctrl/⌘-drag adds a rectangle (never Shift: CLAUDE.md "Editor input"), a double-click isolates the block and flies
// there; a drag moves the map and the wheel zooms it. Hovering a block outlines it in the view as well. The window
// works it through `api` (its toolbox and keys).
// The city's map is one image painted in the editor's worker (src/gen/mapPainter.ts), a project's its own scene from above
// (src/editor/blank/overhead.ts), sharper where the map is close; this draws it with the grid and
// marks on a 2D canvas, again only when something it shows changed (the camera is looked at four times a second).
import { refuse } from '../refuse';
import { useCallback, useEffect, useRef, useState, type MouseEvent as RMouseEvent, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react';
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { blockSource, type GroundPicture, type Rect4 } from '../blockSource';
import { menuAt } from './dockFloat';
import { blockAt, blockBounds, blockPickable, clickBlock, hoverBlock } from '../modules/blocks';
import { blockCalled, blockLabel, blockOwnLabel, blockSaid, isLocked, lockWhy, namedOrLocked, ownLock } from '../blockMeta';
import { useTools } from '../tools';
import { accentNow } from '../frame/accent';

/** metres a pixel, at the nearest and the farthest: a block 125 px wide and 4 (one drawn again as it comes near: 1500) */
const least = (): number => host().frame.chunk / (blockSource().near ? 1500 : 125), most = (): number => (host().frame.chunk * 120) / 500;
/** a block's width on the map when it opens: wide enough for the blocks' names */
const OPEN_BLOCK_PX = 48;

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

export function BlockMap({ api, ground, follow, onFollow, onHover, onIsolate }: {
  api: MutableRefObject<BlockMapApi | null>;
  /** the ground is drawn under the grid */
  ground: boolean;
  follow: boolean;
  onFollow: (on: boolean) => void;
  onHover?: (key: string | null) => void;
  onIsolate?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const src = blockSource();
  const [pic, setPic] = useState<GroundPicture | null>(null), [near, setNear] = useState<GroundPicture | null>(null);
  const sharp = useRef({ key: '', timer: 0, n: 0 });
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

  // (the city's is painted once; a project's again when something in it changed, once it has settled, and once more for what was still loading)
  const world = useEditor((s) => (src.near ? s.entities : null));
  useEffect(() => {
    if (!ground) return;
    let live = true;
    const read = () => void src.ground().then((m) => { if (live && m) { sharp.current.key = ''; setNear(null); setPic(m); } });
    const t = src.near ? [window.setTimeout(read, pic ? 300 : 0), window.setTimeout(read, 1500)] : [];
    if (!src.near) read();
    return () => { live = false; t.forEach(clearTimeout); };
  }, [ground, world, src]);
  useEffect(() => () => { clearTimeout(sharp.current.timer); sharp.current.n++; }, []);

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
    const v = (view.current ??= src.shape ? wholeOf(src.regions(), W, H) : { cx: cam.x, cy: cam.y, mpp: f.chunk / OPEN_BLOCK_PX });
    if (following.current) { v.cx = cam.x; v.cy = cam.y; }
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sx = (x: number) => (x - v.cx) / v.mpp + W / 2, sy = (y: number) => -(y - v.cy) / v.mpp + H / 2;
    // only the city: everything below is drawn inside its rectangles, and the grid's other corners are left out
    ctx.save();
    ctx.beginPath();
    for (const r of src.regions()) ctx.rect(sx(r[0]), sy(r[3]), (r[2] - r[0]) / v.mpp, (r[3] - r[1]) / v.mpp);
    ctx.fillStyle = '#20242a';
    ctx.fill();
    ctx.clip();
    if (ground) for (const p of [pic, near]) if (p) {
      const r = p.rect;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(p.image, sx(r[0]), sy(r[3]), (r[2] - r[0]) / v.mpp, (r[3] - r[1]) / v.mpp);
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
    ctx.strokeStyle = 'rgba(20,20,24,0.55)'; ctx.lineWidth = 1;
    for (const k of namedOrLocked()) {
      if (!ownLock(k)) continue;
      const [x, y, w, hh] = rect(k);
      ctx.fillStyle = 'rgba(20,20,24,0.35)'; ctx.fillRect(x, y, w, hh);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, hh); ctx.clip(); ctx.beginPath();
      for (let d = -hh; d < w; d += 6) { ctx.moveTo(x + d, y + hh); ctx.lineTo(x + d + hh, y); }
      ctx.stroke(); ctx.restore();
    }
    // whose each is: in their colour
    const claims = src.claims?.on() ? src.claims : null;
    const whoseIs = (r: Rect4): void => {
      const k = blockAt((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)!, c = claims!.of(k);
      if (!c) return;
      const [x, y, w, hh] = rect(k);
      ctx.fillStyle = c.colour;
      if (!blocks.includes(k)) { ctx.globalAlpha = 0.28; ctx.fillRect(x, y, w, hh); }
      ctx.globalAlpha = 1; ctx.strokeStyle = c.colour; ctx.lineWidth = 2; ctx.strokeRect(x + 3, y + 3, w - 6, hh - 6);
      if (w < 30) return;
      // (their letters, at the bottom left; and that it is theirs alone: a lock)
      ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.textBaseline = 'middle';
      const t = w >= 110 ? (c.mine ? 'Yours' : c.name) : c.letters, tw = Math.min(w - 12, ctx.measureText(t).width + (c.mine ? 12 : 25));
      ctx.beginPath(); ctx.roundRect(x + 6, y + hh - 24, tw, 18, 9); ctx.fill();
      ctx.fillStyle = '#16181c'; ctx.fillText(clip(ctx, t, tw - 8), x + 12, y + hh - 14.5);
      if (!c.mine) padlock(ctx, x + tw - 8, y + hh - 20);
    };
    // the picks (under a project's names, which stand on its own ground: a light floor as often as not)
    const picked = () => { ctx.fillStyle = 'rgba(240,104,8,0.38)'; for (const k of blocks) { const [x, y, w, hh] = rect(k); ctx.fillRect(x, y, w, hh); } };
    if (src.shape) picked();
    if (claims) for (const r of src.regions()) whoseIs(r);
    // the blocks' names: every block's when they are big enough, else only those named in the editor; and the locks
    const i0 = Math.max(0, Math.floor((v.cx - (W / 2) * v.mpp - X0) / f.chunk)), i1 = Math.min(f.chunksX - 1, Math.floor((v.cx + (W / 2) * v.mpp - X0) / f.chunk));
    const j0 = Math.max(0, Math.floor((v.cy - (H / 2) * v.mpp - Y0) / f.chunk)), j1 = Math.min(f.chunksY - 1, Math.floor((v.cy + (H / 2) * v.mpp - Y0) / f.chunk));
    ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 3;
    ctx.textBaseline = 'top';
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = `${i},${j}`;
      if (!blockPickable(k)) continue;
      const own = blockOwnLabel(k), locked = ownLock(k), said = blockSaid(k), name = blockLabel(k), down = name || !src.shape ? 13 : 1, more = src.shape && bpx >= 130 ? src.edits(k) : '';
      const x = sx(X0 + i * f.chunk) + 4, y = sy(Y0 + (j + 1) * f.chunk) + 3;
      if (bpx >= 46) {
        const line = more ? `${said} · ${more}` : said;
        if (src.shape) {
          ctx.font = '600 11px Inter, system-ui, sans-serif';
          const a = name ? ctx.measureText(clip(ctx, name, bpx - 8)).width : 0;
          ctx.font = '10px Inter, system-ui, sans-serif';
          const wide = Math.min(bpx - 2, Math.max(a, ctx.measureText(line).width + (locked ? 16 : 0)) + 9);
          ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(18,20,24,0.62)'; ctx.fillRect(x - 3, y - 2, wide, down + 15); ctx.shadowBlur = 3;
        }
        ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.92)';
        ctx.fillText(clip(ctx, name, bpx - 8), x, y);
        ctx.font = '10px Inter, system-ui, sans-serif'; ctx.fillStyle = src.shape ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.6)';
        ctx.fillText(line, x, y + down);
        if (locked) padlock(ctx, x + ctx.measureText(line).width + 7, y + down);
      } else if (bpx >= 16 && (own || locked)) {
        ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.fillStyle = own ? '#ffd9b8' : 'rgba(255,255,255,0.9)';
        if (locked) padlock(ctx, x - 2, y);
        ctx.fillText(own, locked ? x + 9 : x - 2, y - 1);
      }
    }
    ctx.shadowBlur = 0;
    // edited blocks: a dot
    ctx.fillStyle = '#ffd24a';
    if (!src.shape || bpx < 130) for (const k of src.edited()) {
      const [x, y, w, hh] = rect(k);
      ctx.beginPath(); ctx.arc(x + w / 2, y + hh / 2, Math.max(2, Math.min(5, w / 6)), 0, Math.PI * 2); ctx.fill();
    }
    if (!src.shape) picked();
    ctx.strokeStyle = accentNow();
    ctx.lineWidth = 2;
    for (const k of isolated) { const [x, y, w, hh] = rect(k); ctx.strokeRect(x + 1, y + 1, w - 2, hh - 2); }
    if (hover && blockPickable(hover)) { const [x, y, w, hh] = rect(hover); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, hh - 1.5); }
    ctx.restore();
    // where a block can be added: a plus
    if (src.shape && bpx >= 14) for (const k of src.shape.free()) {
      const [x, y, w, hh] = rect(k), on = k === hover, c = Math.min(9, w / 5), mx = x + w / 2, my = y + hh / 2;
      ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.strokeRect(x + 4.5, y + 4.5, w - 9, hh - 9); ctx.setLineDash([]);
      ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.15; ctx.beginPath(); ctx.moveTo(mx - c, my); ctx.lineTo(mx + c, my); ctx.moveTo(mx, my - c); ctx.lineTo(mx, my + c); ctx.stroke();
    }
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
    // the part in view, drawn again as finely as it is shown, once the map has come to rest
    const s = sharp.current, seen: Rect4 = [v.cx - (W / 2) * v.mpp, v.cy - (H / 2) * v.mpp, v.cx + (W / 2) * v.mpp, v.cy + (H / 2) * v.mpp], at = seen.map((n) => n.toFixed(1)).join();
    if (src.near && ground && pic && at !== s.key) {
      s.key = at; clearTimeout(s.timer);
      const n = ++s.n;
      s.timer = window.setTimeout(() => void src.near!(seen, W * dpr).then((p) => { if (p && n === s.n) setNear(p); }), 200);
    }
  }, [src, ground, pic, near, size, blocks, isolated, dirty, hover, follow, version]);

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
        v.mpp = Math.min(most(), Math.max(least(), v.mpp * k));
        draw();
      },
      fit: () => {
        const f = host().frame, [X0, Y0, X1, Y1] = f.detail;
        if (!size.w || !size.h) return;
        view.current = src.shape ? wholeOf(src.regions(), size.w, size.h) : { cx: (X0 + X1) / 2, cy: (Y0 + Y1) / 2, mpp: Math.min(most(), Math.max((X1 - X0) / size.w, (Y1 - Y0) / size.h) * 1.02) };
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
        v.mpp = Math.max(least(), Math.min(v.mpp, Math.max((x1 - x0) / (size.w * 0.6), (y1 - y0) / (size.h * 0.6), host().frame.chunk / OPEN_BLOCK_PX)));
        unfollow();
        draw();
      },
    };
    return () => { api.current = null; };
  }, [api, draw, size, unfollow, src]);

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
      v.mpp = Math.min(most(), Math.max(least(), v.mpp * Math.exp(e.deltaY * 0.0015)));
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
  /** where a click adds one */
  const freeAt = (x: number, y: number) => { const k = src.shape ? blockAt(x, y) : null; return k && src.shape!.free().includes(k) ? k : null; };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !view.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    drag.current = { x: p.mx, y: p.my, ex: p.mx, ey: p.my, moved: false, box: e.ctrlKey || e.metaKey, cx: view.current.cx, cy: view.current.cy };
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!view.current) return;
    const p = local(e), d = drag.current, v = view.current;
    if (!d) { setHover(pickableAt(p.x, p.y) ?? freeAt(p.x, p.y)); return; }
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
    const add = !d.moved && !d.box && !e.shiftKey ? freeAt(p.x, p.y) : null;
    if (add) { src.shape!.add([add]); return; }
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
    if (isLocked(k)) { refuse(ownLock(k) ? 'That block is locked: unlock it to edit it' : `${blockCalled(k)}: ${lockWhy(k)}`); return; }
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
        onContextMenu={(e) => {
          e.preventDefault();
          const p = local(e), k = src.claims?.on() ? pickableAt(p.x, p.y) : null;
          if (k) menuAt([{ id: 'held', label: blockCalled(k), items: src.claims!.menu(k) }], { x: e.clientX, y: e.clientY });
        }}
      />
      {ground && !pic && <div className="bgrid-wait">Painting the map…</div>}
    </div>
  );
}

const DIR = new THREE.Vector3();

/** all of a few blocks, with room round them for those that can be added */
function wholeOf(l: Rect4[], w: number, h: number): View {
  const side = host().frame.chunk, x0 = Math.min(...l.map((r) => r[0])), y0 = Math.min(...l.map((r) => r[1])), x1 = Math.max(...l.map((r) => r[2])), y1 = Math.max(...l.map((r) => r[3]));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, mpp: Math.min(most(), Math.max((x1 - x0 + side * 1.3) / w, (y1 - y0 + side * 1.3) / h)) };
}

/** `text` cut to fit `w` pixels */
function clip(ctx: CanvasRenderingContext2D, text: string, w: number): string {
  if (ctx.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}
