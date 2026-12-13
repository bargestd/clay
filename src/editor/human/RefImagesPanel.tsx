// Head mode's reference images (refImages.ts has the planes, the pointer and the storage): the list with thumbnails
// (rename by a double-click, reorder by dragging a row, show, lock, delete, hide all), and the picked picture's place,
// align, transform and look. RefImagesView is the view's part: drop and paste, the pointer, Align's prompt.
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent as ReactDragEvent, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Camera, ChevronDown, ChevronUp, Eye, EyeOff, FlipHorizontal2, ImagePlus, Lock, LockOpen, RotateCcw, ScanFace, Trash2, Undo2 } from 'lucide-react';
import { Panel } from '../ui/panel/Panel';
import { custom, group, note, section, type Items } from '../ui/panel/items';
import { ParamField } from '../ui/panel/paramField';
import { useHuman, type HumanEditor } from './model';
import { ALIGN_PAIRS, PLACE_TITLES, REF_PLACES, defaultPair, pairsFor, refs, useRefs, type AlignPair, type RefImage, type RefPlace, type RefXform } from './refImages';
import './refs.css';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const DRAG_TYPE = 'application/x-chm-ref';
const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

/** a switch row, as the Head panel's */
function Switch({ label, on, title, onChange }: { label: string; on: boolean; title: string; onChange(v: boolean): void }) {
  return (
    <label className="switch-row mdl-sw" title={title}><span>{label}</span>
      <button type="button" role="switch" aria-checked={on} className={`sw${on ? ' on' : ''}`} onClick={() => onChange(!on)}><i /></button></label>
  );
}

/** a small icon button */
function Tool({ title, on, disabled, onClick, children }: { title: string; on?: boolean; disabled?: boolean; onClick(): void; children: ReactNode }) {
  return <button type="button" className={`veh-ghost chm-ref-tool${on ? ' on' : ''}`} title={title} aria-label={title} aria-pressed={on} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick(); }}>{children}</button>;
}

// ---- the Head panel's section
export function RefImagesPanel({ editor }: { editor: HumanEditor }) {
  const s = useRefs(useShallow((x) => ({ images: x.images, selected: x.selected, hideAll: x.hideAll, status: x.status, storageOff: x.storageOff, trash: x.trash, align: x.align })));
  const file = useRef<HTMLInputElement>(null);
  // (the pointer and paste are the pictures' while this shows)
  useEffect(() => {
    refs.start(editor);
    useRefs.setState((x) => ({ panels: x.panels + 1 }));
    return () => useRefs.setState((x) => ({ panels: Math.max(0, x.panels - 1) }));
  }, [editor]);
  const sel = s.images.find((x) => x.id === s.selected) ?? null;
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (files.length) void refs.importFiles(files);
  };
  const items: Items = [
    custom('refs-bar', () => (
      <div className="chm-ref-bar">
        <button type="button" className="chm-ref-btn" onClick={() => file.current?.click()} title="Import pictures (several at once): or drop them on the view, or paste one">
          <ImagePlus size={14} /><span>Import…</span></button>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={pick} />
        <span className="chm-ref-count">{s.images.length ? `${s.images.length} picture${s.images.length > 1 ? 's' : ''}` : ''}</span>
        {s.images.length > 0 && (
          <Tool title={s.hideAll ? 'Show the pictures' : 'Hide every picture'} on={s.hideAll} onClick={() => useRefs.setState({ hideAll: !s.hideAll, align: null })}>
            {s.hideAll ? <EyeOff size={14} /> : <Eye size={14} />}</Tool>
        )}
      </div>
    )),
    !s.images.length && note(<>Drop photos on the view, paste one ({MAC ? '⌘' : 'Ctrl+'}V) or import them: a front photo and a profile to sculpt the face against.</>, { inline: true }),
    s.images.length > 0 && custom('refs-list', () => <RefList />),
    s.trash && custom('refs-trash', () => (
      <p className="hint chm-ref-status">“{s.trash!.image.name}” deleted. <button type="button" className="chm-link" onClick={() => refs.restore()}><Undo2 size={12} /> Restore</button></p>
    )),
    s.status && custom('refs-status', () => <p className="hint chm-ref-status">{s.status}</p>),
    s.storageOff && note('The browser\'s storage is off or full: the pictures last until the page reloads.', { tone: 'warn', inline: true }),
    ...(sel ? pictureItems(sel, !!s.align) : []),
    s.images.length > 0 && note('Photos are taken with long lenses: set the lens (top bar) to 85 or 100 mm and the view\'s perspective matches theirs. A picture\'s camera button looks straight at it.', { tone: 'tip' }),
  ];
  return <Panel items={[group('Reference images', items, { key: 'head-refs' })]} />;
}

