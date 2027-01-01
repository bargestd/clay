// The toolbox: alter placed structures and name places, in the running city.
//   Select  click a footbridge (or interchange) to select it; drag the gizmo to move it, turn it or stretch it (span,
//           height, width); the panel sets its design, deck height and name, duplicates, resets or hides it.
//           Clicking inside a named area selects the area (rename, change kind, delete).
//   Area    click points on the ground to demarcate an area, Enter (or Done) to close it, then name it as a building,
//           a stretch of road or a place: it becomes a label, a Fly-to entry and the "where" line when you are inside.
//   Surface click a street to see its surface and where it came from (OSM tag, the classifier, set by hand) and set it
//           to asphalt, dirt, concrete or gravel; with a brush chosen every click paints the street. It shows at once
//           (a ribbon over the road) and the next roads + pack run bakes it with kerbs, drains and markings.
// Every change is saved at once: into public/edits/city-edits.json on the dev server, in this browser otherwise
// (Download gives the file). Keys while the toolbox is open: 1 move, 2 turn, 3 stretch, 4 draw an area, Enter close
// the area, 5 road surfaces, Esc cancel / deselect, Delete remove.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { properTurn } from '../editor/turnGizmo';
import type { MouseNav } from '../camera/mouseNav';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { Picker } from '../render/picker';
import type { EditStore } from '../roads/edits';
import type { Structures } from '../roads/structures';
import { DESIGNS } from '../roads/footbridge';
import type { AreaEdit, FootbridgeStyle, SurfaceKind } from '../roads/types';
import { SURFACES, WAY_CLASS, surfaceOfMat, wayLine, type SurfacePatches, type Way, type WayIndex } from '../roads/ways';

type Mode = 'translate' | 'rotate' | 'scale' | 'area' | 'surface';

export interface ToolboxDeps {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  nav: MouseNav;
  picker: Picker;
  terrain: TerrainSampler;
  structures: Structures;
  edits: EditStore;
  /** named areas changed (labels, search) */
  onAreas: (areas: AreaEdit[]) => void;
  /** fly the camera to a point */
  flyTo: (x: number, y: number) => void;
  /** minor roads and their surfaces (loaded when the surface tool opens), and the ribbons of hand-set ones */
  ways: WayIndex;
  patches: SurfacePatches;
}

const AREA_KINDS: { k: AreaEdit['kind']; label: string }[] = [
  { k: 'building', label: 'Building' }, { k: 'road', label: 'Stretch of road' }, { k: 'place', label: 'Place' },
];

