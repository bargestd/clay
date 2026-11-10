import pickle, sys
osm = pickle.load(open('cache/stage/osm.pkl','rb'))
x0,y0,x1,y1 = map(float, sys.argv[1:5])
allw = len(sys.argv) > 5
for wid,t,c,n in osm['roads']:
    if not (t.get('bridge') or t.get('tunnel') or (t.get('layer') not in (None,'0')) or allw): continue
    if any(x0<=p[0]<=x1 and y0<=p[1]<=y1 for p in c):
        nm = (t.get('name') or '') + ' ' + (t.get('ref') or '')
        L = sum(((c[i+1][0]-c[i][0])**2+(c[i+1][1]-c[i][1])**2)**.5 for i in range(len(c)-1))
        print(wid, t.get('highway') or t.get('railway'), nm.strip(), 'br=',t.get('bridge'), 'tu=',t.get('tunnel'), 'ly=',t.get('layer'), 'ln=',t.get('lanes'), 'ow=',t.get('oneway'), 'L=%.0f'%L, [round(v) for v in c[0]], [round(v) for v in c[-1]])