/** the list: thumbnail, name (double-click renames), place; show, lock, delete; drag a row to reorder (the top draws on top) */
function RefList() {
  const { images, selected, thumbs, align } = useRefs(useShallow((x) => ({ images: x.images, selected: x.selected, thumbs: x.thumbs, align: x.align })));
  const [naming, setNaming] = useState<string | null>(null);
  const [over, setOver] = useState<{ i: number; after: boolean } | null>(null);
  const dragged = useRef<string | null>(null);
  const dropOn = (e: ReactDragEvent, i: number) => {
    if (!dragged.current || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    if (e.type === 'drop') {
      const from = images.findIndex((x) => x.id === dragged.current);
      let to = i + (after ? 1 : 0);
      if (from < to) to--;
      refs.move(dragged.current, to);
      dragged.current = null;
      setOver(null);
    } else if (over?.i !== i || over.after !== after) setOver({ i, after });
  };
  return (
    <ul className="chm-ref-list" onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}>
      {images.map((r, i) => {
        const on = r.id === selected;
        return (
          <li key={r.id} className={`chm-ref-row${on ? ' on' : ''}${r.visible ? '' : ' off'}${over?.i === i ? (over.after ? ' drop-after' : ' drop-before') : ''}`}
            draggable={naming !== r.id} onClick={(e) => { if (e.detail < 2) useRefs.setState({ selected: on ? null : r.id, align: align && align.id !== r.id ? null : align }); }}
            onDragStart={(e) => { dragged.current = r.id; e.dataTransfer.setData(DRAG_TYPE, r.id); e.dataTransfer.effectAllowed = 'move'; }}
            onDragEnd={() => { dragged.current = null; setOver(null); }}
            onDragOver={(e) => dropOn(e, i)} onDrop={(e) => dropOn(e, i)}
            title={`${r.name}: ${r.w} × ${r.h} px · click to pick it (picked and unlocked, a drag on the view moves it, ⇧ scales, Alt turns) · drag the row to reorder`}>
            {thumbs[r.id] ? <img className="chm-ref-thumb" src={thumbs[r.id]} alt="" draggable={false} /> : <span className="chm-ref-thumb" />}
            <span className="chm-ref-text">
              {naming === r.id
                ? <input className="chm-ref-rename" defaultValue={r.name} autoFocus aria-label="Name" maxLength={60} onClick={(e) => e.stopPropagation()}
                  onFocus={(e) => e.currentTarget.select()}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null); } }}
                  onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== r.name) refs.update(r.id, { name: v }); setNaming(null); }} />
                : <span className="chm-ref-name" onDoubleClick={(e) => { e.stopPropagation(); setNaming(r.id); if (!on) useRefs.setState({ selected: r.id }); }} title="Double-click to rename">{r.name}</span>}
              <span className="chm-ref-sub">{PLACE_TITLES[r.place]} · {r.depth === 'over' ? 'over the head' : 'behind'}{r.marks ? ' · aligned' : ''}</span>
            </span>
            <Tool title={r.visible ? 'Shown (click to hide)' : 'Hidden (click to show)'} on={!r.visible} onClick={() => refs.update(r.id, { visible: !r.visible })}>
              {r.visible ? <Eye size={14} /> : <EyeOff size={14} />}</Tool>
            <Tool title={r.locked ? 'Locked: the view\'s pointer goes through it, to the face (click to unlock)' : 'Unlocked: picked, a drag on the view moves it (click to lock)'} on={r.locked}
              onClick={() => refs.update(r.id, { locked: !r.locked })}>{r.locked ? <Lock size={14} /> : <LockOpen size={14} />}</Tool>
            <Tool title="Delete the picture (Restore brings it back)" onClick={() => refs.remove(r.id)}><Trash2 size={14} /></Tool>
          </li>
        );
      })}
    </ul>
  );
}

