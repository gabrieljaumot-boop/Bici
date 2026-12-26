"""
Rodem · Índex del cercador: llocs i carrers de tot Catalunya, i serveis per a la bici.

  web/cerca/index.json    municipis, centre de cada poble i fragments que hi ha
  web/cerca/llocs.json    pobles, barris, estacions, platges, cims, monuments…  [nom, tipus, municipi, y, x, pes, àlies]
  web/cerca/c/<xx>.json   carrers, repartits per les dues primeres lletres de cada paraula  [nom, municipi, y, x, pes]
  web/serveis/<Y>_<X>.json  aparcaments, bici compartida, reparació, botigues i fonts (teules de 0,2°)
L'app el consulta sense enviar res a cap servidor. El crida catalunya.py.
"""
import collections, json, math, os, re, unicodedata
import numpy as np

GEN = {'carrer', 'avinguda', 'passeig', 'placa', 'rambla', 'ronda', 'via', 'travessera', 'travessia', 'cami', 'passatge', 'carretera', 'baixada', 'pujada',
       'calle', 'avenida', 'paseo', 'plaza', 'plazoleta', 'placeta', 'de', 'del', 'dels', 'la', 'el', 'les', 'els', 'l', 'd', 'i', 'y', 'en', 'na', 'a', 'al', 'n', 's', 'los', 'las', 'camino', 'pasaje', 'torrent', 'riera', 'carrero', 'rotonda', 'ctra', 'av'}
SERV = ['bicycle_parking', 'bicycle_rental', 'bicycle_repair_station', 'shop', 'drinking_water']


NOMS = [('Sant Andreu', ('barri', 'estacio'), 4143500, 219300, ['Sant Andreu de Palomar', 'Sant Andreu del Palomar', 'Sant Andreu Comtal', 'San Andrés de Palomar'])]


def norm(s):
    s = unicodedata.normalize('NFD', s); s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'\s+', ' ', re.sub(r"[’'·.,\-/()]", ' ', s)).strip()


def dump(p, o):
    b = json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if not (os.path.exists(p) and open(p, 'rb').read() == b): open(p, 'wb').write(b)
    return len(b)


class Munis:
    """Municipi d'un punt, amb els mateixos límits que fa servir l'app (geo.topo.json)."""
    def __init__(s, web):
        import shapely
        from shapely.geometry import Polygon, MultiPolygon
        g = json.load(open(f'{web}/geo.topo.json')); sc, tr = g['transform']['scale'], g['transform']['translate']; arcs = []
        for a in g['arcs']:
            x = y = 0; o = []
            for dx, dy in a: x += dx; y += dy; o.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
            arcs.append(o)
        ring = lambda r: [p for i, k in enumerate(r) for p in (arcs[k] if k >= 0 else arcs[~k][::-1])[1 if i else 0:]]
        poly = lambda p: Polygon(ring(p[0]), [ring(h) for h in p[1:]]).buffer(0)
        s.geo = [poly(m['arcs']) if m['type'] == 'Polygon' else MultiPolygon([q for p in m['arcs'] for q in [poly(p)] if q.geom_type == 'Polygon']) for m in g['objects']['mun']['geometries']]
        st = json.load(open(f'{web}/stats.json'))['mun']; s.names = [m[0] for m in st]; s.pop = [m[3] for m in st]
        s.tree = shapely.STRtree(s.geo); s.sh = shapely

    def of(s, ys, xs):
        out = np.full(len(ys), -1)
        if not len(ys): return out
        P = s.sh.points(np.asarray(xs) / 1e5, np.asarray(ys) / 1e5); a, b = s.tree.query(P, predicate='intersects'); out[a[::-1]] = b[::-1]
        miss = np.flatnonzero(out < 0)                     # vora mar o just a la ratlla: el més proper, si és a menys d'1 km
        if len(miss):
            i, d = s.tree.query_nearest(P[miss], return_distance=True, all_matches=False); ok = d < .01; out[miss[i[0][ok]]] = i[1][ok]
        return out


