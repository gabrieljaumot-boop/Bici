#!/usr/bin/env python3
"""Genera pàgines estàtiques (SEO) per a cada municipi i comarca + sitemap.xml."""
import json, os, re, unicodedata, html, collections
D = '/home/claude/site/dist'
S = json.load(open(f'{D}/stats.json')); DATA = json.load(open(f'{D}/data.json')); OSM = json.load(open(f'{D}/osm.json'))
SITE = 'https://mapabicicatalunya.com'
PROVN = {'B': 'Barcelona', 'G': 'Girona', 'L': 'Lleida', 'T': 'Tarragona'}
def slug(s):
    s = unicodedata.normalize('NFD', s.lower().replace('’', "'")).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
CUR = ['ca']
def n(x, d=0):
    s = f'{x:,.{d}f}'
    if CUR[0] == 'en':
        if d and '.' in s: s = s.rstrip('0').rstrip('.')
        return s
    s = s.replace(',', 'X').replace('.', ',').replace('X', '.')
    if d and ',' in s: s = s.rstrip('0').rstrip(',')
    return s
def km(x): return n(x, 1 if x < 10 else 0)
E = html.escape
MUN = [dict(zip(['n','c','p','pob','a','km','kmt','comp','trams','h','d','rk','rh','rh5','seg','car','cam','lit','pav'], m), i=i) for i, m in enumerate(S['mun'])]
_DM = json.load(open(D + '/data.json'))['muns']
for _m in MUN: _m['x'], _m['y'] = _DM[_m['i']][2], _DM[_m['i']][3]
for m in MUN: m['s'] = slug(m['n'])
COMS = {c: dict(a, c=c, s=slug(a['nm'])) for c, a in S['com'].items()}
# carrers per municipi
streets = collections.defaultdict(lambda: collections.Counter())
for u in OSM['lanes']:
    if u[0] in ('comp', 'proj') or u[3] < 0: continue
    nm = OSM['names'][u[1]]
    if nm and not re.match(r'^(carril|via|vía|cami|camí|ciclovia|ciclovía)[ -]?bici(cleta)?$', nm.strip(), re.I): streets[u[3]][nm] += u[2]
routes_by_mun = collections.defaultdict(list)
for r in DATA['routes']:
    for mn in r['muns']: routes_by_mun[mn].append(r)
CSS = """@font-face{font-family:'Instrument Sans';font-weight:400;font-display:swap;src:url(../fonts/instrument-sans-latin-400-normal.woff2) format('woff2')}@font-face{font-family:'Instrument Sans';font-weight:600;font-display:swap;src:url(../fonts/instrument-sans-latin-600-normal.woff2) format('woff2')}@font-face{font-family:'Instrument Sans';font-weight:700;font-display:swap;src:url(../fonts/instrument-sans-latin-700-normal.woff2) format('woff2')}
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b151b);--sand:light-dark(#f6f3ec,#101e26);--sea:light-dark(#d4ecf3,#0d2632);--ink:light-dark(#0f1d26,#eaf2f4);--mute:light-dark(#566770,#9db1b8);--line:light-dark(#e6e2d6,#22363f);--pink:light-dark(#e3166f,#ff5c9f);--green:light-dark(#0f9358,#3ccf8e);--blue:light-dark(#2459e0,#6f9dff);--blue:light-dark(#2459e0,#6f9dff);--chip:light-dark(#f2f5f6,#182d37);--panel:light-dark(#fff,#10212a)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.6 "Instrument Sans",system-ui,sans-serif}a{color:inherit}
header{display:flex;align-items:center;gap:16px;padding:14px max(5vw,16px);background:var(--sea)}header a.logo{font-weight:700;font-size:21px;text-decoration:none;display:flex;gap:9px;align-items:center}header .btn{margin-left:auto}
.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;background:var(--ink);color:var(--bg);font-weight:600;text-decoration:none}.btn.pink{background:var(--pink);color:#fff}
main{max-width:980px;margin:0 auto;padding:36px max(5vw,16px) 60px}nav.bc{font-size:14px;color:var(--mute);margin-bottom:12px}nav.bc a{color:var(--mute)}
h1{font-size:clamp(32px,5vw,50px);line-height:1.05;letter-spacing:-.03em;margin:0 0 10px}h2{font-size:24px;letter-spacing:-.02em;margin:38px 0 12px}
.lead{font-size:19px;color:var(--mute);max-width:720px}.kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:24px 0}.kv div{background:var(--chip);border-radius:16px;padding:14px}.kv b{display:block;font-size:28px;letter-spacing:-.03em;line-height:1.1}.kv span{font-size:13.5px;color:var(--mute)}
@media(max-width:640px){.kv{grid-template-columns:repeat(2,minmax(0,1fr))}}
.bars{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 12px;align-items:center;font-size:15px}.bars .b{height:10px;border-radius:5px;background:var(--chip);overflow:hidden}.bars i{display:block;height:100%;background:var(--blue);border-radius:5px}.bars .v{font-weight:600;text-align:right;white-space:nowrap}
table{width:100%;border-collapse:collapse;font-size:15px}td,th{padding:9px 6px;border-bottom:1px solid var(--line);text-align:left}th{font-size:13px;color:var(--mute)}td.n,th.n{text-align:right;white-space:nowrap}
.cta{margin:36px 0;padding:26px;border-radius:22px;background:var(--sea);display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.cta p{margin:0;font-size:18px;font-weight:600}
.grid{columns:3 220px;column-gap:24px}.grid a{display:block;padding:4px 0;break-inside:avoid}.muted{color:var(--mute)}footer{padding:30px max(5vw,16px);font-size:14px;color:var(--mute);border-top:1px solid var(--line)}"""
CSS = CSS.replace("header .btn{margin-left:auto}", "header .lw{display:flex;flex-direction:column;line-height:1}header .lw small{font-size:11px;font-weight:600;color:var(--mute);letter-spacing:.01em;margin-top:2px}header .lsw{margin-left:auto;display:flex;gap:12px}header .lng{font-size:14px;font-weight:600;color:var(--mute)}@media(max-width:560px){header .lsw{gap:8px}header .lng{font-size:12.5px}}")
_EX = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_extra.py')).read().split('#---PART2---')
exec(_EX[0])
LOGO = '<svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="16" fill="currentColor"/><path d="M8 22.5c4.5-1 5.5-10 10-10s4.5 6.5 9 4.5" fill="none" stroke="#ff4f9a" stroke-width="3.4" stroke-linecap="round"/></svg>'
CF = {"Alta Ribagorça", "Anoia", "Cerdanya", "Conca de Barberà", "Garrotxa", "Noguera", "Osona", "Ribera d'Ebre", "Segarra", "Selva", "Terra Alta", "Val d'Aran"}


