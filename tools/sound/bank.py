"""The game's sound bank: engine loops and one-shots cut from real recordings (tools/sound/sources.json, Freesound, CC0
or CC BY; tools/sound/fetch.mjs puts them in tools/sound/src), evened out and packed into one file the mixer loads when
sound starts (src/sound/mixer.ts -> the worklet -> wasm/accra-audio bank.rs).

    cd pipeline && uv run python ../tools/sound/bank.py

Writes public/data/v1/sound/bank.mp3 (mono, 32 kHz, 96 kbps) and bank.json (where each clip is, each loop's revs, the
kits the engines and one-shots draw from), and tools/sound/build/bank.f32 + bank.wav for the native tools and for ears.

An engine loop is a steady stretch (its revs read off the recording's harmonics: tools/sound/README.md) whose end is
moved by up to a firing period to match its start and then crossfaded into what came just before its start, so it
loops without a seam. A one-shot is its event, faded in and out. Each clip is brought to a loudness for its kind
(its loudest 100 ms), so the runtime's gains are the mix.
"""
import json
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'tools/sound/src'
BUILD = ROOT / 'tools/sound/build'
OUT = ROOT / 'public/data/v1/sound'
RATE = 32000

# ---- engine loops: name, source, start and end (s), the revs there (rpm)
LOOPS = [
    ('car.idle.a', 874840, 2.0, 6.5, 880),     # Hyundai Elantra Sport, exhaust, idle
    ('car.idle.b', 141240, 25.4, 29.4, 747),   # Renault 19, under the bonnet, idle
    ('car.drive', 141240, 58.0, 64.0, 2460),   # the same, cruising in gear
    ('diesel.idle', 622829, 7.0, 12.0, 966),   # an old diesel car, warming up
    ('van.idle', 453995, 6.0, 11.0, 876),      # a diesel van idling
    ('minibus.idle', 505519, 6.0, 11.0, 660),  # a minibus idling
    ('minibus.drive', 505519, 82.0, 88.0, 2070),  # the same, driving
    ('lorry.idle', 332383, 12.0, 17.0, 747),   # a Mitsubishi Canter in a jam
    ('bus.idle', 454420, 18.0, 23.0, 792),     # a coach idling
    ('moto.idle', 510227, 41.0, 45.5, 1236),   # a Suzuki Gixxer 150, idle
    ('moto.drive', 574325, 8.0, 10.5, 2520),   # a Honda 125 riding along
    ('moto.high', 510227, 56.5, 60.0, 4392),   # the Gixxer held at high revs
]
LOOP_DB = -20.0

# ---- what runs on while it goes (wasm/accra-audio run.rs), in the order of the bus's RUN: name, source, start and end (s). Each is a stretch whose
# end lies as its start does (its clicks set against each other: the end is moved a hundredth of a second at most)
RUNS = [
    ('reel.wind', 464701, 0.590, 2.272, 300),   # a spinning reel wound: four turns of its handle, 2.4 a second
    ('reel.runs', 507095, 0.700, 1.760, 300),   # a reel giving line against its click, steadily
    ('reel.cast', 507087, 1.450, 3.844, 300),   # line drawn off a reel at an even pace
    ('train.roll', 438770, 12.0, 20.0, 40),     # wheels on the rail, from inside a moving train, steady
    ('train.squeal', 250516, 9.5, 12.0, 300),   # a train's brakes singing as it comes into a station
    ('train.horn', 316689, 0.180, 0.540, 120),  # a Class 142's high note, held; the low one is the same, lower
    ('train.buzz', 510932, 0.600, 2.900, 200),  # the Paris Metro's closing tone: the driver's buzzer
    ('train.warn', 346572, 0.330, 2.060, 400),  # a train door's beeps, two of them
]

