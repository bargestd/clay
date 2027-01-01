# The jets' sounds (src/airport/jetSounds.ts), read by tools/mall/sounds.py: cd pipeline && uv run python ../tools/mall/sounds.py tools/airport/sounds jets
# set, recording, from (s), how long (s), what is under it cut off (Hz)
LOOPS = [
    ('hum', 437922, 20.0, 16.0, 60),       # the flight deck's air and fans
    ('turbine', 152540, 33.0, 7.0, 120),   # the fans' whine, outside
    ('roar', 491407, 20.0, 5.6, 45),       # behind the engines
    ('wheels', 796060, 45.0, 10.0, 40),    # the runway under them
    ('push', 416891, 150.0, 12.0, 40),     # the roar as the cabin hears it
]
# set, recording, from, how long, loudness (dB, the loudest 100 ms), fade out (s), cut off under (Hz)
SHOTS = [
    ('start', 491407, 0.3, 12.0, -16, 5.0, 60),
    ('gear', 787789, 47.8, 9.0, -14, 3.0, 110),
    ('flaps', 787790, 26.8, 3.0, -16, 0.7, 250),
    ('touch', 796060, 24.6, 2.8, -9, 1.6, 40),
    ('wreck', 237375, 0.0, 2.6, -9, 0.4, 40),   # (the game's own heavy crash: tools/sound/bank.py)
    ('sign', 670297, 0.26, 1.7, -16, 0.4, 150),
]