def art(nm, prep='', lg='ca', cap=False):
    pl = nm == 'Garrigues'; f = nm in CF; v = nm[0] in 'AEIOUÀÈÉÍÒÓÚH'
    if lg == 'en':
        r = ('in ' + nm) if prep == 'a' else nm
        return r[0].upper() + r[1:] if cap else r
    if lg == 'ca':
        a = 'les ' if pl else ('l’' if v else ('la ' if f else 'el '))
        if prep == 'a': r = 'al ' if a == 'el ' else 'a ' + a
        elif prep == 'de': r = 'del ' if a == 'el ' else 'de ' + a
        else: r = a
    else:
        a = 'las ' if pl else ('la ' if f else 'el ')
        if prep == 'a': r = 'en ' + a
        elif prep == 'de': r = 'del ' if a == 'el ' else 'de ' + a
        else: r = a
    r = r + nm
    return r[0].upper() + r[1:] if cap else r


def ordn(k, lg):
    if k is None: return '–'
    if lg == 'en': return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"
    return f"{k}a" if lg == 'ca' else f"{k}.ª"


L = {
    'ca': dict(mdir='municipis', cdir='comarques', open='Obre el mapa', all='Tots els municipis', muns='Municipis', km='km de carril bici', kmh='km per 1.000 hab.', pos='posició de {nl} a Catalunya', hab='habitants',
               foot='Dades de carrils: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> a partir d’OpenStreetMap (ODbL), actualització del 21/11/2026. Límits: ICGC/IGN.',
               types='Tipus de carril', tseg='Segregat', tcar='Carril pintat', tcam='Camí bici', tcomp='Compartit amb cotxes', lit='{l}% il·luminat · {p}% pavimentat.',
               cmp='Comparat amb la resta', cmpp='Km de carril per cada 1.000 habitants.', com='Comarca', prov='Província', cat='Catalunya',
               st='Carrers i vies amb més carril', via='Via', len='Longitud', routes='Rutes en bici que hi passen', others='Altres municipis {c}', mun='Municipi', kmc='Km', kmhc='Km / 1.000 hab.', habc='Habitants',
               seemap='Mira cada tram de {n} al mapa', h1m='Carril bici a {n}', h1c='Carril bici {c}', exp='Explora {c} al mapa', allm='Tots els municipis', more='més', less='menys',
               descm='{n} té {km} km de carril bici ({h} km per cada 1.000 habitants), {rk} posició de Catalunya. Mapa, carrers i comparació amb la comarca.',
               leadm='{n} ({c}) té <b>{km} km de carril bici</b> repartits en {tr} trams. Són {h} km per cada 1.000 habitants, {mc} que la mitjana {cd} ({ch}) i {mt} que la de Catalunya ({th}).',
               desc0='{n} encara no té carril bici mapat a OpenStreetMap. Mira els municipis veïns {cd} amb carril i les rutes en bici properes.',
               lead0='{n} ({c}, {pob} habitants) encara no té cap tram de carril bici mapat a OpenStreetMap. {ca}, {nl} dels {nn} municipis en tenen.',
               q1='Quants quilòmetres de carril bici té {n}?', a1='{n} té {km} km de carril bici segons OpenStreetMap (novembre de 2026).',
               q2='{n} té més carril bici per habitant que la mitjana?', a2='{n} té {h} km per cada 1.000 habitants; la mitjana de Catalunya és {th}.',
               titm='Carril bici a {n}: {km} km · Rodem', titc='Carril bici {c}: {km} km · Rodem',
               leadc='{C} té <b>{km} km de carril bici</b>: {h} km per cada 1.000 habitants. {nl} dels {nn} municipis en tenen, i hi viu el {cov}% de la població. És la {rk} comarca de Catalunya en quilòmetres.',
               descc='{C} té {km} km de carril bici en {nl} dels {nn} municipis. Rànquing de tots els municipis.', kmcar='km de carril', mcar='municipis amb carril',
               idxh='Carril bici a tots els municipis de Catalunya', idxl='{km} km de carril bici en {nl} dels 947 municipis. Tria una comarca o un municipi.', idxd='Quilòmetres de carril bici dels 947 municipis i 43 comarques de Catalunya.', other='Castellano', locale='ca_ES', goto='Planifica una ruta en bici fins a {n} pels carrers més tranquils', plan='Com hi vaig?'),
    'es': dict(mdir='municipios', cdir='comarcas', open='Abrir el mapa', all='Todos los municipios', muns='Municipios', km='km de carril bici', kmh='km por 1.000 hab.', pos='posición de {nl} en Cataluña', hab='habitantes',
               foot='Datos de carriles: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> a partir de OpenStreetMap (ODbL), actualización del 21/11/2026. Límites: ICGC/IGN.',
               types='Tipos de carril', tseg='Segregado', tcar='Carril pintado', tcam='Camino bici', tcomp='Compartido con coches', lit='{l}% iluminado · {p}% pavimentado.',
               cmp='Comparado con el resto', cmpp='Km de carril por cada 1.000 habitantes.', com='Comarca', prov='Provincia', cat='Cataluña',
               st='Calles y vías con más carril', via='Vía', len='Longitud', routes='Rutas en bici que pasan por aquí', others='Otros municipios {c}', mun='Municipio', kmc='Km', kmhc='Km / 1.000 hab.', habc='Habitantes',
               seemap='Mira cada tramo de {n} en el mapa', h1m='Carril bici en {n}', h1c='Carril bici {c}', exp='Explora {c} en el mapa', allm='Todos los municipios', more='más', less='menos',
               descm='{n} tiene {km} km de carril bici ({h} km por cada 1.000 habitantes), {rk} posición de Cataluña. Mapa, calles y comparación con la comarca.',
               leadm='{n} ({c}) tiene <b>{km} km de carril bici</b> repartidos en {tr} tramos. Son {h} km por cada 1.000 habitantes, {mc} que la media {cd} ({ch}) y {mt} que la de Cataluña ({th}).',
               desc0='{n} todavía no tiene carril bici mapeado en OpenStreetMap. Mira los municipios vecinos {cd} con carril y las rutas en bici cercanas.',
               lead0='{n} ({c}, {pob} habitantes) todavía no tiene ningún tramo de carril bici mapeado en OpenStreetMap. {ca}, {nl} de los {nn} municipios tienen.',
               q1='¿Cuántos kilómetros de carril bici tiene {n}?', a1='{n} tiene {km} km de carril bici según OpenStreetMap (noviembre de 2026).',
               q2='¿{n} tiene más carril bici por habitante que la media?', a2='{n} tiene {h} km por cada 1.000 habitantes; la media de Cataluña es {th}.',
               titm='Carril bici en {n}: {km} km · Rodem', titc='Carril bici {c}: {km} km · Rodem',
               leadc='{C} tiene <b>{km} km de carril bici</b>: {h} km por cada 1.000 habitantes. {nl} de los {nn} municipios tienen, y en ellos vive el {cov}% de la población. Es la {rk} comarca de Cataluña en kilómetros.',
               descc='{C} tiene {km} km de carril bici en {nl} de los {nn} municipios. Ranking de todos los municipios.', kmcar='km de carril', mcar='municipios con carril',
               idxh='Carril bici en todos los municipios de Cataluña', idxl='{km} km de carril bici en {nl} de los 947 municipios. Elige una comarca o un municipio.', idxd='Kilómetros de carril bici de los 947 municipios y 43 comarcas de Cataluña.', other='Català', locale='es_ES', goto='Planifica una ruta en bici hasta {n} por las calles más tranquilas', plan='¿Cómo llego?'),
}