# ---- one-shots: name, source, start, length (s), loudness (dB, loudest 100 ms), fade out (s); and where what is under it is cut off (Hz: a field
# recording's rumble), its one hard click then rounded off
SHOTS = [
    ('crash.heavy.0', 237375, 0.0, 2.6, -9, 0.4), ('crash.heavy.1', 592388, 0.0, 2.1, -9, 0.3),
    ('crash.light.0', 151624, 0.0, 0.45, -14, 0.05), ('crash.light.1', 332056, 0.0, 0.25, -14, 0.04),
    ('glass.0', 440773, 0.42, 1.3, -13, 0.2), ('glass.1', 244238, 0.03, 1.4, -13, 0.2),
    ('body.0', 144113, 0.21, 2.1, -12, 0.3),
    ('fall.0', 417994, 0.10, 0.95, -14, 0.1), ('fall.1', 504626, 0.07, 1.3, -14, 0.15),
    ('punch.0', 104183, 0.35, 0.4, -13, 0.05), ('punch.1', 118513, 0.02, 0.25, -13, 0.04),
    ('scuffle.0', 437946, 0.95, 0.8, -18, 0.1), ('scuffle.1', 437946, 14.9, 1.3, -18, 0.15), ('scuffle.2', 437946, 31.36, 1.3, -18, 0.15),
    ('clang.light.0', 336000, 0.02, 0.42, -13, 0.08), ('clang.heavy.0', 406490, 0.0, 3.2, -12, 1.2),
    ('wood.0', 536777, 0.03, 0.75, -13, 0.1), ('wood.1', 562189, 0.0, 0.62, -13, 0.1),
    ('leaves.0', 106113, 0.0, 0.9, -17, 0.2), ('leaves.1', 178615, 0.0, 1.1, -17, 0.25),
    ('door.0', 208695, 0.12, 0.26, -15, 0.05), ('door.1', 86232, 2.43, 1.05, -15, 0.15),
    ('door.2', 86232, 5.12, 0.9, -15, 0.15), ('door.3', 86232, 7.38, 0.85, -15, 0.15),
    # (the same recording's three openings: the handle pulled and the latch let go, before each of its slams)
    ('dooropen.0', 86232, 0.52, 1.0, -24, 0.15), ('dooropen.1', 86232, 3.66, 0.95, -24, 0.15), ('dooropen.2', 86232, 6.24, 0.85, -24, 0.15),
    ('starter.car', 437983, 11.54, 1.35, -16, 0.15), ('starter.diesel', 622829, 2.9, 2.4, -16, 0.3),
    ('airbrake', 504865, 0.0, 1.6, -17, 0.5),
    ('horn.0', 182474, 0.59, 0.8, -12, 0.08), ('horn.1', 434878, 0.0, 0.45, -12, 0.05),
    # what the materials are heard by (kits 25 on): each cut on its one hit. Named hit.* so no family of the game's own takes them in
    ('hit.glass', 244238, 0.30, 0.55, -13, 0.12), ('hit.bits.0', 244238, 0.93, 0.48, -17, 0.1), ('hit.bits.1', 440773, 0.87, 0.70, -17, 0.15),
    ('hit.crash', 237375, 0.40, 1.4, -9, 0.3), ('hit.panel', 151624, 0.0, 0.18, -14, 0.05), ('hit.block', 504626, 0.415, 0.24, -14, 0.06),
    ('hit.body', 144113, 0.595, 0.35, -13, 0.1), ('hit.knock', 562189, 0.0, 0.25, -13, 0.06), ('hit.splinter', 536777, 0.17, 0.4, -13, 0.1),
    ('hit.step', 437946, 31.36, 0.20, -18, 0.05),
    # voices: a man's grunts and shouts, the street's yelling and an argument, a woman's "what!"
    *[(f'grunt.{k}', 427972, t - 0.04, d + 0.12, -15, 0.06) for k, (t, d) in enumerate(
        [(0.57, .30), (1.97, .29), (3.24, .31), (4.37, .23), (5.64, .26), (6.83, .35), (8.13, .28), (9.21, .33)])],
    *[(f'shout.{k}', 527737, t - 0.04, d + 0.12, -12, 0.08) for k, (t, d) in enumerate(
        [(0.40, 1.56), (3.25, 1.05), (5.41, .84), (7.20, .95), (8.79, .90), (10.37, .79), (13.06, .76), (14.97, .91),
         (16.56, 1.01), (18.11, 1.04), (20.21, .75), (24.38, .82), (26.29, .94), (29.83, 1.0)])],
    ('shout.14', 505176, 0.0, 0.62, -12, 0.06), ('shout.15', 505176, 1.9, 1.15, -12, 0.08),
    ('argue.0', 505180, 0.0, 2.58, -14, 0.2), ('argue.1', 505177, 0.0, 3.0, -14, 0.3), ('argue.2', 505177, 3.0, 3.0, -14, 0.3),
    ('argue.3', 505177, 6.2, 3.0, -14, 0.3), ('argue.4', 505183, 0.0, 2.4, -14, 0.25), ('argue.5', 505183, 2.35, 2.35, -14, 0.25),
    ('argue.6', 537989, 2.0, 3.0, -14, 0.3), ('argue.7', 537989, 10.0, 3.0, -14, 0.3), ('argue.8', 537989, 20.0, 3.0, -14, 0.3),
    *[(f'what.{k}', 234041, t - 0.03, d + 0.1, -12, 0.05) for k, (t, d) in enumerate(
        [(0.44, .18), (1.55, .19), (2.61, .34), (4.19, .28), (5.34, .27)])],
    # into water: a plop, a drop; fish at the surface and stones the size of one; what is as big as a body
    ('plop.0', 447910, 0.0, 0.24, -16, 0.05, 90), ('plop.1', 792932, 0.10, 0.23, -18, 0.08, 90), ('plop.2', 507092, 1.51, 0.17, -17, 0.08, 200),
    ('splash.0', 524524, 0.50, 0.55, -14, 0.25, 90), ('splash.1', 524524, 3.45, 0.90, -14, 0.35, 90), ('splash.2', 524524, 5.81, 0.75, -14, 0.30, 90),
    ('splash.3', 524524, 7.88, 0.85, -14, 0.30, 90), ('splash.4', 524524, 10.42, 0.90, -14, 0.35, 90), ('splash.5', 507093, 0.51, 0.70, -14, 0.30, 120),
    ('splash.6', 519006, 3.17, 0.85, -14, 0.45, 90),
    ('plunge.0', 376198, 4.56, 1.20, -11, 0.4, 60), ('plunge.1', 376198, 35.17, 1.40, -11, 0.4, 60), ('plunge.2', 545823, 0.43, 1.40, -11, 0.5, 45),
    ('plunge.3', 519006, 2.24, 0.95, -11, 0.4, 60), ('plunge.4', 519006, 4.25, 0.95, -11, 0.4, 60),
    # a rod swung, a line that parts (a guitar string's, a cord's), a fish slapping about on wet ground
    ('cast.0', 371313, 2.70, 0.32, -16, 0.08, 90), ('cast.1', 371313, 5.30, 0.33, -16, 0.08, 90), ('cast.2', 468861, 0.20, 0.7, -16, 0.15, 90),
    ('snap.0', 537084, 11.57, 0.31, -13, 0.12, 120), ('snap.1', 537084, 8.14, 0.35, -13, 0.15, 120), ('snap.2', 337668, 2.47, 0.27, -13, 0.08, 120),
    ('flop.0', 450830, 1.12, 0.19, -15, 0.06, 90), ('flop.1', 450830, 4.98, 0.26, -15, 0.08, 90), ('flop.2', 450830, 3.30, 0.19, -16, 0.08, 90), ('flop.3', 450830, 0.02, 0.18, -16, 0.06, 90),
    # a train's wheel over a rail joint, one axle each; its doors as they meet and lock, and as they stop open
    *[(f'joint.{k}', 720609, t, 0.17, -14, 0.09, 60) for k, t in enumerate([0.63, 0.86, 1.355, 1.60, 2.77, 2.98, 4.53, 4.745])],
    ('raildoor.shut', 510932, 5.565, 0.60, -13, 0.2, 60), ('raildoor.open', 510932, 5.300, 0.20, -15, 0.08, 60),
]

