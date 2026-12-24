// Prints and ruts as the sand map's coarser squares hold them: from above and along, the same way every time
// (playground/shore.html?q=<preset>&hold=1&ui=0&life=1&wash=2): await (await import('/tools/shore/trackshots.ts')).run('ga_')
type SPt = [number, number];
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function run(pre: string, which = ['top3', 'top6', 'top14', 'top25', 'eye', 'eye2', 'slant']): Promise<number> {
  const S = (window as any).__shore, at = (a: number, i: number) => S.at(a, i) as SPt;
  await S.ready; await S.life?.ready; S.life?.show(false); S.set([]);
  S.lines({ tracks: [{ pts: [at(-6, 17), at(4, 9)], who: 'bare', count: 1 }, { pts: [at(2, 18), at(8, 8)], who: 'horse' }, { pts: [at(-16, 15), at(16, 13)], who: 'car' }, { pts: [at(-2, 19), at(-1, 8)], who: 'dog' }] });
  await S.play(3);
  const V: Record<string, [SPt, number, number, number]> = { top3: [at(0, 14), 3, 345, -89], top6: [at(0, 14), 6, 345, -89], top14: [at(0, 14), 14, 345, -89], top25: [at(0, 14), 25, 345, -89], eye: [at(-6, 15.2), 1.7, 85, -25], eye2: [at(-1, 19), 1.7, 165, -30], slant: [at(-16, 20), 8, 100, -32] };
  for (const n of which) { S.look(V[n][0][0], V[n][0][1], V[n][1], V[n][2], V[n][3]); await S.play(0.6); await S.shot(pre + n); }
  return S.renderer.getContext().getError();
}
