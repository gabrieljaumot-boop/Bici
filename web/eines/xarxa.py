#!/usr/bin/env python3
"""
Rodem · Descarrega la xarxa de carrers (OpenStreetMap) per al planificador de rutes.

Genera teules de 0,04° a  ../xarxa/<ty>_<tx>.json  i  ../xarxa/index.json.
Amb aquests fitxers publicats, el planificador funciona a l'instant i sense
connexió a tota la zona descarregada. Sense ells, l'app descarrega la xarxa
d'Overpass sobre la marxa (només cal connexió la primera vegada).

Ús:
    python3 xarxa.py                 # Àrea Metropolitana de Barcelona (per defecte)
    python3 xarxa.py --zona girona   # altres zones predefinides (vegeu ZONES)
    python3 xarxa.py --bbox 41.35,2.05,41.45,2.25   # s,w,n,e

Només fa servir la biblioteca estàndard de Python 3. Respecta els límits
d'Overpass: una petició cada pocs segons. L'AMB pot tardar unes 3 hores
si el servei va carregat.
"""
import json, math, os, sys, time, urllib.request, urllib.parse, argparse
import socket

# Els runners de GitHub no tenen IPv6: força IPv4 (si no, overpass-api.de dona "Network is unreachable")
_gai = socket.getaddrinfo
socket.getaddrinfo = lambda host, port, family=0, *a, **k: _gai(host, port, socket.AF_INET, *a, **k)

TILE = 0.04
MIRRORS = ['https://overpass-api.de/api/interpreter',
           'https://overpass.kumi.systems/api/interpreter',
           'https://overpass.private.coffee/api/interpreter']
ZONES = {
    'amb': (41.25, 1.90, 41.54, 2.33),
    'maresme': (41.47, 2.25, 41.70, 2.80),
    'girona': (41.93, 2.76, 42.02, 2.88),
    'tarragona': (41.07, 1.13, 41.17, 1.30),
    'lleida': (41.58, 0.56, 41.66, 0.68),
    'reus': (41.12, 1.07, 41.18, 1.13),
    'sabadell-terrassa': (41.52, 1.97, 41.60, 2.15),
    'mataro': (41.52, 2.40, 41.58, 2.47),
}
EXCL = 'motorway|motorway_link|construction|proposed|abandoned|platform|raceway|bus_guideway|elevator|via_ferrata|escape|rest_area|services|razed|disused'


def query(s, w, n, e):
    bb = f'{s},{w},{n},{e}'
    return (f'[out:json][timeout:90];(way["highway"]["highway"!~"^({EXCL})$"]["area"!="yes"]["footway"!~"^(sidewalk|crossing)$"]'
            f'["service"!~"^(parking_aisle|driveway|drive-through)$"]({bb});way["highway"="footway"]["bicycle"~"^(yes|designated|permissive)$"]({bb}););out body geom qt;')


# ---------- classificació (idèntica a la de l'app, planner.js · classify) ----------
LANEV = {'lane', 'track', 'opposite_lane', 'opposite_track', 'share_busway', 'shared_busway', 'opposite_share_busway'}
NO = {'no', 'private', 'dismount'}


def speed(v):
    if not v: return None
    v = v.strip().lower()
    if v in ('walk', 'es:zone20', 'es:living_street'): return 10
    if v in ('es:zone30',): return 30
    try: return float(v.split()[0].replace('mph', ''))
    except Exception: return None