/** the picked picture's sections: place, align, transform, look */
function pictureItems(r: RefImage, aligning: boolean): Items {
  const screen = r.place === 'screen';
  const t = screen ? r.screen : r.plane;
  const fit = refs.placed(r, r.place, true);
  const t0 = screen ? fit.screen : fit.plane;
  const setT = (p: Partial<RefXform>) => refs.update(r.id, screen ? { screen: { ...r.screen, ...p } } : { plane: { ...r.plane, ...p } });
  const i = useRefs.getState().images.findIndex((x) => x.id === r.id), n = useRefs.getState().images.length;
  // (a plane's in cm, the screen's in % of the view's height)
  const k = 100, unit = screen ? '%' : ' cm';
  const field = (label: string, value: number, min: number, max: number, def: number, step: number, precision: number, suffix: string, hint: string, set: (v: number) => void) => (
    <ParamField label={label} value={value} min={min} max={max} def={def} step={step} precision={precision} suffix={suffix} hint={hint} onLive={set} onCommit={set} />
  );
  return [
    section(`Place · ${r.name}`, [
      custom('ref-place', () => (
        <div className="chm-seg chm-ref-seg" role="radiogroup" aria-label="Place">
          {REF_PLACES.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={r.place === p} className={r.place === p ? 'on' : ''} title={placeHint(p)}
              onClick={() => { if (p !== r.place) { refs.cancelAlign(); refs.update(r.id, { ...refs.placed(r, p, false), marks: undefined, pair: undefined }); } }}>{PLACE_TITLES[p]}</button>
          ))}
        </div>
      )),
      custom('ref-depth', () => (
        <div className="chm-seg chm-ref-seg" role="radiogroup" aria-label="Depth">
          {(['behind', 'over'] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={r.depth === d} className={r.depth === d ? 'on' : ''}
              title={d === 'behind' ? 'Behind the head: the body covers it, a backdrop' : 'Over the head: drawn over everything, to trace (lower its opacity)'}
              onClick={() => refs.update(r.id, { depth: d })}>{d === 'behind' ? 'Behind the head' : 'Over the head'}</button>
          ))}
        </div>
      )),
      custom('ref-tools', () => (
        <div className="chm-ref-bar">
          {!screen && <button type="button" className="chm-ref-btn" onClick={() => refs.lookAt(r.id)} title={`Look straight at it, from ${r.place === 'front' ? 'the front' : r.place === 'left' ? 'their left' : 'their right'} (85 or 100 mm lenses match photos best)`}><Camera size={14} /><span>Look at it</span></button>}
          <Tool title={r.flip ? 'Flipped (click to unflip)' : 'Flip left to right (an aligned picture keeps its marks in place)'} on={r.flip} onClick={() => refs.flip(r.id)}><FlipHorizontal2 size={14} /></Tool>
          <Tool title="Up the list: drawn over the ones below" disabled={i <= 0} onClick={() => refs.move(r.id, i - 1)}><ChevronUp size={14} /></Tool>
          <Tool title="Down the list" disabled={i >= n - 1} onClick={() => refs.move(r.id, i + 1)}><ChevronDown size={14} /></Tool>
          <Tool title="Place it again: at the head, its size from the face, not turned" onClick={() => refs.update(r.id, refs.placed(r, r.place, true))}><RotateCcw size={14} /></Tool>
        </div>
      )),
    ], { key: 'ref-place' }),
    section('Align to the face', [custom('ref-align', () => <AlignBox r={r} aligning={aligning} />)], { key: 'ref-align', hint: 'Two marks clicked on the picture land on the face\'s matching landmarks: it is scaled, turned and moved to fit' }),
    section('Transform', [
      custom('ref-opacity', () => field('Opacity', Math.round(r.opacity * 100), 0, 100, 85, 1, 0, '%', 'How much of the picture shows', (v) => refs.update(r.id, { opacity: v / 100 }))),
      custom('ref-size', () => field('Size', t.size * k, 1, screen ? 400 : 300, +(t0.size * k).toFixed(1), screen ? 0.5 : 0.1, 1, unit, screen ? 'The picture\'s height, in the view\'s' : 'The picture\'s height (cm) · ⇧ + drag on the view', (v) => setT({ size: Math.max(0.005, v / k) }))),
      custom('ref-x', () => field('Across', t.x * k, screen ? -150 : -60, screen ? 150 : 60, 0, 0.1, 1, unit, screen ? 'Across the view (% of its height)' : 'Across its plane (cm) · drag on the view', (v) => setT({ x: v / k }))),
      custom('ref-y', () => field('Up', t.y * k, screen ? -150 : -60, screen ? 150 : 60, 0, 0.1, 1, unit, screen ? 'Up the view (% of its height)' : 'Up its plane (cm) · drag on the view', (v) => setT({ y: v / k }))),
      custom('ref-rot', () => field('Turn', +deg(t.rot).toFixed(2), -180, 180, 0, 0.1, 1, '°', 'Turned in its plane · Alt + drag on the view', (v) => setT({ rot: rad(v) }))),
      !screen && custom('ref-fade', () => <Switch label="Auto-fade" on={r.autoFade} title="Fade as the camera turns away from its side: full within 30°, gone by 60°" onChange={(v) => refs.update(r.id, { autoFade: v })} />),
    ], { key: 'ref-transform' }),
    section('Look', [
      custom('ref-grey', () => <Switch label="Greyscale" on={r.grey} title="Its colours out: the shapes and shadows read as on clay" onChange={(v) => refs.update(r.id, { grey: v })} />),
      custom('ref-bright', () => field('Brightness', Math.round(r.brightness * 100), -100, 100, 0, 1, 0, '%', 'Lighter or darker', (v) => refs.update(r.id, { brightness: v / 100 }))),
      custom('ref-contrast', () => field('Contrast', Math.round(r.contrast * 100), -100, 100, 0, 1, 0, '%', 'More or less contrast: more brings out the forms', (v) => refs.update(r.id, { contrast: v / 100 }))),
    ], { key: 'ref-look' }),
  ];
}

