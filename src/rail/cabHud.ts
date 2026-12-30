// What the driver of a train in the city is shown, and how they get in and out (src/rail/city.ts): F beside a train that stands, or flying low by one, takes its desk; F again leaves it.
// Everything else is the desk's own (src/rail/cab.ts KEYS). Written ten times a second while a train is driven; else one look round four times a second.
import * as THREE from 'three';
import './cabHud.css';
import type { CityRail } from './city';
import { OUT } from './cab';

export interface CabHudHost {
  over: HTMLElement; rail(): CityRail | null; camera: THREE.PerspectiveCamera; dom: HTMLCanvasElement;
  /** the player on foot, if they are out there (three.js), into `out` */ walker(out: THREE.Vector3): boolean;
  /** the free camera's own hands off the view, or on it again */ free(on: boolean): void;
  /** the editor has the keys */ busy(): boolean;
  /** F has another use where the player stands: a door to board by (src/rail/play.ts) */ taken?(): boolean;
  /** the player set down here, on foot (three.js x, y, z; heading clockwise from north, rad) */ down(x: number, y: number, z: number, heading: number): void;
}
export class CabHud {
  private readonly root = document.createElement('div'); private readonly say = document.createElement('div'); private readonly row = document.createElement('div'); private readonly cells: HTMLElement[] = [];
  private t = 0; private near = -1; private wasSaid = ''; private walked = false; private seat = false; private readonly at = new THREE.Vector3(); private readonly look = new THREE.Vector3(); private readonly back = new THREE.Matrix4();
  constructor(private readonly h: CabHudHost) {
    this.root.className = 'cab-hud'; this.say.className = 'cab-say'; this.row.className = 'cab-row'; this.row.hidden = true;
    this.row.innerHTML = '<div class="cab-kmh"><b></b><span></span></div><div class="cab-lever"><span></span><i><u></u></i></div><div class="cab-next"><span></span><b></b></div>';
    this.cells = Array.from(this.row.querySelectorAll<HTMLElement>('b,span,u'));
    const button = (label: string, go: () => void): void => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { go(); b.blur(); }; this.row.append(b); };
    button('Seat, outside (C)', () => this.sit()); button('Other end (B)', () => h.rail()?.ends()); button('Get out (F)', () => void this.go());
    this.root.append(this.say, this.row); h.over.append(this.root);
    addEventListener('keydown', (e) => { if (e.code !== 'KeyF' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || h.busy() || (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable]')) return; if ((this.near < 0 || h.taken?.()) && !h.rail()?.hands) return; e.preventDefault(); e.stopImmediatePropagation(); void this.go(); }, true);
  }
  private sit(): void { const s = this.h.rail()?.hands; if (s) s.sit(!s.seated); }
  /** in, or out */
  async go(): Promise<void> {
    const r = this.h.rail(); if (!r) return;
    if (r.hands) {
      const s = r.stats()[r.driven], q = r.trains[r.driven].mid, a = ((90 - s.heading) * Math.PI) / 180, side = 3.6; r.leave();
      const x = q.x + Math.sin(a) * side, z = q.z + Math.cos(a) * side; this.h.free(true); this.seat = false; this.h.camera.fov = 60; this.h.camera.updateProjectionMatrix();
      if (this.walked) this.h.down(x, q.y + 1.2, z, (s.heading * Math.PI) / 180); else { this.h.camera.position.set(q.x + Math.sin(a) * 16, q.y + 4, q.z + Math.cos(a) * 16); this.h.camera.lookAt(q); } return;
    }
    if (this.near < 0) return; this.walked = this.h.walker(this.at); if (await r.take(this.near)) { if (this.walked) r.aboard = r.driven; } else return; r.say('W or \u2191 goes, S or \u2193 stops. F gets out', 6);
  }
  /** after the railway has moved */
  update(dt: number): void {
    const r = this.h.rail(); if (!r) return; const seat = r.seated; if (seat !== this.seat) { this.seat = seat; this.h.free(!seat); if (!seat && r.hands) { const m = r.trains[r.driven].mid; this.h.camera.position.set(m.x + 16, m.y + 9, m.z + 24); this.h.camera.lookAt(m); } }
    // (got in on foot: the game's camera stays with the player, so from outside it follows the train instead, behind its rear end and above)
    if (this.walked && r.hands && !seat) { const m = r.trains[r.driven].mid, a = (r.heading * Math.PI) / 180, b = r.trains[r.driven].q.cab ? -1 : 1, c = this.h.camera; c.position.set(m.x - Math.sin(a) * 40 * b + Math.cos(a) * 13, m.y + 11, m.z + Math.cos(a) * 40 * b + Math.sin(a) * 13); this.look.set(m.x, m.y + 2, m.z); c.up.set(0, 1, 0); c.lookAt(this.look); }
    if ((this.t -= dt) > 0) return; const T = r.told; this.t = T ? 0.1 : 0.25; let said = '';
    if (T) {
      const b = T.block, c = this.cells, pc = Math.round(Math.abs(T.power) * 100), stop = b[OUT.toStop]; said = T.hint; c[0].textContent = b[OUT.kmh].toFixed(0); c[1].textContent = `km/h\nlimit ${b[OUT.limit]}`;
      c[2].textContent = T.power > 0.04 ? `${T.reverse ? 'Back' : 'Power'} ${pc} %` : T.power < -0.04 ? `Brake ${pc} %` : 'Rolling'; const u = c[3].style; u.width = `${pc / 2}%`; u.left = T.power >= 0 ? '50%' : `${50 - pc / 2}%`; u.background = T.power >= 0 ? '#6fcf7a' : '#e8834a';
      c[4].textContent = T.next || 'End of the line'; c[5].textContent = T.next && stop < 9e4 ? (stop > 995 ? `${(stop / 1000).toFixed(1)} km` : `${stop.toFixed(0)} m`) : '';
    } else { const on = this.h.walker(this.at), eye = on ? this.at : this.h.camera.position, k = this.h.busy() || this.h.taken?.() ? -1 : r.within(eye, on ? 4.5 : 14); this.near = k >= 0 && Math.abs(r.trains[k].v) < 0.6 ? k : -1; said = this.near >= 0 ? 'F: drive the train' : r.said; }
    if (this.row.hidden !== !T) this.row.hidden = !T; if (said !== this.wasSaid) this.say.textContent = this.wasSaid = said;
  }
}
