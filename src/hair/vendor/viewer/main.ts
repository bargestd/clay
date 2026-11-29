import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { decodeHeadAsset } from '../head/headAsset';
import { NECK } from '../head/neck';
import { decodeSdfGrid } from '../head/sdfGrid';
import { COLOR_PRESETS, DYE_PRESETS, hairBaseColor, type HairDye } from '../hair/color';
import { razorCuts } from '../hair/groom';
import type { StyleSettings } from '../hair/settings';
import { HairGenerator, type GeneratedHair } from '../hair/HairGenerator';
import { setHeadField } from '../head/headSdf';
import { isSideburnStyle, setScalpConfig, SIDEBURN_PRESETS, sideburnPreset, sideburnPresetOf, sideburnStyle } from '../head/scalp';
import { STYLES } from '../hair/styles';
import type { HairColor } from '../hair/style';
import { CARD_VIEW } from '../render/cardView';
import { CARDS_VIEW, HairSystem, type HairAs } from '../render/HairSystem';
import { DEFAULT_LIGHTS, type LightSetup } from '../render/lights';
import { GpuTimer } from './gpuTimer';
import { exportGltf } from './exportGltf';
import { setupEditing, type Part } from './editing';
import { buildLibrary, hairSections, presetItems, presetSections } from './library';
import {
  applyBeardPreset, applyBrowPreset, applyMoustachePreset, applyPartStyle, BEARD_PRESETS, beardPresetOf, BROW_PRESETS, browPresetOf, cloneFaceConfig, isPartStyle, MOUSTACHE_PRESETS,
  moustachePresetOf, type FacePart,
} from '../head/face';
import { GroomStore } from './groomStore';

const BASE = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1c2026);

/** Presentation presets: the reference look is a plain backdrop (Clay orange) and soft, frontal light. */
const LOOKS: Record<string, { background: number; lights: Partial<LightSetup> }> = {
  studio: { background: 0x1c2026, lights: DEFAULT_LIGHTS },
  reference: {
    background: 0xd97757,
    lights: { keyAzimuth: 18, keyElevation: 30, keyIntensity: 2.3, fillIntensity: 1.1, rimIntensity: 1.3, ambient: 1.25 },
  },
  grey: { background: 0x8e949a, lights: { ...DEFAULT_LIGHTS, rimIntensity: 1.8, ambient: 1 } },
};

const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 10);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.0, 0);
controls.enableDamping = true;
controls.minDistance = 0.18;
controls.maxDistance = 3.5;

