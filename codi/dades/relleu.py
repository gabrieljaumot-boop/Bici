#!/usr/bin/env python3
"""Relleu de Catalunya en un sol fitxer, a partir del model del terreny de 5 m de l'ICGC (CC BY 4.0).
   És el terreny pelat (sense edificis ni arbres), servit en tessel·les RGB. Es remostreja a uns 20 m.
   python3 relleu.py sortida.tif [carpeta_memòria]     Necessita unes 700 peticions; amb la memòria cau, cap."""
import gzip, io, math, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
Z, W, S, E, N, STEP = 12, 0.12, 40.50, 3.36, 42.90, 0.0002
URL = 'https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts/{z}/{x}/{y}.png'


def get(x, y, mem):
    f = f'{mem}/{Z}_{x}_{y}.png'
    if os.path.exists(f): return open(f, 'rb').read()
    for i in range(4):
        try:
            b = urllib.request.urlopen(urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': 'mapabicicatalunya.com'}), timeout=60).read(); break
        except urllib.error.HTTPError as e:
            if e.code in (204, 400, 404): b = b''; break
        except Exception: pass
        time.sleep(2 + 3 * i)
    else: return None
    open(f, 'wb').write(b); return b


def tile(b):
    from PIL import Image
    if not b: return None
    if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype('f4')
    return -10000 + (a[..., 0] * 65536 + a[..., 1] * 256 + a[..., 2]) * .1


def main(out, mem=None):
    if os.path.exists(out): print('Ja hi és'); return
    import rasterio, shapely
    from rasterio.transform import from_origin
    from scipy.ndimage import map_coordinates
    d = os.path.dirname(os.path.abspath(out)); mem = mem or d + '/mem'; os.makedirs(mem, exist_ok=True); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import cerca
    U = shapely.union_all(cerca.Munis(os.path.normpath(f'{os.path.dirname(os.path.abspath(__file__))}/../../web')).geo).simplify(.002).buffer(.01); shapely.prepare(U)
    n = 2 ** Z; X = lambda lo: (lo + 180) / 360 * n; Y = lambda la: (1 - np.arcsinh(np.tan(np.radians(la))) / math.pi) / 2 * n
    lon = lambda x: x / n * 360 - 180; lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    T = [(x, y) for x in range(int(X(W)), int(X(E)) + 1) for y in range(int(Y(N)), int(Y(S)) + 1) if U.intersects(shapely.box(lon(x), lat(y + 1), lon(x + 1), lat(y)))]
    with ThreadPoolExecutor(4) as ex: B = dict(zip(T, ex.map(lambda t: get(*t, mem), T)))
    bad = sum(v is None for v in B.values()); print(len(T), 'tessel·les,', bad, 'fallades')
    if bad > len(T) * .01: print('AVÍS: en falten massa; es continua sense desnivells'); return
    x0, y0 = min(t[0] for t in T), min(t[1] for t in T); q = 512; M = np.zeros(((max(t[1] for t in T) - y0 + 1) * q, (max(t[0] for t in T) - x0 + 1) * q), 'f4')
    for (x, y), b in B.items():
        a = tile(b)
        if a is None: continue
        if a.shape[0] != q: a = np.kron(a, np.ones((q // a.shape[0],) * 2, 'f4'))
        a[(a < -60) | (a > 3300)] = 0; M[(y - y0) * q:(y - y0 + 1) * q, (x - x0) * q:(x - x0 + 1) * q] = a
    h, w = round((N - S) / STEP), round((E - W) / STEP); las = N - (np.arange(h) + .5) * STEP; los = W + (np.arange(w) + .5) * STEP
    r, c = (Y(las) - y0) * q - .5, (X(los) - x0) * q - .5; o = np.empty((h, w), 'int16')
    for i in range(0, h, 500):
        R, C = np.meshgrid(r[i:i + 500], c, indexing='ij'); o[i:i + 500] = np.rint(map_coordinates(M, [R, C], order=1, mode='nearest') * 10).clip(-32000, 32000)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with rasterio.open(out, 'w', driver='GTiff', height=h, width=w, count=1, dtype='int16', crs='EPSG:4326', transform=from_origin(W, N, STEP, STEP), compress='deflate', predictor=2, tiled=True) as f: f.write(o, 1); f.update_tags(escala='0.1')
    print('Relleu', o.shape, 'màxim', o.max() / 10, 'm')


if __name__ == '__main__': main(*sys.argv[1:3])