L['en'] = dict(mdir='municipalities', cdir='comarques', open='Open the map', all='All municipalities', muns='Municipalities', km='km of bike lanes', kmh='km per 1,000 people', pos='rank out of {nl} in Catalonia', hab='inhabitants',
    foot='Bike lane data: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> from OpenStreetMap (ODbL), updated 21/11/2026. Boundaries: ICGC/IGN.',
    types='Lane types', tseg='Segregated', tcar='Painted lane', tcam='Bike path', tcomp='Shared with cars', lit='{l}% lit · {p}% paved.',
    cmp='How it compares', cmpp='Km of bike lane per 1,000 inhabitants.', com='Comarca', prov='Province', cat='Catalonia',
    st='Streets with the most bike lanes', via='Street', len='Length', routes='Cycle routes through here', others='Other towns in {c}', mun='Municipality', kmc='Km', kmhc='Km / 1,000 people', habc='Inhabitants',
    seemap='See every stretch in {n} on the map', h1m='Bike lanes in {n}', h1c='Bike lanes {c}', exp='Explore {c} on the map', allm='All municipalities', more='more', less='less',
    descm='{n} has {km} km of bike lanes ({h} km per 1,000 inhabitants), ranked {rk} in Catalonia. Map, streets and comparison with its comarca.',
    leadm='{n} ({c}) has <b>{km} km of bike lanes</b> across {tr} sections. That is {h} km per 1,000 inhabitants, {mc} than the {cd} average ({ch}) and {mt} than Catalonia’s ({th}).',
    desc0='{n} has no bike lanes mapped on OpenStreetMap yet. See nearby towns in {cd} with bike lanes and nearby cycle routes.',
    lead0='{n} ({c}, {pob} inhabitants) has no bike lane mapped on OpenStreetMap yet. {ca}, {nl} of the {nn} municipalities have one.',
    q1='How many kilometres of bike lanes does {n} have?', a1='{n} has {km} km of bike lanes according to OpenStreetMap (November 2026).',
    q2='Does {n} have more bike lanes per person than average?', a2='{n} has {h} km per 1,000 inhabitants; the Catalan average is {th}.',
    titm='Bike lanes in {n}: {km} km · Rodem', titc='Bike lanes {c}: {km} km · Rodem',
    leadc='{C} has <b>{km} km of bike lanes</b>: {h} km per 1,000 inhabitants. {nl} of its {nn} municipalities have them, home to {cov}% of the population. It ranks {rk} among Catalonia’s comarques by length.',
    descc='{C} has {km} km of bike lanes in {nl} of its {nn} municipalities. Ranking of every town.', kmcar='km of lanes', mcar='towns with lanes',
    idxh='Bike lanes in every municipality of Catalonia', idxl='{km} km of bike lanes in {nl} of the 947 municipalities. Pick a comarca or a town.', idxd='Kilometres of bike lanes in all 947 municipalities and 43 comarques of Catalonia.',
    other='English', locale='en_GB', goto='Plan a bike route to {n} along the quietest streets', plan='How do I get there?')