const CAMERAS: Record<string, [number, number, number, number]> = {
  // azimuth°, elevation°, distance, target y
  front: [0, 4, 0.86, -0.02],
  three: [38, 8, 0.86, -0.02],
  threeL: [-38, 8, 0.86, -0.02],
  side: [90, 4, 0.86, -0.02],
  back: [180, 10, 0.86, -0.02],
  close: [28, 14, 0.4, 0.03],
  // One kind of hair shown alone.
  sideburns: [72, 2, 0.44, -0.03],
  beard: [24, 0, 0.52, -0.07],
  moustache: [14, 0, 0.36, -0.052],
  brows: [12, 2, 0.32, 0.012],
};
function setCamera(name: string) {
  const [az, el, d, ty] = CAMERAS[name] ?? CAMERAS.three;
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  controls.target.set(0, ty, 0);
  camera.position.set(Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
  camera.lookAt(controls.target);
  controls.update();
  document.querySelectorAll<HTMLButtonElement>('.cams button').forEach((b) => b.classList.toggle('on', b.dataset.cam === name));
}

/**
 * The head in the room. Everything is drawn in the head's own space (its hair is grown
 * there, and the editors work there), so a head that is tipped over in the room is drawn
 * by turning the room about it the other way: the camera, the lights, and gravity. `camera`
 * is the camera in the room (the one the mouse orbits); `eye` is the same camera as seen
 * from the head's space, which is what the picture is drawn and picked with.
 */
const eye = camera.clone();
/** The point the head turns about: the top of the neck (on the axis it turns on the shoulders about). */
const PIVOT = new THREE.Vector3(NECK.axis[0], -0.075, NECK.axis[1]);
/** As far as a head turns on the shoulders, to either side (degrees). */
const TURN_MOST = 80;
/** The head's turn in the room, and the turn that takes the room into the head's space. */
const headTurn = new THREE.Quaternion(), roomTurn = new THREE.Quaternion();
function syncEye() {
  eye.fov = camera.fov;
  eye.aspect = camera.aspect;
  eye.projectionMatrix.copy(camera.projectionMatrix);
  eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  eye.position.copy(camera.position).sub(PIVOT).applyQuaternion(roomTurn).add(PIVOT);
  eye.quaternion.copy(roomTurn).multiply(camera.quaternion);
  eye.updateMatrixWorld(true);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  syncEye();
}
window.addEventListener('resize', resize);
resize();
setCamera('three');

// Showing one kind of hair alone points the camera at it. Going back to the whole head
// returns the camera to where it was, unless it has been moved by hand since.
let framed: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
controls.addEventListener('start', () => (framed = null));
function frame(part: Part) {
  if (part in CAMERAS) {
    const before = framed ?? { position: camera.position.clone(), target: controls.target.clone() };
    setCamera(part);
    framed = before;
  } else if (framed) {
    camera.position.copy(framed.position);
    controls.target.copy(framed.target);
    controls.update();
    framed = null;
  }
}

/**
 * Binary assets. Hosts that only serve web media types (e.g. an embedded preview) build
 * with VITE_BINARY_AS_TEXT=1 and ship each .bin as base64 text next to it.
 */
async function fetchBinary(path: string): Promise<ArrayBuffer> {
  if (import.meta.env.VITE_BINARY_AS_TEXT !== '1') return (await fetch(`${BASE}${path}`)).arrayBuffer();
  const text = await (await fetch(`${BASE}${path}.txt`)).text();
  const bin = atob(text.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

async function loadTexture(url: string): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const busy = $<HTMLDivElement>('busy');
const statsEl = $<HTMLDivElement>('stats');
const gpuTimer = new GpuTimer(renderer);

async function boot() {
  const [headBuf, scalpBuf, sdfBuf, mask, flow] = await Promise.all([
    fetchBinary('assets/head.bin'),
    fetchBinary('assets/scalp.bin'),
    fetchBinary('assets/head_sdf.bin'),
    loadTexture(`${BASE}textures/hair_mask.png`),
    loadTexture(`${BASE}textures/hair_flow.png`),
  ]);
  const head = decodeHeadAsset(headBuf);
  const field = decodeSdfGrid(sdfBuf);
  // The main thread also needs the field (picking on the head) and the scalp configuration.
  setHeadField(field);
  const store = new GroomStore(!new URLSearchParams(location.search).has('fresh'));
  setScalpConfig(store.scalp);
  const hair = new HairSystem(head, decodeHeadAsset(scalpBuf), mask, flow);
  hair.setFace(store.face);
  scene.add(hair.group);
  const generator = new HairGenerator(head.positions, field);

  let currentStyle = '';
  let currentColor: HairColor | null = null;
  let lastAsset: GeneratedHair | null = null;
  /** Shine set by hand: kept through edits of the same style (a style brings its own). */
  let userRoughness: number | null = null;

  /** A style's settings plus the razor lines among its edits (they change what grows, like a setting). */
  function effectiveSettings(id: string): StyleSettings {
    const s = store.settingsFor(id);
    const cuts = razorCuts(store.editsFor(id));
    return cuts.length ? { ...s, cuts: [...(s.cuts ?? []), ...cuts] } : s;
  }

  /**
   * Generate the current style with the current scalp, settings and edits, and show it.
   * `preview`: a slider is still moving, so the scalp map is baked coarsely for now.
   */
  async function regenerate(showBusy = false, preview = false): Promise<void> {
    const id = currentStyle;
    if (showBusy) busy.hidden = false;
    try {
      const asset = await generator.generate(id, store.scalp, store.editsFor(id), effectiveSettings(id));
      if (!asset || currentStyle !== id) return;
      const changedStyle = hair.style?.id !== id;
      hair.setStyle(asset, preview);
      if (currentColor && changedStyle) hair.setColor(currentColor);
      if (changedStyle) userRoughness = null;
      else if (userRoughness !== null) hair.materials.uniforms.uRoughness.value = userRoughness;
      syncColorUi(currentColor ?? asset.style.color);
      lastAsset = asset;
      editing.onAsset(asset);
    } finally {
      if (currentStyle === id && !generator.busy) busy.hidden = true;
    }
  }

  async function selectStyle(id: string) {
    currentStyle = id;
    library.refresh();
    editing.onStyle(id);
    await regenerate(true);
  }

  // The head's pose in the room, in degrees. Nod (+ = chin down) and tilt (+ = towards its right
  // shoulder) tip the head and shoulders together; turn (+ = to its left) is the head on the
  // shoulders, about the neck: looking over a shoulder.
  const pose = { nod: 0, tilt: 0, turn: 0 };
  /** Rocking the head by itself, to show the hair swing: the time it started (s), or null. */
  let swayFrom: number | null = null;
  const poseNod = $<HTMLInputElement>('poseNod'), poseTilt = $<HTMLInputElement>('poseTilt'), poseTurn = $<HTMLInputElement>('poseTurn');
  /**
   * Turn the room about the head to match a pose: the lights, "up", gravity, and the camera.
   * (The shoulders belong to the room as far as the turn about the neck goes: the hair
   * system turns them, and twists the neck, in the head's space.)
   */
  const turnHead = (nod: number, tilt: number, turn: number) => {
    const rad = THREE.MathUtils.degToRad;
    // The head on the shoulders first (about its own upright axis), then head and shoulders together.
    headTurn.setFromEuler(new THREE.Euler(rad(nod), rad(turn), rad(tilt), 'ZXY'));
    roomTurn.copy(headTurn).invert();
    hair.lights.setFrame(roomTurn);
    hair.down.set(0, -1, 0).applyQuaternion(roomTurn);
    hair.turn = rad(turn);
    syncEye();
  };
  /** Whether a pose button is the pose the head is in ("nod,tilt" or "nod,tilt,turn"). */
  const isPose = (text: string) => {
    const [nod, tilt, turn = 0] = text.split(',').map(Number);
    return nod === pose.nod && tilt === pose.tilt && turn === pose.turn;
  };
  /** Pose the head. `settle`: put the hair where it hangs at once, without the swing (for a still picture). */
  const setPose = (nod: number, tilt: number, turn = 0, settle = false) => {
    pose.nod = Math.max(-180, Math.min(180, nod));
    pose.tilt = Math.max(-90, Math.min(90, tilt));
    pose.turn = Math.max(-TURN_MOST, Math.min(TURN_MOST, turn));
    poseNod.value = String(pose.nod);
    poseTilt.value = String(pose.tilt);
    poseTurn.value = String(pose.turn);
    $<HTMLOutputElement>('poseNodOut').textContent = `${Math.round(pose.nod)}°`;
    $<HTMLOutputElement>('poseTiltOut').textContent = `${Math.round(pose.tilt)}°`;
    $<HTMLOutputElement>('poseTurnOut').textContent = `${Math.round(pose.turn)}°`;
    document.querySelectorAll<HTMLButtonElement>('#poses button').forEach((b) => b.classList.toggle('on', isPose(b.dataset.pose!)));
    turnHead(pose.nod, pose.tilt, pose.turn);
    if (settle) hair.settle();
    invalidate();
  };
  const setSway = (on: boolean) => {
    swayFrom = on ? performance.now() / 1000 : null;
    $<HTMLInputElement>('sway').checked = on;
    if (!on) turnHead(pose.nod, pose.tilt, pose.turn);
    invalidate();
  };
  /** The head upright and the hair at rest, at once: hair is groomed, and thumbnails are taken, as it was grown. */
  const upright = () => {
    if (swayFrom !== null) setSway(false);
    if (pose.nod !== 0 || pose.tilt !== 0 || pose.turn !== 0 || hair.moving) setPose(0, 0, 0, true);
  };

  const editing = setupEditing({
    hair, store, camera: eye, canvas, controls, scene, upright,
    styleId: () => currentStyle,
    regenerate: (preview) => void regenerate(false, preview),
    faceChanged: (final) => {
      hair.setFace(store.face, !final);
      if (final) library.refresh();
    },
    scalpChanged: (final) => {
      setScalpConfig(store.scalp);
      hair.refreshScalp(false, !final);
      if (final) {
        library.refresh();
        void regenerate(true);
      }
    },
    stylesChanged: () => markEdited(),
    skinChanged: () => applySkin(),
    hairColor: () => currentColor ?? lastAsset?.style.color ?? { melanin: 0.9, redness: 0.2, grey: 0 },
    saveStyle: (tab, name) => {
      const data = tab === 'sideburns' ? store.scalp.sideburns : store.face[tab as FacePart];
      store.saveStyle(tab, name, data, captureThumb(tab));
      showOwn(tab);
      library.show(tab);
    },
    showLibrary: (tab) => library.show(tab),
    frame,
  });

  // Library: every preset as a thumbnail card, in tabs and sections.
  const withPreset = (apply: (face: ReturnType<typeof cloneFaceConfig>, id: string) => void, id: string) => {
    const face = cloneFaceConfig(store.face);
    apply(face, id);
    return face;
  };
  // A style of the user's own is picked, recognised and removed by its id; the built-in ones by theirs.
  const own = (tab: string, id: string) => store.userStyles(tab).find((s) => s.id === id);
  const facePart = (tab: FacePart, apply: (face: ReturnType<typeof cloneFaceConfig>, id: string) => void, current: () => string | null) => ({
    pick: (id: string) => {
      const mine = own(tab, id);
      editing.api.setFace(mine ? withPreset((face) => applyPartStyle(face, tab, mine.data), id) : withPreset(apply, id));
    },
    current: () => store.userStyles(tab).find((s) => isPartStyle(store.face, tab, s.data))?.id ?? current(),
    remove: (id: string) => {
      store.deleteStyle(tab, id);
      showOwn(tab);
    },
  });
  const library = buildLibrary($('libTabs'), $('styles'), [
    {
      id: 'hair', title: 'Hair', sections: hairSections(STYLES), pick: (id) => void selectStyle(id), current: () => currentStyle,
      edited: (id) => store.hasEdits(id) || store.hasSettings(id),
    },
    { id: 'beard', title: 'Beard', sections: presetSections(BEARD_PRESETS), ...facePart('beard', applyBeardPreset, () => beardPresetOf(store.face.beard)) },
    { id: 'moustache', title: 'Moustache', sections: presetSections(MOUSTACHE_PRESETS), ...facePart('moustache', applyMoustachePreset, () => moustachePresetOf(store.face.moustache)) },
    {
      id: 'sideburns', title: 'Sideburns', sections: [{ title: '', items: presetItems(SIDEBURN_PRESETS) }],
      pick: (id) => {
        const mine = own('sideburns', id);
        editing.api.setScalp({ ...store.scalp, sideburns: mine ? sideburnStyle(mine.data, store.scalp.sideburns) : sideburnPreset(id, store.scalp.sideburns) });
      },
      current: () => store.userStyles('sideburns').find((s) => isSideburnStyle(s.data, store.scalp.sideburns))?.id ?? sideburnPresetOf(store.scalp.sideburns),
      remove: (id) => {
        store.deleteStyle('sideburns', id);
        showOwn('sideburns');
      },
    },
    { id: 'brows', title: 'Brows', sections: [{ title: '', items: presetItems(BROW_PRESETS) }], ...facePart('brows', applyBrowPreset, () => browPresetOf(store.face.brows)) },
  ], BASE, (id) => editing.onLibrary(id));
  const showOwn = (tab: string) => library.setOwn(tab, store.userStyles(tab).map((s) => ({ id: s.id, name: s.name, thumb: s.thumb })));
  for (const tab of ['beard', 'moustache', 'sideburns', 'brows']) showOwn(tab);

  /**
   * A thumbnail of the head as it is now, framed on one kind of hair, as a PNG with no
   * background (a data URL): the picture is drawn on black and on white, and what differs
   * between the two is empty, as the library's own thumbnails are made.
   */
  function captureThumb(tab: string): string | undefined {
    const SIZE = 224;
    upright();
    const keep = { position: camera.position.clone(), target: controls.target.clone(), background: (scene.background as THREE.Color).clone() };
    // Nothing but the head and its hair: the editors' points and cursors are left out.
    const hidden = scene.children.filter((o) => o !== hair.group && o.visible);
    for (const o of hidden) o.visible = false;
    const overlay = hair.overlay;
    hair.overlay = 0;
    const [az, el, d, ty] = CAMERAS[tab] ?? CAMERAS.three;
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    controls.target.set(0, ty, 0);
    camera.position.set(Math.sin(a) * Math.cos(e) * d, ty + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d);
    camera.lookAt(controls.target);
    syncEye();
    const flat = document.createElement('canvas');
    flat.width = flat.height = SIZE;
    const g = flat.getContext('2d', { willReadFrequently: true });
    let out: string | undefined;
    if (g) {
      const shoot = (hex: number) => {
        (scene.background as THREE.Color).set(hex);
        hair.update(renderer, eye, 0);
        renderer.render(scene, eye);
        // The middle square of the picture: the head sits there.
        const w = canvas.width, h = canvas.height, side = Math.min(w, h) * 0.86;
        g.clearRect(0, 0, SIZE, SIZE);
        g.drawImage(canvas, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
        return g.getImageData(0, 0, SIZE, SIZE);
      };
      const black = shoot(0x000000), white = shoot(0xffffff);
      const img = g.createImageData(SIZE, SIZE);
      for (let i = 0; i < img.data.length; i += 4) {
        const diff = (white.data[i] - black.data[i] + white.data[i + 1] - black.data[i + 1] + white.data[i + 2] - black.data[i + 2]) / 765;
        let alpha = 1 - diff;
        alpha = alpha > 0.985 ? 1 : alpha < 0.015 ? 0 : alpha;
        for (let k = 0; k < 3; k++) img.data[i + k] = alpha > 0 ? Math.min(255, black.data[i + k] / alpha) : 0;
        img.data[i + 3] = Math.round(alpha * 255);
      }
      g.putImageData(img, 0, 0);
      out = flat.toDataURL('image/png');
    }
    // Everything back as it was.
    (scene.background as THREE.Color).copy(keep.background);
    camera.position.copy(keep.position);
    controls.target.copy(keep.target);
    camera.lookAt(controls.target);
    controls.update();
    for (const o of hidden) o.visible = true;
    hair.overlay = overlay;
    syncEye();
    renderer.render(scene, eye);
    return out;
  }
  let ownKey = '';
  function markEdited() {
    // (An import brings its own saved styles.)
    const key = ['beard', 'moustache', 'sideburns', 'brows'].map((tab) => store.userStyles(tab).map((x) => x.id).join()).join('|');
    if (key !== ownKey) {
      ownKey = key;
      for (const tab of ['beard', 'moustache', 'sideburns', 'brows']) showOwn(tab);
    }
    library.refresh();
  }

  // Colour: swatches, and sliders for the pigment itself and the hair's shine.
  const colorBox = $<HTMLDivElement>('colorSliders');
  const colorInputs: Record<string, HTMLInputElement> = {};
  const colorRows: Array<[string, string, string]> = [
    ['melanin', 'Melanin', 'Blonde or white … black'], ['redness', 'Redness', 'Share of red pigment (auburn, ginger)'],
    ['grey', 'Grey', 'Share of unpigmented strands'], ['shine', 'Shine', 'Matte and dry … glossy, as with gel or oil'],
  ];
  for (const [key, label, title] of colorRows) {
    const row = document.createElement('label');
    row.className = 'row';
    row.textContent = label;
    row.title = title;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min: '0', max: '1', step: '0.01', value: '0.5' });
    input.addEventListener('input', () => {
      currentColor = { melanin: +colorInputs.melanin.value, redness: +colorInputs.redness.value, grey: +colorInputs.grey.value };
      hair.setColor(currentColor);
      // Shine 0..1 maps to fibre roughness 0.55..0.18.
      if (key === 'shine') hair.materials.uniforms.uRoughness.value = userRoughness = 0.55 - 0.37 * +input.value;
      sw.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    });
    colorInputs[key] = input;
    row.append(input);
    colorBox.append(row);
  }
  // Dye: the tips, the top of the head, or all of the hair in another colour.
  const dyeMode = $<HTMLSelectElement>('dyeMode'), dyeColor = $<HTMLInputElement>('dyeColor'), dyeReach = $<HTMLInputElement>('dyeReach');
  const currentDye = (): HairDye | null => (dyeMode.value === 'none' ? null : { mode: dyeMode.value as HairDye['mode'], color: dyeColor.value, reach: +dyeReach.value });
  const setDye = (dye: HairDye | null) => {
    dyeMode.value = dye?.mode ?? 'none';
    if (dye) {
      dyeColor.value = dye.color;
      dyeReach.value = String(dye.reach);
    }
    applyDye();
  };
  const applyDye = () => {
    $<HTMLElement>('dyeBox').hidden = dyeMode.value === 'none';
    dyeReach.disabled = dyeMode.value === 'all';
    hair.setDye(currentDye());
  };
  for (const el of [dyeMode, dyeColor, dyeReach]) el.addEventListener('input', applyDye);
  for (const [name, hex] of DYE_PRESETS) {
    const b = document.createElement('button');
    b.style.background = hex;
    b.title = name;
    b.setAttribute('aria-label', name);
    b.addEventListener('click', () => {
      dyeColor.value = hex;
      applyDye();
    });
    $<HTMLDivElement>('dyeColors').append(b);
  }
  // Skin: the grey mannequin the reference renders use, or a skin tone. It is the character's, so it is kept with the hairline and the face.
  const SKINS: Array<[string, string | null]> = [
    ['Mannequin (grey)', null], ['Porcelain', '#f0d8c8'], ['Fair', '#e4c1a6'], ['Light', '#d3a98a'], ['Tan', '#b98d70'], ['Brown', '#9a7058'],
    ['Deep brown', '#7c5745'], ['Dark', '#614437'], ['Deep', '#4a332b'], ['Ebony', '#362621'],
  ];
  const skins = $<HTMLDivElement>('skins'), skinColor = $<HTMLInputElement>('skinColor');
  const applySkin = () => {
    hair.setSkin(store.skin);
    skins.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('on', (b.dataset.skin || null) === store.skin));
    if (store.skin) skinColor.value = store.skin;
  };
  const setSkin = (hex: string | null, final = true) => {
    store.setSkin(hex);
    if (final) store.commit();
    applySkin();
  };
  for (const [name, hex] of SKINS) {
    const b = document.createElement('button');
    b.style.background = hex ?? '#a2a9b1';
    b.title = name;
    b.dataset.skin = hex ?? '';
    b.setAttribute('aria-label', name);
    b.addEventListener('click', () => setSkin(hex));
    skins.append(b);
  }
  skinColor.addEventListener('input', () => setSkin(skinColor.value, false));
  skinColor.addEventListener('change', () => setSkin(skinColor.value));
  applySkin();

  // The tone painted on the skin under the hair.
  const shadeOn = $<HTMLInputElement>('scalpShadeOn'), shadeAmount = $<HTMLInputElement>('scalpShade');
  const applyShade = () => {
    shadeAmount.disabled = !shadeOn.checked;
    hair.scalpShade = shadeOn.checked ? +shadeAmount.value : 0;
  };
  const setScalpShade = (v: number) => {
    shadeOn.checked = v > 0;
    if (v > 0) shadeAmount.value = String(v);
    applyShade();
  };
  shadeOn.addEventListener('input', applyShade);
  shadeAmount.addEventListener('input', applyShade);
  applyShade();

  /** Show a colour (and the current shine) on the sliders. */
  const syncColorUi = (c: HairColor) => {
    colorInputs.melanin.value = String(c.melanin);
    colorInputs.redness.value = String(c.redness);
    colorInputs.grey.value = String(c.grey);
    colorInputs.shine.value = String(Math.min(1, Math.max(0, (0.55 - hair.materials.uniforms.uRoughness.value) / 0.37)));
  };
  const sw = $<HTMLDivElement>('colors');
  for (const c of COLOR_PRESETS) {
    const b = document.createElement('button');
    // Swatch = the diffuse appearance of the base colour (base^0.7), encoded to sRGB.
    const [r, g, bl] = hairBaseColor(c).map((v) => Math.round(new THREE.Color(Math.pow(v, 0.7), 0, 0).convertLinearToSRGB().r * 255));
    b.style.background = `rgb(${r},${g},${bl})`;
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    b.addEventListener('click', () => {
      currentColor = c;
      hair.setColor(c);
      syncColorUi(c);
      sw.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
    sw.append(b);
  }

  // Controls.
  document.querySelectorAll<HTMLButtonElement>('.cams button').forEach((b) => b.addEventListener('click', () => setCamera(b.dataset.cam!)));
  const applyLights = () => {
    hair.lights.apply({
      ...hair.lights.setup,
      keyAzimuth: +$<HTMLInputElement>('keyAz').value,
      keyElevation: +$<HTMLInputElement>('keyEl').value,
      rimIntensity: +$<HTMLInputElement>('rim').value,
    });
  };
  for (const id of ['keyAz', 'keyEl', 'rim']) $<HTMLInputElement>(id).addEventListener('input', applyLights);
  $<HTMLInputElement>('wind').addEventListener('change', (e) => (hair.windEnabled = (e.target as HTMLInputElement).checked));
  const setWindSpeed = (v: number) => {
    hair.windSpeed = Math.max(0.2, Math.min(3, v));
    $<HTMLInputElement>('windSpeed').value = String(hair.windSpeed);
    $<HTMLOutputElement>('windSpeedOut').textContent = `×${hair.windSpeed.toFixed(2)}`;
  };
  $<HTMLInputElement>('windSpeed').addEventListener('input', (e) => setWindSpeed(+(e.target as HTMLInputElement).value));
  // Pose and gravity. Posing the head puts the editing tools away: hair is groomed with the head upright.
  const posed = (nod: number, tilt: number, turn: number) => {
    if (nod !== 0 || tilt !== 0 || turn !== 0) {
      editing.api.setTool('orbit');
      editing.api.setHeadMode('none');
      editing.api.setFaceMode('none');
    }
    setPose(nod, tilt, turn);
  };
  poseNod.addEventListener('input', () => posed(+poseNod.value, pose.tilt, pose.turn));
  poseTilt.addEventListener('input', () => posed(pose.nod, +poseTilt.value, pose.turn));
  poseTurn.addEventListener('input', () => posed(pose.nod, pose.tilt, +poseTurn.value));
  document.querySelectorAll<HTMLButtonElement>('#poses button').forEach((b) => b.addEventListener('click', () => {
    const [nod, tilt, turn = 0] = b.dataset.pose!.split(',').map(Number);
    posed(nod, tilt, turn);
  }));
  const setGravity = (on: boolean) => {
    hair.gravityEnabled = on;
    $<HTMLInputElement>('gravity').checked = on;
    invalidate();
  };
  $<HTMLInputElement>('gravity').addEventListener('change', (e) => setGravity((e.target as HTMLInputElement).checked));
  $<HTMLInputElement>('sway').addEventListener('change', (e) => {
    const on = (e.target as HTMLInputElement).checked;
    if (on) {
      editing.api.setTool('orbit');
      editing.api.setHeadMode('none');
      editing.api.setFaceMode('none');
    }
    setSway(on);
  });
  function setLook(name: string) {
    const look = LOOKS[name] ?? LOOKS.studio;
    lookName = name;
    if (hair.debug !== CARDS_VIEW) (scene.background as THREE.Color).set(look.background);
    // The library's thumbnails have no background of their own: they sit on the look's.
    document.documentElement.style.setProperty('--backdrop', `#${look.background.toString(16).padStart(6, '0')}`);
    const l = { ...DEFAULT_LIGHTS, ...look.lights };
    hair.lights.apply(l);
    $<HTMLInputElement>('keyAz').value = String(l.keyAzimuth);
    $<HTMLInputElement>('keyEl').value = String(l.keyElevation);
    $<HTMLInputElement>('rim').value = String(l.rimIntensity);
    $<HTMLSelectElement>('look').value = name;
  }
  $<HTMLSelectElement>('look').addEventListener('change', (e) => setLook((e.target as HTMLSelectElement).value));
  $<HTMLSelectElement>('lod').addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    hair.lodOverride = v === 'auto' ? null : +v;
  });
  // Views: the finished picture, one quantity of the shading, or the cards view (the hair's
  // geometry, plain, with its polygons outlined, on a dark backdrop).
  let lookName = 'reference';
  const setDebug = (v: number) => {
    hair.debug = v;
    $<HTMLSelectElement>('debug').value = String(v);
    $<HTMLInputElement>('wire').checked = v === CARDS_VIEW;
    document.querySelectorAll<HTMLButtonElement>('#cardsView').forEach((b) => b.classList.toggle('on', v === CARDS_VIEW));
    (scene.background as THREE.Color).set(v === CARDS_VIEW ? CARD_VIEW.backdrop : (LOOKS[lookName] ?? LOOKS.studio).background);
  };
  $<HTMLSelectElement>('debug').addEventListener('change', (e) => setDebug(+(e.target as HTMLSelectElement).value));
  $<HTMLInputElement>('wire').addEventListener('change', (e) => setDebug((e.target as HTMLInputElement).checked ? CARDS_VIEW : 0));
  $<HTMLButtonElement>('cardsView').addEventListener('click', () => setDebug(hair.debug === CARDS_VIEW ? 0 : CARDS_VIEW));
  $<HTMLInputElement>('hairOnly').addEventListener('change', (e) => (hair.headVisible = !(e.target as HTMLInputElement).checked));
  // Hosts that sandbox downloads (e.g. an embedded preview) build with VITE_HIDE_EXPORT=1.
  if (import.meta.env.VITE_HIDE_EXPORT === '1') $<HTMLButtonElement>('export').hidden = true;
  $<HTMLButtonElement>('export').addEventListener('click', () => exportGltf(hair, mask));

  // Render loop. A frame is drawn only when something changed (the camera, the hair, a
  // control, the wind): a still view costs the GPU nothing.
  const timer = new THREE.Timer();
  /** Draw every frame regardless (for measuring; also ?continuous in the address). */
  let continuous = new URLSearchParams(location.search).has('continuous');
  let drawUntil = 0, lastDraw = 0, seenVersion = -1, wasActive = false;
  const invalidate = (ms = 250) => (drawUntil = Math.max(drawUntil, performance.now() + ms));
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'change', 'click', 'touchmove', 'resize']) {
    window.addEventListener(type, () => {
      // (The editors pick with the eye: it is where the camera is now, before they hear of the event.)
      syncEye();
      invalidate();
    }, { capture: true, passive: true });
  }
  controls.addEventListener('change', () => invalidate());

  // Resolution. 'auto' draws at the screen's full resolution, and drops it while the view is
  // moving if frames come too slowly; a view at rest is always drawn at full resolution.
  type Resolution = 'auto' | 'full' | 'half';
  const fullRatio = Math.min(window.devicePixelRatio, 2);
  // (Automated runs take their pictures at full resolution, however slow the machine.)
  let resolution: Resolution = navigator.webdriver ? 'full' : 'auto';
  let scale = 1, frameMs = 16, slow = 0, quick = 0;
  const setRatio = (r: number) => {
    if (Math.abs(renderer.getPixelRatio() - r) > 1e-3) renderer.setPixelRatio(r);
  };
  const setResolution = (r: Resolution) => {
    resolution = r;
    scale = 1;
    slow = quick = 0;
    $<HTMLSelectElement>('resolution').value = r;
    setRatio(fullRatio * (r === 'half' ? 0.5 : 1));
    invalidate();
  };
  $<HTMLSelectElement>('resolution').value = resolution;
  $<HTMLSelectElement>('resolution').addEventListener('change', (e) => setResolution((e.target as HTMLSelectElement).value as Resolution));

  // Short hair, the face's hair and an afro's coat: single strands and coat layers, or the cards that stand in for them.
  const setHairAs = (v: HairAs) => {
    hair.hairAs = v;
    $<HTMLSelectElement>('hairAs').value = v;
  };
  $<HTMLSelectElement>('hairAs').addEventListener('change', (e) => setHairAs((e.target as HTMLSelectElement).value as HairAs));

  // What each level of detail draws.
  const lodTable = $<HTMLTableSectionElement>('lodRows');
  const count = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1000).toFixed(0)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
  let lodKey = '';
  const showLods = () => {
    const rows = hair.lodStats, current = hair.stats.lod;
    const key = JSON.stringify(rows) + current;
    if (key === lodKey) return;
    lodKey = key;
    lodTable.replaceChildren(...rows.map((r, i) => {
      const tr = document.createElement('tr');
      tr.classList.toggle('on', i === current);
      tr.title = (i === 0 ? `Used when the head is taller than ${r.fromPixels} px on screen` : i < 3 ? `Used when the head is taller than ${r.fromPixels} px on screen (and shorter than LOD ${i - 1}'s)` : 'Used when the head is smaller still')
        + (r.standIn ? '. Cards stand in for the strands and the coat layers here' : '');
      for (const text of [`LOD ${i}`, count(r.cards), count(r.strands), r.coatLayers ? String(r.coatLayers) : '–', count(r.cardTriangles + r.strandTriangles + r.coatTriangles)]) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.append(td);
      }
      return tr;
    }));
  };

  let frames = 0, fpsTime = 0, fps = 0;
  const showStats = (idle: boolean) => {
    const s = hair.stats;
    const info = renderer.info.render;
    statsEl.textContent =
      `${idle ? 'idle: nothing to redraw' : `${fps.toFixed(0)} fps   GPU ${gpuTimer.ms !== null ? gpuTimer.ms.toFixed(2) + ' ms' : 'n/a'}`}${scale < 1 ? `   ${Math.round(scale * 100)}% resolution` : ''}\n` +
      `LOD ${s.lod}   ${s.cards} cards   ${(s.hairTriangles / 1000).toFixed(1)}k tris\n` +
      `${(s.strands / 1000).toFixed(1)}k strands (+ coat)   ${(s.shellTriangles / 1000).toFixed(1)}k tris\n` +
      `head ${(s.headTriangles / 1000).toFixed(0)}k   ${info.calls} draws   built in ${s.generationMs.toFixed(0)} ms`;
    showLods();
  };
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = timer.getDelta(), now = performance.now();
    const gliding = controls.update();
    // Rocking the head: a slow nod, a slower tilt, and a look from side to side, about the pose it was given.
    if (swayFrom !== null) {
      const t = now / 1000 - swayFrom;
      turnHead(pose.nod + 24 * Math.sin(t * 1.5), pose.tilt + 16 * Math.sin(t * 1.05), pose.turn + 32 * Math.sin(t * 1.27));
    }
    syncEye();
    // (A frame in which the hair was rebuilt is slow because of that, not because of what there is to draw.)
    const rebuilt = hair.version !== seenVersion;
    if (rebuilt) {
      seenVersion = hair.version;
      invalidate();
    }
    // (Hair that is still swinging to where it hangs keeps the picture moving.)
    const active = continuous || gliding || hair.windEnabled || swayFrom !== null || hair.moving || now < drawUntil;
    // At rest, one frame is still drawn twice a second, so nothing that changed without saying so stays unseen.
    if (!active && now - lastDraw < 500) {
      if (wasActive) {
        // The view has come to rest: draw it once more, at full resolution.
        wasActive = false;
        frames = 0;
        fpsTime = 0;
        if (resolution === 'auto') setRatio(fullRatio);
        hair.update(renderer, eye, timer.getElapsed());
        renderer.render(scene, eye);
        showStats(true);
      }
      return;
    }
    lastDraw = now;
    if (resolution === 'auto') setRatio(fullRatio * (active ? scale : 1));
    else setRatio(fullRatio * (resolution === 'half' ? 0.5 : 1));
    hair.update(renderer, eye, timer.getElapsed());
    gpuTimer.begin();
    renderer.render(scene, eye);
    gpuTimer.end();
    if (!active) return;
    if (wasActive) {
      frames++;
      fpsTime += dt;
      // Too slow for a while (by the GPU's own clock where it has one): draw fewer pixels while moving. Quick again: back up.
      if (!rebuilt) frameMs += (dt * 1000 - frameMs) * 0.1;
      if (resolution === 'auto') {
        slow = (gpuTimer.ms !== null ? gpuTimer.ms > 24 : frameMs > 28) ? slow + 1 : 0;
        quick = scale < 1 && (gpuTimer.ms !== null ? gpuTimer.ms < 5 : frameMs < 18) ? quick + 1 : 0;
        if (slow > 25 && scale > 0.5) {
          scale = Math.max(0.5, scale * 0.8);
          slow = 0;
          frameMs = 16;
        } else if (quick > (gpuTimer.ms !== null ? 90 : 400)) {
          scale = Math.min(1, scale / 0.8);
          quick = 0;
        }
      }
    }
    wasActive = true;
    if (fpsTime > 0.5) {
      fps = frames / fpsTime;
      frames = 0;
      fpsTime = 0;
      showStats(false);
    }
  });

  // Hook for automated tests and screenshots.
  (window as unknown as { __hair: unknown }).__hair = {
    styles: STYLES.map((s) => s.id),
    selectStyle,
    setCamera,
    setLook,
    /** Backdrop colour alone (the thumbnail script shoots on black and on white to cut the head out). */
    setBackground: (hex: number) => {
      (scene.background as THREE.Color).set(hex);
      invalidate();
    },
    setLod: (l: number | null) => (hair.lodOverride = l),
    setDebug,
    setDye,
    setScalpShade,
    setSkin,
    skin: () => store.skin,
    userStyles: (tab: string) => store.userStyles(tab),
    setColor: (c: HairColor) => {
      currentColor = c;
      hair.setColor(c);
      syncColorUi(c);
    },
    stats: () => hair.stats,
    lodStats: () => hair.lodStats,
    /** Ask for a frame (the view is only redrawn when something changed). */
    invalidate,
    /** Frames drawn so far. */
    frame: () => renderer.info.render.frame,
    /**
     * Milliseconds it takes to draw one frame: `n` frames are drawn one after the other and
     * the time is taken once all of their work is done (no waiting for the screen).
     */
    bench: (n = 30) => {
      const gl = renderer.getContext(), pixel = new Uint8Array(4);
      // (Reading a pixel back waits for everything drawn so far; finish() alone does not, in a browser.)
      const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      syncEye();
      hair.update(renderer, eye, timer.getElapsed());
      renderer.render(scene, eye);
      wait();
      const t = performance.now();
      for (let i = 0; i < n; i++) renderer.render(scene, eye);
      wait();
      return (performance.now() - t) / n;
    },
    /** Draw every frame, for measuring. */
    setContinuous: (on: boolean) => (continuous = on),
    setResolution,
    setHairAs,
    /** Pose the head: nod (+ = chin down) and tilt, in degrees. The hair is put where it hangs at once unless `swing` is true. (The head's turn on the shoulders is kept.) */
    setPose: (nod: number, tilt = 0, swing = false) => setPose(nod, tilt, pose.turn, !swing),
    /** Turn the head on the shoulders, about the neck (degrees, + = to its left). The hair is put where it ends up at once unless `swing` is true. */
    setTurn: (turn: number, swing = false) => setPose(pose.nod, pose.tilt, turn, !swing),
    pose: () => ({ ...pose }),
    setGravity,
    setSway,
    setWind: (on: boolean, speed?: number) => {
      hair.windEnabled = on;
      $<HTMLInputElement>('wind').checked = on;
      if (speed !== undefined) setWindSpeed(speed);
    },
    /** Whether the hair is still swinging to where it hangs. */
    moving: () => hair.moving,
    scalp: () => store.scalp,
    face: () => store.face,
    settings: () => store.settingsFor(currentStyle),
    edits: () => store.editsFor(currentStyle),
    camera,
    controls,
    hair,
    lines: () => lastAsset?.lines ?? null,
    editing: editing.api,
    library,
    ready: true,
  };
  // A change made from outside (a test, a script) is a change like any other: the view is redrawn after it.
  const hook = (window as unknown as { __hair: Record<string, unknown> }).__hair;
  for (const [name, f] of Object.entries(hook)) {
    if (typeof f !== 'function' || !/^(set|select)/.test(name)) continue;
    hook[name] = (...args: unknown[]) => {
      invalidate();
      return (f as (...a: unknown[]) => unknown)(...args);
    };
  }
  const params = new URLSearchParams(location.search);
  setLook(params.get('look') ?? 'reference');
  await selectStyle(params.get('style') ?? STYLES[0].id);
  document.body.dataset.ready = 'true';
}

boot().catch((err) => {
  console.error(err);
  busy.hidden = false;
  busy.textContent = `Failed to start: ${err?.message ?? err}`;
});