def streets(M, segs, out, log):
    """segs: (nom, y, x, metres)"""
    bad = re.compile(r'^([A-Z]{1,3}[- ]?\d|GR|PR|SL)', 0); S = [q for q in segs if q[0] and not bad.match(q[0]) and len(q[0]) > 2]
    mu = M.of([q[1] for q in S], [q[2] for q in S]); G = collections.defaultdict(list)
    for q, m in zip(S, mu.tolist()):
        if m >= 0: G[(q[0], m)].append(q[1:])
    ent = []
    for (n, m), L in G.items():
        n0 = len(L); cl = []; left = set(range(n0))           # el mateix nom en dos nuclis separats són dos carrers
        while left:
            st = [min(left)]; left.discard(st[0]); c = []
            while st:
                i = st.pop(); c.append(L[i]); y, x, l = L[i]; r = 450 + min(600, l / 1.1)
                for k in [k for k in left if abs(y - L[k][0]) < r + L[k][2] / 2.2 and abs(x - L[k][1]) < (r + L[k][2] / 2.2) * 1.33]: left.discard(k); st.append(k)
            cl.append(c)
        for c in cl:
            t = sum(l for *_, l in c) or 1; cy, cx = sum(y * l for y, _, l in c) / t, sum(x * l for _, x, l in c) / t
            y, x, _ = min(c, key=lambda q: (q[0] - cy) ** 2 + (q[1] - cx) ** 2); ent.append([n, m, y, x, min(99, round(t / 100))])
    sh = collections.defaultdict(list)
    for e in sorted(ent, key=lambda e: (e[0], e[1], e[2])):
        w = [t for t in norm(e[0]).split() if t not in GEN and not t.isdigit()] or norm(e[0]).split()[-1:]
        for k in {re.sub('[^a-z0-9]', '_', t[:2].ljust(2, '_')) for t in w}: sh[k].append(e)
    d = f'{out}/c'; tot = sum(dump(f'{d}/{k}.json', v) for k, v in sh.items())
    for f in os.listdir(d):
        if f[:-5] not in sh: os.remove(f'{d}/{f}')
    log(len(ent), 'carrers a', len({e[1] for e in ent}), 'municipis;', len(sh), 'fragments,', f'{tot / 1e6:.1f} MB, el més gros {max(len(json.dumps(v)) for v in sh.values()) // 1000} kB')
    return sorted(sh), sorted({e[1] for e in ent})


# ---------- llocs i serveis de l'extracte ----------
PLACE = {'city': 9, 'town': 8, 'village': 7, 'suburb': 6, 'quarter': 5, 'neighbourhood': 5, 'hamlet': 5, 'island': 5, 'isolated_dwelling': 2, 'square': 3}   # sense 'locality': són 37.000 paratges que alentien el cercador; els que calen ja venen de l'ICGC


def kind(t):
    """(tipus, pes) o None. Els tipus tenen icona i nom a l'app (motor de cerca, planner.js)."""
    g = t.get; wk = 1 if g('wikidata') or g('wikipedia') else 0
    if g('place') in PLACE: p = g('place'); return ('poble' if p in ('city', 'town', 'village', 'hamlet', 'island') else 'barri' if p in ('suburb', 'quarter', 'neighbourhood') else 'indret', PLACE[p])
    if g('railway') in ('station', 'halt') and g('disused') != 'yes': return ('metro', 6) if g('station') in ('subway', 'light_rail') else ('estacio', 7)
    if g('amenity') == 'bus_station': return 'bus', 5
    if g('aeroway') == 'aerodrome' and g('iata'): return 'aeroport', 7
    if g('natural') == 'beach': return 'platja', 5
    if g('natural') == 'peak': return 'cim', 3 + wk
    if g('mountain_pass') == 'yes' or g('natural') == 'saddle': return 'coll', 3 + wk
    if g('historic') in ('castle', 'monastery', 'archaeological_site', 'fort', 'church', 'tower', 'city_gate') or g('building') in ('cathedral', 'basilica'): return 'monument', 3 + wk
    if g('amenity') == 'place_of_worship' and wk: return 'monument', 3
    if g('tourism') in ('museum', 'attraction', 'theme_park', 'zoo', 'aquarium', 'gallery'): return ('museu' if g('tourism') in ('museum', 'gallery') else 'monument', 4 + wk)
    if g('tourism') in ('viewpoint', 'camp_site', 'alpine_hut', 'wilderness_hut', 'picnic_site', 'hostel'): return {'viewpoint': 'mirador', 'camp_site': 'camping', 'picnic_site': 'pic-nic'}.get(g('tourism'), 'refugi'), 2 + wk
    if g('leisure') in ('park', 'nature_reserve', 'garden', 'marina'): return 'parc', 3 + wk
    if g('boundary') in ('national_park', 'protected_area'): return 'parc', 5
    if g('leisure') in ('stadium', 'sports_centre'): return 'esport', 3 + wk
    if g('waterway') == 'dam' or g('water') in ('reservoir', 'lake'): return 'aigua', 3 + wk
    if g('amenity') in ('hospital', 'university'): return g('amenity')[:8], 5
    if g('amenity') in ('college', 'library', 'townhall', 'theatre', 'marketplace', 'arts_centre', 'cinema', 'ferry_terminal'): return 'equipament', 3
    if g('area') == 'yes' and g('highway') in ('pedestrian', 'footway', 'living_street'): return 'indret', 4      # places i passeigs dibuixats com a superfície
    if g('shop') == 'mall': return 'equipament', 4
    if g('shop') == 'bicycle': return 'taller', 2
    return None


def serv(t):
    a = t.get('amenity')
    if a in SERV and a != 'shop' and t.get('access') not in ('private', 'no', 'customers'): return SERV.index(a)
    if t.get('shop') == 'bicycle': return 3
    return None