def F(s, **k):
    for a, b in k.items(): s = s.replace('{' + a + '}', str(b))
    return s


def page(lg, path, alt, title, desc, body, depth, faq=None, crumbs=None, extra=None, og=None):
    up = '../' * depth; T = L[lg]
    title = title.replace(' · Rodem', ' | Mapa bici Catalunya')
    ld = [extra] if extra else []
    if faq: ld.append({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]})
    if crumbs: ld.append({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': nm, 'item': f'{SITE}/{u}'} for i, (nm, u) in enumerate(crumbs)]})
    lds = ''.join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False).replace('<', '\\u003c') + '</script>' for x in ld)
    alt = dict(alt); alt[lg] = path; PATHALT[path] = alt
    hl = ''.join(f'<link rel="alternate" hreflang="{k}" href="{SITE}/{v}">' for k, v in alt.items()) + f'<link rel="alternate" hreflang="x-default" href="{SITE}/{alt["ca"]}">'
    LN = {'ca': 'Català', 'es': 'Castellano', 'en': 'English'}
    lsw = ''.join(f'<a class="lng" href="{up}{v}" hreflang="{k}">{LN[k]}</a>' for k, v in alt.items() if k != lg)
    hq = '' if lg == 'ca' else '?lang=' + lg
    alld = up + pre(lg) + T['mdir'] + '/index.html'
    h = (f'<!DOCTYPE html><html lang="{lg}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>'
         f'<meta name="description" content="{E(desc)}"><link rel="canonical" href="{SITE}/{path}">{hl}<meta property="og:type" content="website"><meta property="og:locale" content="{T["locale"]}">'
         f'<meta property="og:site_name" content="Rodem · Mapa bici Catalunya"><meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{SITE}/{path}">'
         f'<meta property="og:image" content="{SITE}/{og or 'og.png'}"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d4ecf3"><link rel="icon" href="{up}icon.svg">'
         f'<link rel="apple-touch-icon" href="{up}apple-touch-icon.png"><link rel="preload" href="{up}fonts/instrument-sans-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>'
         f'<style>{(CSS + CSS2).replace("../fonts/", up + "fonts/")}</style>{lds}</head>\n'
         f'<body><header><a class="logo" href="{up}index.html{hq}">{LOGO}<span class="lw">Rodem<small>Mapa bici Catalunya</small></span></a><span class="lsw">{lsw}</span>'
         f'<a class="btn" href="{up}index.html{hq}#mapa">{T["open"]}</a></header><main>{body}</main>\n'
         + footer_html(lg, up, hq, T["foot"]) + '</body></html>')
    h = h.replace(f'{up}index.html?lang=es', f'{up}castellano.html').replace(f'{up}index.html?lang=en', f'{up}english.html')
    os.makedirs(os.path.dirname(f'{D}/{path}'), exist_ok=True)
    open(f'{D}/{path}', 'w').write(h)


urls = [f'{SITE}/', f'{SITE}/castellano.html', f'{SITE}/english.html']
PATHALT = {}
for _p in ('', 'castellano.html', 'english.html'): PATHALT[_p] = {'ca': '', 'es': 'castellano.html', 'en': 'english.html'}
nl = S['tot']['nl']; TH = n(S['tot']['h'], 2)
def pre(lg): return '' if lg == 'ca' else lg + '/'
def mpath(lg, m): return f"{pre(lg)}{L[lg]['mdir']}/{m['s']}.html"
def cpath(lg, C): return f"{pre(lg)}{L[lg]['cdir']}/{C['s']}.html"
def ipath(lg): return f"{pre(lg)}{L[lg]['mdir']}/index.html"
LGS = ('ca', 'es', 'en')
def oth(lg): return [x for x in LGS if x != lg]


