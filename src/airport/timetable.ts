// The day's flights in and out, the same every day, and what the boards say of them at an hour. The boards are written again only when one of these lines changes (hallBoards.ts `flights`).
const OUT: [to: string, flight: string][] = [['Kumasi', 'ST 330'], ['Lagos', 'HM 118'], ['Tamale', 'ST 412'], ['Dakar', 'JW 071'], ['London', 'HM 204'], ['Abidjan', 'HM 131'], ['New York', 'RK 007'], ['Nairobi', 'JW 090'], ['Johannesburg', 'RK 044'], ['Lomé', 'ST 508'], ['Freetown', 'JW 033']];
const IN: [from: string, flight: string][] = [['London', 'HM 203'], ['Kumasi', 'ST 329'], ['Lagos', 'HM 117'], ['Dakar', 'JW 070'], ['Tamale', 'ST 411'], ['New York', 'RK 006'], ['Nairobi', 'JW 089'], ['Abidjan', 'HM 130'], ['Lomé', 'ST 507']];
const DESKS = ['A1-10', 'B1-8', 'C1-10', 'A11-20', 'B9-16', 'C11-20'], DAY = 1440, GAP = 35;
const at = (m: number): string => { const t = ((m % DAY) + DAY) % DAY; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
/** late by so many minutes: one flight in six, by its number in the day */
const late = (i: number): number => ((((i * 7) % 41) + 41) % 41 % 6 === 2 ? 35 : 0);
export interface Flight { time: string; to: string; flight: string; desks: string; says: string }
export interface Arrival { time: string; from: string; flight: string; belt: string; says: string }
/** the next flights out, from the one that has just closed */
export function departures(hour: number, n: number): Flight[] {
  const now = hour * 60, o: Flight[] = []; for (let i = Math.ceil((now - 6) / GAP); o.length < n; i++) { const m = i * GAP, left = m + late(i) - now, k = ((i % 41) + 41) % 41, [to, flight] = OUT[(k * 5) % OUT.length];
    o.push({ time: at(m), to, flight, desks: DESKS[k % DESKS.length], says: left < 0 ? 'Departed' : left <= 15 ? 'Last call' : left <= 45 ? 'Boarding' : left <= 60 ? 'Closing' : late(i) ? `Delayed ${at(m + late(i))}` : left <= 180 ? 'Check in' : at(m - 180) }); } return o;
}
/** whose bags are on a belt: the last of its flights to have landed; the other two belts stand still */
export function onBelt(hour: number, belt: number): Arrival | null { if (belt !== 2 && belt !== 3) return null; const now = hour * 60; for (let i = Math.floor(now / GAP); ; i--) if ((((i % 41) + 41) % 41 % 2 ? 3 : 2) === belt && i * GAP + 10 + late(i + 3) < now - 14) { const k = ((i % 41) + 41) % 41, [from, flight] = IN[(k * 4) % IN.length]; return { time: '', from, flight, belt: `${belt}`, says: 'Bags on belt' }; } }
/** what has landed and what is to come. Bags come out on the two belts that run, 2 and 3 */
export function arrivals(hour: number, n: number): Arrival[] {
  const now = hour * 60, o: Arrival[] = []; for (let i = Math.ceil((now - 62) / GAP); o.length < n; i++) { const m = i * GAP + 10, left = m + late(i + 3) - now, k = ((i % 41) + 41) % 41, [from, flight] = IN[(k * 4) % IN.length];
    o.push({ time: at(m), from, flight, belt: k % 2 ? '3' : '2', says: left < -14 ? 'Bags on belt' : left < 0 ? 'Landed' : left < 12 ? 'Landing' : late(i + 3) ? `Delayed ${at(m + late(i + 3))}` : 'On time' }); } return o;
}
