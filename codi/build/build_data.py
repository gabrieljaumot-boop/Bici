#!/usr/bin/env python3
"""Genera les dades de la web a partir de les fonts descarregades.

Sortida (a site/dist/):
  routes.json  -> grans rutes i vies verdes (traçat, km, desnivell, perfil, comarques)
  urban.json   -> carrils bici urbans (Barcelona + AMB) amb km per municipi
  geo.topo.json-> municipis i comarques de Catalunya (TopoJSON)
  stats.json   -> xifres per a la portada i per comarca
"""
import json, math, re, glob, os, sys, xml.etree.ElementTree as ET
from shapely.geometry import shape, Point, LineString
from shapely.strtree import STRtree
from shapely.prepared import prep

ROOT = '/home/claude'
DL = f'{ROOT}/dl'
OUT = f'{ROOT}/site/dist'
os.makedirs(OUT, exist_ok=True)

# ---------- geografia ----------
mun = json.load(open(f'{ROOT}/work/mun.json'))['features']
com = json.load(open(f'{ROOT}/work/com.json'))['features']
COM_NAMES = {}
for f in json.load(open(f'{DL}/ArnauInes_geometries_cat_bcn_2024/../ArnauInes_geometries_cat_bcn_2024/dts_comarques_cat_2025.json'))['objects'].values():
    for g in f['geometries']:
        p = g['properties']; COM_NAMES[p['codi_comarca']] = (p['nom_comarca'], p['nom_capital_comarca'])
mun_geoms = [shape(f['geometry']) for f in mun]
mun_tree = STRtree(mun_geoms)
mun_prep = [prep(g) for g in mun_geoms]
cat_union = None

def which_mun(lon, lat):
    p = Point(lon, lat)
    for i in mun_tree.query(p):
        if mun_prep[i].contains(p):
            return i
    return None

def hav(a, b):
    R = 6371008.8
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2-la1)/2)**2 + math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2
    return 2*R*math.asin(math.sqrt(h))

def dp(pts, tol_m):
    """Douglas-Peucker en metres aproximats (lon,lat[,ele])."""
    if len(pts) < 3: return pts
    k = math.cos(math.radians(pts[0][1]))
    P = [(p[0]*111320*k, p[1]*110540) for p in pts]
    keep = [False]*len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts)-1)]
    while stack:
        s, e = stack.pop()
        ax, ay = P[s]; bx, by = P[e]; dx, dy = bx-ax, by-ay; L = dx*dx+dy*dy
        best, bi = -1, -1
        for i in range(s+1, e):
            px, py = P[i]
            if L == 0: d = math.hypot(px-ax, py-ay)
            else:
                t = max(0, min(1, ((px-ax)*dx+(py-ay)*dy)/L))
                d = math.hypot(px-ax-t*dx, py-ay-t*dy)
            if d > best: best, bi = d, i
        if best > tol_m:
            keep[bi] = True; stack += [(s, bi), (bi, e)]
    return [p for p, k_ in zip(pts, keep) if k_]

def enc(pts):
    """Coordenades enteres (1e5) codificades en delta."""
    out = []; px = py = 0
    for p in pts:
        x, y = round(p[0]*1e5), round(p[1]*1e5)
        out += [x-px, y-py]; px, py = x, y
    return out

# ---------- lectors ----------
def read_gpx(path):
    t = ET.parse(path).getroot()
    ns = {'g': t.tag.split('}')[0].strip('{')} if '}' in t.tag else {}
    pts = []
    for tp in t.iter():
        if tp.tag.endswith('trkpt') or tp.tag.endswith('rtept'):
            e = None
            for c in tp:
                if c.tag.endswith('ele') and c.text: e = float(c.text)
            pts.append((float(tp.get('lon')), float(tp.get('lat')), e))
    return pts

def read_kml(path):
    s = open(path, errors='ignore').read()
    segs = []
    for block in re.findall(r'<coordinates>(.*?)</coordinates>', s, re.S):
        pts = []
        for tok in block.split():
            v = tok.split(',')
            if len(v) >= 2: pts.append((float(v[0]), float(v[1]), None))
        if len(pts) > 1: segs.append(pts)
    return segs

# ---------- definició de rutes ----------
TC = f'{DL}/pauise_pub/routes/transcat/tracks'
PX = f'{DL}/Aroblazeur_roadbook-explorer/roadbooks/perinexus/gpx'
VV = f'{DL}/serman_denaske-abredatos/fuentesYParsers/ViasVerdes'