for lg in LGS:
    CUR[0] = lg; TH = n(S['tot']['h'], 2)
    T = L[lg]; dep = 1 if lg == 'ca' else 2; up = '../' * dep; hq = '' if lg == 'ca' else '?lang=' + lg
    for m in MUN:
        C = COMS[m['c']]; P = S['prov'][PROVN[m['p']]]
        kw = dict(n=m['n'], km=km(m['km']), h=n(m['h'], 2), rk=ordn(m['rk'], lg), c=E(C['nm']), cd=art(C['nm'], 'de', lg), tr=n(m['trams']), ch=n(C['h'], 2), th=TH, pob=n(m['pob']),
                  ca=art(C['nm'], 'a', lg, True), nl=C['nl'], nn=C['n'], mc=T['more'] if m['h'] > C['h'] else T['less'], mt=T['more'] if m['h'] > S['tot']['h'] else T['less'])
        if m['km'] > 0: desc = F(T['descm'], **kw); lead = F(T['leadm'], **kw)
        else: desc = F(T['desc0'], **kw); lead = F(T['lead0'], **kw)
        kv = (f"<div class='kv'><div><b>{km(m['km'])}</b><span>{T['km']}</span></div><div><b>{n(m['h'], 2)}</b><span>{T['kmh']}</span></div>"
              f"<div><b>{ordn(m['rk'], lg) if m['rk'] else '–'}</b><span>{F(T['pos'], nl=nl)}</span></div><div><b>{n(m['pob'])}</b><span>{T['hab']}</span></div></div>")
        types = ''
        if m['seg'] + m['car'] + m['cam'] > 0:
            rows = [(T['tseg'], m['seg']), (T['tcar'], m['car']), (T['tcam'], m['cam']), (T['tcomp'], m['comp'])]
            mx = max(v for _, v in rows) or 1
            types = (f"<h2>{T['types']}</h2><div class='bars'>" + ''.join(f"<span>{l}</span><span class='b'><i style='width:{v / mx * 100:.0f}%'></i></span><span class='v'>{km(v)} km</span>" for l, v in rows if v > 0)
                     + f"</div><p class='muted'>{F(T['lit'], l=m['lit'], p=m['pav'])}</p>")
        cmpv = [(m['n'], m['h']), (f"{T['com']} · {C['nm']}", C['h']), (f"{T['prov']} · {PROVN[m['p']]}", P['h']), (T['cat'], S['tot']['h'])]
        mx = max(v for _, v in cmpv) or 1
        cmp = f"<h2>{T['cmp']}</h2><p class='muted'>{T['cmpp']}</p><div class='bars'>" + ''.join(f"<span>{E(l)}</span><span class='b'><i style='width:{v / mx * 100:.0f}%'></i></span><span class='v'>{n(v, 2)}</span>" for l, v in cmpv) + '</div>'
        st = streets[m['i']].most_common(10)
        sth = (f"<h2>{T['st']}</h2><table><tr><th>{T['via']}</th><th class='n'>{T['len']}</th></tr>" + ''.join(f"<tr><td>{E(k)}</td><td class='n'>{km(v / 1000) + ' km' if v >= 1000 else n(v) + ' m'}</td></tr>" for k, v in st) + '</table>') if st else ''
        rs = routes_by_mun.get(m['n'], [])
        rth = (f"<h2>{T['routes']}</h2><ul>" + ''.join(f"<li><a href='{up}index.html{hq}#ruta-{r['id']}'>{E(r['name'])}</a> · {n(r['kmcat'])} km</li>" for r in rs) + '</ul>') if rs else ''
        neigh = sorted([x for x in MUN if x['c'] == m['c'] and x['i'] != m['i']], key=lambda x: -x['km'])
        nh = (f"<h2>{F(T['others'], c=E(art(C['nm'], 'de', lg)))}</h2><table><tr><th>{T['mun']}</th><th class='n'>{T['kmc']}</th><th class='n'>{T['kmhc']}</th></tr>"
              + ''.join(f"<tr><td><a href='{x['s']}.html'>{E(x['n'])}</a></td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td></tr>" for x in neigh[:15]) + '</table>')
        faq = [(F(T['q1'], **kw), F(T['a1'], **kw)), (F(T['q2'], **kw), F(T['a2'], **kw))]
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='index.html'>{T['muns']}</a> › <a href='{up}{cpath(lg, C)}'>{E(C['nm'])}</a></nav>"
                f"<h1>{E(F(T['h1m'], n=m['n']))}</h1><p class='lead'>{lead}</p>{kv}"
                f"<figure style='margin:0'>{mun_svg(m)}<figcaption class='muted' style='font-size:13.5px'>{E(F(MAPCAP[lg], n=m['n']))}</figcaption></figure>"
                f"<div class='cta'><p>{E(F(T['seemap'], n=m['n']))}</p><a class='btn pink' href='{up}index.html{hq}#municipi-{m['i']}'>{T['open']}</a></div>"
                f"<div class='cta' style='background:#dff4f6'><p>{E(F(T['goto'], n=m['n']))}</p><a class='btn' href='{up}index.html{hq}#planifica//{m['y']:.5f},{m['x']:.5f}/segur'>{T['plan']}</a></div>{types}{cmp}{sth}{rth}{nh}{morelinks(lg, up, PROVN[m['p']])}")
        page(lg, mpath(lg, m), {k: mpath(k, m) for k in LGS}, F(T['titm'], **kw), desc, body, dep, faq, [('Rodem', ''), (T['muns'], ipath(lg)), (C['nm'], cpath(lg, C)), (m['n'], mpath(lg, m))], {'@context': 'https://schema.org', '@type': 'City', 'name': m['n'], 'containedInPlace': {'@type': 'AdministrativeArea', 'name': C['nm']}, 'geo': {'@type': 'GeoCoordinates', 'latitude': round(m['y'], 5), 'longitude': round(m['x'], 5)}, 'url': f'{SITE}/{mpath(lg, m)}'})
        urls.append(f"{SITE}/{mpath(lg, m)}")
    for c, C in COMS.items():
        ms = sorted([x for x in MUN if x['c'] == c], key=lambda x: (-x['km'], -x['pob']))
        kw = dict(C=E(art(C['nm'], '', lg, True)), km=km(C['km']), h=n(C['h'], 2), nl=C['nl'], nn=C['n'], cov=n(C['cov']), rk=ordn(C['rk'], lg), c=E(art(C['nm'], 'a', lg)))
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='{up}{ipath(lg)}'>{T['muns']}</a> › {E(C['nm'])}</nav><h1>{F(T['h1c'], c=kw['c'])}</h1>"
                f"<p class='lead'>{F(T['leadc'], **kw)}</p>"
                f"<div class='kv'><div><b>{km(C['km'])}</b><span>{T['kmcar']}</span></div><div><b>{n(C['h'], 2)}</b><span>{T['kmh']}</span></div><div><b>{C['nl']}/{C['n']}</b><span>{T['mcar']}</span></div><div><b>{n(C['pob'])}</b><span>{T['hab']}</span></div></div>"
                f"<div class='cta'><p>{F(T['exp'], c=E(art(C['nm'], '', lg)))}</p><a class='btn pink' href='{up}index.html{hq}#comarca-{c}'>{T['open']}</a></div>"
                f"<h2>{T['allm']}</h2><table><tr><th>{T['mun']}</th><th class='n'>{T['habc']}</th><th class='n'>{T['kmc']}</th><th class='n'>{T['kmhc']}</th></tr>"
                + ''.join(f"<tr><td><a href='{up}{mpath(lg, x)}'>{E(x['n'])}</a></td><td class='n'>{n(x['pob'])}</td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td></tr>" for x in ms) + '</table>' + (morelinks(lg, up, PROVN[C['p']]) if C.get('p') in PROVN else ''))
        page(lg, cpath(lg, C), {k: cpath(k, C) for k in LGS}, F(T['titc'], c=art(C['nm'], 'a', lg), km=km(C['km'])), F(T['descc'], **dict(kw, C=art(C['nm'], '', lg, True))), body, dep, None,
             [('Rodem', ''), (T['muns'], ipath(lg)), (C['nm'], cpath(lg, C))])
        urls.append(f"{SITE}/{cpath(lg, C)}")
    byc = sorted(COMS.values(), key=lambda C: C['nm'])
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {T['muns']}</nav><h1>{T['idxh']}</h1><p class='lead'>{F(T['idxl'], km=n(S['tot']['km']), nl=nl)}</p>"
            + ''.join(f"<h2><a href='{up}{cpath(lg, C)}'>{E(C['nm'])}</a> <span class='muted' style='font-size:16px'>· {km(C['km'])} km</span></h2><div class='grid'>"
                      + ''.join(f"<a href='{x['s']}.html'>{E(x['n'])} <span class='muted'>{km(x['km'])} km</span></a>" for x in sorted([x for x in MUN if x['c'] == C['c']], key=lambda x: x['n'])) + '</div>' for C in byc))
    page(lg, ipath(lg), {k: ipath(k) for k in LGS}, T['idxh'] + ' · Rodem', T['idxd'], body, dep, None, [('Rodem', ''), (T['muns'], ipath(lg))])
    urls.append(f"{SITE}/{ipath(lg)}")

