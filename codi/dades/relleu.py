#!/usr/bin/env python3
"""Baixa el relleu de Catalunya (Copernicus DEM GLO-30, 30 m, dades obertes a AWS) i en fa un sol fitxer.
   python3 relleu.py sortida.tif     Si no pot, acaba bé igualment: la xarxa es genera sense desnivells."""
import os, sys, urllib.error, urllib.request
import numpy as np
W, S, E, N = 0.10, 40.45, 3.40, 42.95


def main(out):
    if os.path.exists(out): print('Ja hi és'); return
    import rasterio
    from rasterio.merge import merge
    d = os.path.dirname(os.path.abspath(out)); os.makedirs(d, exist_ok=True); fs = []
    for la in (40, 41, 42):
        for lo in (0, 1, 2, 3):
            n = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'; f = f'{d}/{n}.tif'
            for i in range(4):
                try: urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', f); fs.append(f); break
                except urllib.error.HTTPError as e:
                    if e.code in (403, 404): print(n, 'no existeix (mar)'); break
                except Exception as e: print(n, e)
    if len(fs) < 9: print('AVÍS: només', len(fs), 'fulls de relleu; es continua sense desnivells'); return
    src = [rasterio.open(f) for f in fs]; a, t = merge(src, bounds=(W, S, E, N), nodata=0); a = np.rint(a[0]).astype('int16')
    with rasterio.open(out, 'w', driver='GTiff', height=a.shape[0], width=a.shape[1], count=1, dtype='int16', crs=src[0].crs, transform=t, compress='deflate', predictor=2, tiled=True) as r: r.write(a, 1)
    [s.close() for s in src]; [os.remove(f) for f in fs]; print('Relleu', a.shape, 'màxim', a.max(), 'm')


if __name__ == '__main__': main(sys.argv[1])