def tc(pattern):
    return sorted(f for f in glob.glob(f'{TC}/*.gpx') if re.match(pattern, os.path.basename(f)))

ROUTES = [
  dict(id='transcat', kind='gran', name='Transcat', color='#e4572e',
       sub={'ca':'Travessa Catalunya de sud a nord, de Vinaròs a Argelers','es':'Cruza Cataluña de sur a norte, de Vinaròs a Argelès','en':'Crosses Catalonia south to north, Vinaròs to Argelès'},
       segs=[(f, read_gpx) for f in tc(r'^\d\d\.00\.')],
       src='Transcat (pauise/pub)', srcurl='https://github.com/pauise/pub', level='familia', surface='mixt'),
  dict(id='transcat-costa', kind='gran', name='Transcat · variant Barcelona i Costa Brava', color='#f08a4b',
       sub={'ca':'Variant per Barcelona i pel litoral gironí','es':'Variante por Barcelona y el litoral de Girona','en':'Variant via Barcelona and the Costa Brava'},
       segs=[(f, read_gpx) for f in tc(r'^\d\d\.V0\.')],
       src='Transcat (pauise/pub)', srcurl='https://github.com/pauise/pub', level='familia', surface='mixt'),
  dict(id='pirinexus', kind='gran', name='Pirinexus', color='#7b4fd6',
       sub={'ca':'Bucle transfronterer per les comarques gironines i el Vallespir','es':'Bucle transfronterizo por las comarcas de Girona y el Vallespir','en':'Cross-border loop through the Girona region and Vallespir'},
       segs=[(f, read_gpx) for f in sorted(glob.glob(f'{PX}/etape*.gpx'))],
       src='Roadbook Pirinexus (Aroblazeur/roadbook-explorer), traçat orientatiu', srcurl='https://github.com/Aroblazeur/roadbook-explorer', level='mitja', surface='mixt'),
  dict(id='carrilet', kind='verda', name='Via Verda del Carrilet (Olot–Girona)', color='#2e9b4f',
       sub={'ca':'Antic tren d\'Olot a Girona, pendents suaus i sauló','es':'Antiguo tren de Olot a Girona, pendientes suaves','en':'Former Olot–Girona railway, gentle gradients'},
       segs='kml:CAR1.kml', src='Vías Verdes (serman/denaske-abredatos)', srcurl='https://github.com/serman/denaske-abredatos', level='facil', surface='terra'),
  dict(id='ferro', kind='verda', name='Ruta del Ferro i del Carbó', color='#3aa660',
       sub={'ca':'De Ripoll a Ogassa pel vell tren miner','es':'De Ripoll a Ogassa por el viejo tren minero','en':'Ripoll to Ogassa along the old mining railway'},
       segs='kml:FERR.kml', src='Vías Verdes (serman/denaske-abredatos)', srcurl='https://github.com/serman/denaske-abredatos', level='facil', surface='asfalt'),
  dict(id='zafan', kind='verda', name='Via Verda de la Terra Alta i el Baix Ebre', color='#1e8a5a',
       sub={'ca':'Túnels, viaductes i el riu Ebre, d\'Arnes a Tortosa','es':'Túneles, viaductos y el Ebro, de Arnes a Tortosa','en':'Tunnels, viaducts and the Ebro, Arnes to Tortosa'},
       segs=[(f'{DL}/brunnels/tests/fixtures/VV_Val_de_Zafan.gpx', read_gpx)], clip=True,
       src='Via Verda Val de Zafán (jsmattsonjr/brunnels)', srcurl='https://github.com/jsmattsonjr/brunnels', level='facil', surface='asfalt'),
  dict(id='llobregat', kind='verda', name='Via Verda del Llobregat', color='#4bb36f',
       sub={'ca':'Tram vora el Llobregat, al Berguedà','es':'Tramo junto al Llobregat, en el Berguedà','en':'Riverside stretch in the Berguedà'},
       segs='kml:LLOB.kml', src='Vías Verdes (serman/denaske-abredatos)', srcurl='https://github.com/serman/denaske-abredatos', level='facil', surface='terra'),
  dict(id='valfosca', kind='verda', name='Via Verda de la Vall Fosca', color='#5cbf7d',
       sub={'ca':'Antic carrilet de les obres hidroelèctriques, al Pallars','es':'Antiguo carrilet hidroeléctrico, en el Pallars','en':'Old hydro-works railway in the Pallars'},
       segs='kml:VFOS.kml', src='Vías Verdes (serman/denaske-abredatos)', srcurl='https://github.com/serman/denaske-abredatos', level='mitja', surface='terra'),
]

