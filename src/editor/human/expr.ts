// Expression mode's state and its driver (ADR-0010; ui-spec.md, Expression). What shows on the face is the window's,
// not the DNA's:
// - the panel asks for a preset at an intensity, a viseme at a strength, and the 52 ARKit shapes as a layer on top;
// - the transport plays a clip over it (the presets in turn, or talk: visemes in a seeded run), and idle life (blinks,
//   micro-saccades, breathing) runs under everything, in any mode, when it is on;
// - the driver, called each frame, sums them, caps them for the character's age, adds the correctives and hands the
//   weights to the stage. Nothing is recomputed while nothing moves.
import { create } from 'zustand';
import { askedWeights, cycleWeights, idleWeights, mix, seedOf, shapeWeights, talkWeights, type FaceAsk, type Weights } from '../../human/expressions';
export { askedWeights, seedOf, cycleWeights, talkWeights };
export { CYCLE_HOLD, CYCLE_EASE, TALK_STEP } from '../../human/expressions';
import type { HumanEditor } from './model';

export type ExprTab = 'presets' | 'arkit' | 'visemes';
export type Clip = 'none' | 'cycle' | 'talk';

export interface ExprUi extends FaceAsk {
  tab: ExprTab;
  /** the preset asked (null: none) and its intensity */
  preset: string | null;
  intensity: number;
  /** the viseme asked and its strength */
  viseme: string | null;
  strength: number;
  /** the ARKit layer: added over the preset and viseme */
  arkit: Weights;
  /** blinks, micro-saccades and breathing, in any mode */
  idle: boolean;
  /** the transport's clip, and when it started (performance.now()) */
  clip: Clip;
  clipT0: number;
  /** what the clip shows now (the cycle's preset), for the transport */
  clipNow: string;
}

export const useExpr = create<ExprUi>(() => ({
  tab: 'presets', preset: null, intensity: 1, viseme: null, strength: 1, arkit: {}, idle: false, clip: 'none', clipT0: 0, clipNow: '',
}));

export const PRESET_TITLES: Record<string, string> = {
  neutral: 'Neutral', smile: 'Smile', happy: 'Happy', sad: 'Sad', angry: 'Angry', fear: 'Fear', surprise: 'Surprise', disgust: 'Disgust',
  contempt: 'Contempt', pain: 'Pain', effort: 'Effort', sleepy: 'Sleepy',
};
/** the visemes' sounds, for their buttons' titles (Meta's 15) */
export const VISEME_SOUNDS: Record<string, string> = {
  sil: 'silence', PP: 'p, b, m', FF: 'f, v', TH: 'th', DD: 't, d', kk: 'k, g', CH: 'ch, j, sh', SS: 's, z', nn: 'n, l',
  RR: 'r', aa: 'a (father)', E: 'e (bed)', ih: 'i (sit)', oh: 'o (go)', ou: 'u (blue)',
};

/** the ARKit 52 by region, for the sliders */
export const ARKIT_REGIONS: { id: string; title: string; test: RegExp }[] = [
  { id: 'brows', title: 'Brows', test: /^brow/ },
  { id: 'eyes', title: 'Eyes', test: /^eye/ },
  { id: 'cheeks', title: 'Cheeks and nose', test: /^(cheek|nose)/ },
  { id: 'jaw', title: 'Jaw', test: /^jaw/ },
  { id: 'mouth', title: 'Mouth', test: /^mouth/ },
  { id: 'tongue', title: 'Tongue', test: /^tongue/ },
];
/** an ARKit shape's label within its region: eyeLookDownLeft → "Look down L" */
export function shapeLabel(name: string): string {
  const w = name.replace(/([A-Z])/g, ' $1').toLowerCase().split(' ');
  const side = w[w.length - 1] === 'left' ? ' L' : w[w.length - 1] === 'right' ? ' R' : '';
  const body = w.slice(1, side ? -1 : undefined).join(' ');
  // (jawLeft, mouthRight: the side is the whole move)
  if (!body) return side === ' L' ? 'Left' : 'Right';
  return body.charAt(0).toUpperCase() + body.slice(1) + side;
}

/** the face's weights from the panel, the clip and idle life, handed to the stage; call each frame */
export class ExprDriver {
  private key = '';
  constructor(private readonly editor: HumanEditor) {}

  tick(now: number): void {
    const info = this.editor.topologyNow()?.expressions;
    if (!info) return;
    const u = useExpr.getState();
    const age = this.editor.dnaNow()?.body.age ?? 30;
    // (the pose's face: its joints, a look's eyes and blink: pose.ts, mixed in last)
    const pf = this.editor.poseFace();
    const moving = u.idle || u.clip !== 'none' || !!pf;
    if (!moving) {
      const key = `${u.preset}|${u.intensity}|${u.viseme}|${u.strength}|${JSON.stringify(u.arkit)}|${age}`;
      if (key === this.key) return;
      this.key = key;
    } else this.key = '';
    let w = askedWeights(info, u);
    const t = (now - u.clipT0) / 1000, seed = seedOf(this.editor.currentId() ?? '');
    if (u.clip === 'cycle') {
      const c = cycleWeights(info, t, u.intensity);
      w = mix(w, c.w);
      if (c.name !== u.clipNow) useExpr.setState({ clipNow: c.name });
    } else if (u.clip === 'talk') w = mix(w, talkWeights(info, t, seed, u.strength));
    if (u.idle) w = mix(w, idleWeights(info, now / 1000, seed, age));
    if (pf) w = mix(w, pf);
    this.editor.setExpression(shapeWeights(info, w, age), true);
  }
}