def classify(t):
    """Retorna (classe, sentit). classe 0 = no apte."""
    h = t.get('highway', ''); bic = t.get('bicycle', ''); acc = t.get('access', '')
    if acc in ('private', 'no') and bic not in ('yes', 'designated', 'permissive'): return 0, 0
    lanes = {t.get(k, '') for k in ('cycleway', 'cycleway:both', 'cycleway:left', 'cycleway:right')}
    ms = speed(t.get('maxspeed')) or speed(t.get('zone:maxspeed')) or speed(t.get('maxspeed:type'))
    c = 0
    if h == 'cycleway' or (h in ('path', 'footway', 'bridleway', 'track', 'service', 'pedestrian') and bic == 'designated'):
        c = 1
    elif h in ('footway', 'path', 'bridleway', 'corridor'):
        c = 4 if bic in ('yes', 'permissive') else 8
    elif h == 'steps':
        c = 9
    elif h == 'pedestrian':
        c = 8 if bic in NO else 4
    elif h == 'living_street' or t.get('cyclestreet') == 'yes' or t.get('bicycle_road') == 'yes':
        c = 10
    elif h in ('residential', 'service', 'unclassified', 'road', 'track', 'busway'):
        c = 5
    elif h in ('tertiary', 'tertiary_link'):
        c = 6
    elif h in ('secondary', 'secondary_link', 'primary', 'primary_link', 'trunk', 'trunk_link'):
        c = 7
        if h.startswith('trunk') and bic not in ('yes', 'designated'): return 0, 0
    else:
        return 0, 0
    if c in (5, 6, 7):
        if bic in ('no',): return 0, 0
        if lanes & LANEV: c = 2
        elif t.get('motor_vehicle') in ('destination', 'no') or (ms and ms <= 20): c = 10
        elif ms and ms <= 30: c = 3
    # sentit
    o = 0
    ow = t.get('oneway', '');
    if ow in ('yes', 'true', '1') or t.get('junction') in ('roundabout', 'circular'): o = 1
    elif ow == '-1': o = 2
    if c in (1, 4, 8, 9) and ow == '': o = 0
    if t.get('oneway:bicycle') == 'no' or t.get('cycleway') in ('opposite', 'opposite_lane', 'opposite_track') \
            or t.get('cycleway:left:oneway') == 'no' or t.get('cycleway:right:oneway') == 'no' or t.get('cycleway:both:oneway') == 'no':
        o = 0
    if c in (8, 9): o = 0  # a peu amb la bici
    return c, o


def convert(osm, bbox):
    names, nidx, nodes, ways = {}, {}, [], []
    for el in osm.get('elements', []):
        if el.get('type') != 'way' or 'geometry' not in el: continue
        t = el.get('tags', {})
        c, o = classify(t)
        if not c: continue
        nm = t.get('name') or t.get('ref') or ''
        if nm not in names: names[nm] = len(names)
        ids = []
        for nid, g in zip(el['nodes'], el['geometry']):
            if g is None: continue
            if nid not in nidx:
                nidx[nid] = len(nodes) // 3
                nodes += [nid, round(g['lat'] * 1e5), round(g['lon'] * 1e5)]
            ids.append(nidx[nid])
        if len(ids) < 2: continue
        ways.append([c, o, names[nm]] + ids)
    nl = [''] * len(names)
    for k, v in names.items(): nl[v] = k
    return {'v': 1, 'b': bbox, 'nm': nl, 'n': nodes, 'w': ways}