_c = json.load(open(f'{ROOT}/work/catalunya.json')); cat_geom = shape(_c['features'][0]['geometry'] if 'features' in _c else (_c['geometries'][0] if 'geometries' in _c else _c))
cat_prep = prep(cat_geom.buffer(0.002))

def smooth_gain(eles):
    e = [x for x in eles if x is not None]
    if len(e) < 2: return None, None, None
    # mitjana mòbil i llindar per evitar soroll
    w = 5; s = [sum(e[max(0,i-w):i+w+1])/len(e[max(0,i-w):i+w+1]) for i in range(len(e))]
    up = 0; ref = s[0]
    for v in s[1:]:
        if v - ref > 3: up += v-ref; ref = v
        elif ref - v > 3: ref = v
    return round(up), round(min(e)), round(max(e))

PX_NAMES = ["El Voló – Capmany","Capmany – Castelló d'Empúries","Castelló d'Empúries – Begur","Begur – Llagostera","Llagostera – Les Planes d'Hostoles","Les Planes d'Hostoles – Olot","Olot – Sant Joan de les Abadesses","Sant Joan de les Abadesses – Camprodon","Camprodon – Prats de Molló","Prats de Molló – El Voló"]
FROMTO = {'transcat':('Vinaròs','Argelers'),'transcat-costa':('El Papiol','Colomers'),'pirinexus':('El Voló','El Voló'),'carrilet':('Olot','Girona'),
          'ferro':('Ripoll','Ogassa'),'zafan':('Arnes','Tortosa'),'llobregat':('Cercs','Olvan'),'valfosca':('Estany Gento','Espui')}
def seg_gain(pts):
    g,_,_ = smooth_gain([p[2] for p in pts]); return g
routes_out = []; stats_com = {}
for R in ROUTES:
    if isinstance(R['segs'], str):
        raw = read_kml(f"{VV}/{R['segs'][4:]}")
        labels = [R['name']]*len(raw)
    else:
        raw = []; labels = []
        for f, fn in R['segs']:
            pts = fn(f)
            if pts:
                raw.append(pts)
                if R['id'] == 'pirinexus': labels.append(PX_NAMES[len(labels)])
                else: labels.append(re.sub(r'^\d\d\.\w\w\.|\.gpx$', '', os.path.basename(f)).replace('.', ' – ').replace('dAro', "d'Aro"))
    total = 0; gain = 0; segs_out = []; prof = []; acc = 0; inside_km = 0; comkm = {}; munset = {}
    allele = []
    for pts, lab in zip(raw, labels):
        if R.get('clip'):
            pts = [p for p in pts if cat_prep.contains(Point(p[0], p[1]))]
        if len(pts) < 2: continue
        L = 0
        for a, b in zip(pts, pts[1:]):
            d = hav(a, b); L += d
            mid = ((a[0]+b[0])/2, (a[1]+b[1])/2)
            if cat_prep.contains(Point(mid)):
                inside_km += d
                mi = which_mun(*mid)
                if mi is not None:
                    c = mun[mi]['properties']['c']; comkm[c] = comkm.get(c, 0)+d
                    munset[mi] = munset.get(mi, 0)+d
        # perfil d'altitud (cada ~250 m)
        step = 0; last = None
        for a, b in zip(pts, pts[1:]):
            d = hav(a, b)
            if a[2] is not None and (last is None or acc+step-last >= 250):
                prof.append([round((acc+step)/1000, 2), round(a[2])]); last = acc+step
            step += d
        acc += L
        allele += [p[2] for p in pts]
        total += L
        simp = dp(pts, 12)
        segs_out.append({'l': lab, 'km': round(L/1000, 1), 'o': round((acc-L)/1000, 2), 'g': seg_gain(pts), 'p': enc(simp),
                         'e': [round(p[2]) if p[2] is not None else None for p in simp] if any(p[2] is not None for p in simp) else None})
    if len(prof) > 320:
        k = len(prof)/320; prof = [prof[int(i*k)] for i in range(320)] + [prof[-1]]
    g, lo, hi = smooth_gain(allele)
    top = sorted(munset.items(), key=lambda x: -x[1])
    routes_out.append({
        'id': R['id'], 'kind': R['kind'], 'name': R['name'], 'sub': R['sub'], 'color': R['color'],
        'km': round(total/1000, 1), 'kmcat': round(inside_km/1000, 1), 'gain': g, 'emin': lo, 'emax': hi,
        'level': R['level'], 'surface': R['surface'], 'from': FROMTO[R['id']][0], 'to': FROMTO[R['id']][1],
        'coms': [[c, round(v/1000, 1)] for c, v in sorted(comkm.items(), key=lambda x: -x[1])],
        'muns': [mun[i]['properties']['n'] for i, _ in top],
        'prof': prof, 'segs': segs_out, 'src': R['src'], 'srcurl': R['srcurl']})
    for c, v in comkm.items():
        stats_com.setdefault(c, {'rutes': 0, 'urba': 0, 'list': []})
        stats_com[c]['rutes'] += v; stats_com[c]['list'].append(R['id'])
    print(f"{R['id']:16} {total/1000:7.1f} km  (Cat {inside_km/1000:6.1f})  D+ {g}  segs {len(segs_out)}  pts {sum(len(s['p'])//2 for s in segs_out)}", file=sys.stderr)

