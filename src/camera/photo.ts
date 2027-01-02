// Photo mode (docs/game/kit.md): from the pause menu, the game stands still and the camera flies free of it, no farther than a leash and never into the
// ground; everything over the picture goes but one small bar; the picture is saved to the player's machine as the screen shows it, at the
// sharpest the preset draws (the scale that holds the frame rate is let be: nothing moves). Out of it, all is as it was.
//
// An engine piece: it is told how to free the camera and how to draw sharp (PhotoHost), and says nothing of any one game.
//
// Cost: its code and its bar are fetched when it is first opened. Closed, one compare a frame for whoever calls `frame`.
import { Euler, type PerspectiveCamera } from 'three';
import { padInHand } from '../core/pad';
import { boundPad, isKey, keyText, waiting } from '../game/kit/keys';
import { themeNow } from '../game/kit/screens';
import { dress } from '../ui/screens';
import type { FreeCamera, View } from './freecam';
import type { MouseNav } from './mouseNav';
import './photo.css';

export interface PhotoHost {
  canvas: HTMLCanvasElement;
  camera: PerspectiveCamera;
  cam: FreeCamera;
  nav: MouseNav;
  /** the free camera has the view, from where it is now; or whoever had it again */
  free(on: boolean): void;
  /** the picture drawn with all the pixels the preset has, or as the frame rate allows again */
  sharp(on: boolean): void;
  /** how far from where it began it flies (m): Quality.photoReach */
  reach: number;
  /** what the pictures are called: this, then the day and the time */
  name: string;
  closed(): void;
}
const LENS = [12, 90] as const, ROLL = 45;
const pad2 = (n: number): string => String(n).padStart(2, '0');
const stamp = (d = new Date()): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}.${pad2(d.getMinutes())}.${pad2(d.getSeconds())}`;

export class PhotoMode {
  private readonly bar = document.createElement('div');
  private readonly note = document.createElement('span');
  private readonly lens: HTMLInputElement; private readonly tilt: HTMLInputElement;
  private on = false; private want = false; private pads = -1;
  private was = { fov: 60, left: 'orbit' as MouseNav['leftDrag'], touch: 'pan' as MouseNav['touchDrag'] };
  private from: View = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  /** the last one taken: its name and size (the checks read it) */
  last: { name: string; w: number; h: number; blob: Blob } | null = null;

  constructor(private readonly h: PhotoHost) {
    const row = (label: string, min: number, max: number, go: (v: number) => void): HTMLInputElement => {
      const l = document.createElement('label'), i = document.createElement('input'); l.append(label, i);
      i.type = 'range'; i.className = 'gs-slider'; i.min = String(min); i.max = String(max); i.step = '1'; i.addEventListener('input', () => { go(Number(i.value)); this.show(i); }); this.bar.append(l); return i;
    };
    const button = (label: string, cls: string, go: () => void): void => { const b = document.createElement('button'); b.type = 'button'; b.className = `gs-button ${cls}`; b.textContent = label; b.addEventListener('click', () => { b.blur(); go(); }); this.bar.append(b); };
    this.bar.className = 'gs-photo'; this.bar.setAttribute('role', 'toolbar'); this.bar.setAttribute('aria-label', 'Photo mode'); dress(this.bar, themeNow());
    this.note.className = 'gs-photonote'; this.note.setAttribute('role', 'status'); this.bar.append(this.note);
    // (to the right is nearer)
    this.lens = row('Lens', -LENS[1], -LENS[0], (v) => this.zoom(-v)); this.tilt = row('Tilt', -ROLL, ROLL, (v) => { h.cam.roll = (-v * Math.PI) / 180; });
    button('Save the picture', 'gs-on', () => this.take()); button('Back', '', () => this.close());
  }
  get open_(): boolean { return this.on; }

  open(): void {
    if (this.on) return;
    const { h } = this; this.on = true; this.pads = -1;
    this.was = { fov: h.camera.fov, left: h.nav.leftDrag, touch: h.nav.touchDrag };
    h.free(true); h.sharp(true);
    // (from where the picture was just seen, whoever had the camera)
    const p = h.camera.position, e = new Euler().setFromQuaternion(h.camera.quaternion, 'YXZ'); this.from = { x: p.x, y: p.y, z: p.z, yaw: e.y, pitch: e.x }; h.cam.roll = 0; h.cam.set(this.from);
    h.cam.leash = { x: p.x, y: p.y, z: p.z, r: h.reach };
    h.nav.leftDrag = 'look'; h.nav.touchDrag = 'look';
    this.lens.value = String(-h.camera.fov); this.tilt.value = '0'; this.show(this.lens); this.show(this.tilt);
    document.body.classList.add('photo'); h.canvas.classList.add('photo-keep'); document.body.append(this.bar);
    this.say();
    addEventListener('keydown', this.key, true); addEventListener('wheel', this.wheel, { capture: true, passive: false });
  }
  close(): void {
    if (!this.on) return;
    const { h } = this; this.on = false; this.want = false;
    removeEventListener('keydown', this.key, true); removeEventListener('wheel', this.wheel, true);
    h.cam.leash = null; h.cam.roll = 0; h.cam.letGo(); h.nav.leftDrag = this.was.left; h.nav.touchDrag = this.was.touch;
    this.zoom(this.was.fov, true);
    document.body.classList.remove('photo'); h.canvas.classList.remove('photo-keep'); this.bar.remove();
    h.cam.set(this.from); h.sharp(false); h.free(false); h.closed();
  }
  /** the next picture that is drawn is kept */
  take(): void { this.want = true; }

  /** once a frame, after the picture is drawn and before the callback ends: it is gone from the canvas after */
  frame(dt: number): void {
    if (!this.on) return;
    this.gamepad(dt);
    if (!this.want) return;
    this.want = false;
    const { canvas } = this.h, name = `${this.h.name} ${stamp()}.png`, w = canvas.width, ht = canvas.height;
    canvas.toBlob((blob) => {
      if (!blob) { this.say('The picture could not be made'); return; }
      this.last = { name, w, h: ht, blob };
      const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
      this.say(`Saved: ${name}`);
    }, 'image/png');
    this.bar.classList.remove('gs-took'); void this.bar.offsetWidth; this.bar.classList.add('gs-took');
  }

  private say(s?: string): void {
    const fingers = document.body.classList.contains('fingers');
    this.note.textContent = s ?? (fingers ? 'One finger looks round' : keyText('{key:free.forward} {key:free.left} {key:free.back} {key:free.right} move, {key:free.up} and {key:free.down} up and down, drag to look, {key:photo.take} saves'));
  }
  private show(i: HTMLInputElement): void { i.style.setProperty('--k', String((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min)))); }
  private zoom(fov: number, asItWas = false): void {
    const c = this.h.camera; c.fov = asItWas ? fov : Math.max(LENS[0], Math.min(LENS[1], fov)); c.updateProjectionMatrix();
    if (!asItWas) { this.lens.value = String(-c.fov); this.show(this.lens); }
  }
  private readonly wheel = (e: WheelEvent): void => { e.preventDefault(); e.stopPropagation(); this.zoom(this.h.camera.fov * Math.exp(e.deltaY * (e.deltaMode ? 16 : 1) * 0.0008)); };
  /** every key is its own or the free camera's, and nobody else's */
  private readonly key = (e: KeyboardEvent): void => {
    if (waiting()) return;
    const slide = (e.target as HTMLElement | null)?.tagName === 'INPUT';
    if (e.code === 'Escape') { if (!e.repeat) this.close(); }
    else if (isKey(e.code, 'photo.take')) { if (!e.repeat) this.take(); }
    else if (e.code === 'Tab' || (slide && e.code.startsWith('Arrow'))) { e.stopImmediatePropagation(); return; }
    else if (!e.metaKey && !e.ctrlKey) this.h.cam.press(e.code);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  };
  private gamepad(dt: number): void {
    const p = padInHand(); if (!p) return;
    let now = 0; p.buttons.forEach((b, i) => { if (b.pressed) now |= 1 << i; });
    // (the button that chose it in the menu is not a picture)
    const hit = this.pads < 0 ? 0 : now & ~this.pads, take = boundPad('photo.take'); this.pads = now;
    if (take >= 0 && hit >> take & 1) this.take();
    if (hit & 2) { this.close(); return; }
    const d = (now >> 13 & 1) - (now >> 12 & 1);
    if (d) this.zoom(this.h.camera.fov * Math.exp(d * dt * 0.9));
  }
}