# ---- what each vehicle kind plays (wasm/accra-sim lib.rs M_*: sedan, hatch, SUV, pickup, trotro, truck, bus, okada):
# idle loops (one by the vehicle's seed), its driving loop, a high-revs loop, a pitch, a level
ENGINES = [
    {'idle': ['car.idle.a', 'car.idle.b'], 'drive': 'car.drive', 'pitch': 1.0, 'gain': 1.0},
    {'idle': ['car.idle.a', 'car.idle.b'], 'drive': 'car.drive', 'pitch': 1.1, 'gain': 0.9},
    {'idle': ['car.idle.a', 'diesel.idle'], 'drive': 'car.drive', 'pitch': 0.92, 'gain': 1.05},
    {'idle': ['diesel.idle', 'van.idle'], 'drive': 'minibus.drive', 'pitch': 1.12, 'gain': 1.0},
    {'idle': ['minibus.idle', 'van.idle'], 'drive': 'minibus.drive', 'pitch': 1.0, 'gain': 1.2},
    {'idle': ['lorry.idle'], 'drive': 'minibus.drive', 'pitch': 0.8, 'gain': 1.4},
    {'idle': ['bus.idle'], 'drive': 'minibus.drive', 'pitch': 0.75, 'gain': 1.3},
    {'idle': ['moto.idle'], 'drive': 'moto.drive', 'high': 'moto.high', 'pitch': 1.0, 'gain': 1.0},
    # (a railcar's diesel: the coach's idle raised with the revs; the driving loop was recorded inside a bus, and dulls as it pulls)
    {'idle': ['bus.idle'], 'pitch': 0.8, 'gain': 1.5},
]
# what each one-shot kind (wasm/accra-audio layout.rs SH_*) draws from: its clips, and the other set it takes instead
# (a heavy crash, a heavy clang, a woman's voice, a diesel's starter, a door opening)
SHOT_KITS = {
    1: ('crash.light', 'crash.heavy'), 2: ('glass', None), 3: ('body', None), 4: ('fall', None), 5: ('punch', None),
    6: ('scuffle', None), 7: ('grunt', None), 8: ('shout', 'what'), 9: ('argue', None), 10: ('grunt', None),
    11: ('clang.light', 'clang.heavy'), 12: ('wood', None), 13: ('leaves', None), 14: ('starter.car', 'starter.diesel'),
    15: ('door', 'dooropen'), 16: ('horn', None), 17: ('scuffle', None), 18: ('plop', None), 19: ('splash', 'plunge'),
    20: ('cast', None), 21: ('snap', None), 22: ('flop', None), 23: ('airbrake', None),
    # what a thing struck, dropped or broken is heard by, one a sound set (wasm/accra-phys/src/matter/table.rs SETS, from 24 on): its
    # softer recordings, then its harder ones. Clips by name; many are stand-ins until the real thing is recorded (SETS `needs`)
    # A pane's or a pot's softer ones are its pieces landing; a crash is heard from a vehicle alone, or by what it folds
    25: (['hit.block'], ['hit.block']),  # masonry
    26: (['hit.block'], ['hit.block']),  # stone
    27: (['hit.bits.0', 'hit.bits.1'], ['glass.0']),  # ceramic
    28: (['clang.light.0'], ['crash.light.0', 'clang.light.0']),  # sheet
    29: (['clang.light.0'], ['clang.heavy.0']),  # steel
    30: (['door.0'], ['crash.heavy.1']),  # container
    31: (['hit.knock'], ['hit.splinter']),  # wood
    32: (['hit.knock'], ['hit.splinter']),  # board
    33: (['hit.bits.0', 'hit.bits.1'], ['hit.glass', 'glass.0']),  # glass
    34: (['door.0'], ['door.0', 'hit.knock']),  # plastic
    35: (['punch.1'], ['punch.1']),  # rubber, and anything full of water
    36: (['leaves.0'], ['leaves.0']),  # cloth
    37: (['hit.step'], ['hit.step']),  # card
    38: (['punch.1'], ['punch.1']),  # produce
    39: (['punch.1'], ['hit.body', 'punch.1']),  # flesh
    40: (['scuffle.0', 'scuffle.2'], ['punch.1']),  # ground: a foot, a thing landing
    41: (['scuffle.0'], ['punch.1']),  # sand
    42: (['leaves.0'], ['leaves.1']),  # leaves
    43: (['splash.0', 'splash.2', 'splash.4'], ['plunge.0', 'plunge.2', 'plunge.4']),  # water
    44: (['hit.panel'], ['hit.crash']),  # car body
    # a train's, from the far end so the sound sets have room to grow
    46: (['raildoor.shut'], ['raildoor.open']), 47: ('joint', None),
}


