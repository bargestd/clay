"""The garages, tyre shops, car washes and parts dealers mapped in Accra (OpenStreetMap, the pipeline's own extract): what a
workshop is set near (sites.py). About a minute and a half:
  cd pipeline && PYTHONPATH=. uv run python ../tools/services/garages.py <out.json>
"""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'pipeline'))
import osmium
from accra_pipeline.frame import to_local, detail_lonlat_bounds
b=detail_lonlat_bounds()
K={('shop','car_repair'),('shop','tyres'),('shop','car_parts'),('amenity','car_wash'),('craft','car_painter'),('shop','motorcycle_repair'),('amenity','charging_station'),('craft','metal_construction'),('industrial','auto_repair')}
out=[]
class H(osmium.SimpleHandler):
    def put(s,t,lon,lat,k):
        m=[a for a in K if t.get(a[0])==a[1]]
        if m and b[0]<=lon<=b[2] and b[1]<=lat<=b[3]:
            x,y=to_local(lon,lat); out.append([m[0][1],t.get('name',''),round(float(x),1),round(float(y),1),k])
    def node(s,n):
        if n.location.valid() and len(n.tags): s.put(dict(n.tags),n.location.lon,n.location.lat,f'n{n.id}')
    def way(s,w):
        if len(w.tags):
            t=dict(w.tags)
            if any(t.get(a[0])==a[1] for a in K):
                try: p=[(n.lon,n.lat) for n in w.nodes]; s.put(t,sum(q[0] for q in p)/len(p),sum(q[1] for q in p)/len(p),f'w{w.id}')
                except osmium.InvalidLocationError: pass
H().apply_file(str(ROOT/'pipeline/cache/osm/ghana-261006.osm.pbf'),locations=True)
json.dump(out,open(sys.argv[1],'w'))
from collections import Counter
print(Counter(o[0] for o in out))
