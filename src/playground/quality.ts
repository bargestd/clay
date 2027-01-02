// The test that picks a quality, by itself (src/core/pick.ts): what it measures here, and what its sum gives for other devices. Dev only.
import { choose, machine, probe, takes, type Machine } from '../core/pick';
import { PRESET_NAMES } from '../core/quality';

const by = (id: string): HTMLElement => document.getElementById(id)!;
const m = (speed: number, w: number, h: number, ratio: number, fingers = false, cores = 8): Machine => ({ speed, pixels: w * h * ratio * ratio, ratio, fingers, cores });
export const ELSEWHERE: [string, Machine][] = [
  ['A cheap phone', m(0.05, 400, 890, 2.6, true)], ['An iPhone of 2022', m(0.25, 393, 852, 3, true, 6)], ['An iPad with an M2', m(0.5, 1024, 1366, 2, true)],
  ['An office laptop, 1080p', m(0.12, 1920, 1080, 1)], ['A MacBook Air M1', m(0.4, 1440, 900, 2)], ['A MacBook Pro M3 Pro', m(1, 1512, 982, 2, false, 11)],
  ['A PC with an RTX 3060, 1080p', m(1.7, 1920, 1080, 1, false, 12)], ['A PC with an RTX 4080, 4K', m(5, 2560, 1440, 1.5, false, 16)],
];
const rows = (to: HTMLElement, list: [string, Machine][]): void => {
  to.innerHTML = `<tr><th></th>${PRESET_NAMES.map((q) => `<th>${q}</th>`).join('')}</tr>` + list.map(([name, d]) => `<tr><td>${name}</td>${PRESET_NAMES.map((q) => `<td class="${choose(d) === q ? 'on' : ''}">${takes(q, d).toFixed(1)}</td>`).join('')}</tr>`).join('');
};
const run = (): void => { const r = probe(), d = machine(r.rate); by('got').textContent = `${r.card || 'no WebGL2'}: ${r.rate.toFixed(2)} million pixels a ms, speed ${d.speed.toFixed(2)}, in ${r.ms.toFixed(0)} ms. It picks ${choose(d)}.`; rows(by('here'), [['Here', d]]); };
by('run').addEventListener('click', run); rows(by('there'), ELSEWHERE); setTimeout(run, 300);
(window as unknown as { __quality: unknown }).__quality = { probe, machine, choose, takes, ELSEWHERE };