def decode(sid: int, low: int = 30) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', str(SRC / f'{sid}.mp3'), '-af', f'highpass=f={low}',
                          '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def rounded(y: np.ndarray) -> np.ndarray:
    # (a splash's or a ratchet's one hard click, 20 dB over the rest of it: rounded off over 0.6, so the rest is as loud as was asked)
    a = np.abs(y)
    return np.where(a > 0.6, np.sign(y) * (0.6 + 0.37 * np.tanh((a - 0.6) / 0.37)), y)


def loudest(x: np.ndarray) -> float:
    w = int(0.1 * RATE)
    if len(x) <= w:
        return 10 * np.log10((x ** 2).mean() + 1e-12)
    e = np.convolve(x * x, np.ones(w) / w, 'valid')
    return 10 * np.log10(e.max() + 1e-12)


def loop(x: np.ndarray, t0: float, t1: float, rpm: float) -> np.ndarray:
    a, b = int(t0 * RATE), int(t1 * RATE)
    n = int(0.08 * RATE)
    # (the end moved within a firing period or two so what precedes it sounds like what precedes the start)
    period = int(RATE * 120 / rpm)
    ref = x[a - n:a]
    best, bb = -2.0, b
    for c in range(b - period, b + period):
        seg = x[c - n:c]
        r = float(np.dot(seg, ref) / (np.linalg.norm(seg) * np.linalg.norm(ref) + 1e-9))
        if r > best:
            best, bb = r, c
    y = x[a:bb].copy()
    k = np.arange(n) / n
    fade_in, fade_out = np.sin(k * np.pi / 2), np.cos(k * np.pi / 2)
    y[-n:] = y[-n:] * fade_out + x[a - n:a] * fade_in
    return y * 10 ** ((LOOP_DB - 10 * np.log10((y ** 2).mean() + 1e-12)) / 20)


