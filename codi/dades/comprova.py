#!/usr/bin/env python3
"""Comprova que les dades noves són completes abans de publicar-les. Si no ho són, surt amb error."""
import json, os, sys
d = sys.argv[1]; X = json.load(open(f'{d}/xarxa/index.json')); C = json.load(open(f'{d}/cerca/index.json')); L = json.load(open(f'{d}/cerca/llocs.json'))
mb = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(d) for f in fs) / 1e6
R = [('teules de detall', len(X['tiles']), 1200), ('teules de llarga distància', len(X['llarga']), 60), ('municipis amb carrers', len(C['mc']), 850),
     ('municipis amb centre', sum(c is not None for c in C['c']), 700), ('llocs', len(L), 4000), ('teules de serveis', len(C['serveis']), 40)]
bad = [r for r in R if r[1] < r[2]]
for n, v, m in R: print(('ok ' if v >= m else 'MAL'), n, v, f'(mínim {m})')
print(f'{mb:.0f} MB en total', '· sense desnivells' if not X['dem'] else '')
if mb > 260: bad.append('massa gros')
sys.exit(1 if bad else 0)
