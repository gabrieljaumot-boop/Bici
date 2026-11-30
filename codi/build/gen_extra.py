# Executat dins de gen_pages.py (comparteix variables globals): rutes, províncies, rànquings i mapes SVG.
CAT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cat_outline.json')))
MS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mun_simpl.json')))['features']
CSS2 = """.map{display:block;width:100%;height:auto;background:var(--sea);border-radius:20px;margin:18px 0}.map .land{fill:light-dark(#fbf8f1,#13232c);stroke:light-dark(#c9d6dc,#2a4450);stroke-width:1}
.map .mun{fill:light-dark(#fbf8f1,#13232c);stroke:light-dark(#d9e2e6,#22404c);stroke-width:.7}.map .me{fill:light-dark(#ffffff,#183340);stroke:var(--ink);stroke-width:1.6}
.map .lane{fill:none;stroke:var(--blue);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.map .cami{stroke:var(--green)}.map .rt{fill:none;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.map text{font:600 12px 'Instrument Sans',system-ui,sans-serif;fill:var(--mute)}.prof{display:block;width:100%;height:auto;margin:10px 0 4px;border-radius:14px;background:var(--chip)}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 0;padding:0;list-style:none}.tags li a,.tags li span{display:inline-block;padding:6px 12px;border-radius:999px;background:var(--chip);text-decoration:none;font-size:14px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.cards a{display:block;padding:16px;border-radius:18px;background:var(--chip);text-decoration:none}.cards a b{display:block;font-size:18px}.cards a span{color:var(--mute);font-size:14.5px}
"""
def _ring_path(coords, P):
    return 'M' + 'L'.join(f'{x:.0f},{y:.0f}' for x, y in (P(c[0], c[1]) for c in coords)) + 'Z'
def geom_path(g, P):
    polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    return ''.join(_ring_path(r, P) for pl in polys for r in pl)
def fitb(b, W, H):
    w, s, e, nn = b; cs = math.cos(math.radians((s + nn) / 2)); bw = (e - w) * cs; bh = nn - s
    if bw / bh < W / H:
        d = (bh * W / H - bw) / cs / 2; return (w - d, s, e + d, nn)
    d = (bw * H / W - bh) / 2; return (w, s - d, e, nn + d)
def projf(b, W, H, pad=12):
    w, s, e, nn = b; cs = math.cos(math.radians((s + nn) / 2))
    sx = (W - 2 * pad) / max(1e-9, (e - w) * cs); sy = (H - 2 * pad) / max(1e-9, nn - s); k = min(sx, sy)
    ox = (W - (e - w) * cs * k) / 2; oy = (H - (nn - s) * k) / 2
    return lambda x, y: (ox + (x - w) * cs * k, H - oy - (y - s) * k)
def dec5(enc):
    x = y = 0; out = []
    for i in range(0, len(enc), 2):
        x += enc[i]; y += enc[i + 1]; out.append((y / 1e5, x / 1e5))
    return out
def poly_path(pts, P, step=1):
    pts = pts[::step] + ([pts[-1]] if (len(pts) - 1) % step else [])
    return 'M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in (P(p[1], p[0]) for p in pts))
import math
CATG = CAT['geometries'][0] if 'geometries' in CAT else CAT['features'][0]['geometry']
CATB = (0.15, 40.52, 3.34, 42.87)
# carrils per municipi (geometria)
LBM = collections.defaultdict(list)
for u in OSM['lanes']:
    if u[0] in ('proj',) or u[3] < 0: continue
    LBM[u[3]].append((u[0], u[4]))
