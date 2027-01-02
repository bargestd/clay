// Stations made of tones, for the radio's page and its check while the game has no songs: nothing of this is in the game. A station a key and a wave of its own, a song a
// run of its notes, so the ear (and a check, by the pitch) knows which one plays and how far in it is.
import type { StationTable } from '../sound/radio/stations';

const RATE = 8000;
function wav(seconds: number, sample: (t: number) => number): Blob {
  const n = Math.round(seconds * RATE), b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o: number, t: string): void => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample(i / RATE))) * 32000, true);
  return new Blob([b.buffer], { type: 'audio/wav' });
}
const SCALE = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3];
/** a song of plucked notes over a low one: `root` Hz, `beat` s a note */
export const tone = (root: number, beat: number, seconds: number, k = 0): Blob => wav(seconds, (t) => {
  const i = Math.floor(t / beat), u = t - i * beat, f = root * 2 ** (SCALE[(i * (k + 1)) % 12] / 12), env = Math.min(1, u * 60) * Math.exp(-u * 4);
  return 0.34 * env * (Math.sin(6.2832 * f * t) + 0.3 * Math.sin(12.5664 * f * t)) + 0.26 * Math.sin(6.2832 * (root / 2) * t) * (0.6 + 0.4 * Math.cos(6.2832 * t / beat));
});
const ROWS: [string, string, string, string, string, number, number, [string, string, number][]][] = [
  ['tone.a', 'Harbour', '90.5', 'Test tones', '#ff9a4a', 220, 0.32, [['First light', 'Tone A', 46], ['Nets out', 'Tone A', 38], ['The long way round by the lighthouse', 'Tone A and the Sine Waves', 52]]],
  ['tone.b', 'Ring Road', '97.3', 'Test tones', '#4fc3a1', 294, 0.21, [['Circle', 'Tone B', 41], ['Overhead', 'Tone B', 36], ['Spanner', 'Tone B', 49]]],
  ['tone.c', 'Morning Desk', '101.1', 'Talk', '#7cc4ff', 165, 0.5, [['The phone-in', '', 64], ['News at the hour', '', 33]]],
];
/** the table's address: what the radio is given in place of the game's stations.json */
export function tones(): string {
  const stations = ROWS.map(([id, name, freq, style, colour, root, beat, songs], s) => ({
    id, name, freq, style, colour, talk: s === 2, seed: 40 + s, every: 0, jingles: [],
    tracks: songs.map(([title, artist, seconds], k) => ({ file: URL.createObjectURL(tone(root, beat, seconds, k)), title, artist, seconds })),
  }));
  return URL.createObjectURL(new Blob([JSON.stringify({ v: 1, stations } satisfies StationTable)], { type: 'application/json' }));
}
