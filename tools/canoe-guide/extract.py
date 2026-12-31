import gzip, math, pickle, sys
from multiprocessing import Pool
from pmtiles.reader import Reader, MmapSource
import mapbox_vector_tile as mvt
Z=14; N=2**Z
def x_of(lon): return int((lon+180)/360*N)
def y_of(lat): return int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*N)
PM='ns.pmtiles'
def assemble():
    import glob
    parts=glob.glob('../../basemap/ns.pmtiles.*')
    with open(PM,'wb') as f:
        for i in range(len(parts)): f.write(open(f'../../basemap/ns.pmtiles.{i}','rb').read())
def col(tx):
    r=Reader(MmapSource(open(PM,'rb')))
    water=[]; places=[]; named=[]
    for ty in range(y_of(47.08), y_of(43.35)+1):
        d=r.get(Z,tx,ty)
        if not d: continue
        t=mvt.decode(gzip.decompress(d), default_options={'y_coord_down':True})
        ext=4096
        def ll(p):
            X=(tx+p[0]/ext)/N*360-180
            Y=math.degrees(math.atan(math.sinh(math.pi*(1-2*(ty+p[1]/ext)/N))))
            return (round(X,6),round(Y,6))
        def conv(c):
            return ll(c) if isinstance(c[0],(int,float)) else [conv(x) for x in c]
        for f in t.get('water',{}).get('features',[]):
            p=f['properties']; g=f['geometry']
            
            water.append((tx,ty,p.get('kind'),p.get('name'),g['type'],conv(g['coordinates'])))
        for f in t.get('places',{}).get('features',[]):
            p=f['properties']
            if p.get('name') and f['geometry']['type']=='Point': places.append((p['name'],p.get('kind_detail'),ll(f['geometry']['coordinates'])))
        for f in t.get('pois',{}).get('features',[]):
            p=f['properties']
            if p.get('name') and f['geometry']['type']=='Point': named.append((p['name'],p.get('kind'),ll(f['geometry']['coordinates'])))
    return water,places,named
if __name__=='__main__':
    assemble()
    xs=range(x_of(-66.45), x_of(-59.65)+1)
    W=[];P=set();Q=set()
    with Pool(8) as pool:
        for w,p,q in pool.imap_unordered(col,xs,chunksize=2):
            W+=w;P.update(p);Q.update(q)
    pickle.dump((W,sorted(P,key=str),sorted(Q,key=str)),open('ns.pkl','wb'))
    print(len(W),len(P),len(Q))
