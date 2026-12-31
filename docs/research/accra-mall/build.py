# The page's data: the traced shapes with their names, shared shapes cut between their shops.   python3 build.py shapes.json
import json, sys, math
T = json.load(open(sys.argv[1])); N = json.load(open('names.json')); R = {}
for u in json.load(open('reports/units.json')): R[u['id']] = u
real = {'1A':['01A'],'1B':['1B'],'50':['G50'],'46':['G46'],'20':['20'],'38':['37/38'],'53/54':['53-54'],'62-64':['61-64'],'66/67':['66-67'],'69/70':['69-70'],'FF':['FF1'],'72/73':['72-73']}
def cut(P, n, k, o):
    # the n-th part of k along the direction o
    d = [p[0]*o[0]+p[1]*o[1] for p in P]; a, b = min(d), max(d)
    def clip(P, c, s):
        out = []
        for i in range(len(P)):
            p, q = P[i-1], P[i]; u, v = (p[0]*o[0]+p[1]*o[1]-c)*s, (q[0]*o[0]+q[1]*o[1]-c)*s
            if u*v < 0: t = u/(u-v); out.append([round(p[0]+(q[0]-p[0])*t, 2), round(p[1]+(q[1]-p[1])*t, 2)])
            if v >= 0: out.append(q)
        return out
    return clip(clip(P, a+(b-a)*n/k+(.15 if n else -1), 1), a+(b-a)*(n+1)/k-(.15 if n < k-1 else -1), -1)
SE, SW, E_ = (.56,-.83), (-.66,-.75), (.98,-.19)
shape = {'1A':['1'],'1B':['13'],'140':['140a','140b','140c'],'FF':['FF1','FF2'],'6/7':['6','7'],'72/73':['72','73']}
parts = {'25-26':('25-28',0,2,SE),'27-28':('25-28',1,2,SE),'30-31':('30-32',0,2,SE),'32':('30-32',1,2,SE),'33':('33-35',0,2,SE),'35':('33-35',1,2,SE),'40A':('40/41',0,3,SW),'40B':('40/41',1,3,SW),'41':('40/41',2,3,SW),'50':('49/50',0,2,E_),'49':('49/50',1,2,E_)}
out = []
for k, v in N.items():
    ps = [cut(T[parts[k][0]], *parts[k][1:])] if k in parts else [T[i] for i in shape.get(k, [k]) if i in T]
    r = R.get(real.get(k, [k])[0]) or {}
    area = sum(abs(sum(P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1] for i in range(len(P))))/2 for P in ps)
    out.append(dict(id=k, name=v[0], slogan=v[1], trade=v[2], bg=v[3], fg=v[4], accent=v[5], face=v[6], mark=v[7], real=r.get('real'), area=round(area), shapes=ps, floor='kiosk' if not ps else 'upper' if k in ('FF','140') else 'lower' if k[0]=='L' or k in ('72/73','74','75') else 'ground'))
    if not r: print('no real row', k)
    if not ps and k[0] != 'K': print('no shape', k)
json.dump(out, open('page/units.json', 'w'), ensure_ascii=False, separators=(',', ':'))
open('page/units.js', 'w').write('window.UNITS='+json.dumps(out, ensure_ascii=False, separators=(',', ':'))+';')
print(len(out))