def shot(x: np.ndarray, t0: float, length: float, db: float, fade: float, low: int = 0) -> np.ndarray:
    a = max(0, int(t0 * RATE))
    y = x[a:a + int(length * RATE)].copy()
    fi = int(0.003 * RATE)
    y[:fi] *= np.linspace(0, 1, fi)
    fo = min(len(y) // 2, int(fade * RATE))
    y[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    y *= 10 ** ((db - loudest(y)) / 20)
    if low:
        return rounded(y)
    peak = np.abs(y).max()
    return y / peak * 0.97 if peak > 0.97 else y


def main() -> None:
    sources = {s['id']: s for s in json.loads((ROOT / 'tools/sound/sources.json').read_text())}
    cache: dict[tuple[int, int], np.ndarray] = {}

    def src(sid: int, low: int = 30) -> np.ndarray:
        if (sid, low) not in cache:
            cache[sid, low] = decode(sid, low)
        return cache[sid, low]

    gap = np.zeros(int(0.1 * RATE), dtype=np.float32)
    # a click to find the start by, whatever delay the decoder adds
    parts = [np.zeros(64, dtype=np.float32), np.array([1.0], dtype=np.float32), np.zeros(int(0.2 * RATE), dtype=np.float32)]
    at = sum(len(p) for p in parts)
    clips, used = [], set()
    for name, sid, t0, t1, rpm in LOOPS:
        y = loop(src(sid), t0, t1, rpm).astype(np.float32)
        clips.append({'name': name, 'start': at, 'len': len(y), 'loop': True, 'rpm': rpm})
        parts += [y, gap]; at += len(y) + len(gap); used.add(sid)
    for name, sid, t0, t1, low in RUNS:
        # (the revs only say how far the end may be moved: 120 / 12000 s)
        y = rounded(loop(src(sid, low), t0, t1, 12000)).astype(np.float32)
        clips.append({'name': name, 'start': at, 'len': len(y), 'loop': True, 'rpm': 0})
        parts += [y, gap]; at += len(y) + len(gap); used.add(sid)
    for name, sid, t0, length, db, fade, *low in SHOTS:
        y = shot(src(sid, *low), t0, length, db, fade, *low).astype(np.float32)
        clips.append({'name': name, 'start': at, 'len': len(y), 'loop': False, 'rpm': 0})
        parts += [y, gap]; at += len(y) + len(gap); used.add(sid)
    bank = np.concatenate(parts)
    names = [c['name'] for c in clips]
    # (past the mixer's table a clip is silent without a word: CLIP_CAP in wasm/accra-audio bank.rs, src/sound/mixer.ts and mix.mjs)
    assert len(clips) <= 192, f'{len(clips)} clips, room for 192'
    # (a family by its name, or clips picked one by one)
    family = lambda f: [names.index(n) for n in f] if isinstance(f, list) else [i for i, n in enumerate(names) if n == f or n.startswith(f + '.')]  # noqa: E731
    engines = [{'idle': [names.index(n) for n in e['idle']], 'drive': names.index(e['drive']) if 'drive' in e else -1,
                'high': names.index(e['high']) if 'high' in e else -1, 'pitch': e['pitch'], 'gain': e['gain']} for e in ENGINES]
    shots = {str(k): [family(a), family(b) if b else []] for k, (a, b) in SHOT_KITS.items()}
    OUT.mkdir(parents=True, exist_ok=True)
    BUILD.mkdir(parents=True, exist_ok=True)
    bank.tofile(BUILD / 'bank.f32')
    with wave.open(str(BUILD / 'bank.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes((np.clip(bank, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', str(BUILD / 'bank.f32'),
                    '-c:a', 'libmp3lame', '-b:a', '96k', str(OUT / 'bank.mp3')], check=True)
    credits = [{'id': s, 'title': sources[s]['title'], 'user': sources[s]['user'], 'licence': sources[s]['licence'], 'page': sources[s]['page']}
               for s in sorted(used)]
    meta = {'rate': RATE, 'sync': 64, 'samples': len(bank), 'clips': clips, 'engines': engines, 'shots': shots, 'runs': [names.index(r[0]) for r in RUNS], 'sources': credits}
    (OUT / 'bank.json').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
    print(f'{len(clips)} clips ({len(LOOPS)} loops), {len(bank) / RATE:.1f} s, bank.mp3 {(OUT / "bank.mp3").stat().st_size / 1024:.0f} KB, '
          f'{len(used)} recordings ({sum(1 for c in credits if c["licence"] != "CC0 1.0")} CC BY)')
    for c in clips[:len(LOOPS)]:
        print(f'  {c["name"]:<14} {c["len"] / RATE:4.2f} s at {c["rpm"]} rpm')


if __name__ == '__main__':
    main()