export class Toolbox {
  open = false;
  private readonly panel: HTMLDivElement;
  private readonly tc: TransformControls;
  private readonly helper: THREE.Object3D;
  private mode: Mode = 'translate';
  private selected: string | null = null;
  /** interchanges: the deck picked inside the selected kit */
  private selectedDeck: string | null = null;
  private selectedArea: string | null = null;
  private draft: [number, number][] = [];
  private readonly draftLine: THREE.Line;
  private readonly draftDots: THREE.Points;
  private readonly areaLines = new THREE.Group();
  private readonly box = new THREE.Box3Helper(new THREE.Box3(), 0xffd24a);
  /** the selected structure's zone (where the pipeline's decks give way to it), drawn on the ground */
  private readonly zoneLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xffd24a, dashSize: 4, gapSize: 3, depthTest: false, transparent: true }));
  private readonly ray = new THREE.Raycaster();
  private down: { x: number; y: number; t: number } | null = null;
  private status = '';
  private newName = '';
  private newKind: AreaEdit['kind'] = 'building';
  /** surface tool: the street picked, and the brush (a surface every click applies; null = just select) */
  private way: Way | null = null;
  private brush: SurfaceKind | null = null;
  private readonly wayLineObj = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false, transparent: true }));

  constructor(private readonly d: ToolboxDeps) {
    this.panel = document.createElement('div');
    this.panel.id = 'toolbox';
    this.panel.className = 'panel';
    this.panel.hidden = true;
    document.body.appendChild(this.panel);
    this.panel.addEventListener('keydown', (e) => e.stopPropagation());     // typing never flies the camera

    this.tc = new TransformControls(d.camera, d.canvas);
    properTurn(this.tc);
    this.tc.setSpace('local');
    this.tc.size = 0.9;
    this.helper = this.tc.getHelper();
    this.helper.visible = false;
    d.scene.add(this.helper);
    this.tc.addEventListener('dragging-changed', (e) => {
      const dragging = (e as unknown as { value: boolean }).value;
      d.nav.enabled = !dragging;
      if (!dragging) this.commitTransform();
    });

    const lineMat = new THREE.LineBasicMaterial({ color: 0xffd24a, depthTest: false, transparent: true });
    this.draftLine = new THREE.Line(new THREE.BufferGeometry(), lineMat);
    this.draftLine.renderOrder = 999;
    this.draftLine.frustumCulled = false;
    this.draftDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffd24a, size: 7, sizeAttenuation: false, depthTest: false }));
    this.draftDots.renderOrder = 999;
    this.draftDots.frustumCulled = false;
    this.areaLines.name = 'toolbox_areas';
    this.box.visible = false;
    this.zoneLine.renderOrder = 997;
    this.zoneLine.frustumCulled = false;
    this.wayLineObj.renderOrder = 999;
    this.wayLineObj.frustumCulled = false;
    for (const o of [this.draftLine, this.draftDots, this.areaLines, this.box, this.zoneLine, this.wayLineObj]) { o.visible = false; d.scene.add(o); }

    // pointer: capture phase, before the camera controls see it (so a gizmo drag never orbits the camera)
    d.canvas.addEventListener('pointerdown', (e) => {
      if (!this.open || e.button !== 0) return;
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (this.tc.object && this.tc.axis) d.nav.enabled = false;
    }, { capture: true });
    addEventListener('pointerup', (e) => {
      if (!this.open || !this.down) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      const quick = performance.now() - this.down.t < 600;
      this.down = null;
      if (!this.tc.dragging) d.nav.enabled = true;
      if (moved < 5 && quick && e.target === d.canvas) this.click(e.clientX, e.clientY);
    });
    // drawing: a double-click closes the area instead of flying there
    d.canvas.addEventListener('dblclick', (e) => {
      if (this.open && this.mode === 'area') { e.stopImmediatePropagation(); this.finishArea(); }
    }, { capture: true });
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      if (e.code === 'Digit1') this.setMode('translate');
      else if (e.code === 'Digit2') this.setMode('rotate');
      else if (e.code === 'Digit3') this.setMode('scale');
      else if (e.code === 'Digit4') this.setMode('area');
      else if (e.code === 'Digit5') this.setMode('surface');
      else if (e.code === 'Enter' && this.mode === 'area') this.finishArea();
      else if (e.code === 'Escape') { if (this.draft.length) { this.draft = []; this.drawDraft(); } else this.select(null); this.render(); }
      else if (e.code === 'Delete' || e.code === 'Backspace') this.removeSelected();
      else return;
      e.preventDefault();
    });
    d.structures.onBuilt = (p) => { if (p.id === this.selected) this.attach(); };
    this.render();
  }

  toggle(): void { this.setOpen(!this.open); }

  setOpen(on: boolean): void {
    this.open = on;
    this.panel.hidden = !on;
    document.body.classList.toggle('tools-open', on);
    if (!on) { this.select(null); this.draft = []; this.drawDraft(); this.d.nav.enabled = true; this.zoneLine.visible = false; this.pickWay(null); }
    this.areaLines.visible = on;
    this.drawAreas();
    this.render();
  }

  /** per frame: keep the selection box on the selected structure */
  update(): void {
    if (!this.open || !this.selected) return;
    const p = this.d.structures.placed.get(this.selected);
    if (p?.root) { (this.box.box as THREE.Box3).setFromObject(p.root); this.box.visible = true; }
  }

  // ------------------------------------------------------------------ selection and transforms
  /** move on the ground plane, turn about the vertical, stretch on all three axes */
  private gizmo(m: Exclude<Mode, 'area' | 'surface'>): void {
    this.tc.setMode(m);
    this.tc.showX = m !== 'rotate'; this.tc.showZ = m !== 'rotate'; this.tc.showY = m !== 'translate';
  }

  private setMode(m: Mode): void {
    this.mode = m;
    if (m !== 'surface') this.pickWay(null);
    if (m === 'area' || m === 'surface') {
      this.select(null);
      if (m === 'surface') {
        this.draft = []; this.drawDraft();
        if (!this.d.ways.loaded) {
          this.status = 'Loading the roads…';
          this.d.ways.load().then(() => { this.status = ''; this.d.patches.refresh(this.d.edits.data.surfaces); this.render(); })
            .catch(() => { this.status = 'No road index (run the pipeline roads stage)'; this.render(); });
        }
      }
    } else {
      this.gizmo(m);
      this.draft = []; this.drawDraft();
    }
    this.render();
  }

  // ------------------------------------------------------------------ road surfaces
  private pickWay(w: Way | null): void {
    this.way = w;
    this.wayLineObj.visible = !!w;
    if (!w) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(wayLine(w, this.d.terrain), 3));
    this.wayLineObj.geometry.dispose();
    this.wayLineObj.geometry = g;
  }

  private setSurface(w: Way, k: SurfaceKind | null): void {
    this.d.edits.setSurface(w.id, k);
    this.d.patches.refresh(this.d.edits.data.surfaces);
    this.saved();
  }

  private click(x: number, y: number): void {
    if (this.mode === 'surface') {
      const g = this.d.picker.pick(this.d.camera, x, y);
      const w = g && this.d.ways.loaded ? this.d.ways.nearest(g.x, -g.z, 7) : null;
      this.pickWay(w);
      if (w && this.brush) this.setSurface(w, this.brush);
      this.render();
      return;
    }
    if (this.mode === 'area') {
      const p = this.d.picker.pick(this.d.camera, x, y);
      if (!p) return;
      this.draft.push([p.x, -p.z]);
      this.drawDraft();
      this.render();
      return;
    }
    // structures first (raycast their meshes), then named areas under the clicked ground point
    const nx = (x / innerWidth) * 2 - 1, ny = -(y / innerHeight) * 2 + 1;
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.d.camera);
    const hits = this.ray.intersectObject(this.d.structures.group, true).filter((h) => !h.object.name.startsWith('structdecal_'));
    const id = hits.length ? this.d.structures.idOf(hits[0].object) : null;
    if (id) {
      // inside an interchange the click also picks the deck under it
      const p = this.d.structures.placed.get(id);
      let deck: string | null = null;
      if (p?.kind === 'interchange' && p.meshes && hits[0].faceIndex != null && hits[0].object.name === `struct_${id}`) {
        deck = p.meshes.deckIds[p.meshes.triDeck[hits[0].faceIndex]] ?? null;
      }
      if (id !== this.selected) this.select(id);
      this.selectedDeck = deck;
      this.render();
      return;
    }
    const g = this.d.picker.pick(this.d.camera, x, y);
    const area = g ? this.d.edits.data.areas.find((a) => inRing(g.x, -g.z, a.ring)) : undefined;
    this.select(null, area?.id ?? null);
    this.render();
  }

  private select(id: string | null, area: string | null = null): void {
    this.selected = id;
    this.selectedDeck = null;
    this.selectedArea = area;
    this.box.visible = false;
    if (id) this.attach(); else { this.tc.detach(); this.helper.visible = false; this.zoneLine.visible = false; }
    this.drawAreas();
  }

  private drawZone(): void {
    const p = this.selected ? this.d.structures.placed.get(this.selected) : undefined;
    this.zoneLine.visible = !!p;
    if (!p) return;
    const ring = this.d.structures.footprint(p);
    const pts: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
      for (let k = 0; k < n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; pts.push(x, this.d.terrain.heightAt(x, y) + 1, -y); }
    }
    pts.push(pts[0], pts[1], pts[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.zoneLine.geometry.dispose();
    this.zoneLine.geometry = g;
    this.zoneLine.computeLineDistances();
  }

  private attach(): void {
    const p = this.selected ? this.d.structures.placed.get(this.selected) : undefined;
    this.drawZone();
    if (!p?.root) { this.tc.detach(); this.helper.visible = false; return; }
    this.tc.attach(p.root);
    this.gizmo(this.mode === 'area' || this.mode === 'surface' ? 'translate' : this.mode);
    this.helper.visible = true;
  }

  /** the gizmo was released: turn the root's transform into an edit and rebuild where it now stands */
  private commitTransform(): void {
    const id = this.selected;
    const p = id ? this.d.structures.placed.get(id) : undefined;
    if (!id || !p?.root) return;
    const r = p.root;
    const e = this.d.edits.structure(id);
    const sc = e?.scale ?? [1, 1, 1];
    const scale: [number, number, number] = [+(sc[0] * r.scale.x).toFixed(3), +(sc[1] * r.scale.y).toFixed(3), +(sc[2] * r.scale.z).toFixed(3)];
    const heading = +r.rotation.y.toFixed(4);
    this.d.structures.change(id, { edit: { id, x: +r.position.x.toFixed(2), y: +(-r.position.z).toFixed(2), heading, scale } });
    this.saved();
  }

  private removeSelected(): void {
    if (this.selected) {
      const e = this.d.edits.structure(this.selected);
      if (e?.base) this.d.structures.change(this.selected, { remove: true });
      else this.d.structures.change(this.selected, { edit: { id: this.selected, hidden: true } });
      this.select(null);
      this.saved();
    } else if (this.selectedArea) {
      this.d.edits.removeArea(this.selectedArea);
      this.selectedArea = null;
      this.areasChanged();
    }
    this.render();
  }

  // ------------------------------------------------------------------ areas
  private finishArea(): void {
    if (this.draft.length < 3) { this.status = 'An area needs at least three points.'; this.render(); return; }
    const id = `area-${Date.now().toString(36)}`;
    const name = this.newName.trim() || 'Unnamed area';
    const kind = this.newKind;
    this.newName = '';
    this.d.edits.setArea({ id, name, kind, ring: this.draft.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]) });
    this.draft = [];
    this.drawDraft();
    this.mode = 'translate';
    this.selectedArea = id;
    this.areasChanged();
    this.render();
    this.panel.querySelector<HTMLInputElement>('#tbAreaName')?.focus();
  }

  private areasChanged(): void {
    this.d.onAreas(this.d.edits.data.areas);
    this.drawAreas();
    this.saved();
  }

  private drawDraft(): void {
    const pts: number[] = [];
    for (const [x, y] of this.draft) pts.push(x, this.d.terrain.heightAt(x, y) + 1.2, -y);
    if (this.draft.length > 2) pts.push(pts[0], pts[1], pts[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.draftLine.geometry.dispose();
    this.draftLine.geometry = g;
    const gd = new THREE.BufferGeometry();
    gd.setAttribute('position', new THREE.Float32BufferAttribute(pts.slice(0, this.draft.length * 3), 3));
    this.draftDots.geometry.dispose();
    this.draftDots.geometry = gd;
    this.draftLine.visible = this.draftDots.visible = this.draft.length > 0;
  }

  private drawAreas(): void {
    for (const c of [...this.areaLines.children]) { this.areaLines.remove(c); (c as THREE.Line).geometry.dispose(); }
    if (!this.open) return;
    for (const a of this.d.edits.data.areas) {
      const pts: number[] = [];
      const ring = [...a.ring, a.ring[0]];
      for (let i = 0; i + 1 < ring.length; i++) {
        const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6));
        for (let k = 0; k < n; k++) {
          const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
          pts.push(x, this.d.terrain.heightAt(x, y) + 0.8, -y);
        }
      }
      pts.push(pts[0], pts[1], pts[2]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const sel = a.id === this.selectedArea;
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: sel ? 0xffd24a : a.kind === 'road' ? 0xff9a5c : 0x5fd3ff, depthTest: false, transparent: true, opacity: sel ? 1 : 0.8 }));
      l.renderOrder = 998;
      l.frustumCulled = false;
      this.areaLines.add(l);
    }
  }

  private async saved(): Promise<void> {
    const where = await this.d.edits.save();
    this.status = where === 'file' ? 'Saved to public/edits/city-edits.json' : 'Saved in this browser (Download for the file)';
    this.render();
  }

  // ------------------------------------------------------------------ panel
  private render(): void {
    if (!this.open) return;
    const s = this.selected ? this.d.structures.placed.get(this.selected) : undefined;
    const e = this.selected ? this.d.edits.structure(this.selected) : undefined;
    const area = this.selectedArea ? this.d.edits.data.areas.find((a) => a.id === this.selectedArea) : undefined;
    const btn = (m: Mode, label: string, key: string) =>
      `<button type="button" data-mode="${m}" class="${this.mode === m ? 'on' : ''}" title="${label} (${key})">${label}</button>`;
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));
    let body = '';
    if (this.mode === 'area') {
      body = `<p class="hint">Click points on the ground round the area, then Enter or Done. Double-click also closes it.</p>
        <label>Name <input id="tbNewName" type="text" placeholder="e.g. Accra Mall" autocomplete="off" value="${esc(this.newName)}"></label>
        <label>Kind <select id="tbNewKind">${AREA_KINDS.map((k) => `<option value="${k.k}" ${k.k === this.newKind ? 'selected' : ''}>${k.label}</option>`).join('')}</select></label>
        <div class="row"><span>${this.draft.length} point${this.draft.length === 1 ? '' : 's'}</span>
          <button type="button" id="tbUndo" ${this.draft.length ? '' : 'disabled'}>Undo point</button>
          <button type="button" id="tbDone" ${this.draft.length >= 3 ? '' : 'disabled'}>Done</button></div>`;
    } else if (s?.kind === 'interchange') {
      const deck = this.selectedDeck ? s.site.decks.find((d) => d.id === this.selectedDeck) : undefined;
      const de = deck ? e?.decks?.[deck.id] : undefined;
      const hiddenDecks = Object.entries(e?.decks ?? {}).filter(([, v]) => v.hidden).map(([k]) => k);
      body = `<div class="sel">${esc(s.name)} <span class="tag">interchange · ${s.site.decks.length} decks${e?.base ? ' · copy' : ''}</span></div>
        <label>Name <input id="tbName" type="text" value="${esc(s.name)}" autocomplete="off"></label>
        <label>Levels × <input id="tbLevels" type="number" step="0.05" min="0.3" max="2.5" value="${(e?.levels ?? 1).toFixed(2)}"></label>
        ${deck ? `<div class="sel sub">Deck: ${esc(deck.name ?? deck.id)} <span class="tag">${deck.w} m, ${deck.lanes} lane${deck.lanes === 1 ? '' : 's'}${deck.oneway ? ', one way' : ''}</span></div>
        <label>Raise / lower (m) <input id="tbDeckDh" type="number" step="0.25" min="-12" max="12" value="${(de?.dh ?? 0).toFixed(2)}"></label>
        <label>Built as <select id="tbDeckSpan"><option value="span" ${(de?.span ?? deck.span) ? 'selected' : ''}>Span on piers</option>
          <option value="wall" ${(de?.span ?? deck.span) ? '' : 'selected'}>Between walls</option></select></label>
        <div class="row"><button type="button" id="tbDeckHide">Hide deck</button></div>`
        : `<p class="hint">Click a deck of the interchange to raise, lower, re-type or hide it. Drag the gizmo to fit the whole kit.</p>`}
        ${hiddenDecks.length ? `<details><summary>Hidden decks (${hiddenDecks.length})</summary><ul class="list">${hiddenDecks.map((k) =>
          `<li><button type="button" data-undeck="${k}">${esc(s.site.decks.find((d) => d.id === k)?.name ?? k)}</button></li>`).join('')}</ul></details>` : ''}
        <div class="row"><button type="button" id="tbReset">Reset</button><button type="button" id="tbDel">${e?.base ? 'Delete' : 'Hide'}</button></div>`;
    } else if (s) {
      const sc = e?.scale ?? [1, 1, 1];
      body = `<div class="sel">${esc(s.name)} <span class="tag">${s.kind}${e?.base ? ' copy' : ''}</span></div>
        <label>Name <input id="tbName" type="text" value="${esc(s.name)}" autocomplete="off"></label>
        <label>Design <select id="tbStyle">
          ${Object.entries(DESIGNS).map(([k, d]) => `<option value="${k}" ${(e?.style ?? s.site.style) === k ? 'selected' : ''}>${d.label}</option>`).join('')}</select></label>
        <label>Deck above road (m) <input id="tbDeckH" type="number" step="0.1" min="4" max="14" value="${(e?.deckH ?? DESIGNS[e?.style ?? s.site.style].deckH).toFixed(1)}"></label>
        <label>Span × <input id="tbSu" type="number" step="0.05" min="0.3" max="4" value="${sc[0]}"></label>
        <label>Width × <input id="tbSw" type="number" step="0.05" min="0.5" max="3" value="${sc[2]}"></label>
        <div class="row"><button type="button" id="tbDup">Duplicate</button><button type="button" id="tbReset">Reset</button>
          <button type="button" id="tbDel">${e?.base ? 'Delete' : 'Hide'}</button></div>`;
    } else if (area) {
      body = `<div class="sel">${esc(area.name)} <span class="tag">${AREA_KINDS.find((k) => k.k === area.kind)?.label ?? area.kind}</span></div>
        <label>Name <input id="tbAreaName" type="text" value="${esc(area.name)}" autocomplete="off"></label>
        <label>Kind <select id="tbAreaKind">${AREA_KINDS.map((k) => `<option value="${k.k}" ${k.k === area.kind ? 'selected' : ''}>${k.label}</option>`).join('')}</select></label>
        <div class="row"><button type="button" id="tbAreaDel">Delete area</button></div>`;
    } else {
      body = `<p class="hint">Click a footbridge or an interchange to select it, or a named area. Drag the gizmo to move, turn or stretch it.</p>`;
    }
    if (this.mode === 'surface') {
      const w = this.way;
      const set = w ? this.d.edits.surface(w.id) : undefined;
      const SRC = ['OSM tag', 'classifier', 'road class', 'set by hand'];
      const now = w ? (set ?? surfaceOfMat(w.mat)) : null;
      const label = (k: string | null) => SURFACES.find((x) => x.k === k)?.label ?? (k === 'pavers' ? 'Block paving' : '');
      body = `<p class="hint">Click a street to see and set its surface. Choose a brush to paint every street you click.</p>
        <label>Brush <select id="tbBrush"><option value="">None (just select)</option>${SURFACES.map((x) =>
          `<option value="${x.k}" ${this.brush === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
        ${w ? `<div class="sel sub">${WAY_CLASS[w.cls] ?? 'road'}, ${Math.round(w.length)} m <span class="tag">way ${w.id}</span></div>
          <p class="hint">Now: <b>${label(now)}</b> ${set ? '(set by hand' + (surfaceOfMat(w.mat) === set ? ', in the road data' : ', shown as a ribbon until the next data run') + ')'
            : `(${SRC[w.src] ?? ''}${w.src === 1 && w.p >= 0 ? `, ${w.p}% paved` : ''})`}</p>
          <div class="row wrap">${SURFACES.map((x) => `<button type="button" data-surf="${x.k}" class="${now === x.k ? 'on' : ''}">${x.label}</button>`).join('')}
            <button type="button" data-surf="" ${set ? '' : 'disabled'}>Auto</button></div>`
        : (this.d.ways.loaded ? '' : '<p class="hint">Loading the roads…</p>')}
        <p class="hint">${this.d.edits.data.surfaces.length} street${this.d.edits.data.surfaces.length === 1 ? '' : 's'} set by hand, ${this.d.patches.count} not yet in the road data
          (<code>npm run data -- roads pack</code> bakes them with kerbs, drains and markings).</p>`;
    }
    const hidden = this.d.edits.data.structures.filter((x) => x.hidden);
    const areas = this.d.edits.data.areas;
    this.panel.innerHTML = `<div class="head"><b>Toolbox</b><button type="button" id="tbClose" aria-label="Close toolbox">×</button></div>
      <div class="modes">${btn('translate', 'Move', '1')}${btn('rotate', 'Turn', '2')}${btn('scale', 'Stretch', '3')}${btn('area', 'Name an area', '4')}${btn('surface', 'Road surface', '5')}</div>
      ${body}
      ${areas.length ? `<details ${this.selectedArea ? 'open' : ''}><summary>Named areas (${areas.length})</summary><ul class="list">${areas.map((a) =>
        `<li><button type="button" data-area="${a.id}">${esc(a.name)}</button><span class="tag">${AREA_KINDS.find((k) => k.k === a.kind)?.label ?? ''}</span></li>`).join('')}</ul></details>` : ''}
      ${hidden.length ? `<details><summary>Hidden structures (${hidden.length})</summary><ul class="list">${hidden.map((h) =>
        `<li><button type="button" data-unhide="${h.id}">${esc(this.d.structures.placed.get(h.id)?.name ?? h.id)}</button></li>`).join('')}</ul></details>` : ''}
      <div class="foot"><span class="status">${esc(this.status)}</span><button type="button" id="tbDownload" title="Download city-edits.json">Download</button></div>`;
    const q = <T extends HTMLElement>(sel: string) => this.panel.querySelector<T>(sel);
    q('#tbClose')?.addEventListener('click', () => this.setOpen(false));
    this.panel.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => this.setMode(b.dataset.mode as Mode)));
    q('#tbDownload')?.addEventListener('click', () => this.d.edits.download());
    q('#tbUndo')?.addEventListener('click', () => { this.draft.pop(); this.drawDraft(); this.render(); });
    q<HTMLInputElement>('#tbNewName')?.addEventListener('input', (ev) => { this.newName = (ev.target as HTMLInputElement).value; });
    q<HTMLSelectElement>('#tbNewKind')?.addEventListener('change', (ev) => { this.newKind = (ev.target as HTMLSelectElement).value as AreaEdit['kind']; });
    q('#tbDone')?.addEventListener('click', () => this.finishArea());
    q<HTMLSelectElement>('#tbBrush')?.addEventListener('change', (ev) => { this.brush = ((ev.target as HTMLSelectElement).value || null) as SurfaceKind | null; });
    this.panel.querySelectorAll<HTMLButtonElement>('[data-surf]').forEach((b) => b.addEventListener('click', () => {
      if (this.way) this.setSurface(this.way, (b.dataset.surf || null) as SurfaceKind | null);
    }));
    this.panel.querySelectorAll<HTMLButtonElement>('[data-area]').forEach((b) => b.addEventListener('click', () => {
      const a = this.d.edits.data.areas.find((x) => x.id === b.dataset.area);
      if (!a) return;
      this.select(null, a.id);
      const c = a.ring.reduce((m, [x, y]) => [m[0] + x / a.ring.length, m[1] + y / a.ring.length], [0, 0]);
      this.d.flyTo(c[0], c[1]);
      this.render();
    }));
    this.panel.querySelectorAll<HTMLButtonElement>('[data-unhide]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.unhide!;
      this.d.structures.change(id, { edit: { id, hidden: false } });
      this.saved();
    }));
    if (s?.kind === 'interchange') {
      const id = s.id;
      const set = (patch: Partial<NonNullable<typeof e>>) => { this.d.structures.change(id, { edit: { id, ...patch } }); this.saved(); };
      const setDeck = (k: string, patch: NonNullable<NonNullable<typeof e>['decks']>[string]) =>
        set({ decks: { ...(e?.decks ?? {}), [k]: { ...(e?.decks?.[k] ?? {}), ...patch } } });
      q<HTMLInputElement>('#tbName')?.addEventListener('change', (ev) => set({ name: (ev.target as HTMLInputElement).value.trim() || undefined }));
      q<HTMLInputElement>('#tbLevels')?.addEventListener('change', (ev) => set({ levels: +(ev.target as HTMLInputElement).value }));
      const dk = this.selectedDeck;
      if (dk) {
        q<HTMLInputElement>('#tbDeckDh')?.addEventListener('change', (ev) => setDeck(dk, { dh: +(ev.target as HTMLInputElement).value }));
        q<HTMLSelectElement>('#tbDeckSpan')?.addEventListener('change', (ev) => setDeck(dk, { span: (ev.target as HTMLSelectElement).value === 'span' }));
        q('#tbDeckHide')?.addEventListener('click', () => { setDeck(dk, { hidden: true }); this.selectedDeck = null; this.render(); });
      }
      this.panel.querySelectorAll<HTMLButtonElement>('[data-undeck]').forEach((b) => b.addEventListener('click', () => setDeck(b.dataset.undeck!, { hidden: false })));
      q('#tbReset')?.addEventListener('click', () => { this.d.structures.change(id, { reset: true }); this.saved(); });
      q('#tbDel')?.addEventListener('click', () => this.removeSelected());
    } else if (s) {
      const id = s.id;
      const set = (patch: Partial<NonNullable<typeof e>>) => { this.d.structures.change(id, { edit: { id, ...patch } }); this.saved(); };
      q<HTMLInputElement>('#tbName')?.addEventListener('change', (ev) => set({ name: (ev.target as HTMLInputElement).value.trim() || undefined }));
      q<HTMLSelectElement>('#tbStyle')?.addEventListener('change', (ev) => set({ style: (ev.target as HTMLSelectElement).value as FootbridgeStyle }));
      q<HTMLInputElement>('#tbDeckH')?.addEventListener('change', (ev) => set({ deckH: +(ev.target as HTMLInputElement).value }));
      const sc = e?.scale ?? [1, 1, 1];
      q<HTMLInputElement>('#tbSu')?.addEventListener('change', (ev) => set({ scale: [+(ev.target as HTMLInputElement).value, sc[1], sc[2]] }));
      q<HTMLInputElement>('#tbSw')?.addEventListener('change', (ev) => set({ scale: [sc[0], sc[1], +(ev.target as HTMLInputElement).value] }));
      q('#tbDup')?.addEventListener('click', () => {
        const base = e?.base ?? s.site.id;
        const nid = `${base}-copy-${Date.now().toString(36)}`;
        const off = 25;
        this.d.structures.change(nid, { edit: { id: nid, base, name: `${s.name} (copy)`, x: s.x + Math.cos(s.heading + Math.PI / 2) * off,
          y: s.y + Math.sin(s.heading + Math.PI / 2) * off, heading: s.heading, style: e?.style, scale: e?.scale, deckH: e?.deckH,
          footbridge: e?.footbridge, surfaceLook: e?.surfaceLook } });
        this.select(nid);
        this.saved();
      });
      q('#tbReset')?.addEventListener('click', () => { this.d.structures.change(id, { reset: true }); this.saved(); });
      q('#tbDel')?.addEventListener('click', () => this.removeSelected());
    }
    if (area) {
      const upd = (patch: Partial<AreaEdit>) => { this.d.edits.setArea({ ...area, ...patch }); this.areasChanged(); this.render(); };
      q<HTMLInputElement>('#tbAreaName')?.addEventListener('change', (ev) => upd({ name: (ev.target as HTMLInputElement).value.trim() || area.name }));
      q<HTMLSelectElement>('#tbAreaKind')?.addEventListener('change', (ev) => upd({ kind: (ev.target as HTMLSelectElement).value as AreaEdit['kind'] }));
      q('#tbAreaDel')?.addEventListener('click', () => this.removeSelected());
    }
  }
}

function inRing(x: number, y: number, r: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
