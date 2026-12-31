// Upstairs as three.js draws it (wasm/accra-mall cinema.rs): the lobby and the five halls, each drawn only from where it can be seen, a hall's seats as one
// instanced draw, and the film on its screen: a video loaded only when someone comes in, its light in the hall from the film's own colours, worked out beforehand.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { geometry } from './fitout';
import { FILM } from './material';
import type { Home } from './home';
import { Piece, type Mall as Core } from '../wasm/mall/accra_mall.js';
import films from './films.json';

/** a film: its file, its length, and its mean colour ten times a second (three bytes each, base64) */
interface Reel { file: string; title: string; seconds: number; light: string }
const REELS = films as Reel[];
const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class Cinema {
  readonly group = new THREE.Group();
  /** the lobby, then the halls */
  readonly parts: THREE.Mesh[] = [];
  private readonly rooms: THREE.Object3D[] = [];
  private readonly screens: THREE.Mesh[] = [];
  private readonly dark = new THREE.MeshBasicMaterial({ color: 0x08080a });
  private readonly lit: THREE.MeshBasicMaterial;
  private playing = -1;
  private video: HTMLVideoElement | null = null;
  private light: Uint8Array | null = null;
  private seen = -1;
  /** how loud a hall is; the pages' checks keep it at 0 */
  volume = 0;
  constructor(private readonly core: Core, solid: THREE.Material, glass: THREE.Material, home: Home | null = null, whole = true) {
    this.group.name = 'mall upstairs';
    this.lit = new THREE.MeshBasicMaterial({ toneMapped: false });
    const make = (p: Piece, m: THREE.Material, name: string): THREE.Mesh | null => { const ix = p.index(); if (!ix.length) { p.free(); return null; } const o = new THREE.Mesh(geometry(p.positions(), p.normals(), p.colours(), ix), m); p.free(); o.name = name; o.receiveShadow = true; return o; };
    // (his cinema seat, brought down with its look baked: home.ts; without the pack, the one made here)
    const own = (whole ? home?.near : home?.far)?.get('cinema'), made = (): THREE.BufferGeometry => { const s = (core.constructor as typeof Core).seat(), g = geometry(s.positions(), s.normals(), s.colours(), s.index()); s.free(); return g; }, seat = own ?? made();
    for (let i = 1; i < core.upper_parts(); i++) {
      const room = new THREE.Group(), name = i === 1 ? 'cinema lobby' : `cinema hall ${i - 1}`; room.name = name;
      const m = make(core.upper_piece(i, false), solid, name)!, g = make(core.upper_piece(i, true), glass, `${name} glass`);
      room.add(m); this.parts.push(m); if (g) { g.renderOrder = 6; room.add(g); }
      if (i > 1) {
        const at = core.seats(i - 2), chairs = new THREE.InstancedMesh(seat, own ? home!.material : solid, 0); chairs.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); chairs.count = at.length / 16; if (own) chairs.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(chairs.count * 4).fill(255), 4, true); chairs.name = `${name} seats`; chairs.receiveShadow = true; chairs.computeBoundingSphere(); room.add(chairs); memory.add('mall goods', at.byteLength);
        const [x, y, z, nx, , nz, w, h] = core.screen(i - 2), sc = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.dark); sc.name = `${name} screen`; sc.position.set(x, y, z); sc.lookAt(x + nx, y, z + nz); room.add(sc); this.screens.push(sc);
      }
      room.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
      room.visible = false; this.rooms.push(room); this.group.add(room);
    }
  }
  /** all of it drawn, for tools/mall/bake.mjs and shine.mjs; null: from the eye again */
  all: boolean | null = null;
  /** what is outside the halls: the shops and their fronts, then the shell; not drawn from deep in one */
  outside: { shops: THREE.Object3D[]; shell: THREE.Object3D[] } = { shops: [], shell: [] };
  private hid = 0;
  /** each frame, before it is drawn */
  private readonly off = new THREE.Vector3(1e5, 0, 1e5);
  frame(camera: THREE.PerspectiveCamera): void {
    // (over its roof one is not in it: counted as far off)
    const at = camera.position, c = at.y > 16 ? this.off : at, bits = this.all ? 0xff : this.core.upper_seen(c.x, -c.z, c.y - 1.4);
    if (bits !== this.seen) { this.seen = bits; this.rooms.forEach((r, i) => { r.visible = (bits >> i & 1) > 0; }); }
    const hide = this.all ? 0 : this.core.shut_in(c.x, -c.z, c.y - 1.4);
    if (hide !== this.hid) { this.hid = hide; for (const o of this.outside.shops) o.visible = hide < 1; for (const o of this.outside.shell) o.visible = hide < 2; }
    const part = this.core.part_at(c.x, -c.z, c.y - 1.4), hall = part >= 4 ? part - 4 : -1;
    if (hall !== this.playing) this.play(hall);
    if (this.video && this.light && this.playing >= 0) {
      const n = this.light.length / 3, t = (this.video.currentTime * 10) % n, a = Math.floor(t), b = (a + 1) % n, k = t - a, l = this.light, v = (o: number): number => (((l[a * 3 + o] * (1 - k) + l[b * 3 + o] * k) / 255) ** 2.2);
      FILM.uFilmLight.value.setRGB(v(0), v(1), v(2)); FILM.uFilmAt.value.w = this.video.readyState > 1 ? this.glow * this.k : 0;
    }
  }
  /** the screen's own brightness, and what it throws into the hall, in the mall's units (its lamps are baked at about 1 to 40) */
  bright = 4.8; glow = 26;
  /** the picture's units against the mall's own page (1 there) */
  set gain(k: number) { this.k = k; this.lit.color.setScalar(this.bright * k); }
  private k = 1;
  private play(hall: number): void {
    if (this.playing >= 0) this.screens[this.playing].material = this.dark;
    this.playing = hall; FILM.uFilmAt.value.w = 0;
    const reel = hall < 0 ? undefined : REELS[hall % REELS.length];
    if (!reel) { this.video?.pause(); return; }
    const v = this.video ?? Object.assign(document.createElement('video'), { loop: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' });
    if (!this.video) { this.video = v; const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; this.lit.map = t; memory.add('mall film', 960 * 402 * 4); }
    v.muted = this.volume <= 0; v.volume = this.volume; v.src = `${import.meta.env.BASE_URL}data/v1/mall/films/${reel.file}`; this.light = bytes(reel.light);
    void v.play().catch(() => { v.muted = true; void v.play().catch(() => {}); });
    this.lit.color.setScalar(this.bright * this.k); const s = this.screens[hall]; s.material = this.lit;
    const [x, y, z, nx, ny, nz, w, h] = this.core.screen(hall); FILM.uFilmAt.value.set(x, y, z, 0); FILM.uFilmWay.value.set(nx, ny, nz); FILM.uFilmSize.value.set(w / 2, h / 2);
  }
  /** the film now, for the pages */
  get film(): { title: string; hall: number; at: number } | null { return this.playing < 0 ? null : { title: REELS[this.playing % REELS.length]?.title ?? '', hall: this.playing, at: this.video?.currentTime ?? 0 }; }
  /** for tools: a film held at a moment, once its frame is there */
  async seek(t: number): Promise<void> { const v = this.video; if (!v) return; v.pause(); await new Promise<void>((r) => { const go = (): void => { v.onseeked = () => r(); v.currentTime = t; }; if (v.readyState > 0) go(); else v.onloadedmetadata = go; setTimeout(r, 4000); }); if (this.lit.map) this.lit.map.needsUpdate = true; }
}