def fetch(q):
    data = urllib.parse.urlencode({'data': q}).encode()
    last = None
    for attempt in range(4):
        url = MIRRORS[attempt % len(MIRRORS)]
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'Rodem/1.0 (https://mapabicicatalunya.com)'})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:
            last = e; print(f'    intent {attempt + 1} ({url.split("/")[2]}): {e}', flush=True); time.sleep(5 + attempt * 5)
    raise last


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--zona', default='amb', help="una o més zones separades per comes, o 'totes'")
    ap.add_argument('--bbox'); ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'xarxa'))
    ap.add_argument('--refresh', action='store_true', help='torna a descarregar també les teules que ja existeixen')
    ap.add_argument('--minuts', type=float, default=0, help='atura’t ordenadament passats aquests minuts (surt amb codi 4)')
    ap.add_argument('--max', type=int, default=0, help="màxim de teules en aquesta execució (surt amb codi 3 si en queden)")
    a = ap.parse_args()
    boxes = [tuple(map(float, a.bbox.split(',')))] if a.bbox else [ZONES[z] for z in (ZONES if a.zona == 'totes' else a.zona.split(','))]
    os.makedirs(a.out, exist_ok=True)
    ip = os.path.join(a.out, 'index.json')
    idx = json.load(open(ip)) if os.path.exists(ip) else {'v': 1, 'tile': TILE, 'tiles': []}
    have = set(idx['tiles'])
    done_now = set(idx.get('fresh', [])) if a.refresh else set()
    # en refrescar, les teules buides també es tornen a mirar (hi pot haver carrers nous)
    skip = set(idx.get('failed', [])) | (set() if a.refresh else set(idx.get('empty', [])))
    t0 = time.time()
    todo = []
    for s, w, n, e in boxes:
        for ty in range(math.floor(s / TILE), math.floor(n / TILE) + 1):
            for tx in range(math.floor(w / TILE), math.floor(e / TILE) + 1):
                if (ty, tx) not in todo and f'{ty}_{tx}' not in skip and (a.refresh and f'{ty}_{tx}' not in done_now or f'{ty}_{tx}' not in have): todo.append((ty, tx))
    print(f'{len(todo)} teules a descarregar', flush=True)
    more = bool(a.max and len(todo) > a.max)
    if a.max: todo = todo[:a.max]
    fails = 0
    for k, (ty, tx) in enumerate(todo, 1):
        if a.minuts and time.time() - t0 > a.minuts * 60:
            print(f'Temps esgotat: en queden {len(todo) - k + 1} per a la propera vegada.'); sys.exit(4)
        b = [round(ty * TILE, 5), round(tx * TILE, 5), round((ty + 1) * TILE, 5), round((tx + 1) * TILE, 5)]
        key = f'{ty}_{tx}'
        try:
            osm = fetch(query(*b))
            if osm.get('remark') and 'error' in osm['remark'].lower(): raise RuntimeError(osm['remark'])
        except Exception as ex:
            fails += 1; print(f'  {key}: error ({ex}), la saltem', flush=True)
            idx['failed'] = sorted(set(idx.get('failed', [])) | {key}); json.dump(idx, open(ip, 'w')); continue
        out = convert(osm, b)
        fp = os.path.join(a.out, key + '.json')
        abans = len(json.load(open(fp))['w']) if os.path.exists(fp) else 0
        if abans > 20 and len(out['w']) < abans * .6:   # resposta incompleta d'Overpass: val més la teula antiga
            fails += 1; print(f'  {key}: resposta sospitosa ({abans} -> {len(out["w"])} vies), conservem l’antiga', flush=True)
            idx['failed'] = sorted(set(idx.get('failed', [])) | {key}); json.dump(idx, open(ip, 'w')); continue
        if not out['w']:
            print(f'  [{k}/{len(todo)}] {key}: buida', flush=True)
            idx['empty'] = sorted(set(idx.get('empty', [])) | {key})
            if a.refresh: done_now.add(key); idx['fresh'] = sorted(done_now)
            json.dump(idx, open(ip, 'w')); continue
        json.dump(out, open(fp, 'w'), separators=(',', ':'), ensure_ascii=False)
        have.add(key); idx['empty'] = sorted(set(idx.get('empty', [])) - {key})
        if a.refresh: done_now.add(key); idx['fresh'] = sorted(done_now)
        print(f'  [{k}/{len(todo)}] {key}: {len(out["w"])} vies', flush=True)
        idx['tiles'] = sorted(have); idx['date'] = time.strftime('%Y-%m-%d')
        json.dump(idx, open(ip, 'w'))
        time.sleep(3)
    print(f'Fet ({fails} errors). Puja la carpeta xarxa/ juntament amb la web.')
    if more: sys.exit(3)


if __name__ == '__main__':
    main()