# ---------- pàgines especials: AMB i planificador ----------
AMBN = "Badalona|Badia del Vallès|Barberà del Vallès|Barcelona|Begues|Castellbisbal|Castelldefels|Cerdanyola del Vallès|Cervelló|Corbera de Llobregat|Cornellà de Llobregat|Papiol|Prat de Llobregat|Esplugues de Llobregat|Gavà|Hospitalet de Llobregat|Palma de Cervelló|Molins de Rei|Montcada i Reixac|Montgat|Pallejà|Ripollet|Sant Adrià de Besòs|Sant Andreu de la Barca|Sant Boi de Llobregat|Sant Climent de Llobregat|Sant Cugat del Vallès|Sant Feliu de Llobregat|Sant Joan Despí|Sant Just Desvern|Sant Vicenç dels Horts|Santa Coloma de Cervelló|Santa Coloma de Gramenet|Tiana|Torrelles de Llobregat|Viladecans".split('|')
AM = []
for nm in AMBN:
    ex = [x for x in MUN if x['n'] == nm]
    AM += ex if ex else [x for x in MUN if x['n'].endswith(' ' + nm) or x['n'].endswith("'" + nm)][:1]
AM.sort(key=lambda x: -x['km'])
akm = sum(x['km'] for x in AM); apob = sum(x['pob'] for x in AM); anl = sum(1 for x in AM if x['km'] > 0)
SP = {
 'ca': dict(path='carril-bici-amb.html', alt='es/carril-bici-amb.html', t='Carril bici a l’Àrea Metropolitana de Barcelona (AMB): {km} km · Rodem',
   d='Els {km} km de carril bici dels 36 municipis de l’AMB, municipi per municipi, i un planificador de rutes per carrils bici i zones pacificades.',
   h1='Carril bici a l’Àrea Metropolitana de Barcelona',
   lead='Els 36 municipis de l’AMB sumen <b>{km} km de carril bici</b> per a {pob} habitants: {h} km per cada 1.000 habitants. {nl} dels 36 municipis en tenen.',
   cta='Planifica una ruta per l’AMB pels carrers més tranquils', ctab='Planifica una ruta', tab='Tots els municipis de l’AMB', m='Municipi', k='Km', kh='Km / 1.000 hab.', hb='Habitants', rk='Posició a Catalunya',
   p1h='Com moure’s en bici per l’AMB', p1='La xarxa metropolitana combina els carrils bici urbans, l’eix del Llobregat, el Besòs i els carrils interurbans de la Bicivia. Amb el planificador de Rodem pots anar de qualsevol punt a qualsevol altre de l’àrea metropolitana passant pel màxim de carrils bici i zones 30, superilles i carrers de vianants.'),
 'es': dict(path='es/carril-bici-amb.html', alt='carril-bici-amb.html', t='Carril bici en el Área Metropolitana de Barcelona (AMB): {km} km · Rodem',
   d='Los {km} km de carril bici de los 36 municipios del AMB, municipio por municipio, y un planificador de rutas por carriles bici y zonas pacificadas.',
   h1='Carril bici en el Área Metropolitana de Barcelona',
   lead='Los 36 municipios del AMB suman <b>{km} km de carril bici</b> para {pob} habitantes: {h} km por cada 1.000 habitantes. {nl} de los 36 municipios tienen.',
   cta='Planifica una ruta por el AMB por las calles más tranquilas', ctab='Planifica una ruta', tab='Todos los municipios del AMB', m='Municipio', k='Km', kh='Km / 1.000 hab.', hb='Habitantes', rk='Posición en Cataluña',
   p1h='Cómo moverse en bici por el AMB', p1='La red metropolitana combina los carriles bici urbanos, el eje del Llobregat, el Besòs y los carriles interurbanos de la Bicivia. Con el planificador de Rodem puedes ir de cualquier punto a cualquier otro del área metropolitana pasando por el máximo de carriles bici y zonas 30, supermanzanas y calles peatonales.'),
}
PP = {
 'ca': dict(path='planificador-rutes-bici.html', alt='es/planificador-rutas-bici.html', t='Planificador de rutes en bici per Barcelona i Catalunya · Rodem',
   d='Calcula la ruta en bici més segura: per carrils bici, zones 30, superilles i carrers tranquils. Indicacions pas a pas, navegació amb GPS, perfil d’altitud i GPX. Gratis.',
   h1='Planificador de rutes en bici', lead='Digues d’on surts i on vas: Rodem busca el camí que passa per més carrils bici i zones pacificades i evita les vies amb molt trànsit.',
   f=['<b>Tres perfils</b>: més segura, equilibrada o més directa.', '<b>Navegació amb GPS</b> i indicacions per veu, que es recalculen si et desvies.', '<b>Quant fas per cada tipus de via</b>: carril bici, zona pacificada, carrer tranquil o amb trànsit.', '<b>Perfil d’altitud</b>, calories i CO₂ estalviat.', '<b>Parades</b>, Casa i Feina desats i rutes recents.', '<b>Aparcaments de bici</b> i Bicing a prop del destí.', '<b>Funciona sense connexió</b> un cop has fet servir una zona.'],
   q=[('Quina ruta tria el planificador?', 'Prioritza els carrils bici exclusius, després els carrils a la calçada, els carrers de prioritat invertida i superilles, les zones 30 i els carrers de vianants, i evita les vies principals amb molt trànsit. Respecta els sentits únics.'), ('És gratis?', 'Sí. Rodem és gratuït, sense registre i sense publicitat.'), ('D’on surten les dades?', 'Dels carrers d’OpenStreetMap (ODbL) i dels carrils bici de carrilbici.opendata.cat.')],
   ctab='Obre el planificador', qh='Preguntes freqüents', fh='Què pots fer'),
 'es': dict(path='es/planificador-rutas-bici.html', alt='planificador-rutes-bici.html', t='Planificador de rutas en bici por Barcelona y Cataluña · Rodem',
   d='Calcula la ruta en bici más segura: por carriles bici, zonas 30, supermanzanas y calles tranquilas. Indicaciones paso a paso, navegación con GPS, perfil de altitud y GPX. Gratis.',
   h1='Planificador de rutas en bici', lead='Dinos de dónde sales y adónde vas: Rodem busca el camino que pasa por más carriles bici y zonas pacificadas y evita las vías con mucho tráfico.',
   f=['<b>Tres perfiles</b>: más segura, equilibrada o más directa.', '<b>Navegación con GPS</b> e indicaciones por voz, que se recalculan si te desvías.', '<b>Cuánto haces por cada tipo de vía</b>: carril bici, zona pacificada, calle tranquila o con tráfico.', '<b>Perfil de altitud</b>, calorías y CO₂ ahorrado.', '<b>Paradas</b>, Casa y Trabajo guardados y rutas recientes.', '<b>Aparcamientos de bici</b> y Bicing cerca del destino.', '<b>Funciona sin conexión</b> una vez has usado una zona.'],
   q=[('¿Qué ruta elige el planificador?', 'Prioriza los carriles bici exclusivos, después los carriles en la calzada, las calles de prioridad invertida y supermanzanas, las zonas 30 y las calles peatonales, y evita las vías principales con mucho tráfico. Respeta los sentidos únicos.'), ('¿Es gratis?', 'Sí. Rodem es gratuito, sin registro y sin publicidad.'), ('¿De dónde salen los datos?', 'De las calles de OpenStreetMap (ODbL) y de los carriles bici de carrilbici.opendata.cat.')],
   ctab='Abrir el planificador', qh='Preguntas frecuentes', fh='Qué puedes hacer'),
}

