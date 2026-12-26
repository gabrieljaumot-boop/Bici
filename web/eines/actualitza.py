#!/usr/bin/env python3
"""
Rodem · Actualitza les dades de carrils bici de tot Catalunya.

Què fa:
  1. Baixa de carrilbici.opendata.cat (OpenStreetMap, ODbL) les xifres dels 947 municipis
     i el traçat de tots els trams de carril bici de les quatre províncies.
  2. Regenera osm.json (traçats per al mapa) i stats.json (anàlisi per municipi,
     comarca i província) al costat d'index.html.

S'executa sol cada dilluns amb GitHub Actions (.github/workflows/carrils.yml). A mà:
    pip install shapely
    python3 actualitza.py

Només escriu els fitxers si la font ha canviat de debò, i s'atura sense tocar res
si les dades noves semblen incompletes (falten municipis o desapareixen molts km).
"""
import json, math, os, re, sys, time, collections, tempfile, unicodedata, urllib.request
from email.utils import parsedate_to_datetime
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from shapely.prepared import prep
from shapely.ops import transform
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.dirname(HERE)
TMP = tempfile.mkdtemp(prefix='rodem_')
API = 'https://carrilbici.opendata.cat'
def get(url, path):
    req = urllib.request.Request(url, headers={'User-Agent': 'Rodem/1.0 (https://mapabicicatalunya.com)'})
    for i in range(4):
        try:
            with urllib.request.urlopen(req, timeout=300) as r, open(path, 'wb') as f:
                f.write(r.read()); return r.headers.get('Last-Modified')
        except Exception as e:
            if i == 3: raise
            print(f'  {url}: {e}, hi tornem', flush=True); time.sleep(10 * (i + 1))
def atura(msg): sys.exit(f'ATURAT, no s\'ha canviat res: {msg}')
OLD_S = json.load(open(os.path.join(SITE, 'stats.json'))); OLD_O = json.load(open(os.path.join(SITE, 'osm.json')))
AVUI = time.strftime('%Y-%m-%d')
print('Baixant dades de carrilbici.opendata.cat …')
rows = []
for off in range(0, 1000, 100):
    p = os.path.join(TMP, f'm{off}.json'); get(f'{API}/api/municipis?limit=100&offset={off}', p)
    rows += json.load(open(p)).get('data', [])
json.dump(rows, open(os.path.join(TMP, 'all_munis.json'), 'w'), ensure_ascii=False)
print(f'  {len(rows)} municipis')
if len(rows) != len(OLD_S['mun']): atura(f"la font dona {len(rows)} municipis i n'esperem {len(OLD_S['mun'])}")
lm = []
for prov in ['barcelona', 'girona', 'lleida', 'tarragona']:
    lm.append(get(f'{API}/data/osm_{prov}.geojson', os.path.join(TMP, f'osm_{prov}.geojson'))); print('  traçats', prov, lm[-1])
OSM_DATE = max([parsedate_to_datetime(x).strftime('%Y-%m-%d') for x in lm if x], default=AVUI)
# municipis de geo.topo.json (TopoJSON) -> GeoJSON
g = json.load(open(os.path.join(SITE, 'geo.topo.json'))); sc, tr = g['transform']['scale'], g['transform']['translate']
ARCS = []
for a in g['arcs']:
    x = y = 0; pts = []
    for dx, dy in a: x += dx; y += dy; pts.append([x*sc[0]+tr[0], y*sc[1]+tr[1]])
    ARCS.append(pts)
def ring(ix):
    out = []
    for i in ix:
        s = ARCS[i] if i >= 0 else ARCS[~i][::-1]; out += s if not out else s[1:]
    return out
MUNF = []
for o in g['objects']['mun']['geometries']:
    if o['type'] == 'Polygon': geom = {'type': 'Polygon', 'coordinates': [ring(r) for r in o['arcs']]}
    else: geom = {'type': 'MultiPolygon', 'coordinates': [[ring(r) for r in p] for p in o['arcs']]}
    MUNF.append({'type': 'Feature', 'properties': o['properties'], 'geometry': geom})
