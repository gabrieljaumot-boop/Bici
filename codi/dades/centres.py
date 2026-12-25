#!/usr/bin/env python3
"""Centre de cada poble (centres.json), a partir de GeoNames (CC BY 4.0) i de les places i carrers majors.
Només cal si es vol refer: els generats per catalunya.py des d'OpenStreetMap tenen preferència.
   python3 centres.py <cities500.json de geonamescache>"""
import json, math, os, sys
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import cerca
W = os.path.normpath(f'{H}/../../web'); M = cerca.Munis(W); G = [c for c in json.load(open(sys.argv[1])).values() if c['countrycode'] == 'ES' and 40.4 < c['latitude'] < 43 and 0 < c['longitude'] < 3.5]
mu = M.of([round(c['latitude'] * 1e5) for c in G], [round(c['longitude'] * 1e5) for c in G]); out = {}
T = lambda s: [w for w in cerca.norm(s).split() if w not in cerca.GEN]
for c, m in zip(G, mu.tolist()):
    if m < 0: continue
    a = set(T(M.names[m])); alt = [c['name']] + c['alternatenames']; eq = any(set(T(x)) == a for x in alt); part = any(set(T(x)) and set(T(x)) <= a for x in alt)
    s = (2 if eq else 1 if part else 0, c['population'])
    if (s[0] or c['population'] > .5 * M.pop[m]) and (m not in out or s > out[m][0]): out[m] = (s, round(c['latitude'] * 1e5), round(c['longitude'] * 1e5))
R = {M.names[m]: [v[1], v[2]] for m, v in out.items()}; n = len(R)
# la resta: plaça Major, de l'Església o de l'Ajuntament, si ja tenim els carrers d'aquell poble
idx = json.load(open(f'{W}/cerca/index.json')); S = [e for f in ('ma', 'aj', 'es', 'vi') if os.path.exists(f'{W}/cerca/c/{f}.json') for e in json.load(open(f'{W}/cerca/c/{f}.json'))]
for p in ('placa major', 'placa de la vila', 'placa de l ajuntament', 'placa de l esglesia', 'carrer major'):
    for e in S:
        k = idx['m'][e[1]]
        if k not in R and cerca.norm(e[0]) == p: R[k] = [e[2], e[3]]
json.dump(R, open(f'{H}/centres.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(n, 'de GeoNames,', len(R), 'en total de', len(M.names))
