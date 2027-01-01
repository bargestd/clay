# GACL's two plans traced to rooms, in the pier's frame (docs/hero/landmarks/kotoka-t3.md): s along the apron face from its south-east corner, d out to the apron, landside negative.
# The guide: https://www.gacl.com.gh/wp-content/uploads/2019/02/Travel-Flight-Information-Guide.pdf, pages 14 and 15, drawn 3600 px wide, turned upright and saved as web/big/r14.png and r15.png.
# Two parts: departures (and the raw arrivals boxes), then the arrivals plan fitted to the departures one. Run with pipeline/.venv/bin/python from the folder that holds web/.
"""Rooms out of GACL's two plans, in the pier's frame (docs/hero/landmarks/kotoka-t3.md): s along the apron face from its south-east corner, d out to the apron, landside negative."""
import json,math,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from shapely.geometry import box
from shapely.ops import unary_union
from scipy.optimize import least_squares
R='/Users/kobina/WebstormProjects/accra-above-1-files/'
site=json.load(open(R+'blender/sites/kotoka-t3.json'))
ring=np.array([f for f in site['features'] if f['id']=='w598559575'][0]['rings'][0]['outer'],float)
best=None
b=math.radians(22.8);S=np.array([math.sin(b),math.cos(b)]);D=np.array([math.cos(b),-math.sin(b)])
q=np.c_[ring@S,ring@D]; q-=[q[:,0].min(),q[:,1].max()]
print('OSM ring s,d');print(np.round(q,1).tolist())
W=1900
KEY={'dep':dict(gate=(170,211,127),retail=(58,124,190),duty=(143,206,239),path=(247,235,92),screening=(238,139,140),passport=(184,113,178),checkin=(234,167,87),ticketing=(233,119,66),wash=(168,122,78),prescreen=(90,175,90)),
     'arr':dict(hall=(184,143,200),passport=(224,92,92),baggage=(184,214,125),duty=(143,206,239),customs=(90,175,90),retail=(58,124,190),lost=(240,154,106),greeters=(104,62,146),wash=(168,122,78))}
def load(n): 
    im=Image.open(f'web/big/r{n}.png').convert('RGB'); return np.asarray(im.resize((W,round(im.height*W/im.width)),Image.BOX)).astype(int)
def comps(a,keys,area):
    names=list(keys);c=np.array([keys[k] for k in names]);dist=((a[:,:,None,:]-c[None,None])**2).sum(-1);w=dist.argmin(-1);ok=dist.min(-1)<34**2
    out=[]
    m0=np.zeros(ok.shape,bool);x0,y0,x1,y1=area;m0[y0:y1,x0:x1]=True
    for i,k in enumerate(names):
        m=nd.binary_closing((w==i)&ok&m0,iterations=2);l,n=nd.label(m)
        for j,sl in enumerate(nd.find_objects(l)):
            z=(l[sl]==j+1)
            if z.sum()<260: continue
            ys,xs=sl; rs=[]
            for y in range(z.shape[0]):  # the room's outline: its rows as strips, joined and simplified
                e=np.flatnonzero(np.diff(np.r_[0,z[y].astype(int),0])); rs+=[box(xs.start+a,ys.start+y,xs.start+b,ys.start+y+1) for a,b in zip(e[::2],e[1::2])]
            g=unary_union(rs).buffer(0).simplify(1.6); g=max(g.geoms,key=lambda q:q.area) if g.geom_type=='MultiPolygon' else g
            out.append((k,xs.start,ys.start,xs.stop,ys.stop,int(z.sum()),[list(map(float,c)) for c in g.exterior.coords[:-1]]))
    return out
dep=load(14);arr=load(15)
cd=comps(dep,KEY['dep'],(200,340,1720,820));ca=comps(arr,KEY['arr'],(780,300,1600,930))
# departures: the pier's two ends and its faces give the scale
sx=376/(1690-241);print('dep m/px',round(sx,4))
depS=lambda x:(1690-x)*sx;depD=lambda y:-(y-365)*sx
rows=[]
print('\nDEPARTURES level 3 (s from-to, d from-to, m2)')
for k,x0,y0,x1,y1,n,pg in cd:
    r=dict(floor='departures',room=k,s=[round(depS(x1),1),round(depS(x0),1)],d=[round(depD(y1),1),round(depD(y0),1)],m2=round(n*sx*sx),line=[[round(depS(x),1),round(depD(y),1)] for x,y in pg]);rows.append(r);print(k,r['s'],r['d'],r['m2'])
# arrivals: drawn at another scale; fitted by corners both plans and the OSM ring share
json.dump(dict(rows=rows,ca=ca,osm=q.tolist()),open('web/trace.json','w'))
print('\nARRIVALS px');[print(c[:6]) for c in ca]

# ---- arrivals
import json,numpy as np
t=json.load(open('web/trace.json'));sx=376/1449
# corners seen in both plans (px arrivals, px departures) at 1900 wide: the outside walls, and the middle of the hall
X=[(421,440),(629,605),(692,648),(1349,1225),(1555,1381),(1054.5,965)];Y=[(713,696),(755,743),(681,676)]
a=np.array([x for x,_ in X],float);s=np.array([(1690-x)*sx for _,x in X]);k=np.polyfit(a,s,1);r=np.polyval(k,a)-s
m=-k[0];y=np.array([y for y,_ in Y],float);d=np.array([-(v-365)*sx for _,v in Y]);c=(d+m*(y-300)).mean();rd=-m*(y-300)+c-d
print('m/px',round(m,4),'rms s',round((r**2).mean()**.5,2),'worst',round(abs(r).max(),2),'rms d',round((rd**2).mean()**.5,2),'carousel loop m',round(2*(131+49)*m,1))
S=lambda x:round(float(np.polyval(k,x)),1);D=lambda v:round(float(-m*(v-300)+c),1)
rows=t['rows']
for n,x0,y0,x1,y1,p,pg in t['ca']:
    if x0>1400: continue  # the CIP label's letters, not a room
    if n=='baggage' and p<5000: n='belt'
    z=dict(floor='arrivals',room=n,s=[S(x1),S(x0)],d=[D(y1),D(y0)],m2=round(p*m*m),line=[[S(x),D(y)] for x,y in pg]);rows.append(z);print(n,z['s'],z['d'],z['m2'])
json.dump(rows,open('web/rooms.json','w'))
