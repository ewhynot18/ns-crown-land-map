import pickle, re, math, gzip, functools
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.geometry import LineString, Point, Polygon, shape, box
from shapely.ops import unary_union
from pmtiles.reader import Reader, MmapSource
import mapbox_vector_tile as mvt
exec(open('find.py').read())
def bb_of(g):
    pts=list(flat(g)); xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; return (min(xs),min(ys),max(xs),max(ys))
WB=[(bb_of(t[5]),t) for t in W]
ARR=np.array([b for b,_ in WB])
def water_in(b):
    m=(ARR[:,2]>=b[0])&(ARR[:,0]<=b[2])&(ARR[:,3]>=b[1])&(ARR[:,1]<=b[3])
    return [WB[i][1] for i in np.nonzero(m)[0]]
def km(a,b):
    return math.hypot((a[0]-b[0])*111.32*math.cos(math.radians((a[1]+b[1])/2)),(a[1]-b[1])*110.57)
def length(c): return sum(km(c[i],c[i+1]) for i in range(len(c)-1))
class Raster:
    def __init__(s,b,res=20.0):
        s.b=b; lat=(b[1]+b[3])/2
        s.dx=res/(111320*math.cos(math.radians(lat))); s.dy=res/110570
        s.w=int((b[2]-b[0])/s.dx)+2; s.h=int((b[3]-b[1])/s.dy)+2
        im=Image.new('1',(s.w,s.h),0); d=ImageDraw.Draw(im); feats=water_in(b); s.feats=feats
        for t in feats:
            g,c=t[4],t[5]
            if 'Polygon' in g:
                for poly in ([c] if g=='Polygon' else c):
                    if len(poly[0])>2:
                        d.polygon([s.px(p) for p in poly[0]],fill=1)
        for t in feats:
            g,c=t[4],t[5]
            if 'Polygon' in g:
                for poly in ([c] if g=='Polygon' else c):
                    for hole in poly[1:]:
                        if len(hole)>2: d.polygon([s.px(p) for p in hole],fill=0,outline=1)
        for t in feats:
            g,c=t[4],t[5]
            if 'Line' in g:
                for ln in ([c] if g=='LineString' else c):
                    d.line([s.px(p) for p in ln],fill=1,width=2)
        s.m=np.array(im,dtype=bool)
    def px(s,p): return ((p[0]-s.b[0])/s.dx, (s.b[3]-p[1])/s.dy)
    def ll(s,i,j): return (s.b[0]+(i+0.5)*s.dx, s.b[3]-(j+0.5)*s.dy)
    def snap(s,p,rx=None):
        m=s.m
        if rx:
            im=Image.new('1',(s.w,s.h),0); d=ImageDraw.Draw(im)
            for t in s.feats:
                if t[3] and re.search(rx,t[3],re.I):
                    g,c=t[4],t[5]
                    if 'Polygon' in g:
                        for poly in ([c] if g=='Polygon' else c): d.polygon([s.px(q) for q in poly[0]],fill=1)
                    elif 'Line' in g:
                        for ln in ([c] if g=='LineString' else c): d.line([s.px(q) for q in ln],fill=1,width=2)
            m=np.array(im,dtype=bool)&s.m
            if not m.any(): raise ValueError('no water named '+rx)
        jj,ii=np.nonzero(m); x,y=s.px(p)
        k=np.argmin((ii+0.5-x)**2+(jj+0.5-y)**2)
        return (int(ii[k]),int(jj[k]))
    def snapwide(s,p,px=3):
        # nearest water at least a few cells wide (a river or lake, not a side brook)
        d=ndimage.distance_transform_edt(s.m); jj,ii=np.nonzero(d>=px); x,y=s.px(p)
        if not len(ii): return s.snap(p)
        k=np.argmin((ii+0.5-x)**2+(jj+0.5-y)**2); return (int(ii[k]),int(jj[k]))
    def graph(s,land=25.0):
        dist=ndimage.distance_transform_edt(s.m)
        cost=np.where(s.m, 1.0+2.5/(1.0+dist), land).astype(np.float32)
        # search only water and a short reach over land (dams, carries, map gaps)
        allow=ndimage.binary_dilation(s.m,iterations=45)
        idx=-np.ones(s.m.shape,dtype=np.int64); n=int(allow.sum()); idx[allow]=np.arange(n)
        R=[];C=[];D=[]
        H,Wd=s.m.shape
        for dj,di,l in ((0,1,1.0),(1,0,1.0),(1,1,1.4142),(1,-1,1.4142)):
            a=(slice(0,H-dj), slice(max(0,-di), Wd-max(0,di)))
            b=(slice(dj,H), slice(max(0,di), Wd-max(0,-di)))
            ok=allow[a]&allow[b]
            R.append(idx[a][ok]); C.append(idx[b][ok]); D.append(((cost[a][ok]+cost[b][ok])*0.5*l))
        s.idx=idx; s.allow=allow
        s.G=coo_matrix((np.concatenate(D),(np.concatenate(R),np.concatenate(C))),shape=(n,n)).tocsr()
        jj,ii=np.nonzero(allow); s.ii,s.jj=ii,jj
    def path(s,a,b):
        na=s.idx[a[1],a[0]]; nb=s.idx[b[1],b[0]]
        d,pred=dijkstra(s.G,directed=False,indices=na,return_predecessors=True)
        if not np.isfinite(d[nb]): return None
        out=[nb]
        while out[-1]!=na: out.append(pred[out[-1]])
        out.reverse()
        pts=[s.ll(s.ii[k],s.jj[k]) for k in out]
        land=sum(1 for k in out if not s.m[s.jj[k],s.ii[k]])
        return pts, land/len(out)