SP['en'] = dict(path='en/bike-lanes-barcelona-metropolitan-area.html', t='Bike lanes in the Barcelona Metropolitan Area (AMB): {km} km · Rodem',
   d='All {km} km of bike lanes in the 36 municipalities of the Barcelona Metropolitan Area, town by town, plus a route planner along bike lanes and traffic-calmed streets.',
   h1='Bike lanes in the Barcelona Metropolitan Area',
   lead='The 36 municipalities of the AMB have <b>{km} km of bike lanes</b> for {pob} inhabitants: {h} km per 1,000 people. {nl} of the 36 have bike lanes.',
   cta='Plan a route across the Barcelona area along the quietest streets', ctab='Plan a route', tab='Every municipality in the AMB', m='Municipality', k='Km', kh='Km / 1,000 people', hb='Inhabitants', rk='Rank in Catalonia',
   p1h='Getting around the Barcelona area by bike', p1='The metropolitan network combines city bike lanes, the Llobregat and Besòs river paths and the inter-town Bicivia lanes. With Rodem’s planner you can ride from anywhere to anywhere in the metropolitan area on as many bike lanes, 30 km/h zones, superblocks and pedestrian streets as possible.')
PP['en'] = dict(path='en/bike-route-planner-barcelona.html', t='Bike route planner for Barcelona and Catalonia · Rodem',
   d='Find the safest bike route: along bike lanes, 30 km/h zones, superblocks and quiet streets. Turn-by-turn directions, GPS navigation, elevation profile and GPX. Free.',
   h1='Bike route planner', lead='Tell us where you start and where you’re going: Rodem finds the way with the most bike lanes and calmed streets and avoids busy roads.',
   f=['<b>Three profiles</b>: safest, balanced or most direct.', '<b>GPS navigation</b> with voice directions that reroute if you go off course.', '<b>How much of each type of street</b>: bike lane, calmed zone, quiet street or busy road.', '<b>Elevation profile</b>, calories and CO₂ saved.', '<b>Stops</b>, saved Home and Work, and recent routes.', '<b>Bike parking</b> and bike share near your destination.', '<b>Works offline</b> once you have used an area.'],
   q=[('Which route does the planner choose?', 'It favours dedicated bike lanes, then on-road lanes, shared-surface streets and superblocks, 30 km/h zones and pedestrian streets, and avoids busy main roads. It respects one-way streets.'), ('Is it free?', 'Yes. Rodem is free, with no sign-up and no ads.'), ('Where does the data come from?', 'Streets from OpenStreetMap (ODbL) and bike lanes from carrilbici.opendata.cat.')],
   ctab='Open the planner', qh='Frequently asked questions', fh='What you can do')
