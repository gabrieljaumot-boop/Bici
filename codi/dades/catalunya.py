#!/usr/bin/env python3
"""
Rodem · Xarxa ciclable de tot Catalunya, a partir de l'extracte d'OpenStreetMap de Geofabrik.

Amb una sola descàrrega (uns 240 MB) genera tot el que el planificador i el cercador necessiten:

  web/xarxa/<ty>_<tx>.json     carrers i camins amb tot el detall, en teules de 0,04° (format v2)
  web/xarxa/l/<Y>_<X>.json     xarxa de llarga distància: només els trams que fan servir els
                               trajectes llargs, en teules de 0,2°
  web/xarxa/index.json         quines teules hi ha i de quan són les dades
  web/serveis/<Y>_<X>.json     aparcaments, fonts, tallers i bici compartida (teules de 0,2°)
  web/cerca/...                índex del cercador (vegeu cerca.py)

Ús:
    python3 catalunya.py --pbf cataluna-latest.osm.pbf --dem relleu.tif
    python3 catalunya.py --v1 web/xarxa --out /tmp/prova       # prova amb les teules antigues

El resultat és determinista: si OpenStreetMap no canvia en una zona, el fitxer tampoc.
Format v2, per teula:  j = [Δid, y, x, altitud]…   s = [a, b, marques, nom, puja, baixa, n, Δx, Δy…]…
  (y, x en 1e-5 graus des de la cantonada SO; marques = classe | paviment<<4 | ruta<<6 | sentit<<7)
"""
import argparse, collections, json, math, os, sys, time
import numpy as np
from array import array

TILE, BIG = 0.04, 5                      # 0,04° i blocs de 5×5 teules (0,2°)
TU = 4000                                # una teula en unitats de 1e-5 graus
EXCL = {'motorway', 'motorway_link', 'construction', 'proposed', 'abandoned', 'platform', 'raceway', 'bus_guideway',
        'elevator', 'via_ferrata', 'escape', 'rest_area', 'services', 'razed', 'disused', 'emergency_bay', 'no'}
OKB = {'yes', 'designated', 'permissive'}
LANEV = {'lane', 'track', 'opposite_lane', 'opposite_track', 'share_busway', 'shared_busway', 'opposite_share_busway'}
PAVED = {'asphalt', 'paved', 'concrete', 'concrete:plates', 'concrete:lanes', 'paving_stones', 'paving_stones:lanes', 'sett',
         'unhewn_cobblestone', 'cobblestone', 'metal', 'wood', 'rubber', 'tartan', 'bricks', 'chipseal', 'metal_grid', 'tiles'}
ROUGH = {'sand', 'mud', 'grass', 'rock', 'rocks', 'stone', 'stones', 'grass_paver', 'boulders', 'scree'}
T0 = time.time()


