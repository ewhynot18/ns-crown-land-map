import pickle, sys, re, math, collections
W,P,Q=pickle.load(open('ns.pkl','rb'))
def flat(c):
    if isinstance(c[0],float): yield c
    else:
        for x in c: yield from flat(x)
WN=collections.defaultdict(list)
for t in W:
    if t[3]: WN[t[3]].append(t)
def water(rx):
    out=[]
    for n,ts in WN.items():
        if re.search(rx,n,re.I):
            pts=[p for t in ts for p in flat(t[5])]
            # cluster by 0.15 deg
            cl=[]
            for p in pts:
                for c in cl:
                    if c[0]-.08<=p[0]<=c[2]+.08 and c[1]-.06<=p[1]<=c[3]+.06:
                        c[0]=min(c[0],p[0]);c[1]=min(c[1],p[1]);c[2]=max(c[2],p[0]);c[3]=max(c[3],p[1]);break
                else: cl.append([p[0],p[1],p[0],p[1]])
            merged=True
            while merged:
                merged=False
                for i in range(len(cl)):
                    for j in range(i+1,len(cl)):
                        a,b=cl[i],cl[j]
                        if a[0]-.02<=b[2] and b[0]-.02<=a[2] and a[1]-.02<=b[3] and b[1]-.02<=a[3]:
                            cl[i]=[min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])];del cl[j];merged=True;break
                    if merged: break
            kinds=sorted({t[2]+('/L' if 'Line' in t[4] else '/P') for t in ts})
            out.append((n,kinds,[tuple(round(v,3) for v in c) for c in cl[:8]]))
    return out
def place(rx):
    return [(n,k,tuple(round(v,4) for v in c)) for n,k,c in P if re.search(rx,n,re.I)]
def poi(rx):
    return [(n,k,tuple(round(v,4) for v in c)) for n,k,c in Q if re.search(rx,n,re.I)]
