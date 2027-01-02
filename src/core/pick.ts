// Which of the four qualities a game starts on, before anybody has chosen (docs/game/kit.md, 15). At the first start the graphics card is given a
// fixed piece of the work the game gives it, for about a tenth of a second, and what it managed is held against what each quality costs on this
// screen: the best one that keeps 60 pictures a second with some of its range of sharpness left to give up. It is kept in the browser with the
// screen it was for, so it runs again only for another screen, or when the player asks (Settings). What a player chose themselves is
// kept the same way and never changed.
//
// With the scale that holds the frame rate (./frameHold.ts): that one answers a heavy moment, within a quality; this one picks the quality it does it
// in. Should it have to stay at its softest and still be late, the next start of a game nobody chose for is one quality lower (`watchPick`).
//
// An engine piece: the city and an exported game call the same three (pickQuality, qualitySetting, watchPick).
//
// TypeScript, not Rust: the work is the graphics card's, and the sum after it is four lines.
// Cost: the first start, the numbers under PROBE; any other, one read of what is kept. Nothing a frame.
import { defineSetting, onSetting, setSetting } from '../game/kit/settings';
import { PRESET_NAMES, scaleOf, type PresetName } from './quality';
import type { FrameHoldStatus } from './frameHold';

const KEY = 'clay.quality';
export interface Kept { q: PresetName; by: 'player' | 'test'; /** the screen it was for */ on?: string; speed?: number }
/** what each costs on the machine the speed 1 was measured on (Apple M3 Pro, 2 Jan 2027, in a street of Accra): ms whatever the size, and ms a million pixels */
const COST: Record<PresetName, readonly [number, number]> = { low: [1.4, 0.8], medium: [2.1, 1.2], high: [3.7, 4.2], ultra: [4.5, 5.9] };
/** of a 60th of a second, the part a picture may take; the scale that holds the rate has the rest of the sharpness to give up for a heavier street */
const ROOM = 1000 / 60 * 0.9;
/** PROBE: million pixels a ms the same machine did of the test's work */
const ONE = 5;

const readKept = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null; return k && PRESET_NAMES.includes(k.q) ? k : null; } catch { return null; } };
const keep = (k: Kept | null): boolean => { try { if (k) localStorage.setItem(KEY, JSON.stringify(k)); else localStorage.removeItem(KEY); return true; } catch { return false; } };

export interface Machine { speed: number; /** the screen, in its own pixels, and how many of them to one of the page's */ pixels: number; ratio: number; fingers: boolean; cores: number }
/** ms a picture of this quality would take on it, a quarter of the way up the quality's range of sharpness (High a little soft is a better picture than Medium sharp) */
export function takes(q: PresetName, m: Machine): number {
  const [floor, cap] = scaleOf(q), top = Math.min(m.ratio, cap), low = Math.min(top, floor), r = low + (top - low) / 4, [still, each] = COST[q];
  return (still + each * m.pixels / 1e6 * (r / m.ratio) ** 2) / m.speed;
}
export function choose(m: Machine): PresetName {
  // (a phone or a tablet closes a page that holds as much as High does, however fast it draws; and with few cores the city comes in too slowly)
  const most = m.fingers || m.cores <= 4 ? 1 : 3;
  for (let i = most; i > 0; i--) if (takes(PRESET_NAMES[i], m) <= ROOM) return PRESET_NAMES[i];
  return 'low';
}

