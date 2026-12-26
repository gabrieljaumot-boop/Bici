#!/usr/bin/env python3
"""Omple el perfil d'altitud de les rutes de data.json que encara no en tenen (Open-Meteo, Copernicus DEM).
Es fa un sol cop per ruta. L'executa GitHub Actions (carrils.yml); a mà: python3 elevacio.py"""
import json, math, os, sys, time, urllib.request
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data.json')
def hav(a, b): return math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 111195 * math.cos(math.radians((a[0] + b[0]) / 2)))
def alt(ps):
    u = 'https://api.open-meteo.com/v1/elevation?latitude=' + ','.join(f'{p[0]:.5f}' for p in ps) + '&longitude=' + ','.join(f'{p[1]:.5f}' for p in ps)
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Rodem/1.0 (https://mapabicicatalunya.com)'}), timeout=60) as r: e = json.load(r)['elevation']
    if len(e) != len(ps) or any(v is None or not -50 < v < 3300 for v in e): raise ValueError('resposta incompleta')
    return e
def main():
    D = json.load(open(P)); n = 0
    for r in D['routes']:
        if r['prof']: continue
        pts = []
        for s in r['segs']:
            x = y = 0
            for i in range(0, len(s['p']), 2): x += s['p'][i]; y += s['p'][i + 1]; pts.append((y / 1e5, x / 1e5))
        cum = [0]
        for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + hav(a, b))
        N = min(300, max(20, int(cum[-1] / 150))); sm = []; j = 0
        for k in range(N):
            d = cum[-1] * k / (N - 1)
            while j < len(cum) - 2 and cum[j + 1] < d: j += 1
            f = (d - cum[j]) / max(1e-6, cum[j + 1] - cum[j]); a, b = pts[j], pts[j + 1]; sm.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, d))
        try:
            e = []
            for i in range(0, N, 100): e += alt(sm[i:i + 100]); time.sleep(2)
        except Exception as ex: print(f"{r['id']}: sense altitud ({ex}), es tornarà a provar"); continue
        e = [sum(e[max(0, i - 1):i + 2]) / len(e[max(0, i - 1):i + 2]) for i in range(N)]
        ref, g = e[0], 0
        for v in e:   # llindar de 5 m: el model d'elevació té soroll i, si no, el desnivell surt inflat
            if v > ref + 5: g += v - ref; ref = v
            elif v < ref - 5: ref = v
        r.update(prof=[[round(q[2] / 1000, 2), round(v)] for q, v in zip(sm, e)], gain=round(g / 10) * 10, emin=round(min(e)), emax=round(max(e))); n += 1
        if len(r['segs']) == 1: r['segs'][0]['g'] = r['gain']
        print(f"{r['id']}: {r['gain']} m, màxima {r['emax']} m")
    if n: json.dump(D, open(P, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'rutes amb altitud nova')
if __name__ == '__main__': main()
