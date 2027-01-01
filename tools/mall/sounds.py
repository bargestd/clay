"""Chale City Mall's own sounds (src/mall/sound.ts): going ones and one-shots cut from real recordings (tools/mall/sounds/sources.json, Freesound,
CC0 or CC BY), evened out and packed into one file that is fetched when one first comes into the mall.

    node tools/sound/fetch.mjs tools/mall/sounds/sources.json && cd pipeline && uv run python ../tools/mall/sounds.py

Writes public/data/v1/sound/mall.mp3 (mono, 32 kHz as the game's bank) and mall.json (each clip's set, where it starts and how long, s). A going sound's end is faded into
what came just before its start, and it has a tenth of itself again on both sides: whatever the decoder adds in front, its loop has no seam.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC, OUT = ROOT / 'tools/sound/src', ROOT / 'public/data/v1/sound'
RATE = 32000
PAD = 0.12
# (another place's sounds the same way: `sounds.py tools/airport/sounds jets` reads its cuts.py and sources.json, and writes jets.mp3 and jets.json)
CUTS, NAME = (ROOT / sys.argv[1], sys.argv[2]) if len(sys.argv) > 2 else (Path(__file__).with_name('sounds'), 'mall')

# set, recording, from (s), how long (s), what is under it cut off (Hz)
LOOPS, HITS, ROOMY = [], (), ()  # (ROOMY: recordings whose room is taken out first)
LOOP_DB = -22.0
# set, recording, from, how long, loudness (dB, the loudest 100 ms), fade out (s), cut off under (Hz)
SHOTS = []
exec((CUTS / 'cuts.py').read_text())  # noqa: S102 (LOOPS and SHOTS, beside their list)


def decode(sid: int, low: float) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', str(SRC / f'{sid}.mp3'), '-af', f'highpass=f={low},highpass=f={low}', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def quietened(x: np.ndarray) -> np.ndarray:
    """a recording with its room taken out: in each band what is always there (its level a third of the time) is taken off, and what is left there held at -18 dB"""
    n, h = 1024, 256
    w = np.hanning(n + 1)[:-1]
    k = (len(x) - n) // h
    f = np.fft.rfft(np.stack([x[i * h:i * h + n] for i in range(k)]) * w)
    p = np.abs(f) ** 2
    p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
    p = (np.roll(p, 1, 1) + 2 * p + np.roll(p, -1, 1)) / 4
    room = np.percentile(p, 35, 0) * 1.6
    g = np.maximum(1 - 1.7 * room / (p + 1e-12), 0) ** 0.5
    # (evened out over its neighbours: bands let through one by one twitter)
    for a, r in ((0, 1), (1, 3)):
        g = sum(np.roll(g, i, a) for i in range(-r, r + 1)) / (2 * r + 1)
    out, sq = np.zeros(len(x)), np.zeros(len(x))
    y = np.fft.irfft(f * np.maximum(g, 0.12)) * w
    for i in range(k):
        out[i * h:i * h + n] += y[i]
        sq[i * h:i * h + n] += w * w
    return out / np.maximum(sq, 0.5)


def loudest(x: np.ndarray) -> float:
    w = min(len(x), int(0.1 * RATE))
    c = np.cumsum(np.r_[0, x * x])
    return 10 * np.log10(((c[w:] - c[:-w]) / w).max() + 1e-12)


def held(x: np.ndarray, top: float = 0.45) -> np.ndarray:
    """over `top` rounded off, so one hard click does not keep the rest quiet; never over 0.8, for the mp3 overshoots"""
    a = np.abs(x)
    return np.where(a > top, np.sign(x) * (top + (0.8 - top) * np.tanh((a - top) / (0.8 - top))), x)


def going(x: np.ndarray, t: float, long: float) -> np.ndarray:
    a, n, f = int(t * RATE), int(long * RATE), int(min(1.5, long * 0.2) * RATE)
    assert a >= f, 'a going sound needs what came before its start'
    y = x[a:a + n].copy()
    assert len(y) == n, f'only {len(x) / RATE:.1f} s'
    k = np.linspace(0, np.pi / 2, f)
    y[-f:] = y[-f:] * np.cos(k) + x[a - f:a] * np.sin(k)
    return held(y * 10 ** ((LOOP_DB - 10 * np.log10((y * y).mean() + 1e-12)) / 20))


def struck(x: np.ndarray, t: float, near: float = 0.1) -> float:
    """where the hit near `t` begins: the steepest rise within `near` seconds (a tenth), 6 ms before"""
    a, w = max(0, int((t - near) * RATE)), int(0.003 * RATE)
    e = (x[a:a + (int((2 * near + 0.04) * RATE) // w) * w].reshape(-1, w) ** 2).mean(1) + 1e-9
    k = int(np.argmax(np.diff(e))) if len(e) > 1 else 0
    return max(0.0, a / RATE + k * 0.003 - 0.006)


def shot(x: np.ndarray, t: float, long: float, db: float, fade: float, whole: bool = False) -> np.ndarray:
    a = int(t * RATE)
    y = x[a:a + int(long * RATE)].copy()
    i, o = int(0.003 * RATE), min(len(y) // 2, int(fade * RATE))
    y[:i] *= np.linspace(0, 1, i)
    y[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    y *= 10 ** ((db - loudest(y)) / 20)
    # (a step is a click and little else: rounded off it is harsh. Kept as it was recorded, and quieter)
    return y * min(1.0, 0.55 / np.abs(y).max()) if whole else held(y)


def main() -> None:
    cache: dict = {}

    def src(sid: int, low: float) -> np.ndarray:
        if (sid, low) not in cache:
            x = decode(sid, low)
            cache[sid, low] = quietened(x) if sid in ROOMY else x
        return cache[sid, low]

    pad = int(PAD * RATE)
    parts, clips, at = [np.zeros(pad)], [], pad
    for name, sid, t, long, low in LOOPS:
        y = going(src(sid, low), t, long)
        parts += [y[-pad:], y, y[:pad], np.zeros(pad)]
        clips.append({'set': name, 'at': round((at + pad) / RATE, 5), 'long': round(len(y) / RATE, 5), 'gain': 1, 'id': sid})
        at += len(y) + 3 * pad
        # (the join, against how much the sound moves by itself from one sample to the next)
        print(f'{name:16} {len(y) / RATE:6.2f} s  join {abs(y[0] - y[-1]) / (np.abs(np.diff(y)).std() + 1e-9):.1f}  peak {np.abs(y).max():.2f}')
    for name, sid, t, long, db, fade, low in SHOTS:
        x = src(sid, low)
        if name.startswith(HITS):
            t = struck(x, t, 0.03 if name.startswith('step_') else 0.1)
        y = shot(x, t, long, db, fade, name.startswith('step_'))
        lead = int(np.argmax(np.abs(y) > 0.25 * np.abs(y).max())) / RATE
        print(f'{name:16} {sid} {t:7.3f} + {long:4.2f}  {loudest(y):5.1f} dB  peak {np.abs(y).max():.2f}  heard after {lead * 1000:4.0f} ms')
        parts += [y, np.zeros(pad)]
        clips.append({'set': name, 'at': round(at / RATE, 5), 'long': round(len(y) / RATE, 5), 'gain': 1, 'id': sid})
        at += len(y) + pad
    x = np.concatenate(parts).astype('<f4')
    OUT.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-nostdin', '-loglevel', 'error', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', str(OUT / f'{NAME}.mp3')], input=x.tobytes(), check=True)
    (OUT / f'{NAME}.json').write_text(json.dumps({'clips': clips}, separators=(',', ':')))
    used = {c['id'] for c in clips}
    left = [s['id'] for s in json.loads((CUTS / 'sources.json').read_text()) if s['id'] not in used]
    print(f"{len(clips)} clips, {len(x) / RATE:.0f} s, {(OUT / f'{NAME}.mp3').stat().st_size / 1e6:.2f} MB, {len({c['set'] for c in clips})} sets; not used: {left}")


if __name__ == '__main__':
    main()
