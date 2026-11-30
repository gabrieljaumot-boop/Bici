import json,csv,unicodedata,re,math,collections
from shapely.geometry import shape
from shapely.ops import transform
def norm(s):
    s=s.replace('’',"'")
    s=unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode().replace(',',' ')
    return re.sub(r'\s+',' ',s).strip()
ALIAS={'masarac i vilarnadal':'masarac','la bisbal de montsant':'la bisbal de falset'}
mun=json.load(open('/home/claude/work/mun.json'))['features']
coms=json.load(open('/home/claude/site/dist/data.json'))['coms']
PROV={'08':'Barcelona','17':'Girona','25':'Lleida','43':'Tarragona'}
def area_km2(g):
    lat=g.centroid.y;k=math.cos(math.radians(lat))
    return shapely.transform(g,lambda a:a*[111.32*k,110.54]).area if False else transform(lambda x,y,z=None:(x*111.32*k,y*110.54),g).area
L={ALIAS.get(norm(x['name']),norm(x['name'])):x for x in csv.DictReader(open('carrilbici_municipis.psv'),delimiter='|')}
S={norm(x['name']):x for x in csv.DictReader(open('carrilbici_sense.psv'),delimiter='|')}
pop={}
for fn in ['sense_pob_0.txt','sense_pob_rest.txt']:
    for line in open(fn):
        n,p=line.strip().rsplit('|',1); pop[ALIAS.get(norm(n),norm(n))]=int(p)
OB=json.load(open('osm_by_mun.json'))
API={r['codi_ine']:r for r in json.load(open('all_munis.json'))}
M=[]
for i,f in enumerate(mun):
    p=f['properties'];k=norm(p['n']);g=shape(f['geometry'])
    x=API[p['id']]
    r={'i':i,'n':p['n'],'c':p['c'],'id':p['id'],'p':PROV[p['id'][:2]],'a':round(area_km2(g),1),'pob':x['poblacio'],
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
out={'src':'carrilbici.opendata.cat (OpenStreetMap, ODbL) · actualització 21/11/2026','tot':tot,
 'prov':{k:{kk:(sorted(v) if isinstance(v,set) else v) for kk,v in a.items()} for k,a in P.items()},
 'com':{c:{k:v for k,v in a.items() if k!='m'} for c,a in C.items()},
 'mun':[[r['n'],r['c'],r['p'][0],r['pob'],round(r['a'],1),r['km'],r['kmt'],r['comp'],r['trams'],r['h'],r['d'],r['rk'],r['rh'],r['rh5'],round(r['seg'],2),round(r['car'],2),round(r['cam'],2),r['lit'],r['pav']] for r in M]}
json.dump(out,open('/home/claude/site/dist/stats.json','w'),ensure_ascii=False,separators=(',',':'))
import os;print('size',os.path.getsize('/home/claude/site/dist/stats.json'))
print(json.dumps(tot,ensure_ascii=False)[:1500])
for k,a in sorted(P.items()): print(k,{x:a[x] for x in ('km','comp','pob','n','nl','h','d','cov')})
for c,a in sorted(C.items(),key=lambda x:-x[1]['km'])[:43]: print(a['nm'],a['p'],a['km'],a['nl'],'/',a['n'],a['h'],a['cov'],[M[i]['n'] for i in a['top'][:3]],[M[i]['n'] for i in a['big0']])
