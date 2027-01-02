// The stations the car radio picks from: a table beside the music's index (public/data/v1/sound/music/stations.json, written by tools/sound/radio.mjs from a folder of
// approved songs) and, where the player has added songs of their own, one more made of those (library.ts). What a station plays at a moment is worked out in Rust
// (wasm/accra-radio programme.rs) when a song begins: the same for everyone at the same time, whether or not anybody listens.
import init, { Programme } from '../../wasm/radio/accra_radio';

/** a song of a station: `file` under the music's folder (a station's) or the key it is kept by (the player's own) */
export interface Song { file: string; title: string; artist: string; seconds: number; licence?: string; link?: string }
export interface StationRow {
  id: string; name: string;
  /** as it is said on the air: "90.5" */
  freq: string; style: string; colour: string;
  /** people talking (a phone-in, a sermon, the news): in the order given, not shuffled */
  talk?: boolean;
  /** of its order; and a jingle after so many songs */
  seed: number; every: number;
  tracks: Song[]; jingles: Pick<Song, 'file' | 'seconds'>[];
}
export interface StationTable { v: 1; stations: StationRow[] }

/** where the songs are */
export const MUSIC = `${import.meta.env.BASE_URL}data/v1/sound/music/`;
/** a song's address: under that folder, or a whole one (a check's own tones) */
export const songAt = (file: string): string => (/^(blob|https?):/.test(file) ? file : MUSIC + file);
/** the station of the player's own songs */
export const MINE = 'mine';
/** the end of a song laps over the beginning of the next by this much (s), less of a short one */
export const LAP = 1.2;
const lapOf = (s: number): number => Math.min(LAP, s * 0.1);

export class Station {
  private programme: Programme;
  constructor(public row: StationRow, shuffled = !row.talk) { this.programme = this.make(shuffled); }
  get id(): string { return this.row.id; }
  get mine(): boolean { return this.row.id === MINE; }
  get band(): string { return this.mine ? this.row.freq : `${this.row.freq} FM`; }
  private make(shuffled: boolean): Programme {
    const long = (s: { seconds: number }): number => s.seconds - lapOf(s.seconds), r = this.row;
    return new Programme(Float32Array.from(r.tracks, long), Float32Array.from(r.jingles, long), r.every, r.seed, shuffled);
  }

  /** what is on at `t` (s since 1970): which song, how far into it, and how long until the next begins (s); null: it has none */
  at(t: number): { n: number; song: Song; from: number; left: number } | null {
    const p = this.programme;
    if (!p.at(t)) return null;
    const n = p.item, j = this.row.jingles[-1 - n];
    return { n, song: n >= 0 ? this.row.tracks[n] : { file: j.file, title: '', artist: '', seconds: j.seconds }, from: p.from, left: p.left };
  }
  /** moved so that a song is `from` s in at `t` */
  hold(n: number, from: number, t: number): boolean { return this.programme.hold(n, from, t); }
  /** the next song, or the one before */
  skip(by: 1 | -1, t: number): void { this.programme.skip(by, t); }
  /** other songs in it, or another order: the one playing plays on where it still is there */
  change(tracks: Song[], shuffled: boolean, t: number): void {
    const was = this.at(t);
    this.programme.free();
    this.row = { ...this.row, tracks };
    this.programme = this.make(shuffled);
    const n = was ? tracks.findIndex((s) => s.file === was.song.file) : -1;
    if (n >= 0) this.hold(n, was!.from, t);
  }
  free(): void { this.programme.free(); }
}

let ready: Promise<unknown> | null = null;
/** the Rust, the first time it is wanted */
export const kernel = (): Promise<unknown> => (ready ??= init().catch((e) => { ready = null; throw e; }));

/** the game's own stations; none where there is no table yet (and nothing else is fetched then) */
export async function loadStations(url = `${MUSIC}stations.json`): Promise<Station[]> {
  const t = await fetch(url).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() as Promise<StationTable> : null)).catch(() => null);
  const rows = (t?.stations ?? []).filter((s) => s.tracks.length);
  if (rows.length) await kernel();
  return rows.map((s) => new Station(s));
}