mun = MUNF
G=[shape(f['geometry']) for f in mun];tree=STRtree(G);PG=[prep(g_) for g_ in G]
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
    for f in json.load(open(os.path.join(TMP,f'osm_{p}.geojson')))['features']:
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
old_km=sum(u[2] for u in OLD_O['lanes']);new_km=sum(u[2] for u in lanes)
if new_km<old_km*.85: atura(f'els traçats baixen de {old_km/1000:.0f} a {new_km/1000:.0f} km')
NEW_O={'v':1,'src':'carrilbici.opendata.cat · OpenStreetMap (ODbL)','date':OSM_DATE,'names':names,'lanes':lanes}
json.dump({str(k):{kk:round(vv/1000,2) for kk,vv in v.items()} for k,v in M.items()},open(os.path.join(TMP,'osm_by_mun.json'),'w'))

def norm(s):
    s=s.replace('’',"'")
    s=unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode().replace(',',' ')
    return re.sub(r'\s+',' ',s).strip()
ALIAS={'masarac i vilarnadal':'masarac','la bisbal de montsant':'la bisbal de falset'}
coms=json.load(open(os.path.join(SITE,'data.json')))['coms']
PROV={'08':'Barcelona','17':'Girona','25':'Lleida','43':'Tarragona'}
def area_km2(g):
    lat=g.centroid.y;k=math.cos(math.radians(lat))
    return transform(lambda x,y,z=None:(x*111.32*k,y*110.54),g).area
OB=json.load(open(os.path.join(TMP,'osm_by_mun.json')))
API={r['codi_ine']:r for r in json.load(open(os.path.join(TMP,'all_munis.json')))}
M=[]
for i,f in enumerate(mun):
    p=f['properties'];k=norm(p['n']);g=shape(f['geometry'])
    x=API[p['id']]
    r={'i':i,'n':p['n'],'c':p['c'],'id':p['id'],'p':PROV[p['id'][:2]],'a':OLD_S['mun'][i][4] if OLD_S['mun'][i][0]==p['n'] else round(area_km2(g),1),'pob':x['poblacio'],
       'km':x['km_existent'],'kmt':x['km_total'],'comp':x['km_shared_lane'],'trams':x['num_trams'] if x['km_total']>0 else 0,'slug':x['slug']}
    assert r['p']==x['provincia'],(p['n'],r['p'],x['provincia'])
    o=OB.get(str(i),{});r['seg']=o.get('seg',0);r['car']=o.get('carril',0);r['cam']=o.get('cami',0)
    ded=r['seg']+r['car']+r['cam'];r['lit']=round(o.get('lit',0)/ded*100) if ded else 0;r['pav']=round(o.get('pav',0)/ded*100) if ded else 0
    r['h']=round(r['km']/r['pob']*1000,3) if r['pob'] else 0
    r['d']=round(r['km']/r['a'],3) if r['a'] else 0
    M.append(r)
print(len(M), sum(r['km'] for r in M), sum(r['pob'] for r in M))
# rankings
def rank(key,filt=lambda r:True):
    arr=sorted([r for r in M if filt(r) and r['km']>0],key=lambda r:-r[key])
    return {r['i']:j+1 for j,r in enumerate(arr)}
rk=rank('km'); rh=rank('h',lambda r:r['pob']>=5000); rha=rank('h')
for r in M:
    r['rk']=rk.get(r['i']); r['rh5']=rh.get(r['i']); r['rh']=rha.get(r['i'])
# comarques
C=collections.defaultdict(lambda:{'km':0,'kmt':0,'comp':0,'pob':0,'a':0,'n':0,'nl':0,'pobl':0,'trams':0,'m':[]})
P=collections.defaultdict(lambda:{'km':0,'kmt':0,'comp':0,'pob':0,'a':0,'n':0,'nl':0,'pobl':0,'trams':0,'coms':set()})
for r in M:
    for agg in (C[r['c']],P[r['p']]):
        for k in ('km','kmt','comp','pob','a','trams','seg','car','cam'): agg[k]=agg.get(k,0)+r[k]
        agg['n']+=1
        if r['km']>0: agg['nl']+=1; agg['pobl']+=r['pob']
    C[r['c']]['m'].append(r['i']); P[r['p']]['coms'].add(r['c'])
    C[r['c']].setdefault('pp',collections.Counter())[r['p']]+=r['pob']
