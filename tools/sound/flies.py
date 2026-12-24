"""The buzz of the flies over the skips (src/sound/ambience.ts; Kobina, 17 Dec 2026: "bugs hovering over the garbage in the
dumpster with a buzzing sound"), worked out, not recorded: nine flies about a listener standing at the skip. Each beats
its wings at its own rate (a housefly near 200 a second, a blowfly near 150: the pitch heard, with its harmonics), goes
from mark to mark in short darts, its wings quicker and louder in each turn, nearer and farther (and by that louder and
quieter, its pitch a little up and down), comes down and is silent, goes up again with its wings winding up. Everything in
it comes round after LOOP seconds, the wings' phase too, so it loops with no seam. Out:

  public/data/v1/sound/flies.mp3   mono, 32 kHz: PAD seconds of the loop's end, the loop, PAD seconds of its start; the
                                   player loops any LOOP seconds inside (an MP3 decoder's own delay then does not matter)

  uv run --no-project --with numpy python tools/sound/flies.py      (ffmpeg on the path)
"""
import subprocess, sys, tempfile, wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/v1/sound/flies.mp3'
RATE, LOOP, PAD = 32000, 11.0, 0.4
N = int(RATE * LOOP)
t = np.arange(N) / RATE
rng = np.random.default_rng(17)


def smooth(x): return x * x * (3 - 2 * x)


def periodic(x, w):
    """a Gaussian blur that goes round the loop (w s)"""
    f = np.fft.rfftfreq(N, 1 / RATE)
    return np.fft.irfft(np.fft.rfft(x) * np.exp(-2 * (np.pi * f * w) ** 2), N)


mix = np.zeros(N)
for k in range(9):
    blow = k in (2, 6); f0 = rng.uniform(142, 162) if blow else rng.uniform(178, 226)
    # (marks round the loop, 0.25 to 0.7 s apart: about the skip, 1.2 to 3.5 m from the ear; now and then right by it)
    gaps = rng.uniform(0.25, 0.7, 40); gaps = gaps[:int(np.searchsorted(np.cumsum(gaps), LOOP))]; gaps *= LOOP / gaps.sum()
    at = np.r_[0, np.cumsum(gaps)]; m = len(gaps)
    P = np.stack([rng.normal(0, 0.8, m), rng.normal(0.35, 0.25, m), rng.normal(1.9, 0.55, m)], 1)
    if k in (1, 2, 5): P[rng.integers(m)] = [rng.choice([-0.22, 0.22]), 0.05, 0.1]
    i = np.clip(np.searchsorted(at, t, 'right') - 1, 0, m - 1); u = smooth((t - at[i]) / gaps[i])[:, None]
    pos = P[i] * (1 - u) + P[(i + 1) % m] * u
    d = periodic(np.linalg.norm(pos, axis=1), 0.02)
    turn = periodic(np.exp(-np.minimum((t - at[i]) / 0.06, 8)), 0.012)                         # (each dart's start)
    # (down on the rubbish once or twice in the loop: 1.5 to 3.5 s)
    on = np.ones(N)
    for _ in range(rng.integers(1, 3)):
        a, L = rng.uniform(0, LOOP), rng.uniform(1.5, 3.5); r = (t - a) % LOOP
        on = np.minimum(on, np.clip(1 - r / 0.07, 0, 1) + np.clip((r - L) / 0.09, 0, 1))
    on = periodic(on, 0.008)
    speed = np.gradient(d, 1 / RATE)
    wob = periodic(rng.normal(size=N), 0.03); wob /= wob.std(); fine = periodic(rng.normal(size=N), 0.004); fine /= fine.std()
    f = f0 * (1 + 0.07 * turn + 0.013 * wob + 0.004 * fine) * (1 - speed / 343) * (0.80 + 0.20 * on)
    ph = np.cumsum(f) / RATE; whole = np.round(ph[-1]); ph *= whole / ph[-1]                    # (whole beats in the loop)
    # (the beat as a fly's is heard: the first few harmonics near as strong as the beat itself, then falling; brighter
    # close by: the air and the distance take the top off)
    s = np.zeros(N); H = np.array([1.0, 0.86, 0.62, 0.50, 0.34, 0.30, 0.20, 0.17, 0.12, 0.10, 0.075, 0.06, 0.05, 0.04, 0.032, 0.026, 0.02, 0.016]) * rng.uniform(0.75, 1.25, 18)
    near = 1 / (0.12 + d)
    for h, a in enumerate(H, 1): s += a * np.exp(-0.045 * (h - 1) * np.clip(d, 0, 4)) * np.sin(2 * np.pi * (h * ph + rng.random()))
    beat = 1 + 0.16 * fine + 0.10 * wob
    mix += s * near * on * beat * (1 + 0.55 * turn) * (1.25 if blow else 1) * np.clip(d / 0.3, 0.45, 1)
# (a soft limit on the nearest passes, then level)
mix /= np.quantile(np.abs(mix), 0.98); mix = np.tanh(mix * 0.8); mix *= 0.82 / np.abs(mix).max()
print(f'loop {LOOP} s, rms {20 * np.log10(np.sqrt((mix ** 2).mean())):.1f} dB, seam step {abs(mix[0] - mix[-1]):.4f} against a usual {np.abs(np.diff(mix)).mean():.4f}')
p = int(PAD * RATE); x = np.concatenate([mix[-p:], mix, mix[:p]])
with tempfile.TemporaryDirectory() as tmp:
    w = Path(tmp) / 'f.wav'
    with wave.open(str(w), 'wb') as o: o.setnchannels(1); o.setsampwidth(2); o.setframerate(RATE); o.writeframes((x * 32767).astype('<i2').tobytes())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(w), '-c:a', 'libmp3lame', '-b:a', '80k', str(OUT)], check=True)
print(f'{OUT.name}: {OUT.stat().st_size // 1024} KB')
