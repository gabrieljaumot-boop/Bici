#!/usr/bin/env python3
"""Topònims i estacions oficials de l'ICGC (mapa vectorial ContextMaps, CC BY 4.0) per al cercador i el tren.
   python3 llocs.py <carpeta_memòria>     Escriu icgc_llocs.json al costat. Només cal refer-ho de tant en tant."""
import gzip, json, math, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import cerca
Z = 12; URL = 'https://geoserveis.icgc.cat/servei/catalunya/contextmaps/vt/{z}/{x}/{y}.pbf'
# codi de l'ICGC → (tipus, pes)
K = {10104: ('poble', 5), 10103: ('poble', 4), 10106: ('poble', 3), 10105: ('poble', 3), 10201: ('barri', 5), 30105: ('bus', 4), 30304: ('port', 3), 30303: ('port', 1), 30302: ('monument', 3), 40401: ('monument', 3), 40408: ('monument', 1),
     40701: ('monument', 4), 40704: ('monument', 3), 40706: ('monument', 2), 40703: ('monument', 1), 40405: ('monument', 2), 40407: ('monument', 1), 40413: ('monument', 1), 40412: ('monument', 1), 40414: ('monument', 3), 40409: ('monument', 1), 40404: ('museu', 3),
     40809: ('pic-nic', 2), 40904: ('refugi', 3), 40905: ('camping', 3), 40601: ('hospital', 5), 40602: ('hospital', 5), 40508: ('universi', 4), 40505: ('equipament', 1), 40502: ('equipament', 1), 40203: ('equipament', 4), 40814: ('equipament', 2),
     40308: ('equipament', 1), 40204: ('equipament', 2), 40823: ('esport', 3), 40811: ('esport', 2), 40812: ('esport', 4), 40818: ('esport', 4), 40804: ('esport', 1), 40805: ('esport', 1), 40817: ('esport', 1), 40820: ('esport', 1), 40808: ('monument', 4),
     40825: ('parc', 5), 40824: ('parc', 6), 21600: ('indret', 2), 40819: ('monument', 1), 40603: ('indret', 2)}
SMALL = {'de', 'del', 'dels', 'la', 'el', 'les', 'els', 'i', 'a', 'al', 'en', 'd', 'l', 'per', 'sa', 'es', 'ses'}
GENERIC = re.compile(r"^(ajuntament|cementiri|mercat municipal|piscina municipal|camp de futbol( municipal)?|zona esportiva|instal·lacions.*municipals|pavelló( poliesportiu)?( municipal)?|pista poliesportiva|poliesportiu( municipal)?|escola|institut|teatre|museu|biblioteca( municipal)?|torre|la torre|el castell|castell|local social|àrea recreativa|centre cívic|l'escorxador|piscina|[a-z]|t2)$", re.I)


def case(s):
    if s != s.upper() or len(s) < 4: return s
    o = [w if i and w in SMALL else w[:1].upper() + w[1:] for i, w in enumerate(s.lower().split())]
    return re.sub(r"\b([DL])'(\w)", lambda m: m[1].lower() + "'" + m[2].upper(), ' '.join(o))