def mun_svg(m, W=900, H=520):
    g = MS[m['i']]['geometry']
    xs = []; ys = []
    polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    for pl in polys:
        for x, y in pl[0]: xs.append(x); ys.append(y)
    b = (min(xs), min(ys), max(xs), max(ys)); dx = (b[2] - b[0]) * .12; dy = (b[3] - b[1]) * .12
    b = fitb((b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy), W, H); P = projf(b, W, H, 0)
    neigh = ''.join(f'<path class="mun" d="{geom_path(f["geometry"], P)}"/>' for j, f in enumerate(MS) if j != m['i'] and _bb_hit(j, b))
    tot = sum(len(e) for _, e in LBM[m['i']]) // 2; step = max(1, tot // 3000)
    dd = {'l': [], 'c': []}
    for c, enc in LBM[m['i']]:
        pts = dec5(enc)
        if len(pts) < 2: continue
        q = pts[::step] + ([pts[-1]] if (len(pts) - 1) % step else [])
        s = 'M' + 'L'.join(f'{round(x)},{round(y)}' for x, y in (P(p[1], p[0]) for p in q))
        dd['c' if c == 'cami' else 'l'].append(s)
    lanes = (f'<path class="lane" d="{"".join(dd["l"])}"/>' if dd['l'] else '') + (f'<path class="lane cami" d="{"".join(dd["c"])}"/>' if dd['c'] else '')
    return f'<svg class="map" viewBox="0 0 {W} {H}" role="img" aria-label="{E(m["n"])}">{neigh}<path class="me" d="{geom_path(g, P)}"/>{lanes}</svg>'
MBB = []
for f in MS:
    g = f['geometry']; polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    xs = [x for pl in polys for x, _ in pl[0]]; ys = [y for pl in polys for _, y in pl[0]]
    MBB.append((min(xs), min(ys), max(xs), max(ys)))
def _bb_hit(j, b):
    a = MBB[j]; return not (a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3])
def route_pts(r):
    out = []
    for s in r['segs']:
        x = y = 0; p = s['p']
        for i in range(0, len(p), 2):
            x += p[i]; y += p[i + 1]; out.append((y / 1e5, x / 1e5))
    return out
