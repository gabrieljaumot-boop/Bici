import json,random,math
random.seed(7)
o=json.load(open('/home/claude/site/dist/bcn_carrers.json'));L=json.load(open('/home/claude/site/dist/osm.json'))
def dec(e):
    x=y=0;out=[]
    for i in range(0,len(e),2): x+=e[i];y+=e[i+1];out.append((y/1e5,x/1e5))
    return out
# lanes grid index
grid={}
for u in L['lanes']:
    if u[0] not in ('seg','carril','cami'): continue
    pts=dec(u[4])
    for la,lo in pts:
        if 41.3<la<41.48 and 2.05<lo<2.24: grid.setdefault((round(la*2000),round(lo*1500)),[]).append((la,lo))
def nearlane(la,lo):
    k=(round(la*2000),round(lo*1500))
    for dy in (-1,0,1):
        for dx in (-1,0,1):
            for p in grid.get((k[0]+dy,k[1]+dx),()):
                if (p[0]-la)**2+((p[1]-lo)*0.75)**2<(0.00012)**2: return True
    return False
nid={};els=[]
def gid(p):
    if p not in nid: nid[p]=len(nid)+1
    return nid[p]
for i,s in enumerate(o['s']):
    pts=dec(s[3]);c=s[0];name=o['names'][s[1]]
    t={'name':name}
    if c==0: t['highway']='pedestrian'
    elif c==1: t['highway']='living_street' if i%3==0 else 'residential'; t.setdefault('maxspeed','20' if i%3 else '10')
    elif c==2: t['highway']='residential'; 
    else: t['highway']='secondary' if i%2 else 'primary'
    if c>=2 and random.random()<0.6: t['oneway']='yes'
    mid=pts[len(pts)//2]
    if c>=2 and nearlane(*mid): t['cycleway:right']='track'
    els.append({'type':'way','id':i+1,'nodes':[gid(p) for p in pts],'geometry':[{'lat':p[0],'lon':p[1]} for p in pts],'tags':t})
json.dump({'elements':els},open('/tmp/mock_bcn.json','w'))
import collections;print(len(els),collections.Counter(e['tags']['highway'] for e in els),sum('cycleway:right' in e['tags'] for e in els))