def read_places(pbf, log):
    import osmium
    F = osmium.filter; keys = ('place', 'railway', 'amenity', 'aeroway', 'natural', 'mountain_pass', 'historic', 'building', 'tourism', 'leisure', 'boundary', 'waterway', 'water', 'shop', 'area')
    P, V, need, rels = [], [], {}, []

    def take(t, y, x):
        s = serv(t)
        if s is not None: V.append([s, y, x, t.get('name') or t.get('network') or t.get('operator') or '', t.get('capacity', '') if s == 0 else '', 1 if t.get('covered') == 'yes' else 0])
        n = t.get('name:ca') or t.get('name'); k = kind(t) if n else None
        if k: P.append([n, k[0], y, x, k[1], [t[a] for a in ('name', 'alt_name', 'name:es', 'old_name', 'short_name', 'official_name', 'iata') if t.get(a) and t[a] != n]])

    for r in osmium.FileProcessor(pbf, osmium.osm.RELATION).with_filter(F.KeyFilter(*keys)):
        t = dict(r.tags)
        if t.get('name') and t.get('type') in ('multipolygon', 'boundary', 'site') and kind(t):
            w = [m.ref for m in r.members if m.type == 'w' and m.role in ('outer', '')][:400]
            if w: rels.append((t, w)); need.update(dict.fromkeys(w))

    def box(o):
        c = [(n.lat, n.lon) for n in o.nodes if n.location.valid()]
        return (min(p[0] for p in c), min(p[1] for p in c), max(p[0] for p in c), max(p[1] for p in c)) if c else None
    if need:                                               # contorns de les relacions (sovint són vies sense etiquetes)
        for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(F.EntityFilter(osmium.osm.WAY)).with_filter(F.IdFilter(list(need))): need[o.id] = box(o)
    for o in osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(F.KeyFilter(*keys)):
        t = dict(o.tags)
        if o.is_node(): take(t, round(o.lat * 1e5), round(o.lon * 1e5))
        elif kind(t) or serv(t) is not None:
            b = box(o)
            if b: take(t, round((b[0] + b[2]) / 2 * 1e5), round((b[1] + b[3]) / 2 * 1e5))
    for t, w in rels:
        b = [need[i] for i in w if need.get(i)]
        if b: take(t, round((min(q[0] for q in b) + max(q[2] for q in b)) / 2 * 1e5), round((min(q[1] for q in b) + max(q[3] for q in b)) / 2 * 1e5))
    log(len(P), 'llocs amb nom,', len(V), 'serveis'); return P, V


def places(M, P, out, log):
    mu = M.of([p[2] for p in P], [p[3] for p in P]).tolist(); seen, o, cen = [], [], [None] * len(M.names); near = collections.defaultdict(list); NM = [norm(n) for n in M.names]
    for p, m in sorted(zip(P, mu), key=lambda q: (-q[0][4], q[0][0], q[0][2], q[0][3])):
        n, k, y, x, w, al = p
        if m < 0: continue
        nn = norm(n)
        if k == 'poble' and w >= 5 and cen[m] is None and (nn == NM[m] or NM[m] in [norm(a) for a in al]): cen[m] = [y, x]; continue   # és el nucli del municipi: ja surt com a municipi
        if any(abs(y - a) < 700 and abs(x - b) < 900 for a, b in near[(nn, k)]): continue                                              # node i edifici del mateix lloc
        near[(nn, k)].append((y, x)); a = sorted({norm(z) for v in al for z in v.split(';')} - {nn}); o.append([n, k, m, y, x, w] + ([' | '.join(a)] if a else []))
    s = dump(f'{out}/llocs.json', o); log(len(o), 'llocs,', f'{s / 1e6:.2f} MB;', sum(c is not None for c in cen), 'centres de municipi'); return cen


def services(V, out, log):
    G = collections.defaultdict(list)
    for v in sorted(V): G[f'{v[1] // 20000}_{v[2] // 20000}'].append(v)
    t = sum(dump(f'{out}/{k}.json', v) for k, v in G.items())
    for f in os.listdir(out):
        if f[:-5] not in G: os.remove(f'{out}/{f}')
    log(len(V), 'serveis en', len(G), 'teules,', f'{t / 1e6:.2f} MB'); return sorted(G)


def build(A, segs, log):
    M = Munis(A.web); sh, mc = streets(M, segs, A.cerca, log); idx = {'v': 1, 'date': A.data, 'm': M.names, 'llocs': 1}
    I = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icgc_llocs.json'))); P = [[n, k, y, x, w, []] for n, k, y, x, w in I['llocs']]
    for n, k, y, x, al in NOMS:                            # noms d'ús corrent que l'ICGC no porta
        for p in P:
            if p[0] == n and p[1] in k and abs(p[2] - y) < 1500 and abs(p[3] - x) < 1500: p[5] += al
    if A.pbf:
        Q, V = read_places(A.pbf, log); idx['serveis'] = services(V, A.serveis, log)
        P += [q for q in Q if q[1] not in ('estacio', 'metro', 'cim', 'coll')]                # d'OSM: museus, botigues, places, parcs… (estacions i relleu, els oficials)
    cen = places(M, P, A.cerca, log)
    cen = [I['centres'].get(n) or c for c, n in zip(cen, M.names)]
    idx.update(c=cen, mc=mc, sh=sh); dump(f'{A.cerca}/index.json', idx)