def route_svg(r, W=900, H=640):
    pts = route_pts(r); la = [p[0] for p in pts]; lo = [p[1] for p in pts]
    b = (min(lo), min(la), max(lo), max(la)); dx = max(.15, (b[2] - b[0]) * .25); dy = max(.12, (b[3] - b[1]) * .25)
    b = fitb((b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy), W, H); P = projf(b, W, H, 0)
    step = max(1, len(pts) // 1800)
    mm = ''.join(f'<path class="mun" d="{geom_path(f["geometry"], P)}"/>' for j, f in enumerate(MS) if _bb_hit(j, b))
    a = P(pts[0][1], pts[0][0]); z = P(pts[-1][1], pts[-1][0])
    col = 'var(--pink)' if r['kind'] == 'gran' else 'var(--green)'
    return (f'<svg class="map" viewBox="0 0 {W} {H}" role="img" aria-label="{E(r["name"])}">{mm}<path class="rt" stroke="#fff" stroke-width="8" d="{poly_path(pts, P, step)}" style="stroke-width:8"/>'
            f'<path class="rt" style="stroke:{col}" d="{poly_path(pts, P, step)}"/><circle cx="{a[0]:.1f}" cy="{a[1]:.1f}" r="8" fill="#0f9358" stroke="#fff" stroke-width="3"/><circle cx="{z[0]:.1f}" cy="{z[1]:.1f}" r="8" fill="#0f1d26" stroke="#fff" stroke-width="3"/></svg>')
def prof_svg(r, W=900, H=150):
    pr = r.get('prof') or []
    if len(pr) < 3: return ''
    d = [p[0] for p in pr]; e = [p[1] for p in pr]; lo = min(e); hi = max(max(e), lo + 30); dm = d[-1] or 1
    X = lambda v: v / dm * W; Y = lambda v: H - 10 - (v - lo) / (hi - lo) * (H - 30)
    line = 'M' + 'L'.join(f'{X(a):.1f},{Y(b):.1f}' for a, b in zip(d, e))
    return f'<svg class="prof" viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img"><path d="{line}L{W},{H}L0,{H}Z" fill="color-mix(in srgb,var(--pink) 18%,transparent)"/><path d="{line}" fill="none" stroke="var(--pink)" stroke-width="2"/><text x="8" y="16" font-size="12" fill="currentColor">{round(hi)} m</text><text x="8" y="{H-14}" font-size="12" fill="currentColor">{round(lo)} m</text></svg>'

MAPCAP = {'ca': 'Carrils bici de {n} (blau) i camins i vies verdes (verd).', 'es': 'Carriles bici de {n} (azul) y caminos y vías verdes (verde).', 'en': 'Bike lanes in {n} (blue) and paths and greenways (green).'}
PDIR = {'ca': 'provincia', 'es': 'es/provincia', 'en': 'en/province'}
RKP = {'ca': 'ranquing-carril-bici.html', 'es': 'es/ranking-carril-bici.html', 'en': 'en/bike-lane-ranking.html'}
AMBP = {'ca': 'carril-bici-amb.html', 'es': 'es/carril-bici-amb.html', 'en': 'en/bike-lanes-barcelona-metropolitan-area.html'}
AMBN_ = {'ca': 'Carril bici a l’AMB', 'es': 'Carril bici en el AMB', 'en': 'Barcelona metro area'}
RDIR = {'ca': 'rutes', 'es': 'es/rutas', 'en': 'en/routes'}
MORE = {'ca': ('Més informació', 'Província de {p}', 'Rànquing de municipis', 'Rutes en bici per Catalunya'), 'es': ('Más información', 'Provincia de {p}', 'Ranking de municipios', 'Rutas en bici por Cataluña'), 'en': ('More', 'Province of {p}', 'Town ranking', 'Cycling routes in Catalonia')}
def morelinks(lg, up, pn):
    M_ = MORE[lg]
    return (f"<h2>{M_[0]}</h2><ul class='tags'><li><a href='{up}{PDIR[lg]}/{slug(pn)}.html'>{F(M_[1], p=pn)}</a></li><li><a href='{up}{RKP[lg]}'>{M_[2]}</a></li>"
            f"<li><a href='{up}{RDIR[lg]}/index.html'>{M_[3]}</a></li><li><a href='{up}{AMBP[lg]}'>{AMBN_[lg]}</a></li></ul>")
FTL = {'ca': ('Explora', 'Obre el mapa', 'Planificador de rutes', 'Rutes en bici', 'Rànquing de municipis', 'Tots els municipis', 'Províncies', 'Mapa dels carrils bici de Catalunya, fet amb dades obertes.'),
       'es': ('Explora', 'Abrir el mapa', 'Planificador de rutas', 'Rutas en bici', 'Ranking de municipios', 'Todos los municipios', 'Provincias', 'Mapa de los carriles bici de Cataluña, hecho con datos abiertos.'),
       'en': ('Explore', 'Open the map', 'Route planner', 'Cycling routes', 'Town ranking', 'All municipalities', 'Provinces', 'The bike lane map of Catalonia, built on open data.')}
PLNP = {'ca': 'planificador-rutes-bici.html', 'es': 'es/planificador-rutas-bici.html', 'en': 'en/bike-route-planner-barcelona.html'}
def footer_html(lg, up, hq, foot):
    f = FTL[lg]
    return (f"<footer><div class='fcols'><div><b class='fl'>Rodem</b><p>{f[7]}</p></div><div><b>{f[0]}</b><a href='{up}index.html{hq}#mapa'>{f[1]}</a><a href='{up}{PLNP[lg]}'>{f[2]}</a><a href='{up}{RDIR[lg]}/index.html'>{f[3]}</a>"
            f"<a href='{up}{RKP[lg]}'>{f[4]}</a><a href='{up}{AMBP[lg]}'>{AMBN_[lg]}</a><a href='{up}{pre(lg)}{L[lg]['mdir']}/index.html'>{f[5]}</a></div><div><b>{f[6]}</b>"
            + ''.join(f"<a href='{up}{PDIR[lg]}/{slug(p)}.html'>{p}</a>" for p in PROVN.values()) + f"</div></div><p class='fsrc'>{foot}</p></footer>")
CSS2 += """footer .fcols{display:grid;grid-template-columns:2fr 1fr 1fr;gap:24px;max-width:980px;margin:0 auto}footer .fcols b{display:block;color:var(--ink);margin-bottom:8px}footer .fcols a{display:block;color:var(--mute);text-decoration:none;padding:3px 0}footer .fcols a:hover{color:var(--ink)}footer .fl{font-size:20px}footer .fsrc{max-width:980px;margin:22px auto 0;font-size:13px}
@media(max-width:640px){footer .fcols{grid-template-columns:1fr 1fr}footer .fcols>div:first-child{grid-column:1/-1}}
header{position:sticky;top:0;z-index:5;backdrop-filter:blur(10px);background:color-mix(in srgb,var(--sea) 88%,transparent)}
main h2{scroll-margin-top:80px}table tr:hover td{background:var(--chip)}.cta{transition:transform .2s}.cta:hover{transform:translateY(-2px)}
"""
#---PART2---
RT = {
 'ca': dict(dir='rutes', idx='Rutes en bici per Catalunya', idxd='Grans rutes i vies verdes de Catalunya en bici: quilòmetres, desnivell, etapes i mapa de cada una.', len='Longitud', gain='Desnivell positiu', lvl='Nivell', srf='Superfície',
   stages='Etapes', st='Etapa', muns='Municipis per on passa', coms='Comarques', prof='Perfil d’altitud', open='Obre la ruta al mapa', gpx='Mapa interactiu, GPX i etapes a l’app',
   lv={'familia': 'Per a famílies', 'facil': 'Fàcil', 'mitja': 'Intermèdia'}, sf={'mixt': 'Mixta', 'terra': 'Terra i sauló', 'asfalt': 'Asfalt'},
   t='{n}: ruta en bici de {km} km · Rodem', d='{n} en bici: {km} km de {a} a {b}, {g} m de desnivell. Mapa, perfil, etapes i municipis per on passa.',
   q1='Quants quilòmetres té {n}?', a1='{n} fa {km} km, de {a} a {b}.', q2='Quin desnivell té {n}?', a2='Acumula uns {g} m de desnivell positiu.', q3='És apta per anar-hi amb nens?',
   a3y='Sí: és una ruta fàcil, amb pendents suaus, ideal per a famílies.', a3n='Té trams exigents; per anar amb nens, tria una etapa curta i plana.', kind={'gran': 'Gran ruta', 'verda': 'Via verda'},
   prov='Carril bici a la província de {p}', provd='{km} km de carril bici a la província de {p}: totes les comarques i els municipis amb més carril.', provl='La província de {p} té <b>{km} km de carril bici</b> en {nl} dels {nn} municipis.',
   rank='Els municipis amb més carril bici de Catalunya', rankd='Rànquing 2026 dels municipis de Catalunya amb més quilòmetres de carril bici, en total i per habitant.', rk1='Més quilòmetres', rk2='Més carril per habitant (més de 5.000 hab.)', rkl='Dades d’OpenStreetMap actualitzades el 21/11/2026. {nl} dels 947 municipis tenen carril bici.',
   mapcap='Carrils bici de {n} (blau) i camins i vies verdes (verd).', prv='Províncies'),
 'es': dict(dir='es/rutas', idx='Rutas en bici por Cataluña', idxd='Grandes rutas y vías verdes de Cataluña en bici: kilómetros, desnivel, etapas y mapa de cada una.', len='Longitud', gain='Desnivel positivo', lvl='Nivel', srf='Superficie',
   stages='Etapas', st='Etapa', muns='Municipios por los que pasa', coms='Comarcas', prof='Perfil de altitud', open='Abrir la ruta en el mapa', gpx='Mapa interactivo, GPX y etapas en la app',
   lv={'familia': 'Para familias', 'facil': 'Fácil', 'mitja': 'Intermedia'}, sf={'mixt': 'Mixta', 'terra': 'Tierra y sablón', 'asfalt': 'Asfalto'},
   t='{n}: ruta en bici de {km} km · Rodem', d='{n} en bici: {km} km de {a} a {b}, {g} m de desnivel. Mapa, perfil, etapas y municipios por los que pasa.',
   q1='¿Cuántos kilómetros tiene {n}?', a1='{n} tiene {km} km, de {a} a {b}.', q2='¿Qué desnivel tiene {n}?', a2='Acumula unos {g} m de desnivel positivo.', q3='¿Es apta para ir con niños?',
   a3y='Sí: es una ruta fácil, con pendientes suaves, ideal para familias.', a3n='Tiene tramos exigentes; para ir con niños, elige una etapa corta y llana.', kind={'gran': 'Gran ruta', 'verda': 'Vía verde'},
   prov='Carril bici en la provincia de {p}', provd='{km} km de carril bici en la provincia de {p}: todas las comarcas y los municipios con más carril.', provl='La provincia de {p} tiene <b>{km} km de carril bici</b> en {nl} de los {nn} municipios.',
   rank='Los municipios con más carril bici de Cataluña', rankd='Ranking 2026 de los municipios de Cataluña con más kilómetros de carril bici, en total y por habitante.', rk1='Más kilómetros', rk2='Más carril por habitante (más de 5.000 hab.)', rkl='Datos de OpenStreetMap actualizados el 21/11/2026. {nl} de los 947 municipios tienen carril bici.',
   mapcap='Carriles bici de {n} (azul) y caminos y vías verdes (verde).', prv='Provincias'),
 'en': dict(dir='en/routes', idx='Cycling routes in Catalonia', idxd='Long-distance routes and greenways in Catalonia by bike: distance, climbing, stages and a map of each.', len='Length', gain='Climbing', lvl='Level', srf='Surface',
   stages='Stages', st='Stage', muns='Towns along the way', coms='Comarques', prof='Elevation profile', open='Open the route on the map', gpx='Interactive map, GPX and stages in the app',
   lv={'familia': 'Family-friendly', 'facil': 'Easy', 'mitja': 'Intermediate'}, sf={'mixt': 'Mixed', 'terra': 'Gravel', 'asfalt': 'Tarmac'},
   t='{n}: {km} km cycling route · Rodem', d='{n} by bike: {km} km from {a} to {b}, {g} m of climbing. Map, elevation profile, stages and towns along the way.',
   q1='How long is {n}?', a1='{n} is {km} km long, from {a} to {b}.', q2='How much climbing is there on {n}?', a2='About {g} m of total climbing.', q3='Is it suitable for children?',
   a3y='Yes: it is an easy route with gentle gradients, ideal for families.', a3n='It has demanding sections; with children, choose a short, flat stage.', kind={'gran': 'Long-distance route', 'verda': 'Greenway'},
   prov='Bike lanes in the province of {p}', provd='{km} km of bike lanes in the province of {p}: every comarca and the towns with the most lanes.', provl='The province of {p} has <b>{km} km of bike lanes</b> in {nl} of its {nn} municipalities.',
   rank='The towns with the most bike lanes in Catalonia', rankd='2026 ranking of Catalan municipalities with the most kilometres of bike lanes, in total and per person.', rk1='Most kilometres', rk2='Most bike lane per person (over 5,000 people)', rkl='OpenStreetMap data updated 21/11/2026. {nl} of the 947 municipalities have bike lanes.',
   mapcap='Bike lanes in {n} (blue) and paths and greenways (green).', prv='Provinces'),
}
def rpath(lg, r): return f"{RT[lg]['dir']}/{r['id']}.html"
def rip(lg): return f"{RT[lg]['dir']}/index.html"
def ppath(lg, p): return f"{PDIR[lg]}/{slug(p)}.html"
EXTRA_CSS = CSS2
for lg in LGS:
    CUR[0] = lg; X = RT[lg]; T = L[lg]; hq = '' if lg == 'ca' else '?lang=' + lg
    dep = X['dir'].count('/') + 1; up = '../' * dep
    for r in DATA['routes']:
        kmv = r.get('kmcat') or r['km']; kw = dict(n=r['name'], km=km(kmv), a=r['from'], b=r['to'], g=n(r.get('gain') or 0))
        sub = (r.get('sub') or {}).get(lg, '')
        kv = (f"<div class='kv'><div><b>{km(kmv)} km</b><span>{X['len']}</span></div><div><b>{n(r['gain']) + ' m' if r.get('gain') else '–'}</b><span>{X['gain']}</span></div>"
              f"<div><b>{X['lv'].get(r['level'], r['level'])}</b><span>{X['lvl']}</span></div><div><b>{X['sf'].get(r['surface'], r['surface'])}</b><span>{X['srf']}</span></div></div>")
        stg = ''
        if len(r['segs']) > 1:
            stg = f"<h2>{X['stages']}</h2><table><tr><th>{X['st']}</th><th class='n'>Km</th><th class='n'>↑ m</th></tr>" + ''.join(f"<tr><td>{i + 1}. {E(s['l'])}</td><td class='n'>{km(s['km'])}</td><td class='n'>{n(s['g']) if s.get('g') is not None else '–'}</td></tr>" for i, s in enumerate(r['segs'])) + '</table>'
        mlinks = []
        for mn in r['muns']:
            mm = next((x for x in MUN if x['n'] == mn), None)
            mlinks.append(f"<li><a href='{up}{mpath(lg, mm)}'>{E(mn)}</a></li>" if mm else f"<li><span>{E(mn)}</span></li>")
        clinks = ''.join(f"<li><a href='{up}{cpath(lg, COMS[c])}'>{E(COMS[c]['nm'])}</a></li>" for c, _ in r['coms'] if c in COMS)
        faq = [(F(X['q1'], **kw), F(X['a1'], **kw)), (F(X['q2'], **kw), F(X['a2'], **kw)), (F(X['q3'], **kw), X['a3y'] if r['level'] in ('familia', 'facil') else X['a3n'])]
        others = ''.join(f"<a href='{o['id']}.html'><b>{E(o['name'])}</b><span>{km(o.get('kmcat') or o['km'])} km · {E(o['from'])} → {E(o['to'])}</span></a>" for o in DATA['routes'] if o['id'] != r['id'])
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='index.html'>{X['idx']}</a> › {E(r['name'])}</nav><p class='muted'>{X['kind'].get(r['kind'], '')}</p><h1>{E(r['name'])}</h1>"
                f"<p class='lead'>{E(sub)}. {E(r['from'])} → {E(r['to'])}.</p>{kv}{route_svg(r)}"
                f"<div class='cta'><p>{X['gpx']}</p><a class='btn pink' href='{up}index.html{hq}#ruta-{r['id']}'>{X['open']}</a></div>"
                + (f"<h2>{X['prof']}</h2>{prof_svg(r)}" if r.get('prof') else '') + stg
                + f"<h2>{X['coms']}</h2><ul class='tags'>{clinks}</ul><h2>{X['muns']}</h2><ul class='tags'>{''.join(mlinks)}</ul>"
                + ''.join(f'<h3>{E(q)}</h3><p>{E(a2)}</p>' for q, a2 in faq) + f"<h2>{X['idx']}</h2><div class='cards'>{others}</div>")
        ld = {'@context': 'https://schema.org', '@type': 'TouristTrip', 'name': r['name'], 'description': F(X['d'], **kw), 'touristType': 'Cyclists', 'url': f"{SITE}/{rpath(lg, r)}",
              'itinerary': {'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': s['l']} for i, s in enumerate(r['segs'])]}}
        page(lg, rpath(lg, r), {k: rpath(k, r) for k in LGS}, F(X['t'], **kw), F(X['d'], **kw), body, dep, faq, [('Rodem', ''), (X['idx'], rip(lg)), (r['name'], rpath(lg, r))], ld, f"og/ruta-{r['id']}.png")
        urls.append(f"{SITE}/{rpath(lg, r)}")
    cards = ''.join(f"<a href='{r['id']}.html'><b>{E(r['name'])}</b><span>{X['kind'].get(r['kind'], '')} · {km(r.get('kmcat') or r['km'])} km · {E(r['from'])} → {E(r['to'])}</span></a>" for r in DATA['routes'])
    page(lg, rip(lg), {k: rip(k) for k in LGS}, X['idx'] + ' · Rodem', X['idxd'], f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {X['idx']}</nav><h1>{X['idx']}</h1><p class='lead'>{X['idxd']}</p><div class='cards'>{cards}</div>", dep, None, [('Rodem', ''), (X['idx'], rip(lg))])
    urls.append(f"{SITE}/{rip(lg)}")
    # províncies
    dep2 = PDIR[lg].count('/') + 1; up2 = '../' * dep2
    for pl, pn in PROVN.items():
        P_ = S['prov'][pn]; ms = sorted([x for x in MUN if x['p'] == pl], key=lambda x: -x['km'])
        cs = sorted([C for C in COMS.values() if C.get('p') == pl], key=lambda C: -C['km'])
        kw = dict(p=pn, km=n(round(P_['km'])), nl=P_.get('nl', sum(1 for x in ms if x['km'] > 0)), nn=len(ms))
        body = (f"<nav class='bc'><a href='{up2}index.html{hq}'>Rodem</a> › {X['prv']} › {pn}</nav><h1>{F(X['prov'], **kw)}</h1><p class='lead'>{F(X['provl'], **kw)}</p>"
                f"<div class='cta'><p>{T['open']}</p><a class='btn pink' href='{up2}index.html{hq}#provincia-{slug(pn)}'>{T['open']}</a></div>"
                f"<h2>{X['coms']}</h2><table><tr><th>{T['com']}</th><th class='n'>Km</th><th class='n'>{T['kmhc']}</th></tr>" + ''.join(f"<tr><td><a href='{up2}{cpath(lg, C)}'>{E(C['nm'])}</a></td><td class='n'>{km(C['km'])}</td><td class='n'>{n(C['h'], 2)}</td></tr>" for C in cs) + '</table>'
                f"<h2>{T['muns']}</h2><table><tr><th>{T['mun']}</th><th class='n'>{T['habc']}</th><th class='n'>Km</th></tr>" + ''.join(f"<tr><td><a href='{up2}{mpath(lg, x)}'>{E(x['n'])}</a></td><td class='n'>{n(x['pob'])}</td><td class='n'>{km(x['km'])}</td></tr>" for x in ms[:40]) + '</table>'
                + f"<h2>{X['prv']}</h2><ul class='tags'>" + ''.join(f"<li><a href='{slug(o)}.html'>{o}</a></li>" for o in PROVN.values() if o != pn) + '</ul>')
        page(lg, ppath(lg, pn), {k: ppath(k, pn) for k in LGS}, F(X['prov'], **kw) + ' · Rodem', F(X['provd'], **kw), body, dep2, None, [('Rodem', ''), (pn, ppath(lg, pn))])
        urls.append(f"{SITE}/{ppath(lg, pn)}")
    # rànquing
    dep3 = RKP[lg].count('/'); up3 = '../' * dep3
    top = sorted(MUN, key=lambda x: -x['km'])[:50]; toph = sorted([x for x in MUN if x['pob'] > 5000], key=lambda x: -x['h'])[:50]
    tb = lambda L_, f: f"<table><tr><th>#</th><th>{T['mun']}</th><th>{T['com']}</th><th class='n'>{f}</th></tr>" + ''.join(f"<tr><td>{i + 1}</td><td><a href='{up3}{mpath(lg, x)}'>{E(x['n'])}</a></td><td>{E(COMS[x['c']]['nm'])}</td><td class='n'>{km(x['km']) if f == 'Km' else n(x['h'], 2)}</td></tr>" for i, x in enumerate(L_)) + '</table>'
    body = (f"<nav class='bc'><a href='{up3}index.html{hq}'>Rodem</a> › {X['rank']}</nav><h1>{X['rank']}</h1><p class='lead'>{F(X['rkl'], nl=nl)}</p>"
            f"<h2>{X['rk1']}</h2>{tb(top, 'Km')}<h2>{X['rk2']}</h2>{tb(toph, T['kmhc'])}<h2>{X['prv']}</h2><ul class='tags'>" + ''.join(f"<li><a href='{up3}{ppath(lg, o)}'>{o}</a></li>" for o in PROVN.values()) + '</ul>')
    page(lg, RKP[lg], dict(RKP), X['rank'] + ' (2026) · Rodem', X['rankd'], body, dep3, None, [('Rodem', ''), (X['rank'], RKP[lg])])
    urls.append(f"{SITE}/{RKP[lg]}")
