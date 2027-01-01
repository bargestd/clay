"""The take-off run, summed step by step: what README.md's table is made from. python3 docs/research/flying/takeoff.py"""
import math
G, RHO, S = 9.81, 1.17, 71.1  # m/s2; air at 30 C (kg/m3); wing (m2)

def run(mass, boost=1.0, spool=4.0, thrust=2 * 58.4e3, most_lift=1.65, roll=0.02, drag=0.05, lift=0.45):
    vr = 1.1 * math.sqrt(2 * mass * G / (RHO * S * most_lift)); v = x = t = 0.0; dt = 0.01
    while v < vr:
        push = min(1, 0.25 + 0.75 * t / spool) * thrust * boost * (1 - 0.0018 * v); q = 0.5 * RHO * v * v * S
        v += (push - q * drag - roll * max(0, mass * G - q * lift)) / mass * dt; x += v * dt; t += dt
    return f'{vr * 1.944:4.0f} kt {t:5.1f} s {x:6.0f} m'

for name, mass, how in (('real, full', 36500, {}), ('real, light', 24000, {}), ('light, quick engines', 24000, dict(spool=1.5)), ('light, quick, x1.3', 24000, dict(spool=1.5, boost=1.3)), ('light, quick, x1.5', 24000, dict(spool=1.5, boost=1.5))):
    print(f'{name:22}', run(mass, **how))