def log(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ---------- classificació (la mateixa que motor.js · classify, amb paviment i carreteres ràpides) ----------
def speed(v):
    if not v: return None
    v = v.strip().lower()
    if v in ('walk', 'es:zone20', 'es:living_street'): return 10
    if v == 'es:zone30': return 30
    if v == 'es:urban': return 50
    if v == 'es:rural': return 90
    try: return float(v.split()[0].replace('mph', ''))
    except Exception: return None


def classify(t):
    """(classe, sentit, paviment). Classe 0 = no apte per a bicis.
    1 carril exclusiu · 2 carril a la calçada · 3 zona 30 · 4 vianants amb bici permesa · 5 carrer tranquil / camí
    6 trànsit moderat · 7 via principal · 8 a peu · 9 escales · 10 prioritat invertida · 11 carretera ràpida"""
    g = t.get
    h, bic, acc = g('highway', ''), g('bicycle', ''), g('access', '')
    if h in EXCL or not h: return 0, 0, 0
    if acc in ('private', 'no') and bic not in OKB: return 0, 0, 0
    if g('area') == 'yes' and h not in ('pedestrian', 'footway'): return 0, 0, 0
    if g('service') in ('parking_aisle', 'driveway', 'drive-through') and bic not in OKB: return 0, 0, 0
    if g('footway') in ('sidewalk', 'crossing') and bic not in OKB: return 0, 0, 0
    if g('motorroad') == 'yes' or bic == 'use_sidepath' and h not in ('path', 'footway', 'cycleway'): return 0, 0, 0
    lanes = {g('cycleway'), g('cycleway:both'), g('cycleway:left'), g('cycleway:right')} & LANEV
    ms = speed(g('maxspeed')) or speed(g('zone:maxspeed')) or speed(g('maxspeed:type'))
    c = 0
    if h == 'cycleway' or (h in ('path', 'footway', 'bridleway', 'track', 'service', 'pedestrian') and bic == 'designated'): c = 1
    elif h in ('footway', 'path', 'bridleway', 'corridor'): c = 4 if bic in ('yes', 'permissive') else 8
    elif h == 'steps': c = 9
    elif h == 'pedestrian': c = 8 if bic in ('no', 'private', 'dismount') else 4
    elif h == 'living_street' or g('cyclestreet') == 'yes' or g('bicycle_road') == 'yes': c = 10
    elif h in ('residential', 'service', 'unclassified', 'road', 'track', 'busway'): c = 5
    elif h in ('tertiary', 'tertiary_link'): c = 6
    elif h in ('secondary', 'secondary_link', 'primary', 'primary_link', 'trunk', 'trunk_link'):
        c = 7
        if h.startswith('trunk'):
            if bic not in ('yes', 'designated'): return 0, 0, 0
            c = 11
        elif ms and ms >= (80 if h.startswith('primary') else 90): c = 11
    else: return 0, 0, 0
    if c in (5, 6, 7, 11):
        if bic == 'no': return 0, 0, 0
        if lanes: c = 2
        elif c != 11:
            if g('motor_vehicle') in ('destination', 'no') or (ms and ms <= 20): c = 10 if h != 'track' else 5
            elif ms and ms <= 30: c = 3
    # paviment: 0 asfalt o similar · 1 terra ferma · 2 dolent
    sf, tt = (g('surface') or '').split(';')[0].strip(), g('tracktype')
    if sf in PAVED: u = 0
    elif sf in ROUGH: u = 2
    elif sf: u = 1
    elif h == 'track': u = 0 if tt == 'grade1' else 2 if tt in ('grade4', 'grade5') else 1
    elif h in ('path', 'bridleway'): u = 0 if c == 1 else 1
    else: u = 0
    if g('smoothness') in ('very_bad', 'horrible', 'very_horrible', 'impassable') or (g('mtb:scale') or '0')[:1] not in '0': u = 2
    if c == 8 and h == 'path' and (g('sac_scale') or g('mtb:scale') or g('trail_visibility') or u == 2): return 0, 0, 0
    # sentit
    o, ow = 0, g('oneway', '')
    if ow in ('yes', 'true', '1') or g('junction') in ('roundabout', 'circular'): o = 1
    elif ow == '-1': o = 2
    if c in (1, 4) and ow == '': o = 0
    if g('oneway:bicycle') == 'no' or g('cycleway') in ('opposite', 'opposite_lane', 'opposite_track') or 'no' in (
            g('cycleway:left:oneway'), g('cycleway:right:oneway'), g('cycleway:both:oneway')): o = 0
    if c in (8, 9): o = 0
    return c, o, u


class Ways:
    """Vies acceptades: nodes en vectors plans per no gastar memòria."""
    def __init__(s):
        s.nid, s.y, s.x = array('q'), array('i'), array('i')
        s.off, s.fl, s.nm = array('q', [0]), array('i'), array('i')
        s.names, s.nidx = [], {}

    def name(s, n):
        k = s.nidx.get(n)
        if k is None: k = s.nidx[n] = len(s.names); s.names.append(n)
        return k

    def add(s, ids, ys, xs, fl, nm):
        s.nid.extend(ids); s.y.extend(ys); s.x.extend(xs); s.off.append(len(s.nid)); s.fl.append(fl); s.nm.append(s.name(nm))


def flags(c, o, u, rt, lin): return c | u << 4 | rt << 6 | o << 7 | lin << 9


# ---------- lectura de l'extracte ----------
def read_pbf(path, gz=None):
    import osmium
    F = osmium.filter
    W, routes = Ways(), set()
    for r in osmium.FileProcessor(path, osmium.osm.RELATION).with_filter(F.TagFilter(('route', 'bicycle'), ('route', 'mtb'))):
        if r.tags.get('route') == 'bicycle' and r.tags.get('state') != 'proposed': routes.update(m.ref for m in r.members if m.type == 'w')
    log(len(routes), 'vies dins de rutes ciclistes senyalitzades')
    n = 0
    for w in osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(F.EntityFilter(osmium.osm.WAY)).with_filter(F.KeyFilter('highway')):
        t = dict(w.tags); c, o, u = classify(t)
        if not c: continue
        ids, ys, xs = [], [], []
        for nd in w.nodes:
            if not nd.location.valid(): continue
            if ids and ids[-1] == nd.ref: continue
            ids.append(nd.ref); ys.append(round(nd.lat * 1e5)); xs.append(round(nd.lon * 1e5))
        if len(ids) < 2: continue
        lin = 1 if t.get('tunnel') in ('yes', 'building_passage') or t.get('bridge') not in (None, 'no') else 0
        nm = t.get('name:ca') or t.get('name') or t.get('ref') or ''
        W.add(ids, ys, xs, flags(c, o, u, 1 if w.id in routes else 0, lin), nm); n += 1
    log(n, 'vies aptes,', len(W.nid), 'nodes')
    return W


def read_v1(d):
    """Teules v1 (les que hi havia fins ara): serveixen per provar el procés amb dades reals."""
    W, seen = Ways(), set()
    for k in json.load(open(f'{d}/index.json'))['tiles']:
        t = json.load(open(f'{d}/{k}.json')); N = t['n']
        if t.get('v') != 1: raise SystemExit('No són teules v1')
        for w in t['w']:
            ids = [N[i * 3] for i in w[3:]]; key = (ids[0], ids[-1], len(ids), ids[len(ids) // 2])
            if key in seen: continue
            seen.add(key); W.add(ids, [N[i * 3 + 1] for i in w[3:]], [N[i * 3 + 2] for i in w[3:]], flags(w[0], w[1], 0, 0, 0), t['nm'][w[2]])
    log(len(W.fl), 'vies de teules v1')
    return W


# ---------- relleu ----------
class Dem:
    def __init__(s, path):
        import rasterio
        from scipy import ndimage as N
        with rasterio.open(path) as r: a = r.read(1).astype('f4'); s.t = r.transform
        a[~np.isfinite(a) | (a < -50) | (a > 3500)] = 0
        # el model inclou edificis i arbres: una obertura morfològica els treu i conserva els pendents
        a = N.grey_opening(a, size=(5, 5)); s.a = N.gaussian_filter(a, 1.0); log('relleu', a.shape, 'màx', int(a.max()))

    def at(s, y, x):
        """Altitud (bilineal) en coordenades 1e-5."""
        c = (np.asarray(x) / 1e5 - s.t.c) / s.t.a - .5; r = (np.asarray(y) / 1e5 - s.t.f) / s.t.e - .5
        H, W = s.a.shape; r = np.clip(r, 0, H - 1.001); c = np.clip(c, 0, W - 1.001)
        r0, c0 = r.astype(int), c.astype(int); fr, fc = r - r0, c - c0; A = s.a
        return (A[r0, c0] * (1 - fr) * (1 - fc) + A[r0, c0 + 1] * (1 - fr) * fc + A[r0 + 1, c0] * fr * (1 - fc) + A[r0 + 1, c0 + 1] * fr * fc)


def climbs(e, th=4.0):
    """Metres de pujada i de baixada amb llindar: ignora el soroll del model, però sempre quadra amb els extrems."""
    up = dn = 0.0; ref = e[0]
    for v in e[1:]:
        if v - ref >= th: up += v - ref; ref = v
        elif ref - v >= th: dn += ref - v; ref = v
    d = e[-1] - ref
    if d > 0: up += d
    else: dn -= d
    return up, dn


# ---------- segments entre cruïlles ----------
class Net: pass


def segment(W, dem):
    nid = np.frombuffer(W.nid, 'i8'); y = np.frombuffer(W.y, 'i4'); x = np.frombuffer(W.x, 'i4')
    off = np.frombuffer(W.off, 'i8'); fl = np.frombuffer(W.fl, 'i4'); nm = np.frombuffer(W.nm, 'i4')
    ids, first, inv = np.unique(nid, return_index=True, return_inverse=True)
    cnt = np.bincount(inv, minlength=len(ids)); np.add.at(cnt, inv[off[:-1]], 1); np.add.at(cnt, inv[off[1:] - 1], 1)
    junc = cnt >= 2; S = Net(); sa, sb, s0, s1, sf, sn = [], [], [], [], [], []
    isj = junc[inv]
    for k in range(len(fl)):
        a, b = off[k], off[k + 1]; cut = (np.flatnonzero(isj[a:b]) + a).tolist()
        for p, q in zip(cut, cut[1:]):
            if inv[p] == inv[q]:                        # volta tancada: la parteix en dos o tres trossos
                m = [p] + [p + (q - p) * i // 3 for i in (1, 2)] + [q]; m = sorted(set(m)); junc[inv[m[1:-1]]] = True
            else: m = [p, q]
            for i, j in zip(m, m[1:]): sa.append(inv[i]); sb.append(inv[j]); s0.append(i); s1.append(j + 1); sf.append(fl[k]); sn.append(nm[k])
    S.a, S.b = np.array(sa, 'i8'), np.array(sb, 'i8'); S.i0, S.i1 = np.array(s0, 'i8'), np.array(s1, 'i8')
    S.f, S.n = np.array(sf, 'i4'), np.array(sn, 'i4'); S.y, S.x = y, x; S.names = W.names
    # només cruïlles
    use = np.unique(np.concatenate([S.a, S.b])); remap = np.full(len(ids), -1, 'i8'); remap[use] = np.arange(len(use))
    S.a, S.b = remap[S.a], remap[S.b]; S.id = ids[use]; S.jy, S.jx = y[first[use]], x[first[use]]
    # longitud
    ry, rx = y / 1e5 * 111195, x / 1e5 * 111195 * np.cos(np.radians(y / 1e5))
    d = np.zeros(len(y)); d[1:] = np.hypot(np.diff(ry), np.diff(rx)); cd = np.cumsum(d); S.len = cd[S.i1 - 1] - cd[S.i0]
    # treu els trossos desconnectats de menys d'1 km
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = len(S.id); _, comp = connected_components(coo_matrix((np.ones(len(S.a)), (S.a, S.b)), shape=(n, n)), directed=False)
    L = np.bincount(comp[S.a], S.len, minlength=comp.max() + 1); keep = L[comp[S.a]] >= 1000
    S.main = int(L.argmax()); S.comp = comp
    for k in ('a', 'b', 'i0', 'i1', 'f', 'n', 'len'): setattr(S, k, getattr(S, k)[keep])
    log(len(S.a), 'segments,', n, 'cruïlles;', f'{S.len.sum() / 1e3:.0f} km; component principal {L.max() / L.sum() * 100:.1f}%')
    # desnivell
    S.up = np.zeros(len(S.a), 'i4'); S.dn = np.zeros(len(S.a), 'i4'); S.je = np.zeros(n, 'i4'); S.dem = dem is not None
    if dem is not None:
        S.je = np.rint(dem.at(S.jy, S.jx)).astype('i4'); ea, eb = S.je[S.a], S.je[S.b]
        S.up = np.maximum(eb - ea, 0); S.dn = np.maximum(ea - eb, 0)
        for k in np.flatnonzero((S.len > 120) & (S.f >> 9 & 1 == 0)):
            i0, i1 = S.i0[k], S.i1[k]; q = cd[i0:i1] - cd[i0]; m = max(2, int(S.len[k] / 60)); p = np.linspace(0, q[-1], m + 1)
            e = dem.at(np.interp(p, q, y[i0:i1]), np.interp(p, q, x[i0:i1])); e[0], e[-1] = ea[k], eb[k]
            S.up[k], S.dn[k] = (round(v) for v in climbs(e))
        log('desnivells calculats')
    # teula: la del node del mig (així cada segment és en una sola teula)
    m = (S.i0 + S.i1 - 1) // 2; S.ty, S.tx = y[m] // TU, x[m] // TU
    return S


# ---------- xarxa de llarga distància ----------
COST = {  # pes per classe, terra, terra dolenta, metres per metre de pujada (com a motor.js)
    'nens': ([9, 1, 1.3, 1.22, 1.35, 2.4, 6.5, 14, 3.5, 15, 1.15, 25], 1.2, 3.5, 14),
    'segur': ([9, 1, 1.1, 1.18, 1.55, 1.6, 2.9, 5, 5, 15, 1.12, 9], 1.15, 2.6, 10), 'equil': ([9, 1, 1.05, 1.12, 1.45, 1.35, 1.8, 2.6, 4.5, 13, 1.08, 4.5], 1.2, 2.8, 8),
    'rapid': ([9, 1, 1, 1.04, 1.35, 1.08, 1.12, 1.25, 4, 12, 1.03, 1.6], 1.6, 4, 9), 'asfalt': ([9, 1, 1.05, 1.12, 1.45, 1.35, 1.8, 2.6, 4.5, 13, 1.08, 4.5], 4, 9, 9)}


def backbone(S, R=4000.0, LIM=20000.0, step=1000):
    """Marca els segments que queden al mig (≥4 km per cada banda) d'algun trajecte òptim, per a cada perfil."""
    from numba import njit, prange, set_num_threads
    set_num_threads(max(1, os.cpu_count() or 1))
    n, m = len(S.id), len(S.a); fr = np.concatenate([S.a, S.b]); to = np.concatenate([S.b, S.a]); sg = np.concatenate([np.arange(m)] * 2)
    order = np.argsort(fr, kind='stable'); to, sg, dirb = to[order], sg[order], (np.concatenate([np.zeros(m, 'i1'), np.ones(m, 'i1')]))[order]
    head = np.zeros(n + 1, 'i8'); np.add.at(head, fr + 1, 1); head = np.cumsum(head)
    ln = S.len[sg].astype('f4')

    @njit(parallel=True, nogil=True, cache=False)
    def run(src, head, to, sg, ln, w, R, LIM, n, m, nt):
        mark = np.zeros((nt, m), np.uint8)
        for t in prange(nt):
            dist = np.full(n, np.inf, np.float32); km = np.zeros(n, np.float32); pe = np.full(n, -1, np.int64); pn = np.full(n, -1, np.int64)
            down = np.zeros(n, np.float32); cap = 1 << 20; hk = np.empty(cap, np.float32); hn = np.empty(cap, np.int64); seq = np.empty(n, np.int64)
            for si in range(t, len(src), nt):
                s = src[si]; hs = 1; hk[0] = 0; hn[0] = s; dist[s] = 0; km[s] = 0; pe[s] = -1; pn[s] = -1; ns = 0; tc = 1; done = 0
                while hs > 0:
                    k0 = hk[0]; u = hn[0]; hs -= 1; lk = hk[hs]; lv = hn[hs]; i = 0
                    while True:
                        a = 2 * i + 1
                        if a >= hs: break
                        if a + 1 < hs and hk[a + 1] < hk[a]: a += 1
                        if hk[a] >= lk: break
                        hk[i] = hk[a]; hn[i] = hn[a]; i = a
                    hk[i] = lk; hn[i] = lv
                    if k0 > dist[u]: continue
                    if k0 > LIM: break
                    if down[u] < 0: continue
                    down[u] = -1; seq[ns] = u; ns += 1
                    for e in range(head[u], head[u + 1]):
                        v = to[e]; nd = k0 + w[e]
                        if nd < dist[v] and hs < cap - 1:
                            dist[v] = nd; km[v] = km[u] + ln[e]; pe[v] = sg[e]; pn[v] = u; i = hs; hs += 1
                            while i > 0:
                                p = (i - 1) >> 1
                                if hk[p] <= nd: break
                                hk[i] = hk[p]; hn[i] = hn[p]; i = p
                            hk[i] = nd; hn[i] = v
                for q in range(ns): down[seq[q]] = 0
                for q in range(ns - 1, 0, -1):
                    u = seq[q]; p = pn[u]; dd = down[u]
                    if dd >= R and km[p] >= R: mark[t, pe[u]] = 1
                    if dd + km[u] - km[p] > down[p]: down[p] = dd + km[u] - km[p]
                for q in range(ns):
                    u = seq[q]; down[u] = 0
                    for e in range(head[u], head[u + 1]): dist[to[e]] = np.inf
                    dist[u] = np.inf
                for q in range(hs): dist[hn[q]] = np.inf
        return mark

    big = np.flatnonzero(S.comp[:n] == S.main); cell = (S.jy[big] // step).astype('i8') * 10 ** 6 + S.jx[big] // step
    _, i = np.unique(cell, return_index=True); src = big[i]; log(len(src), 'orígens per calcular la xarxa llarga')
    c, u, o, rt = S.f & 15, S.f >> 4 & 3, S.f >> 7 & 3, S.f >> 6 & 1; keep = np.zeros(m, bool)
    for name, (W, s1, s2, kup) in COST.items():
        W = np.array(W); base = S.len * W[c] * np.where(u == 2, s2, np.where(u == 1, s1, 1)) * np.where(rt == 1, .9, 1) + 8
        foot = S.len * 6; fw = np.where(o == 2, foot, base) + S.up * kup; bw = np.where(o == 1, foot, base) + S.dn * kup
        w = np.where(dirb == 0, fw[sg], bw[sg]).astype('f4'); nt = max(1, os.cpu_count() or 1)
        k = run(src, head, to, sg, ln, w, R, LIM, n, m, nt).any(0); keep |= k; log(f'  perfil {name}: {k.sum()} segments, acumulat {keep.sum()} ({S.len[keep].sum() / 1e3:.0f} km)')
    # tot carril exclusiu, via verda o ruta senyalitzada que hi connecta també hi ha de ser
    keep |= (S.comp[S.a] == S.main) & (rt == 1)
    # treu els culs-de-sac que en resulten, excepte a les vores (no serveixen per travessar res)
    while True:
        deg = np.bincount(np.concatenate([S.a[keep], S.b[keep]]), minlength=n); dead = keep & ((deg[S.a] == 1) | (deg[S.b] == 1)) & (S.len < 3000)
        if dead.sum() == 0: break
        keep &= ~dead
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, cp = connected_components(coo_matrix((np.ones(keep.sum()), (S.a[keep], S.b[keep])), shape=(n, n)), directed=False)
    L = np.bincount(cp[S.a[keep]], S.len[keep]); keep &= cp[S.a] == L.argmax()
    log('xarxa llarga:', int(keep.sum()), 'segments,', f'{S.len[keep].sum() / 1e3:.0f} km')
    return keep


# ---------- escriptura ----------
def simplify(ys, xs, tol):
    """Douglas-Peucker en metres; retorna els índexs que es queden."""
    n = len(ys)
    if n <= 2: return list(range(n))
    k = math.cos(math.radians(ys[0] / 1e5)); Y = [v * 1.11195 for v in ys]; X = [v * 1.11195 * k for v in xs]; keep = [False] * n; keep[0] = keep[-1] = True; st = [(0, n - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        dy, dx = Y[b] - Y[a], X[b] - X[a]; l2 = dy * dy + dx * dx; best, bi = -1, a
        for i in range(a + 1, b):
            py, px = Y[i] - Y[a], X[i] - X[a]; f = max(0, min(1, (py * dy + px * dx) / l2)) if l2 else 0; d = (py - f * dy) ** 2 + (px - f * dx) ** 2
            if d > best: best, bi = d, i
        if best > tol * tol: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [i for i in range(n) if keep[i]]


def encode(S, segs, y0, x0, tol):
    """segs: índexs de segments, ja ordenats."""
    js = np.unique(np.concatenate([S.a[segs], S.b[segs]])); loc = {int(g): i for i, g in enumerate(js)}; j, prev = [], 0
    for g in js.tolist(): v = int(S.id[g]); j += [v - prev, int(S.jy[g]) - y0, int(S.jx[g]) - x0, int(S.je[g])]; prev = v
    nm, nl, s = {}, [], []
    for k in segs.tolist():
        q = int(S.n[k])
        if q not in nm: nm[q] = len(nl); nl.append(S.names[q])
        i0, i1 = int(S.i0[k]), int(S.i1[k]); ys, xs = S.y[i0:i1].tolist(), S.x[i0:i1].tolist(); kp = simplify(ys, xs, tol)[1:-1]
        r = [loc[int(S.a[k])], loc[int(S.b[k])], int(S.f[k]) & 511, nm[q], int(S.up[k]), int(S.dn[k]), len(kp)]; py, px = ys[0], xs[0]
        for i in kp: r += [xs[i] - px, ys[i] - py]; py, px = ys[i], xs[i]
        s += r
    return {'v': 2, 'nm': nl, 'j': j, 's': s}


def dump(p, o):
    b = json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()
    if os.path.exists(p) and open(p, 'rb').read() == b: return len(b)
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(b); return len(b)


def groups(key, idx):
    o = np.argsort(key[idx], kind='stable'); idx = idx[o]; k = key[idx]; cut = np.flatnonzero(np.diff(k)) + 1
    return [(int(k[p[0]]), idx[p]) for p in np.split(np.arange(len(idx)), cut)] if len(idx) else []


def write_net(S, long_, out, date, src, extra=None):
    M = 10 ** 5; key = S.ty.astype('i8') * M + S.tx; tiles, tot = [], 0
    ordr = np.lexsort((S.id[S.b], S.id[S.a], key))                          # ordre estable entre execucions
    for k, segs in groups(key, ordr):
        ty, tx = divmod(k, M); tot += dump(f'{out}/{ty}_{tx}.json', encode(S, segs, ty * TU, tx * TU, 1.5)); tiles.append(f'{ty}_{tx}')
    log(len(tiles), 'teules de detall,', f'{tot / 1e6:.1f} MB')
    big = (S.ty // BIG).astype('i8') * M + S.tx // BIG; ll, tl = [], 0
    for k, segs in groups(big, ordr[long_[ordr]]):
        Y, X = divmod(k, M); o = encode(S, segs, Y * BIG * TU, X * BIG * TU, 5); t = []
        for q, g in groups(key, segs): ty, tx = divmod(q, M); t += [(ty % BIG) * BIG + tx % BIG, len(g)]
        o['t'] = t; tl += dump(f'{out}/l/{Y}_{X}.json', o); ll.append(f'{Y}_{X}')
    log(len(ll), 'teules de llarga distància,', f'{tl / 1e6:.2f} MB')
    # esborra les que ja no toquen
    for d, ok in ((out, set(tiles)), (out + '/l', set(ll))):
        for f in os.listdir(d):
            if f.endswith('.json') and f != 'index.json' and f[:-5] not in ok: os.remove(f'{d}/{f}')
    dump(f'{out}/index.json', {'v': 2, 'tile': TILE, 'big': BIG, 'dem': int(S.dem), 'date': date, 'src': src, 'tiles': tiles, 'llarga': ll, **(extra or {})})
    return dict(teules=len(tiles), mb=tot / 1e6, llarga=len(ll), mbl=tl / 1e6)


def main():
    ap = argparse.ArgumentParser(); here = os.path.dirname(os.path.abspath(__file__)); web = os.path.normpath(f'{here}/../../web')
    ap.add_argument('--pbf'); ap.add_argument('--v1'); ap.add_argument('--dem'); ap.add_argument('--out', default=f'{web}/xarxa'); ap.add_argument('--web', default=web)
    ap.add_argument('--cerca', default=f'{web}/cerca'); ap.add_argument('--serveis', default=f'{web}/serveis'); ap.add_argument('--data', default=time.strftime('%Y-%m-%d'))
    ap.add_argument('--sense-cerca', action='store_true'); A = ap.parse_args()
    W = read_pbf(A.pbf) if A.pbf else read_v1(A.v1); dem = Dem(A.dem) if A.dem and os.path.exists(A.dem) else None
    if A.dem and dem is None: log('AVÍS: no hi ha relleu, es genera sense desnivells')
    ex = None
    if A.v1:                                                  # dades parcials: l'app sap que fora d'aquestes zones ha de demanar ajuda
        i = json.load(open(f'{A.v1}/index.json')); ex = {'parcial': 1, 'empty': i.get('empty', []), 'ple': i['tiles']}; A.data = i.get('date', A.data)
    S = segment(W, dem); keep = backbone(S); r = write_net(S, keep, A.out, A.data, 'geofabrik' if A.pbf else 'v1', ex); print(json.dumps(r))
    if not A.sense_cerca:
        sys.path.insert(0, here); import cerca
        m = (S.i0 + S.i1 - 1) // 2; road = np.isin(S.f & 15, (1, 2, 3, 4, 5, 6, 7, 10, 11)) | (S.f & 15 == 8)
        cerca.build(A, [(S.names[q], a, b, l) for q, a, b, l in zip(S.n[road].tolist(), S.y[m[road]].tolist(), S.x[m[road]].tolist(), S.len[road].tolist())], log)


if __name__ == '__main__': main()
