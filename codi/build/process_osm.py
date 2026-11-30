import json,math,collections,sys
sys.path.insert(0,'.')
from shapely.geometry import shape,Point
from shapely.strtree import STRtree
from shapely.prepared import prep
mun=json.load(open('/home/claude/work/mun.json'))['features']
G=[shape(f['geometry']) for f in mun];tree=STRtree(G);PG=[prep(g) for g in G]
def which(x,y):
    p=Point(x,y)
    for i in tree.query(p):
        if PG[i].contains(p): return i
    best=None;bd=9
    for i in tree.query(p.buffer(0.02)):
        d=G[i].distance(p)
        if d<bd: bd,best=d,i
    return best
def hav(a,b):
    R=6371008.8;la1,lo1,la2,lo2=map(math.radians,(a[1],a[0],b[1],b[0]))
    h=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2
    return 2*R*math.asin(math.sqrt(h))
def dp(pts,tol=3):
    if len(pts)<3: return pts
    k=math.cos(math.radians(pts[0][1]));P=[(p[0]*111320*k,p[1]*110540) for p in pts]
    keep=[False]*len(pts);keep[0]=keep[-1]=True;st=[(0,len(pts)-1)]
    while st:
        s,e=st.pop();ax,ay=P[s];bx,by=P[e];dx,dy=bx-ax,by-ay;L=dx*dx+dy*dy;best=-1;bi=-1
        for i in range(s+1,e):
            px,py=P[i];t=0 if L==0 else max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L));d=math.hypot(px-ax-t*dx,py-ay-t*dy)
            if d>best: best,bi=d,i
        if best>tol: keep[bi]=True;st+=[(s,bi),(bi,e)]
    return [p for p,k_ in zip(pts,keep) if k_]
def enc(pts):
    out=[];px=py=0
    for p in pts:
        x,y=round(p[0]*1e5),round(p[1]*1e5);out+=[x-px,y-py];px,py=x,y
    return out
def cls(q):
    cw=q.get('cycleway');hw=q.get('highway');ty=q.get('type')
    if ty=='proposed' or hw=='proposed': return 'proj'
    if cw in ('shared','shared_lane'): return 'comp'
    if hw=='cycleway': return 'seg'
    if hw=='path': return 'cami'
    return 'carril'
names=[];NI={}
lanes=[];M=collections.defaultdict(lambda:collections.defaultdict(float))
seen=set()
for p in ['barcelona','girona','lleida','tarragona']:
    for f in json.load(open(f'/home/claude/dl/cb/osm_{p}.geojson'))['features']:
        pts=f['geometry']['coordinates']
        key=(round(pts[0][0],6),round(pts[0][1],6),round(pts[-1][0],6),round(pts[-1][1],6),len(pts))
        if key in seen: continue
        seen.add(key)
        q=f['properties'];c=cls(q)
        L=sum(hav(a,b) for a,b in zip(pts,pts[1:]))
        if L<2: continue
        mid=pts[len(pts)//2];mi=which(*mid);mi=None if mi is None else int(mi)
        n=q.get('name') or ''
        if n not in NI: NI[n]=len(names);names.append(n)
        if mi is not None:
            M[mi][c]+=L
            if c!='comp' and c!='proj':
                if q.get('lit') in ('yes','24/7'): M[mi]['lit']+=L
                if q.get('surface') in ('asphalt','paved','concrete','paving_stones'): M[mi]['pav']+=L
        lanes.append([c,NI[n],round(L),mi if mi is not None else -1,enc(dp(pts))])
tot=collections.Counter()
for m in M.values():
    for k,v in m.items(): tot[k]+=v
print({k:round(v/1000,1) for k,v in tot.items()}, len(lanes))
json.dump({'v':1,'src':'carrilbici.opendata.cat · OpenStreetMap (ODbL)','date':'2026-03-24','names':names,'lanes':lanes},open('/home/claude/site/dist/osm.json','w'),ensure_ascii=False,separators=(',',':'))
json.dump({str(k):{kk:round(vv/1000,2) for kk,vv in v.items()} for k,v in M.items()},open('/home/claude/site/build/osm_by_mun.json','w'))
import os;print(os.path.getsize('/home/claude/site/dist/osm.json'))