# ---------- carrils urbans: Barcelona + AMB ----------
prev = json.load(open(f'{ROOT}/prev/data.json'))
names = prev['names']
def dec(a):
    out = []; x = y = 0
    for i in range(0, len(a), 2):
        x += a[i]; y += a[i+1]; out.append((x/1e5, y/1e5))
    return out
KMAP = {'bi': 'bcn', 'uni': 'bcn', 'obres': 'obres', 'ronda': 'ronda', 'amb': 'amb'}
urban = []; mun_urb = {}
for b in prev['bikes']:
    k, ni, di, _, arr = b
    pts = dec(arr)
    L = 0
    for a, c in zip(pts, pts[1:]):
        d = hav(a, c); L += d
        mi = which_mun((a[0]+c[0])/2, (a[1]+c[1])/2)
        if mi is not None and k != 'obres':
            mun_urb[mi] = mun_urb.get(mi, 0)+d
    urban.append([k, names[ni] if 0 <= ni < len(names) else '', round(L), enc(dp([(p[0], p[1]) for p in pts], 3))])
for mi, v in mun_urb.items():
    c = mun[mi]['properties']['c']
    stats_com.setdefault(c, {'rutes': 0, 'urba': 0, 'list': []})
    stats_com[c]['urba'] += v

# ---------- municipis per al cercador ----------
munlist = []
for i, f in enumerate(mun):
    g = mun_geoms[i]; pt = g.representative_point(); b = g.bounds
    munlist.append([f['properties']['n'], f['properties']['c'], round(pt.x, 4), round(pt.y, 4),
                    [round(x, 3) for x in b], round(mun_urb.get(i, 0)/1000, 1)])

comlist = {}
for f in com:
    c = f['properties']['c']; g = shape(f['geometry']); pt = g.representative_point()
    n, cap = COM_NAMES.get(c, (c, ''))
    s = stats_com.get(c, {'rutes': 0, 'urba': 0, 'list': []})
    comlist[c] = {'n': n, 'cap': cap, 'x': round(pt.x, 4), 'y': round(pt.y, 4), 'b': [round(x, 3) for x in g.bounds],
                  'km_rutes': round(s['rutes']/1000, 1), 'km_urba': round(s['urba']/1000, 1), 'rutes': sorted(set(s['list']))}

tot_urb = sum(u[2] for u in urban if u[0] != 'obres')/1000
tot_bcn = sum(u[2] for u in urban if u[0] in ('bi','uni'))/1000
tot_rutes = sum(r['kmcat'] for r in routes_out if r['id'] != 'transcat-costa')
data = {'v': 1, 'built': '2026-11-28', 'routes': routes_out, 'urban': urban, 'muns': munlist, 'coms': comlist,
        'totals': {'urba': round(tot_urb), 'bcn': round(tot_bcn), 'rutes': round(tot_rutes), 'nroutes': len(routes_out),
                   'nmun_urb': sum(1 for v in mun_urb.values() if v > 200)}}
json.dump(data, open(f'{OUT}/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
os.system(f'cp {ROOT}/work/cat_150.topo.json {OUT}/geo.topo.json')
print('totals', data['totals'], file=sys.stderr)
print('size', os.path.getsize(f'{OUT}/data.json'), file=sys.stderr)
