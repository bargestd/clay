// Wrack lines, tracks and print shapes laid on the shore's page (playground/shore.html?q=<preset>&hold=1&ui=0), shot the same
// way every time: near, at eye level, along and across, from above, dry and damp. In the page:
// `(await import('/tools/shore/lineshots.ts')).wracks('wa_')`, `.tracks('ta_')`.
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
const s = () => (window as any).__shore;
const AL = 75;
const shoot = async (id: string, along: number, inland: number, up: number, heading: number, pitch: number): Promise<string> => { const S = s(), p = S.at(along, inland) as SPt; S.look(p[0], p[1], up, heading, pitch); await S.play(0.45); await S.draw(2); return S.shot(id); };
const line = (inland: number, from: number, to: number, bend = 0.6): SPt[] => { const S = s(), n = Math.max(2, Math.round((to - from) / 4)); return Array.from({ length: n + 1 }, (_, i) => S.at(from + ((to - from) * i) / n, inland + bend * Math.sin(i * 1.9) * 0.6)); };
const stats = (): object => { const S = s(); return { drawn: S.prints?.drawn, litter: S.beach?.strewn?.drawn, programs: S.renderer.info.programs.length, err: S.renderer.getContext().getError() }; };

/** four lines: as drawn new, thick with weed, mostly shells, rubbish and little else; the beach's own turned down */
export async function wracks(pre: string): Promise<object> {
  const S = s(); await S.ready; S.sun(38, 190); S.wet(0);
  S.set([]); S.lines({ own: { weed: 0, shells: 0 }, tracks: [], wracks: [{ name: 'new', pts: line(24, -26, 26) }, { name: 'weed', pts: line(28, -20, 20), width: 3, weed: 1, shells: 0.1, litter: 0.5, broken: 0.1 },
    { name: 'shells', pts: line(19, -20, 20), width: 1.2, weed: 0.1, shells: 1, litter: 0.2, broken: 0.2 }, { name: 'rubbish', pts: line(14, -20, 20), width: 1, weed: 0.4, shells: 0.2, litter: 6, broken: 0 }] });
  await S.play(2);
  await shoot(`${pre}eye_new`, -5, 21.6, 1.65, 20, -28); await shoot(`${pre}eye_along`, -9, 24, 1.65, AL, -16); await shoot(`${pre}near_new`, 0, 23, 0.7, 350, -38);
  await shoot(`${pre}weed`, -3, 25.6, 1.65, 20, -30); await shoot(`${pre}weed_near`, 0, 27, 0.7, 350, -40); await shoot(`${pre}shells`, -2, 17.2, 1.5, 20, -36); await shoot(`${pre}shells_near`, 0, 18.4, 0.6, 350, -45);
  await shoot(`${pre}rubbish`, -3, 12, 1.65, 20, -28); await shoot(`${pre}rubbish_near`, 0, 13.2, 0.55, 350, -34); await shoot(`${pre}rubbish_low`, -5, 14, 0.4, AL, -10); await shoot(`${pre}rubbish_top`, 0, 14, 1.4, 345, -89);
  await shoot(`${pre}back`, 0, 33, 1.65, 165, -18); await shoot(`${pre}air25`, 0, 20, 25, 345, -89); await shoot(`${pre}air60`, 0, 20, 60, 345, -89); await shoot(`${pre}obl30`, -30, 20, 30, AL, -35);
  return stats();
}
/** over a patch, at its end, damp, broken; then the beach's own as made, and gone */
export async function wracks2(pre: string): Promise<object> {
  const S = s(); await S.ready; S.sun(38, 190);
  S.set([{ id: 'p', name: 'p', kind: 'shelly', ring: S.box(0, 24, 8, 8), cover: 1, damp: null }, { id: 'p2', name: 'p2', kind: 'wash', ring: S.box(10, 24, 6, 8), edge: [1, 1, 1, 1], cover: 1, damp: 0.8 }]);
  S.lines({ own: { weed: 0, shells: 0 }, tracks: [], wracks: [{ pts: line(24, -18, 18), width: 1.6, weed: 0.9, broken: 0 }, { pts: line(20, -18, 18), width: 1.6, damp: 0.7 }] });
  await S.play(1.5);
  await shoot(`${pre}over`, 0, 18, 3, 345, -38); await shoot(`${pre}edge`, -6, 21.5, 1.6, 20, -32); await shoot(`${pre}sharp`, 7, 21.5, 1.6, 345, -36); await shoot(`${pre}damp`, 0, 17.8, 1.6, 345, -36);
  S.set([]); S.lines({ own: { weed: 1, shells: 1 }, wracks: [] }); await S.play(1); await shoot(`${pre}own1`, 0, 18, 1.65, AL, -16);
  S.lines({ own: { weed: 0, shells: 0 } }); await S.play(0.5); await shoot(`${pre}own0`, 0, 18, 1.65, AL, -16);
  return stats();
}
/** each maker's track, over dry and over damp sand */
export async function tracks(pre: string, who: string[] = ['trainer', 'bare', 'horse', 'dog', 'cattle', 'hen', 'car', 'quad', 'bike', 'canoe']): Promise<object> {
  const S = s(); await S.ready; S.sun(30, 190); S.wet(0); S.set([]);
  for (const w of who) {
    const wheels = ['car', 'quad', 'bike', 'canoe'].includes(w);
    S.lines({ wracks: [], tracks: [{ who: w, pts: line(26, -14, 14, 1.2) }, { who: w, pts: line(8, -14, 14, 1.2), count: wheels ? 1 : 3, spread: 2 }] });
    await S.play(1.2);
    await shoot(`${pre}${w}_dry`, -2, 24, 1.5, 30, -36); await shoot(`${pre}${w}_damp`, -2, 5.8, 1.5, 30, -36); await shoot(`${pre}${w}_top`, 0, 8, 1.6, AL, -89);
  }
  return stats();
}
/** a herd, an old one, a shape of its own, one across a patch; from eye height and from above */
export async function tracks2(pre: string): Promise<object> {
  const S = s(); await S.ready; S.sun(30, 190); S.set([{ id: 'p', name: 'p', kind: 'dune', ring: S.box(0, 24, 8, 8), cover: 1, damp: null, sink: 9 }]);
  S.lines({ wracks: [], shapes: [{ id: 'print-1', name: 'Long foot', pic: 3, length: 1.6, width: 1, depth: 1.6, rim: 2, from: 'bare' }],
    tracks: [{ who: 'cattle', pts: line(30, -16, 16), count: 8, spread: 4 }, { who: 'bare', pts: line(24, -14, 14), count: 1 }, { who: 'bare', pts: line(12, -14, 14), worn: 0.8 }, { who: 'bare', pts: line(9, -14, 14), shape: 'print-1' }, { who: 'trainer', pts: line(6, -14, 14), worn: 0 }] });
  await S.play(1.5);
  await shoot(`${pre}herd`, -4, 26, 1.7, 20, -26); await shoot(`${pre}patch`, -5, 22, 1.6, 40, -30); await shoot(`${pre}rows`, 0, 3, 2.4, 345, -34); await shoot(`${pre}air`, 0, 16, 14, 345, -89); await shoot(`${pre}away`, -14, 14, 1.7, AL, -12);
  return stats();
}
/** the short set for a preset: feet, wheels, a horse, a herd, the wrack lines */
export async function preset(p: string): Promise<object> {
  return [await tracks(`${p}t_`, ['trainer', 'car', 'horse']), await tracks2(`${p}u_`), await wracks(`${p}w_`)];
}
