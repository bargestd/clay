# The mall's published plan (map.png, the link in reports/real-place.md) traced to shapes in site metres: python trace.py, beside map.png
import cv2,numpy as np,json
a=cv2.imread('map.png',cv2.IMREAD_UNCHANGED);b,g,r,al=[a[...,i].astype(int) for i in range(4)]
cols={'blue':(0,168,236),'dgreen':(8,88,0),'purple':(120,72,152),'red':(236,28,36),'lgreen':(130,210,0),'yellow':(252,184,20)}
lab='''1 1346,367;2 977,538;3 1058,562;4 1122,588;5 1167,607;6 1211,628;7 1252,646;8 1310,694;9 1332,645;10 1495,711;11 1485,767;12 1556,798;13 1645,803;14 1743,908;15 1713,1021;16 1697,1107;17 1557,968;18 1490,937;19 1424,914;20 1357,888;21 1315,868;22 1237,838;23/24 1163,803;25-28 1020,770;29A 995,1023;29B 930,1105;30-32 1108,955;33-35 1348,1032;37 1448,1070;38 1535,1096;39 1728,1228;39A 1635,1390;39B 1709,1366;40/41 1679,1558;42 1664,1776;43A 1421,1749;43B 1473,1749;44 1352,1763;45 1365,1821;46 1251,2150;47 1218,1880;48 1195,1825;49/50 1095,1893;51 973,1943;52 1001,1735;53/54 1154,1677;55 1329,1605;57 1406,1580;58 1448,1559;59 1490,1524;60A 1512,1431;60B 1452,1424;62-64 1300,1467;65 1143,1503;66/67 1016,1580;68A 930,1373;68B 1003,1450;69/70 1408,1246;71 905,2313;72 170,2134;73 250,2102;74 94,2169;75 259,1848;L-01 352,1981;L-02 443,1940;L-03A 512,1913;L-03B 567,1889;L-04 653,1864;L-05 755,1843;140a 452,228;140b 532,168;140c 489,328;FF1 707,238;FF2 698,501'''
L=[(s.split()[0],*map(int,s.split()[1].split(','))) for s in lab.replace('\n','').split(';')]
mp=lambda x,y,d:(.08917*x-.0595*y-46.6+d[0],-.0595*x-.08917*y+197.1+d[1])
polys=[]
# each colour's pieces; then the white numbers printed over them given to the piece they lie on, or they leave bites in its edge
ids=np.zeros(r.shape,np.int32);n0=0
for c in cols.values():
    m=((abs(r-c[0])+abs(g-c[1])+abs(b-c[2])<60)&(al>128)).astype(np.uint8)
    k,l,st,_=cv2.connectedComponentsWithStats(m)
    for i in range(1,k):
        if st[i,4]>700: n0+=1; ids[l==i]=n0
near,lb=cv2.distanceTransformWithLabels((ids==0).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
who=np.zeros(lb.max()+1,np.int32); who[lb[ids>0]]=ids[ids>0]
white=(al>128)&(ids==0)&(near<28); ids[white]=who[lb[white]]
kern=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))
for i in range(1,n0+1):
    own=((ids==i)&~white).astype(np.uint8); hull=np.zeros_like(own)
    cv2.fillConvexPoly(hull,cv2.convexHull(cv2.findNonZero(own)),1)
    pad=lambda x:cv2.copyMakeBorder(x,20,20,20,20,cv2.BORDER_CONSTANT)
    # (its own corners kept as they are: only what the numbers add is smoothed, and never past its outline)
    m=pad(own)|(cv2.morphologyEx(cv2.morphologyEx(pad((ids==i).astype(np.uint8)),cv2.MORPH_CLOSE,kern),cv2.MORPH_OPEN,kern)&pad(hull))
    cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    if cs: polys.append(cv2.approxPolyDP(max(cs,key=cv2.contourArea),6,True)[:,0,:]-20)
out={}
used=set()
for n,x,y in L:
    d=[-cv2.pointPolygonTest(p.astype(np.float32),(float(x),float(y)),True) for p in polys];i=int(np.argmin(d))
    if d[i]>0 or i in used: print('??',n,round(d[i],1))
    used.add(i); s=(29.9,-156.2) if n[0] in 'F' or n[:3]=='140' else (57.0,-80.5) if n[0]=='L' or n in('72','73','74','75') else (0,0)
    out[n]=[[round(v,2) for v in mp(*q,s)] for q in polys[i].tolist()]
ar=lambda P:abs(sum(P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1] for i in range(len(P))))/2
print(len(polys),len(out),[polys[i].mean(0).round().tolist() for i in range(len(polys)) if i not in used]);print({k:(len(v),round(ar(v))) for k,v in out.items()})
json.dump(out,open('traced.json','w'))
