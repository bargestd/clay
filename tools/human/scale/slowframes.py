import json, sys, collections
P = json.load(open(sys.argv[1])); lim = float(sys.argv[2]) if len(sys.argv) > 2 else 40
nodes = {n['id']: n for n in P['nodes']}; parent = {}
for n in P['nodes']:
    for c in n.get('children', []): parent[c] = n['id']
def name(n): cf = n['callFrame']; return f"{cf['functionName'] or '(anon)'} {cf['url'].split('/')[-1].split('?')[0]}:{cf['lineNumber']+1}"
def stack(i):
    s = []
    while i in nodes:
        s.append(nodes[i]); i = parent.get(i, -1)
    return s
memo = {}
def inframe(i):
    if i not in memo: memo[i] = any(n['callFrame']['functionName'] == 'frame' and 'street-life' in n['callFrame']['url'] for n in stack(i))
    return memo[i]
# periods: a frame starts where a sample enters frame() after one that was not in it
t = 0; periods = []; cur = None; was = False
for k, sid in enumerate(P['samples']):
    dt = P['timeDeltas'][k + 1] if k + 1 < len(P['timeDeltas']) else 0
    f = inframe(sid)
    if f and not was:
        cur = {'t': t, 'samples': []}; periods.append(cur)
    if cur is not None: cur['samples'].append((sid, dt))
    was = f; t += dt
dur = [sum(d for _, d in p['samples']) / 1000 for p in periods]
slow = [p for p, d in zip(periods, dur) if d > lim]
print(f"frames {len(periods)}, over {lim} ms: {len(slow)}, their ms {sum(d for d in dur if d > lim):.0f}; median frame {sorted(dur)[len(dur)//2]:.2f}")
selfc = collections.Counter(); topc = collections.Counter()
for p in slow:
    for sid, dt in p['samples']:
        selfc[name(nodes[sid])] += dt / 1000
        # the deepest frame of ours (not three, not native) on the stack: what of ours asked for it
        for n in stack(sid):
            u = n['callFrame']['url']
            if u and 'three.module' not in u and 'node_modules' not in u:
                topc[name(n)] += dt / 1000; break
print('-- self in slow frames --')
for k, v in selfc.most_common(25): print(f"{v:8.1f}  {k}")
print('-- our nearest caller in slow frames --')
for k, v in topc.most_common(25): print(f"{v:8.1f}  {k}")
# the slowest frames one by one: top 4 of ours each
print('-- the five slowest --')
for p, d in sorted(zip(periods, dur), key=lambda x: -x[1])[:5]:
    c = collections.Counter()
    for sid, dt in p['samples']:
        for n in stack(sid):
            u = n['callFrame']['url']
            if u and 'three.module' not in u and 'node_modules' not in u: c[name(n)] += dt / 1000; break
        else: c[name(nodes[sid])] += dt / 1000
    print(f"{d:6.1f} ms:", '; '.join(f"{k} {v:.1f}" for k, v in c.most_common(5)))
print('-- the five slowest, by self --')
for p, d in sorted(zip(periods, dur), key=lambda x: -x[1])[:5]:
    c = collections.Counter()
    for sid, dt in p['samples']: c[name(nodes[sid])] += dt / 1000
    print(f"{d:6.1f} ms:", '; '.join(f"{k} {v:.1f}" for k, v in c.most_common(6)))
