import sys, pickle, os, json
exec(open('geo.py').read())
exec(open('spec.py').read())
exec(open('routes.py').read())
BK={r['n']:r for r in ROUTES}
ids=[int(a) for a in sys.argv[1:]] or sorted(S)
os.makedirs('out',exist_ok=True)
for n in ids:
    kind,wps=S[n][0],S[n][1]
    if kind in ('lake','lakes'):
        pts=[wps] if kind=='lake' else wps
        put=S[n][2]; rad=S[n][3] if len(S[n])>3 else 0.06
        ls=[lake(p,rad) for p in pts]
        if put:
            vv=[v for l in ls for v in l['ring']]; near=min(vv,key=lambda v:km(v,put))
            if km(near,put)<0.6: put=near
        r=dict(rings=[l['ring'] for l in ls], putin=put)
        json.dump(r,open(f'out/{n}.json','w'))
        print(n,BK[n]['name'],'|',[(l['dist'],l['area'],l['clipped']) for l in ls])
        allv=[v for l in ls for v in l['ring']]
        xs=[v[0] for v in allv]; ys=[v[1] for v in allv]
        rr=Raster((min(xs)-.02,min(ys)-.015,max(xs)+.02,max(ys)+.015),25)
        render(rr, allv, [put] if put else [], f'out/{n}.png', 620); continue
    if kind!='path': continue
    try: r=route(wps)
    except Exception as e: print(n,'ERR',e); continue
    if r is None: print(n,'NO PATH'); continue
    json.dump(r,open(f'out/{n}.json','w'))
    print(n,BK[n]['name'],'| book',BK[n]['km'],'got',r['km'],'legs',r['legs'],'land',r['land'],'snap',r['snap'])
    render(LAST[0], r['line'], [LAST[0].ll(*q) for q in LAST[1]], f'out/{n}.png', 620)