def route(wps, margin=0.06, res=20.0, land=25.0, extra=None):
    """wps: list of (lon,lat) or (lon,lat,water_regex)"""
    xs=[p[0] for p in wps]; ys=[p[1] for p in wps]
    b=(min(xs)-margin,min(ys)-margin*0.7,max(xs)+margin,max(ys)+margin*0.7)
    r=Raster(b,res); r.graph(land)
    sn=[r.snapwide(p[:2]) if len(p)>2 and p[2]=='wide' else r.snap(p[:2], p[2] if len(p)>2 else None) for p in wps]
    global LAST; LAST=(r,sn)
    snapd=[round(km(p[:2], r.ll(*q)),2) for p,q in zip(wps,sn)]
    full=[];lands=[];legs=[]
    for a,c in zip(sn,sn[1:]):
        res_=r.path(a,c)
        if res_ is None: return None
        pts,lf=res_
        line=LineString(pts).simplify(0.00018) if len(pts)>1 else LineString(pts*2)
        cs=smooth(r,list(line.coords)); legs.append(round(length(cs),1))
        full+=cs if not full else cs[1:]; lands.append(lf)
    return dict(line=[(round(x,5),round(y,5)) for x,y in full], km=round(length(full),1), legs=legs, land=[round(v,2) for v in lands], snap=snapd)

# ---- roads, for finding bridges
_R=Reader(MmapSource(open('ns.pmtiles','rb')))
N=2**14
def x_of(lon): return int((lon+180)/360*N)
def y_of(lat): return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N)
@functools.lru_cache(maxsize=4000)
def tile_roads(tx,ty):
    d=_R.get(14,tx,ty)
    if not d: return []
    t=mvt.decode(gzip.decompress(d), default_options={'y_coord_down':True})
    def ll(p): return ((tx+p[0]/4096)/N*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*(ty+p[1]/4096)/N)))))
    out=[]
    for f in t.get('roads',{}).get('features',[]):
        p=f['properties'];g=f['geometry']
        ls=[g['coordinates']] if g['type']=='LineString' else g['coordinates']
        for l in ls:
            if len(l)>1: out.append((p.get('ref'),p.get('name'),p.get('kind'),[ll(q) for q in l]))
    return out
def roads_in(b):
    for tx in range(x_of(b[0]),x_of(b[2])+1):
        for ty in range(y_of(b[3]),y_of(b[1])+1):
            yield from tile_roads(tx,ty)
def cross(near, rkm, water_rx=None, road_rx=None, show=8):
    dx=rkm/(111.32*math.cos(math.radians(near[1]))); dy=rkm/110.57
    b=(near[0]-dx,near[1]-dy,near[0]+dx,near[1]+dy)
    ws=[]
    for t in water_in(b):
        if (water_rx is None and 'Polygon' in t[4] and t[2]!='lake') or (water_rx and t[3] and re.search(water_rx,t[3],re.I)):
            g,c=t[4],t[5]
            if 'Polygon' in g:
                for poly in ([c] if g=='Polygon' else c): ws.append(Polygon(poly[0]).buffer(0))
            elif 'Line' in g:
                for ln in ([c] if g=='LineString' else c): ws.append(LineString(ln))
    if not ws: return 'no water'
    u=unary_union(ws); out=[]
    for ref,name,kind,l in roads_in(b):
        if kind in ('path','ferry','other') : continue
        if road_rx and not re.search(road_rx, f'{ref or ""} {name or ""}', re.I): continue
        ln=LineString(l)
        if ln.intersects(u):
            c=ln.intersection(u).centroid; p=(round(c.x,4),round(c.y,4))
            if not any(km(p,q[0])<0.15 for q in out): out.append((p,ref,name,kind,round(km(p,near),1)))
    return sorted(out,key=lambda q:q[4])[:show]