const placeHint = (p: RefPlace) => (p === 'front' ? 'Front: a plane facing the body\'s front, at the face'
  : p === 'left' ? 'Left side: a plane at the head facing their left (the profile seen from their left)'
    : p === 'right' ? 'Right side: a plane at the head facing their right' : 'Screen: fixed to the view, as a tracing sheet (it stays put while the camera moves)');

/** Align: the pair, the button (then the marks asked for), Re-align with the last marks */
function AlignBox({ r, aligning }: { r: RefImage; aligning: boolean }) {
  const pairs = pairsFor(r.place);
  const [pair, setPair] = useState<AlignPair>(r.pair && pairs.includes(r.pair) ? r.pair : defaultPair(r.place));
  const align = useRefs((x) => x.align);
  useEffect(() => { if (!pairs.includes(pair)) setPair(defaultPair(r.place)); }, [r.place]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = ALIGN_PAIRS[pair];
  return (
    <div className="chm-ref-align">
      <label className="chm-ref-pair"><span>Marks</span>
        <select value={pair} onChange={(e) => setPair(e.target.value as AlignPair)} disabled={aligning} aria-label="Align on">
          {pairs.map((k) => <option key={k} value={k}>{ALIGN_PAIRS[k].title}</option>)}
        </select>
      </label>
      {aligning && align ? (
        <div className="chm-ref-asking">
          <p><b>{align.marks.length + 1} of 2:</b> click {p.ask[align.marks.length]} on the picture, in the view.</p>
          <button type="button" className="chm-ref-btn" onClick={() => refs.cancelAlign()}>Cancel (Esc)</button>
        </div>
      ) : (
        <div className="chm-ref-bar">
          <button type="button" className="chm-ref-btn chm-ref-go" onClick={() => refs.startAlign(r.id, pair)} title={`Click ${p.ask[0]} and ${p.ask[1]} on the picture: they land on the face's`}>
            <ScanFace size={14} /><span>Align to the face</span></button>
          {r.marks && r.pair && <button type="button" className="chm-ref-btn" onClick={() => refs.realign(r.id)} title="The last marks onto the face as it is now (after an age or a height moved the head)">Re-align</button>}
        </div>
      )}
      {r.place === 'screen' && <p className="hint">A screen picture is aligned to the view as it is: orbit away and it stays where it was.</p>}
    </div>
  );
}

// ---- the view's part: drop and paste, the pointer, Align's prompt
export function RefImagesView({ editor }: { editor: HumanEditor }) {
  const ref = useRef<HTMLDivElement>(null);
  const { dropping, align, name } = useRefs(useShallow((x) => ({ dropping: x.dropping, align: x.align, name: x.images.find((y) => y.id === x.align?.id)?.name ?? '' })));
  useEffect(() => {
    // (the window makes its stage in its own effect, after this one: the planes go on it then)
    refs.start(editor);
    const t = setTimeout(() => refs.start(editor), 0);
    const view = ref.current?.parentElement;
    if (!view) return () => clearTimeout(t);
    const down = (e: PointerEvent) => { if (refs.pointerDown(e)) { e.stopPropagation(); e.preventDefault(); } };
    const move = (e: PointerEvent) => { if (refs.pointerMove(e)) e.stopPropagation(); };
    const up = (e: PointerEvent) => { if (refs.pointerUp(e)) e.stopPropagation(); };
    const files = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const over = (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
      if (!useRefs.getState().dropping) useRefs.setState({ dropping: true });
    };
    const leave = (e: DragEvent) => { if (!view.contains(e.relatedTarget as Node | null)) useRefs.setState({ dropping: false }); };
    const drop = (e: DragEvent) => {
      if (!files(e)) return;
      e.preventDefault();
      useRefs.setState({ dropping: false });
      const list = [...e.dataTransfer!.files];
      if (useHuman.getState().mode !== 'head') useHuman.setState({ mode: 'head' });
      void refs.importFiles(list, 'Dropped');
    };
    const paste = (e: ClipboardEvent) => {
      if (!refs.active || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
      const list = [...(e.clipboardData?.items ?? [])].filter((x) => x.kind === 'file' && x.type.startsWith('image/')).map((x) => x.getAsFile()).filter((x): x is File => !!x);
      if (!list.length) return;
      e.preventDefault();
      void refs.importFiles(list, 'Pasted');
    };
    // (before the window's keys: Esc ends Align, not the window)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && useRefs.getState().align) { refs.cancelAlign(); e.preventDefault(); e.stopImmediatePropagation(); } };
    view.addEventListener('pointerdown', down, true);
    view.addEventListener('pointermove', move, true);
    view.addEventListener('pointerup', up, true);
    view.addEventListener('pointercancel', up, true);
    view.addEventListener('lostpointercapture', up, true);
    view.addEventListener('dragenter', over);
    view.addEventListener('dragover', over);
    view.addEventListener('dragleave', leave);
    view.addEventListener('drop', drop);
    document.addEventListener('paste', paste);
    addEventListener('keydown', key, true);
    return () => {
      clearTimeout(t);
      refs.pointerUp();
      view.removeEventListener('pointerdown', down, true);
      view.removeEventListener('pointermove', move, true);
      view.removeEventListener('pointerup', up, true);
      view.removeEventListener('pointercancel', up, true);
      view.removeEventListener('lostpointercapture', up, true);
      view.removeEventListener('dragenter', over);
      view.removeEventListener('dragover', over);
      view.removeEventListener('dragleave', leave);
      view.removeEventListener('drop', drop);
      document.removeEventListener('paste', paste);
      removeEventListener('keydown', key, true);
    };
  }, [editor]);
  const ask = align ? ALIGN_PAIRS[align.pair].ask[align.marks.length] : '';
  return (
    <div ref={ref} className="chm-refs-view" aria-live="polite">
      {dropping && <div className="chm-refs-drop"><ImagePlus size={22} /><span>Drop the pictures: references to sculpt against</span></div>}
      {align && <div className="chm-refs-ask"><b>Align “{name}”, {align.marks.length + 1} of 2:</b> click {ask} on the picture · Esc cancels</div>}
    </div>
  );
}