for lg in LGS:
    CUR[0] = lg
    T = L[lg]; X = SP[lg]; dep = 0 if lg == 'ca' else 1; up = '../' * dep; hq = '' if lg == 'ca' else '?lang=' + lg
    kw = dict(km=n(round(akm)), pob=n(apob), h=n(akm / apob * 1000, 2), nl=anl)
    rows = ''.join(f"<tr><td><a href='{up}{mpath(lg, x)}'>{E(x['n'])}</a></td><td class='n'>{n(x['pob'])}</td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td><td class='n'>{ordn(x['rk'], lg) if x['rk'] else '–'}</td></tr>" for x in AM)
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › AMB</nav><h1>{X['h1']}</h1><p class='lead'>{F(X['lead'], **kw)}</p>"
            f"<div class='kv'><div><b>{n(round(akm))}</b><span>{T['kmcar']}</span></div><div><b>{n(akm / apob * 1000, 2)}</b><span>{T['kmh']}</span></div><div><b>{anl}/36</b><span>{T['mcar']}</span></div><div><b>{n(apob)}</b><span>{T['hab']}</span></div></div>"
            f"<div class='cta' style='background:#dff4f6'><p>{X['cta']}</p><a class='btn pink' href='{up}index.html{hq}#planifica'>{X['ctab']}</a></div>"
            f"<h2>{X['p1h']}</h2><p>{X['p1']}</p><h2>{X['tab']}</h2><table><tr><th>{X['m']}</th><th class='n'>{X['hb']}</th><th class='n'>{X['k']}</th><th class='n'>{X['kh']}</th><th class='n'>{X['rk']}</th></tr>{rows}</table>")
    page(lg, X['path'], {k: SP[k]['path'] for k in LGS}, F(X['t'], **kw), F(X['d'], **kw), body, dep, None, [('Rodem', ''), ('AMB', X['path'])])
    urls.append(f"{SITE}/{X['path']}")
    Y = PP[lg]
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {Y['h1']}</nav><h1>{Y['h1']}</h1><p class='lead'>{Y['lead']}</p>"
            f"<div class='cta' style='background:#dff4f6'><p>{Y['lead'].split(':')[0]}</p><a class='btn pink' href='{up}index.html{hq}#planifica'>{Y['ctab']}</a></div>"
            f"<h2>{Y['fh']}</h2><ul>" + ''.join(f'<li>{x}</li>' for x in Y['f']) + f"</ul><h2>{Y['qh']}</h2>" + ''.join(f'<h3>{E(q)}</h3><p>{E(a2)}</p>' for q, a2 in Y['q']))
    page(lg, Y['path'], {k: PP[k]['path'] for k in LGS}, Y['t'], Y['d'], body, dep, Y['q'], [('Rodem', ''), (Y['h1'], Y['path'])])
    urls.append(f"{SITE}/{Y['path']}")
exec(_EX[1])
def _sm(u):
    pth = u.replace(SITE + '/', '')
    al = PATHALT.get(pth, {})
    x = ''.join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}/{v}"/>' for k, v in al.items())
    return f'<url><loc>{u}</loc><lastmod>2026-11-29</lastmod>{x}</url>'
open(f'{D}/sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + ''.join(_sm(u) for u in urls) + '</urlset>')
open(f'{D}/robots.txt', 'w').write(f'User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n')
print(len(urls), 'urls')

open(f'{D}/404.html', 'w').write(f"""<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pàgina no trobada · Rodem</title><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg"><style>{CSS.replace('../fonts/', '/fonts/')}</style></head><body><header><a class="logo" href="/">{LOGO}<span class="lw">Rodem<small>Mapa bici Catalunya</small></span></a><a class="btn" href="/#mapa" style="margin-left:auto">Obre el mapa</a></header><main><h1>Aquí no hi ha carril 🚲</h1><p class="lead">No hem trobat aquesta pàgina. · No hemos encontrado esta página. · We couldn’t find this page.</p><div class="cta"><p>Planifica una ruta o busca el teu poble.</p><a class="btn pink" href="/#planifica">Planifica una ruta</a></div><p><a href="/municipis/index.html">Tots els municipis</a> · <a href="/es/municipios/index.html">Todos los municipios</a> · <a href="/en/municipalities/index.html">All municipalities</a></p></main></body></html>""")