const VERT = '#version 300 es\nvoid main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }';
// (what a pixel of a street is: some textures read, some sums with them; each pass over the last)
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D t; uniform float k; out vec4 o;
void main(){
  vec2 u = gl_FragCoord.xy / 97. + k; vec3 c = vec3(0.), n = vec3(0., 0., 1.);
  for (int i = 0; i < 12; i++) { vec4 s = texture(t, u); n = normalize(n + s.xyz * 2. - 1.); c += s.rgb * max(dot(n, vec3(.48, .6, .64)), 0.) + pow(max(n.z, 0.), 8.) * .1; u = u * 1.31 + n.xy * .07; }
  o = vec4(c / 12., .5);
}`;
/** million pixels of the test's work the card does in a ms; 0: it has no WebGL2, or would not say */
export function probe(budget = 70): { rate: number; card: string; ms: number } {
  const t0 = performance.now(), c = document.createElement('canvas'), none = { rate: 0, card: '', ms: 0 }; c.width = c.height = 1;
  const gl = c.getContext('webgl2', { powerPreference: 'high-performance', antialias: false, depth: false });
  if (!gl) return none;
  const info = gl.getExtension('WEBGL_debug_renderer_info'), card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), N = 1024;
  try {
    const p = gl.createProgram()!;
    for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return { ...none, card };
    gl.useProgram(p);
    const noise = new Uint8Array(256 * 256 * 4); let h = 1; for (let i = 0; i < noise.length; i++) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; noise[i] = h >>> 24; }
    const tex = (w: number, data: Uint8Array | null, mips: boolean): WebGLTexture => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, w, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return t; };
    const to = tex(N, null, false), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    tex(256, noise, true); gl.viewport(0, 0, N, N); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const k = gl.getUniformLocation(p, 'k'), px = new Uint8Array(4);
    // (one pixel read back: the card has to be done. Nothing else is being drawn yet, so the wait is the work's)
    const run = (passes: number): number => { const at = performance.now(); for (let i = 0; i < passes; i++) { gl.uniform1f(k, i * 0.37); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - at; };
    run(1);
    // (more at a time until one go takes 8 ms, then the best of them: a card that was asleep is slow to begin with)
    let n = 1, best = 0; const begun = performance.now();
    while (performance.now() - begun < budget) { const ms = run(n); best = Math.max(best, n * N * N / 1e6 / Math.max(ms, 0.05)); if (ms < 8 && n < 256) n *= 2; else if (ms > budget / 2) break; }
    return { rate: best, card, ms: performance.now() - t0 };
  } finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
const screenNow = (): string => `${screen.width}x${screen.height}x${devicePixelRatio}`;
export const machine = (rate: number): Machine => ({ speed: Math.max(rate / ONE, 0.01), ratio: devicePixelRatio || 1, pixels: screen.width * screen.height * (devicePixelRatio || 1) ** 2,
  fingers: matchMedia('(hover: none) and (pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 4 });

/** the quality to start with: the address's own (?q=) first, then the player's, then the test's, which is made if there is none for this screen */
export function pickQuality(params: URLSearchParams): PresetName | undefined {
  if (params.has('q') || params.has('harness')) return undefined;
  const k = readKept(), here = screenNow();
  if (k && (k.by === 'player' || k.on === here)) return k.q;
  // (a page a program opened, a check or a bench, starts where it always did: ?pick=1 has it tested all the same)
  if (navigator.webdriver && params.get('pick') !== '1') return undefined;
  const { rate } = probe(); if (!rate) return undefined;
  const m = machine(rate), q = choose(m);
  keep({ q, by: 'test', on: here, speed: +m.speed.toFixed(2) });
  return q;
}

/** the panels' names for it (src/game/kit/menus.ts): how the quality was come by */
export const qualityBy = (): string => { const k = readKept(); return !k ? '' : k.by === 'player' ? 'your own choice' : 'picked by a test of this device'; };
/** the page loaded again at this address. (An address that differs only after its # is a jump within the page to a browser, and loads nothing) */
export function loadAgain(u: URL): void {
  if (u.pathname + u.search !== location.pathname + location.search) { location.assign(u); return; }
  history.replaceState(history.state, '', u); location.reload();
}
let again: (() => void) | null = null;
/** what was kept is forgotten, and the game loads again with a new test */
export function testAgain(): void { keep(null); again?.(); }
/** the setting, for the panels: changing it is the player's choice, kept, and the game loads again. `reload`: with this in the address, or with nothing there and what is kept decides */
export function qualitySetting(now: PresetName, reload: (q: PresetName | null) => void): void {
  const asIs = PRESET_NAMES.indexOf(now);
  defineSetting({ key: 'picture.quality', label: 'Picture quality', doc: 'how much is drawn; loads the game again', kind: 'choice', def: asIs, options: ['Low', 'Medium', 'High', 'Ultra'] });
  setSetting('picture.quality', asIs);
  onSetting('picture.quality', (v) => { if (v !== asIs) { const q = PRESET_NAMES[v]; reload(keep({ q, by: 'player' }) ? null : q); } });
  again = () => reload(null);
}

/** while it is played: a quality the test picked that the softest picture cannot carry is one lower at the next start. Looked at every ten seconds,
 *  from the second minute on (the first is the world coming in), and no more once it is done */
export function watchPick(now: PresetName, status: () => FrameHoldStatus, floor: number, playing: () => boolean): void {
  const k = readKept(); if (k?.by !== 'test' || k.q !== now || now === 'low') return;
  let late = 0, beats = 0;
  const beat = window.setInterval(() => {
    const s = status(); if (++beats <= 6 || !s.on || !s.budgetMs || document.hidden || !playing()) { late = 0; return; }
    const tick = 1000 / 60, soft = s.ratio <= floor + 0.01, slow = (soft && s.gpuMs > tick * 1.05) || s.cpuMs > tick;
    late = slow ? late + 1 : 0;
    if (late < 3) return;
    clearInterval(beat);
    // (not over what they have chosen meanwhile, in another tab)
    const k2 = readKept(); if (k2?.by === 'test' && k2.q === now) keep({ ...k2, q: PRESET_NAMES[PRESET_NAMES.indexOf(now) - 1] });
  }, 10000);
}