def main(mem):
    import shapely, mapbox_vector_tile as mvt
    M = cerca.Munis(os.path.normpath(f'{H}/../../web')); U = shapely.union_all(M.geo).simplify(.002).buffer(.01); shapely.prepare(U); os.makedirs(mem, exist_ok=True); n = 2 ** Z
    X = lambda lo: int((lo + 180) / 360 * n); Y = lambda la: int((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n); lon = lambda x: x / n * 360 - 180; lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    T = [(x, y) for x in range(X(.1), X(3.4) + 1) for y in range(Y(42.95), Y(40.45) + 1) if U.intersects(shapely.box(lon(x), lat(y + 1), lon(x + 1), lat(y)))]

    def get(t):
        f = f'{mem}/{Z}_{t[0]}_{t[1]}.pbf'
        for i in range(4):
            if os.path.exists(f): return t, open(f, 'rb').read()
            try: b = urllib.request.urlopen(urllib.request.Request(URL.format(z=Z, x=t[0], y=t[1]), headers={'User-Agent': 'mapabicicatalunya.com'}), timeout=60).read(); open(f, 'wb').write(b)
            except Exception: time.sleep(2 + 3 * i)
        sys.exit(f'No puc baixar {t}')
    L, S, C = [], [], []
    with ThreadPoolExecutor(4) as ex:
        for (x, y), b in ex.map(get, T):
            if not b: continue
            D = mvt.decode(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)
            for ly in ('place', 'mountain_peak', 'water_name'):
                l = D.get(ly) or {'features': []}
                for g in l['features']:
                    p = g['properties']; nm = p.get('name')
                    if not nm or g['geometry']['type'] != 'Point': continue
                    e = l['extent']; cx, cy = g['geometry']['coordinates']
                    if not (0 <= cx < e and 0 <= cy < e): continue
                    la, lo = round(lat(y + 1 - cy / e) * 1e5), round(lon(x + cx / e) * 1e5); c, k = p.get('codigeo'), None
                    if ly == 'place':
                        if p.get('classicgc') == 'cap_municipi' or c in (10000, 10100): C.append((nm, la, lo)); continue
                        if c == 30103:
                            m = re.match(r'^(Est\.|Metro|Baixador de|Estació de)\s+(.*)', nm)
                            if m and not re.search('mercaderies|construcci|Telef|inferior|superior|intermitja|Aeri del|Plaça del Funicular', nm): S.append((nm, la, lo)); k = ('metro' if m[1] == 'Metro' else 'estacio', 6); nm = m[2]
                        elif c == 30201 and nm.startswith('Aeroport'): k = ('aeroport', 7)
                        elif re.match(r'^(platja|platges|cala)\b', nm.lower()): k = ('platja', 4)
                        else: k = K.get(c)
                        if c == 40826: k = None
                    elif ly == 'mountain_peak':
                        if p.get('classicgc') == 'coll' or re.match(r'^(coll|collet|collada|port) (de|d|del|dels|den)\b', cerca.norm(nm)): k = ('coll', 3)
                        elif p.get('classicgc') in ('pic', 'vertex_geodesic') or p.get('class') == 'peak': k = ('cim', 3 if p.get('ele') else 2)
                        elif re.match(r'^(platja|cala)\b', nm.lower()): k = ('platja', 4)
                    elif re.match(r'^(pant[aà]|embassament)\b', nm.lower()): k = ('aigua', 4)
                    elif re.match(r'^(estany|llac)\b', nm.lower()): k = ('aigua', 2)
                    elif re.match(r'^(platja|cala)\b', nm.lower()): k = ('platja', 4)
                    if k and not GENERIC.match(nm): L.append([case(nm), k[0], la, lo, k[1]])
    seen, O = {}, []
    for e in sorted(L, key=lambda e: (-e[4], e[0], e[2], e[3])):
        q = (cerca.norm(e[0]), e[1]); s = seen.setdefault(q, [])
        if any(abs(e[2] - a) < 900 and abs(e[3] - b) < 1200 for a, b in s): continue
        s.append((e[2], e[3])); O.append(e)
    cen = {}; best = {}; T_ = lambda v: {w for w in cerca.norm(v).split() if w not in cerca.GEN}
    for (nm, la, lo), i in zip(C, M.of([c[1] for c in C], [c[2] for c in C]).tolist()):       # el nucli que dona nom al municipi
        if i < 0: continue
        a, b = T_(M.names[i]), T_(re.sub(r'\s*\(.*', '', nm)); q = 3 if cerca.norm(nm) == cerca.norm(M.names[i]) else 2 if a == b else 1 if a & b else 0
        if q > best.get(i, -1): best[i] = q; cen[M.names[i]] = [la, lo]
    json.dump({'llocs': O, 'centres': cen, 'estacions': sorted({(a, b, c) for a, b, c in S})}, open(f'{H}/icgc_llocs.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    import collections; print(len(O), 'llocs;', len(cen), 'centres de', len(M.names), 'municipis;', len(S), 'estacions'); print(collections.Counter(e[1] for e in O)); print('sense centre:', [x for x in M.names if x not in cen][:20])


if __name__ == '__main__': main(sys.argv[1])