def fin(a):
    a['h']=round(a['km']/a['pob']*1000,3); a['d']=round(a['km']/a['a'],3); a['cov']=round(a['pobl']/a['pob']*100,1)
    for k in ('km','kmt','comp','a','seg','car','cam'): a[k]=round(a.get(k,0),2)
for a in list(C.values())+list(P.values()): fin(a)
crk={c:j+1 for j,(c,_) in enumerate(sorted(C.items(),key=lambda x:-x[1]['km']))}
crh={c:j+1 for j,(c,_) in enumerate(sorted(C.items(),key=lambda x:-x[1]['h']))}
for c,a in C.items():
    a['rk']=crk[c]; a['rh']=crh[c]; a['nm']=coms[c]['n']; a['p']=a.pop('pp').most_common(1)[0][0]
    a['top']=[i for i in sorted(a['m'],key=lambda i:-M[i]['km']) if M[i]['km']>0][:5]
    a['big0']=[i for i in sorted(a['m'],key=lambda i:-M[i]['pob']) if M[i]['km']==0][:3]
tot={k:round(sum(r[k] for r in M),2) for k in ('km','kmt','comp','pob','a','trams','seg','car','cam')}
tot['nl']=sum(1 for r in M if r['km']>0); tot['n']=len(M); tot['h']=round(tot['km']/tot['pob']*1000,3)
tot['pobl']=sum(r['pob'] for r in M if r['km']>0); tot['cov']=round(tot['pobl']/tot['pob']*100,1)
srt=sorted(M,key=lambda r:-r['km']); tot['top10']=round(sum(r['km'] for r in srt[:10])/tot['km']*100,1)
tot['bcn_share']=round(srt[0]['km']/tot['km']*100,1)
buckets=[(0,0),(0.001,1),(1,5),(5,10),(10,25),(25,50),(50,1e9)]
tot['buckets']=[[lo,hi,sum(1 for r in M if (r['km']==0 if hi==0 else lo<=r['km']<hi))] for lo,hi in buckets]
# per population size band
bands=[(0,1000),(1000,5000),(5000,20000),(20000,50000),(50000,100000),(100000,1e9)]
tot['bands']=[]
for lo,hi in bands:
    rs=[r for r in M if lo<=r['pob']<hi]
    km=sum(r['km'] for r in rs);pb=sum(r['pob'] for r in rs)
    tot['bands'].append([lo,hi,len(rs),sum(1 for r in rs if r['km']>0),round(km,1),round(km/pb*1000,3)])
tot['big0']=[r['i'] for r in sorted(M,key=lambda r:-r['pob']) if r['km']==0][:12]
out={'src':'carrilbici.opendata.cat (OpenStreetMap, ODbL)','date':AVUI,'tot':tot,
 'prov':{k:{kk:(sorted(v) if isinstance(v,set) else v) for kk,v in a.items()} for k,a in P.items()},
 'com':{c:{k:v for k,v in a.items() if k!='m'} for c,a in C.items()},
 'mun':[[r['n'],r['c'],r['p'][0],r['pob'],round(r['a'],1),r['km'],r['kmt'],r['comp'],r['trams'],r['h'],r['d'],r['rk'],r['rh'],r['rh5'],round(r['seg'],2),round(r['car'],2),round(r['cam'],2),r['lit'],r['pav']] for r in M]}
if tot['km']<OLD_S['tot']['km']*.85: atura(f"el total baixa de {OLD_S['tot']['km']} a {tot['km']} km")
# només s'escriu si hi ha canvis de debò (la data sola no compta)
def desa(nom,nou,vell):
    cau=lambda d:{k:v for k,v in json.loads(json.dumps(d)).items() if k not in ('date','src')}
    if cau(nou)==cau(vell): print(f'{nom}: sense canvis a la font (dades del {vell.get("date")})'); return
    json.dump(nou,open(os.path.join(SITE,nom),'w'),ensure_ascii=False,separators=(',',':'))
    print(f'{nom}: actualitzat ({nou["date"]})')
desa('osm.json',NEW_O,OLD_O); desa('stats.json',out,OLD_S)
print(f"Total: {OLD_S['tot']['km']} km -> {tot['km']} km")
