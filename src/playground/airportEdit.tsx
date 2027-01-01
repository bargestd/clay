// The terminal's things edited by hand, on its page: a click picks, Ctrl or Command adds or takes out, the arrows move, the ring turns; copied, deleted, undone, kept in this browser. What is done is
// src/airport/edit.ts (the game's editor will call the same); this is its mouse, its keys and its panel.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { properTurn } from '../editor/turnGizmo';
import { HallEdits, sameThing, type Saved, type Thing } from '../airport/edit';
import type { Hall } from '../airport/hall';
import { button, buttons, group, note, row, section, slider, toggle, type Items } from '../editor/ui/panel/items';

const KEY = 'clay-airport-edits';
export interface EditPage { halls: Hall[]; scene: THREE.Scene; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; place(): number; /** the floor under a place (x, y, z of the core) */ floor(x: number, y: number, z: number): number; /** the plants and the lounge's sofas, where the core now has them */ green(): void; told(): void; look(dx: number, dy: number): void }

export class AirportEdit {
  on = false; readonly edits: HallEdits; picked: Thing[] = []; private readonly tc: TransformControls; private readonly helper: THREE.Object3D; private readonly pivot = new THREE.Object3D();
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffa033, depthTest: false, transparent: true })); private from: { pivot: THREE.Matrix4; at: THREE.Matrix4[] } | null = null; private message = '';
  constructor(private readonly p: EditPage) {
    this.edits = new HallEdits(p.halls, (green) => { if (green) p.green(); });
    this.tc = new TransformControls(p.camera, p.canvas); properTurn(this.tc); this.tc.size = 0.8; this.tc.setSpace('local'); this.helper = this.tc.getHelper(); this.lines.renderOrder = 999; this.lines.frustumCulled = false; /* core: drawn only while something is picked */
    this.tc.addEventListener('mouseDown', () => { this.pivot.updateMatrix(); this.from = { pivot: this.pivot.matrix.clone().invert(), at: this.picked.map((t) => this.edits.matrix(t)) }; });
    this.tc.addEventListener('objectChange', () => { const to = this.to(); if (to) { this.edits.drag(this.picked, to); this.outline(); } });
    this.tc.addEventListener('mouseUp', () => { const to = this.to(); if (to && this.from) { this.edits.set(this.picked, to, this.from.at); this.keep(); } this.from = null; this.outline(); p.told(); });
    p.canvas.addEventListener('pointerdown', (e) => { if (!this.on) return; if (e.button === 2) { p.canvas.setPointerCapture(e.pointerId); return; } if (e.button === 0 && !(this.tc.axis && this.tc.object)) this.click(e); });
    p.canvas.addEventListener('pointermove', (e) => { if (this.on && e.buttons & 2) p.look(e.movementX, e.movementY); }); p.canvas.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    addEventListener('keydown', (e) => { if (!this.on || (e.target as HTMLElement).closest('input,select,textarea')) return; const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === 'z') this.step(!e.shiftKey); else if (ctrl && k === 'd') this.copy(); else if (k === 'delete' || k === 'backspace') this.remove(); else if (!ctrl && k === 'r') this.mode(this.tc.mode === 'rotate' ? 'translate' : 'rotate'); else if (k === 'escape') this.pick([]); else return; e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true });
    try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null; if (s?.length) this.edits.load(s); } catch { /* (nothing kept) */ }
  }
  private to(): THREE.Matrix4[] | null { if (!this.from) return null; this.pivot.updateMatrix(); const d = this.pivot.matrix.clone().multiply(this.from.pivot); return this.from.at.map((m) => d.clone().multiply(m)); }
  private click(e: PointerEvent): void { const r = this.p.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.p.camera); const t = this.edits.pick(ray.ray);
    if (!(e.ctrlKey || e.metaKey)) { this.pick(t ? [t] : []); return; } if (t) this.pick(this.picked.some((q) => sameThing(q, t)) ? this.picked.filter((q) => !sameThing(q, t)) : [...this.picked, t]); }
  pick(t: Thing[]): void { this.picked = t; this.outline(); if (t.length) { const c = new THREE.Vector3(), q = new THREE.Vector3(); for (const k of t) c.add(q.setFromMatrixPosition(this.edits.matrix(k))); this.pivot.position.copy(c.divideScalar(t.length)); this.pivot.quaternion.identity(); if (t.length === 1) this.pivot.quaternion.setFromRotationMatrix(this.edits.matrix(t[0])); this.pivot.updateMatrixWorld(); this.p.scene.add(this.pivot, this.helper, this.lines); this.tc.attach(this.pivot); } else { this.tc.detach(); this.p.scene.remove(this.pivot, this.helper, this.lines); } this.p.told(); }
  private outline(): void { const out: number[] = []; for (const t of this.picked) { const b = this.edits.box(t), m = this.edits.matrix(t), c = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m)); for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) out.push(...c[i].toArray(), ...c[j].toArray()); } this.lines.geometry.dispose(); this.lines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); }
  mode(m: 'translate' | 'rotate'): void { this.tc.setMode(m); this.tc.showX = this.tc.showZ = m === 'translate'; this.p.told(); }
  private keep(): void { try { localStorage.setItem(KEY, JSON.stringify(this.edits.saved())); } catch { /* a private window: not kept */ } }
  private after(): void { this.keep(); this.pick(this.picked.filter((t) => this.edits.has(t))); }
  remove(): void { if (this.picked.length) { this.edits.remove(this.picked); this.after(); } }
  copy(): void { if (!this.picked.length) return; const b = new THREE.Box3(); for (const t of this.picked) b.union(this.edits.box(t).applyMatrix4(this.edits.matrix(t))); const c = this.edits.copy(this.picked, new THREE.Vector3(b.max.x - b.min.x + 0.1, 0, 0)); this.keep(); this.pick(c); }
  step(back: boolean): void { if (back ? this.edits.undo() : this.edits.redo()) this.after(); }
  /** each picked one moved by `f` of its matrix */
  private by(f: (m: THREE.Matrix4) => THREE.Matrix4): void { this.edits.set(this.picked, this.picked.map((t) => f(this.edits.matrix(t)))); this.after(); }
  start(on: boolean): void { this.on = on; if (!on) this.pick([]); this.mode('translate'); this.p.told(); }
  items(): Items {
    const e = this.edits, [b, f] = e.steps, one = this.picked.length === 1 ? this.picked[0] : null, m = one && e.matrix(one), at = m && new THREE.Vector3().setFromMatrixPosition(m), turn = m ? Math.round(THREE.MathUtils.radToDeg(Math.atan2(-m.elements[2], m.elements[0]))) : 0, put = (k: 'x' | 'y' | 'z', v: number): void => this.by((q) => { const o = new THREE.Vector3().setFromMatrixPosition(q); o[k] = v; return q.setPosition(o); });
    return [
      this.picked.length ? group(one ? e.name(one) : `${this.picked.length} things`, [
        buttons(button('Move', () => this.mode('translate'), { active: this.tc.mode === 'translate' }), button('Turn', () => this.mode('rotate'), { active: this.tc.mode === 'rotate' }), button('Copy', () => this.copy()), button('Delete', () => this.remove())),
        at && slider('Along', +at.x.toFixed(2), [at.x - 5, at.x + 5, 0.01], (v) => put('x', v)), at && slider('Across', +(-at.z).toFixed(2), [-at.z - 5, -at.z + 5, 0.01], (v) => put('z', -v)), at && slider('Height', +at.y.toFixed(2), [at.y - 2, at.y + 2, 0.01], (v) => put('y', v)),
        m && at && slider('Turned', turn, [-180, 180, 1], (v) => this.by((q) => new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(v - turn))).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())).multiply(q))),
        buttons(button('Stand it on the floor', () => this.by((q) => { const o = new THREE.Vector3().setFromMatrixPosition(q); o.y = this.p.floor(o.x, -o.z, o.y + 0.3); return q.setPosition(o); }))),
      ]) : note('Click a thing to pick it; Ctrl or ⌘ adds more. Drag with the right button to look, W A S D to walk. R turns instead of moves, ⌘D copies, Delete takes away, ⌘Z goes back.', { inline: true }),
      buttons(button(`Undo${b ? ` (${b})` : ''}`, () => this.step(true)), button(`Redo${f ? ` (${f})` : ''}`, () => this.step(false)), button('As it was made', () => { e.reset(); this.after(); })),
      buttons(button('Copy the changes', () => { const s = e.saved(); void navigator.clipboard.writeText(JSON.stringify(s)).then(() => { this.message = `${s.length} changes copied`; this.p.told(); }); }), button('Paste changes', () => { void navigator.clipboard.readText().then((t) => { try { this.message = `${e.load(JSON.parse(t) as Saved)} changes put in`; } catch { this.message = 'That is not a list of changes'; } this.after(); }); })),
      this.message ? note(this.message, { inline: true }) : null, row('Changed', `${e.saved().length}, kept in this browser`),
      section('What stands in this part', e.kinds(this.p.place()).map((k) => toggle(`${k.name} (${k.n})`, k.on, (v) => { e.show(this.p.place(), k.part, v); this.p.told(); })), { open: false }),
    ];
  }
}