def render(r, line, marks, fn, size=900):
    from PIL import Image, ImageDraw, ImageFont
    xs=[p[0] for p in line]+[m[0] for m in marks]; ys=[p[1] for p in line]+[m[1] for m in marks]
    b=(min(xs)-.02,min(ys)-.014,max(xs)+.02,max(ys)+.014)
    k=math.cos(math.radians((b[1]+b[3])/2)); W_=(b[2]-b[0])*111.32*k; H_=(b[3]-b[1])*110.57
    sc=size/max(W_,H_); wpx,hpx=max(int(W_*sc),200),max(int(H_*sc),200)
    def px(p): return ((p[0]-b[0])*111.32*k*sc, (b[3]-p[1])*110.57*sc)
    im=Image.new('RGB',(wpx,hpx),(245,242,232)); d=ImageDraw.Draw(im)
    for ref,name,kind,l in roads_in(b):
        if kind in ('major_road','highway','medium_road'): d.line([px(q) for q in l],fill=(170,150,120),width=2)
    for t in water_in(b):
        g,c=t[4],t[5]
        if 'Polygon' in g:
            for poly in ([c] if g=='Polygon' else c):
                if len(poly[0])>2:
                    d.polygon([px(q) for q in poly[0]],fill=(150,195,235))
                    for h in poly[1:]:
                        if len(h)>2: d.polygon([px(q) for q in h],fill=(245,242,232))
        elif 'Line' in g:
            for ln in ([c] if g=='LineString' else c): d.line([px(q) for q in ln],fill=(90,150,215),width=1)
    d.line([px(q) for q in line],fill=(220,30,30),width=2)
    for i,m in enumerate(marks):
        x,y=px(m); d.ellipse([x-5,y-5,x+5,y+5],fill=(0,0,0)); d.text((x+6,y-6),str(i),fill=(0,0,0))
    seen=set()
    for n,kd,c in P:
        if b[0]<c[0]<b[2] and b[1]<c[1]<b[3] and n not in seen:
            seen.add(n); x,y=px(c); d.text((x,y),n.encode('ascii','ignore').decode(),fill=(90,70,40))
    im.save(fn)

from shapely.geometry import Point
def lake(pt, r=0.06):
    b=(pt[0]-r,pt[1]-r*0.7,pt[0]+r,pt[1]+r*0.7)
    ps=[]
    for t in water_in(b):
        g,c=t[4],t[5]
        if 'Polygon' in g and t[2]!='ocean':
            for poly in ([c] if g=='Polygon' else c):
                if len(poly[0])>3:
                    p=Polygon(poly[0],[h for h in poly[1:] if len(h)>3]).buffer(0.00004)
                    ps.append(p)
    u=unary_union(ps)
    parts=list(u.geoms) if hasattr(u,'geoms') else [u]
    P0=Point(pt)
    best=min(parts,key=lambda q:(q.distance(P0)>0.0025, q.distance(P0) - (q.area*5 if q.distance(P0)<0.0025 else 0)))
    ring=best.exterior.simplify(0.0002)
    c=[(round(x,5),round(y,5)) for x,y in ring.coords]
    clipped = best.bounds[0]<=b[0]+1e-3 or best.bounds[2]>=b[2]-1e-3 or best.bounds[1]<=b[1]+1e-3 or best.bounds[3]>=b[3]-1e-3
    return dict(ring=c, dist=round(km(pt,(best.exterior.interpolate(best.exterior.project(P0)).coords[0])),2), area=round(best.area*111.32*111.32*math.cos(math.radians(pt[1]))*110.57/111.32,2), clipped=clipped)
def smooth(r, pts):
    # straighten the grid path across open water (never cuts across land)
    d=ndimage.distance_transform_edt(r.m)
    def clear(a,b):
        ax,ay=r.px(a); bx,by=r.px(b); n=int(max(abs(bx-ax),abs(by-ay)))+1
        xs=np.linspace(ax,bx,n).astype(int); ys=np.linspace(ay,by,n).astype(int)
        return (d[ys,xs]>=4).all()
    out=[pts[0]]; i=0
    while i<len(pts)-1:
        j=i+1; k=min(len(pts)-1,i+80)
        while k>i+1:
            if clear(pts[i],pts[k]): j=k; break
            k-=1
        out.append(pts[j]); i=j
    return out
