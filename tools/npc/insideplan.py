#!/usr/bin/env python3
"""Where an inside goes in every vehicle, felt out of its body (wasm/accra-cabin plan.rs), written to src/npc/cabins.json with the design it has.
  pipeline/.venv/bin/python tools/npc/insideplan.py [vehicle...] [--new]     (all but those in KEPT; --new: only those that have none yet; what a person set in the playground, a badge or an inner panel's path, stays)"""
import json, os, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = f'{ROOT}/src/npc/cabins.json'
# which design each has; None: the first of its kind until its own is made
DESIGN = {'lp-ford-focus-rs': 'H2', 'lp-mini-jcw': 'H3', 'lp-bmw-4-series': 'S1', 'lp-aston-martin-db11': 'S1', 'lp-toyota-gt86': 'S2', 'lp-bmw-m3-e46': 'S2', 'lp-mercedes-amg-c63-coupe': 'S2',
          'lp-police-saloon': 'S3', 'lp-range-rover-sport': 'U1', 'lp-porsche-cayenne': 'U1', 'lp-lamborghini-urus': 'U1', 'mercedes-benz-g-class-w263': 'U2', 'lp-mercedes-amg-g63': 'U2', 'lp-police-armoured': 'U2',
          'lp-cadillac-escalade': 'U3', 'lp-generic-pickup': 'P1', 'lp-police-pickup': 'P1', 'tesla-cybertruck': 'P2', 'lp-sprinter-police-minibus': 'M2', 'lp-sprinter-panel-van': 'C1', 'lp-sprinter-ambulance': 'C1',
          'lp-sprinter-police-van': 'C1', 'lp-rubbish-truck': 'C2', 'lp-flatbed-tow-truck': 'C2', 'lp-fire-engine': 'C2', 'lp-ural-4320': 'C2'}
VAN = {'lp-sprinter-ambulance', 'lp-sprinter-panel-van', 'lp-sprinter-police-van', 'lp-sprinter-police-minibus', 'lp-sprinter-minibus'}
CAB = {'lp-generic-pickup', 'lp-police-pickup', 'tesla-cybertruck', 'lp-fire-engine', 'lp-rubbish-truck', 'lp-flatbed-tow-truck', 'lp-ural-4320'}
# put by hand and judged by Kobina: left alone
KEPT = {'lp-vw-golf-gti', 'lp-sprinter-minibus', 'bus'}
# what the body does not say
SET = {'lp-sprinter-ambulance': {'rows': []}, 'lp-sprinter-panel-van': {'rows': []}, 'tesla-cybertruck': {'boot': -.77, 'rows': [-.3]}, 'lp-flatbed-tow-truck': {'boot': 1.935}}
BOX = {'lp-police-armoured': {3: -2.4}, 'tesla-cybertruck': {1: -.77}, 'lp-flatbed-tow-truck': {1: 1.92, 3: 2.01}}


def lines(d):
    return '{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in d.items()) + '\n}\n'


if __name__ == '__main__':
    own = json.load(open(OUT)); only = {a for a in sys.argv[1:] if not a.startswith('--')}; num = lambda x: int(x) if x == int(x) else x
    with tempfile.TemporaryDirectory() as t:
        subprocess.run([sys.executable, f'{ROOT}/tools/npc/cabinpack.py', t], check=True)
        names = [n[:-4] for n in sorted(os.listdir(t)) if n[:-4] not in KEPT and (not only or n[:-4] in only) and ('--new' not in sys.argv or n[:-4] not in own)]
        if not names: sys.exit()
        r = subprocess.run(['cargo', 'run', '-q', '--release', '--example', 'plan', '--', *(f"{1 if n in VAN else 2 if n in CAB else 0}{t}/{n}.bin" for n in names)], cwd=f'{ROOT}/wasm/accra-cabin', capture_output=True, text=True)
        if r.returncode: sys.exit(r.stderr[-3000:])
        if '--felt' in sys.argv: print(r.stderr)
    for l in r.stdout.splitlines():
        n, *v = l.split(); v = [num(round(float(x), 3)) for x in v]; v[:7] = [BOX.get(n, {}).get(k, x) for k, x in enumerate(v[:7])]; was = own.get(n, {})
        own[n] = {'design': DESIGN.get(n) or was.get('design') or ('M1' if n in VAN | CAB else 'H1'), **({'van': 1} if n in VAN else {'van': 2} if n in CAB else {}), 'box': v[:7], 'seat': v[7:10], 'floor': v[10], 'wheel': v[11:18], 'boot': v[18], 'nose': v[19], 'rows': v[20:], **SET.get(n, {}), **{k: was[k] for k in ('badge', 'inner', 'inner2') if k in was}}
        print(n, own[n])
    open(OUT, 'w').write(lines(own))
