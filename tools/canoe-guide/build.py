import json, math, re
from shapely.geometry import LineString
exec(open('routes.py').read())
exec(open('spec.py').read())
def km(a,b): return math.hypot((a[0]-b[0])*111.32*math.cos(math.radians((a[1]+b[1])/2)),(a[1]-b[1])*110.57)
def length(c): return sum(km(c[i],c[i+1]) for i in range(len(c)-1))
def clip(c,d):
    out=[c[0]]; t=0
    for a,b in zip(c,c[1:]):
        s=km(a,b)
        if t+s>=d:
            f=(d-t)/s if s else 0; out.append((a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f)); return out
        t+=s; out.append(b)
    return out
def simp(c,tol):
    return [[round(x,5),round(y,5)] for x,y in LineString(c).simplify(tol).coords]
# one-way length the book implies, where its figure is a round trip or a longer option
ONEWAY={1:15,26:7.1,32:12.9,35:5.16,38:14.19,40:7.1,41:1.94,52:2.58,53:2.5}
ROUND={1,5,14,24,25,27,28,29,30,34,35,38,40,41,42,46,48,49,52,53,54,55,75,80}
# what is uncertain, said plainly
APPROX={
 1:"The channel through the marsh is our best match.",
 4:"Only the put-in and take-out are shown: the river is not mapped well enough to draw.",
 14:"Only the Highway 6 put-in is shown: the river's lower end is not mapped well enough to draw.",
 27:"Only the put-in is shown: we could not pin down the cove and the carry.",
 29:"Spot is approximate.",
 30:"Spot is approximate.",
 33:"The traced line is shorter than the guide's distance.",
 41:"Where the falls are is estimated from the guide's distance.",
 46:"Spot is approximate. Only one of the lakes could be located, and no line is drawn.",
 47:"Only the three named main lakes are outlined; the carries between them are not drawn.",
 48:"Only Grand Lake is outlined; the put-in and carries are not placed.",
 49:"Only Sherlock Lake is outlined and the put-in is estimated; the other lakes and carries are not placed.",
 52:"Where the old dam turn-around is, is uncertain.",
 65:"The put-in is estimated from the guide's distance.",
 73:"The take-out is estimated from the guide's distance.",
 81:"The traced line is shorter than the guide's distance.",
 82:"The traced line is longer than the guide's distance; check the put-in.",
 84:"Only the two main lakes are outlined; no line or put-in.",
}
LEFT={15:"Northumberland Strait: any beach or wharf, no set route", 88:"Tobeatic: a whole wilderness area with no set route"}
def fmt(x): return None if x is None else (f"{x:g}")
feats=[]; routes={}; report=[]
for r in ROUTES:
    n=r['n']
    if n in LEFT: continue
    kind=S[n][0]; rnd=n in ROUND or r['finish'].startswith('Back')
    info=dict(name=r['name'],rating=r['rating'],km=r['km'],time=r['time'],start=r['start'],finish=r['finish'],
        carries=r['portages'],note=r['note'],access=r['access'])
    if n in APPROX: info['approx']=APPROX[n]
    def add(k,geom): feats.append({"type":"Feature","properties":{"id":n,"k":k},"geometry":geom})
    def pin(p,k='putin'): add(k,{"type":"Point","coordinates":[round(p[0],5),round(p[1],5)]})
    if kind=='path':
        d=json.load(open(f'out/{n}.json'))['line']
        if n==65 and length(d)>10.96: d=clip(d[::-1],10.96)[::-1]
        if n==41: d=clip(d,1.94)
        if n==73: d=clip(d,19.67)
        add('line',{"type":"LineString","coordinates":simp(d,0.00022)})
        pin(d[0],'putin' if not rnd else 'both')
        if not rnd: pin(d[-1],'takeout')
        report.append((n,r['name'],r['km'],ONEWAY.get(n),round(length(d),1)))
    elif kind in ('lake','lakes'):
        d=json.load(open(f'out/{n}.json'))
        for ring in d['rings']:
            add('lake',{"type":"LineString","coordinates":simp(ring,0.0012 if n==86 else 0.00035)})
        p=d['putin']
        if n in (42,55,80) and True:
            vv=d['rings'][0]
            if n==80: p=min(vv,key=lambda v:v[1])
            if n==55: p=min(vv,key=lambda v:v[0])
        if p: pin(p,'both' if rnd else 'putin')
    elif kind=='point': pin(wps if False else S[n][1],'both' if rnd else 'putin')
    elif kind=='points': pin(S[n][1][0]); pin(S[n][1][1],'takeout')
    routes[str(n)]={k:v for k,v in info.items() if v not in (None,'','None')}
    if r['portages']=='None': routes[str(n)]['carries']='None'
out={"type":"FeatureCollection","note":"Routes listed in Canoe Routes of Nova Scotia (1983): facts in our own words. Lines and outlines traced on OpenStreetMap water data, (c) OpenStreetMap contributors, ODbL 1.0.","routes":routes,"features":feats}
json.dump(out,open('canoe-guide.geojson','w'),separators=(',',':'),ensure_ascii=False)
import os, collections
print(len(routes), collections.Counter(f['properties']['k'] for f in feats), os.path.getsize('canoe-guide.geojson'))
print('with line',len({f['properties']['id'] for f in feats if f['properties']['k']=='line'}),'lakes',len({f['properties']['id'] for f in feats if f['properties']['k']=='lake'}))
pinonly=sorted({f['properties']['id'] for f in feats}-{f['properties']['id'] for f in feats if f['properties']['k'] in('line','lake')}); print('pins only',pinonly)
for n,nm,b,o,g in report:
    e=o or b
    if e and abs(g-e)/e>0.18: print('  off',n,nm,e,g)
