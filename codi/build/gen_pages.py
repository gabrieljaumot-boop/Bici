#!/usr/bin/env python3
"""Genera pàgines estàtiques (SEO) per a cada municipi i comarca + sitemap.xml."""
import json, os, re, unicodedata, html, collections
from urllib.parse import quote as _q
D = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'web')
CUR = ['ca']
class Ruta(dict):
    """Ruta amb el nom en l'idioma de la pàgina que s'està generant (si en té)."""
    def __getitem__(self, k): return self['nm'][CUR[0]] if k == 'name' and 'nm' in self else dict.__getitem__(self, k)
S = json.load(open(f'{D}/stats.json')); DATA = json.load(open(f'{D}/data.json')); DATA['routes'] = [Ruta(r) for r in DATA['routes']]; OSM = json.load(open(f'{D}/osm.json'))
# la data de les dades surt de stats.json; el sitemap només posa data nova a les pàgines que canvien
AVUI = __import__('time').strftime('%Y-%m-%d'); CANVIADES = set(); ABANS = {}
_y, _m, _d = S['date'].split('-'); DATA_TXT = f'{_d}/{_m}/{_y}'
_MESOS = {'ca': 'gener febrer març abril maig juny juliol agost setembre octubre novembre desembre', 'es': 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
          'en': 'January February March April May June July August September October November December'}
_mn = {k: v.split()[int(_m) - 1] for k, v in _MESOS.items()}
MES_TXT = {'ca': f"{_mn['ca']} de {_y}", 'es': f"{_mn['es']} de {_y}", 'en': f"{_mn['en']} {_y}"}
LASTMOD = dict(re.findall(r'<loc>([^<]+)</loc><lastmod>([^<]+)', open(f'{D}/sitemap.xml').read())) if os.path.exists(f'{D}/sitemap.xml') else {}
SITE = 'https://mapabicicatalunya.com'
PROVN = {'B': 'Barcelona', 'G': 'Girona', 'L': 'Lleida', 'T': 'Tarragona'}
def slug(s):
    s = unicodedata.normalize('NFD', s.lower().replace('’', "'")).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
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
@font-face{font-family:"IS Fallback";src:local("Arial"),local("Helvetica"),local("Liberation Sans");size-adjust:97.5%;ascent-override:96%;descent-override:25%;line-gap-override:0%}
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b151b);--sand:light-dark(#f6f3ec,#101e26);--sea:light-dark(#d4ecf3,#0d2632);--ink:light-dark(#0f1d26,#eaf2f4);--mute:light-dark(#566770,#9db1b8);--line:light-dark(#e6e2d6,#22363f);--pink:light-dark(#e3166f,#ff5c9f);--green:light-dark(#0f9358,#3ccf8e);--blue:light-dark(#2459e0,#6f9dff);--blue:light-dark(#2459e0,#6f9dff);--chip:light-dark(#f2f5f6,#182d37);--panel:light-dark(#fff,#10212a)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.6 "Instrument Sans","IS Fallback",system-ui,sans-serif}a{color:inherit}
header{display:flex;align-items:center;gap:16px;padding:14px max(5vw,16px);background:var(--sea)}header a.logo{font-weight:700;font-size:21px;text-decoration:none;display:flex;gap:9px;align-items:center}header .btn{margin-left:auto}
.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;background:var(--ink);color:var(--bg);font-weight:600;text-decoration:none}.btn.pink{background:var(--pink);color:light-dark(#fff,#0b151b)}
main{max-width:980px;margin:0 auto;padding:36px max(5vw,16px) 60px}nav.bc{font-size:14px;color:var(--mute);margin-bottom:12px}nav.bc a{color:var(--mute)}
h1{font-size:clamp(32px,5vw,50px);line-height:1.05;letter-spacing:-.03em;margin:0 0 10px}h2{font-size:24px;letter-spacing:-.02em;margin:38px 0 12px}
.lead{font-size:19px;color:var(--mute);max-width:720px}.kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:24px 0}.kv div{background:var(--chip);border-radius:16px;padding:14px}.kv b{display:block;font-size:28px;letter-spacing:-.03em;line-height:1.1}.kv span{font-size:13.5px;color:var(--mute)}
@media(max-width:640px){.kv{grid-template-columns:repeat(2,minmax(0,1fr))}}
.bars{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px 12px;align-items:center;font-size:15px}.bars .b{height:10px;border-radius:5px;background:var(--chip);overflow:hidden}.bars i{display:block;height:100%;background:var(--blue);border-radius:5px}.bars .v{font-weight:600;text-align:right;white-space:nowrap}
table{width:100%;border-collapse:collapse;font-size:15px}td,th{padding:9px 6px;border-bottom:1px solid var(--line);text-align:left}th{font-size:13px;color:var(--mute)}td.n,th.n{text-align:right;white-space:nowrap}
.cta{margin:36px 0;padding:26px;border-radius:22px;background:var(--sea);display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.cta p{margin:0;font-size:18px;font-weight:600}.cta.alt{background:light-dark(#dff4f6,#0f2f38)}header .tn{display:flex;gap:18px;margin-left:28px;font-size:14.5px;font-weight:600}header .tn a{text-decoration:none;color:var(--mute)}header .tn a:hover,header .tn a[aria-current]{color:var(--ink)}@media(max-width:980px){header .tn{display:none}}.mq{width:100%;max-width:480px;font:inherit;font-size:17px;padding:13px 18px;border-radius:999px;border:1.5px solid var(--line);background:var(--panel);color:var(--ink);margin:8px 0 6px}.mq:focus{outline:2px solid var(--blue);outline-offset:1px}.tw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -4px;padding:0 4px}
.grid{columns:3 220px;column-gap:24px}.grid a{display:block;padding:4px 0;break-inside:avoid}.muted{color:var(--mute)}footer{padding:30px max(5vw,16px);font-size:14px;color:var(--mute);border-top:1px solid var(--line)}"""
CSS = CSS.replace("header .btn{margin-left:auto}", "header .lw{display:flex;flex-direction:column;line-height:1}header .lw small{font-size:11px;font-weight:600;color:var(--mute);letter-spacing:.01em;margin-top:2px}header .lsw{margin-left:auto;display:flex;gap:12px}header .lng{font-size:14px;font-weight:600;color:var(--mute)}header .ls{display:none}header .btn{white-space:nowrap}@media(max-width:560px){header{gap:10px}header .lsw{gap:10px}header .lf{display:none}header .ls{display:inline}header .lng{font-size:13px}header .btn{padding:0 14px;font-size:14.5px;min-height:40px}}")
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
    if nm in ('Osona',):
        r = {'a': 'a ' if lg == 'ca' else 'en ', 'de': "d'" if lg == 'ca' else 'de '}.get(prep, '')
    r = r + nm
    return r[0].upper() + r[1:] if cap else r


def ordn(k, lg):
    if k is None: return '–'
    if lg == 'en': return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"
    return f"{k}a" if lg == 'ca' else f"{k}.ª"


L = {
    'ca': dict(mdir='municipis', cdir='comarques', open='Obre el mapa', all='Tots els municipis', muns='Municipis', km='km de carril bici', kmh='km per 1.000 hab.', pos='posició de {nl} a Catalunya', hab='habitants',
               foot='Dades de carrils: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> a partir d’OpenStreetMap (ODbL), actualització del @DATA@. Límits: ICGC/IGN.',
               types='Tipus de carril', tseg='Segregat', tcar='Carril pintat', tcam='Camí bici', tcomp='Compartit amb cotxes', lit='{l}% il·luminat · {p}% pavimentat.',
               cmp='Comparat amb la resta', cmpp='Km de carril per cada 1.000 habitants.', com='Comarca', prov='Província', cat='Catalunya',
               st='Carrers i vies amb més carril', via='Via', len='Longitud', routes='Rutes en bici que hi passen', others='Altres municipis {c}', mun='Municipi', kmc='Km', kmhc='Km / 1.000 hab.', habc='Habitants',
               seemap='Mira cada tram de {n} al mapa', h1m='Carril bici a {n}', h1c='Carril bici {c}', exp='Explora {c} al mapa', allm='Tots els municipis', more='més', less='menys',
               descm='{n} té {km} km de carril bici ({h} km per cada 1.000 habitants), {rk} posició de Catalunya. Mapa, carrers i comparació amb la comarca.',
               leadm='{n} ({c}) té <b>{km} km de carril bici</b> repartits en {tr} trams. Són {h} km per cada 1.000 habitants, {mc} que la mitjana {cd} ({ch}) i {mt} que la de Catalunya ({th}).',
               desc0='{n} encara no té carril bici mapat a OpenStreetMap. Mira els municipis veïns {cd} amb carril i les rutes en bici properes.',
               lead0='{n} ({c}, {pob} habitants) encara no té cap tram de carril bici mapat a OpenStreetMap. {ca}, {nl} dels {nn} municipis en tenen.',
               q1='Quants quilòmetres de carril bici té {n}?', a1='{n} té {km} km de carril bici segons OpenStreetMap (@MES@).',
               q2='{n} té més carril bici per habitant que la mitjana?', a2='{n} té {h} km per cada 1.000 habitants; la mitjana de Catalunya és {th}.',
               titm='Carril bici a {n}: mapa i {km} km · Rodem', titm0='Carril bici a {n}: mapa i rutes properes · Rodem', titc='Carril bici {c}: mapa i {km} km · Rodem',
               leadc='{C} té <b>{km} km de carril bici</b>: {h} km per cada 1.000 habitants. {nl} dels {nn} municipis en tenen, i hi viu el {cov}% de la població. És la {rk} comarca de Catalunya en quilòmetres.',
               descc='{C} té {km} km de carril bici en {nl} dels {nn} municipis. Mapa, rànquing de tots els municipis, rutes en bici i preguntes freqüents.', kmcar='km de carril', mcar='municipis amb carril',
               idxh='Carril bici a tots els municipis de Catalunya', idxl='{km} km de carril bici en {nl} dels 947 municipis. Tria una comarca o un municipi.', idxd='Quilòmetres de carril bici dels 947 municipis i 43 comarques de Catalunya.', other='Castellano', locale='ca_ES', goto='Planifica una ruta en bici fins a {n} pels carrers més tranquils', plan='Com hi vaig?'),
    'es': dict(mdir='municipios', cdir='comarcas', open='Abrir el mapa', all='Todos los municipios', muns='Municipios', km='km de carril bici', kmh='km por 1.000 hab.', pos='posición de {nl} en Cataluña', hab='habitantes',
               foot='Datos de carriles: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> a partir de OpenStreetMap (ODbL), actualización del @DATA@. Límites: ICGC/IGN.',
               types='Tipos de carril', tseg='Segregado', tcar='Carril pintado', tcam='Camino bici', tcomp='Compartido con coches', lit='{l}% iluminado · {p}% pavimentado.',
               cmp='Comparado con el resto', cmpp='Km de carril por cada 1.000 habitantes.', com='Comarca', prov='Provincia', cat='Cataluña',
               st='Calles y vías con más carril', via='Vía', len='Longitud', routes='Rutas en bici que pasan por aquí', others='Otros municipios {c}', mun='Municipio', kmc='Km', kmhc='Km / 1.000 hab.', habc='Habitantes',
               seemap='Mira cada tramo de {n} en el mapa', h1m='Carril bici en {n}', h1c='Carril bici {c}', exp='Explora {c} en el mapa', allm='Todos los municipios', more='más', less='menos',
               descm='{n} tiene {km} km de carril bici ({h} km por cada 1.000 habitantes), {rk} posición de Cataluña. Mapa, calles y comparación con la comarca.',
               leadm='{n} ({c}) tiene <b>{km} km de carril bici</b> repartidos en {tr} tramos. Son {h} km por cada 1.000 habitantes, {mc} que la media {cd} ({ch}) y {mt} que la de Cataluña ({th}).',
               desc0='{n} todavía no tiene carril bici mapeado en OpenStreetMap. Mira los municipios vecinos {cd} con carril y las rutas en bici cercanas.',
               lead0='{n} ({c}, {pob} habitantes) todavía no tiene ningún tramo de carril bici mapeado en OpenStreetMap. {ca}, {nl} de los {nn} municipios tienen.',
               q1='¿Cuántos kilómetros de carril bici tiene {n}?', a1='{n} tiene {km} km de carril bici según OpenStreetMap (@MES@).',
               q2='¿{n} tiene más carril bici por habitante que la media?', a2='{n} tiene {h} km por cada 1.000 habitantes; la media de Cataluña es {th}.',
               titm='Carril bici en {n}: mapa y {km} km · Rodem', titm0='Carril bici en {n}: mapa y rutas cercanas · Rodem', titc='Carril bici {c}: mapa y {km} km · Rodem',
               leadc='{C} tiene <b>{km} km de carril bici</b>: {h} km por cada 1.000 habitantes. {nl} de los {nn} municipios tienen, y en ellos vive el {cov}% de la población. Es la {rk} comarca de Cataluña en kilómetros.',
               descc='{C} tiene {km} km de carril bici en {nl} de los {nn} municipios. Mapa, ranking de todos los municipios, rutas en bici y preguntas frecuentes.', kmcar='km de carril', mcar='municipios con carril',
               idxh='Carril bici en todos los municipios de Cataluña', idxl='{km} km de carril bici en {nl} de los 947 municipios. Elige una comarca o un municipio.', idxd='Kilómetros de carril bici de los 947 municipios y 43 comarcas de Cataluña.', other='Català', locale='es_ES', goto='Planifica una ruta en bici hasta {n} por las calles más tranquilas', plan='¿Cómo llego?'),
}


L['en'] = dict(mdir='municipalities', cdir='comarques', open='Open the map', all='All municipalities', muns='Municipalities', km='km of bike lanes', kmh='km per 1,000 people', pos='rank out of {nl} in Catalonia', hab='inhabitants',
    foot='Bike lane data: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> from OpenStreetMap (ODbL), updated @DATA@. Boundaries: ICGC/IGN.',
    types='Lane types', tseg='Segregated', tcar='Painted lane', tcam='Bike path', tcomp='Shared with cars', lit='{l}% lit · {p}% paved.',
    cmp='How it compares', cmpp='Km of bike lane per 1,000 inhabitants.', com='Comarca', prov='Province', cat='Catalonia',
    st='Streets with the most bike lanes', via='Street', len='Length', routes='Cycle routes through here', others='Other towns in {c}', mun='Municipality', kmc='Km', kmhc='Km / 1,000 people', habc='Inhabitants',
    seemap='See every stretch in {n} on the map', h1m='Bike lanes in {n}', h1c='Bike lanes {c}', exp='Explore {c} on the map', allm='All municipalities', more='more', less='less',
    descm='{n} has {km} km of bike lanes ({h} km per 1,000 inhabitants), ranked {rk} in Catalonia. Map, streets and comparison with its comarca.',
    leadm='{n} ({c}) has <b>{km} km of bike lanes</b> across {tr} sections. That is {h} km per 1,000 inhabitants, {mc} than the {cd} average ({ch}) and {mt} than Catalonia’s ({th}).',
    desc0='{n} has no bike lanes mapped on OpenStreetMap yet. See nearby towns in {cd} with bike lanes and nearby cycle routes.',
    lead0='{n} ({c}, {pob} inhabitants) has no bike lane mapped on OpenStreetMap yet. {ca}, {nl} of the {nn} municipalities have one.',
    q1='How many kilometres of bike lanes does {n} have?', a1='{n} has {km} km of bike lanes according to OpenStreetMap (@MES@).',
    q2='Does {n} have more bike lanes per person than average?', a2='{n} has {h} km per 1,000 inhabitants; the Catalan average is {th}.',
    titm='Bike lanes in {n}: map and {km} km · Rodem', titm0='Bike lanes in {n}: map and nearby routes · Rodem', titc='Bike lanes {c}: map and {km} km · Rodem',
    leadc='{C} has <b>{km} km of bike lanes</b>: {h} km per 1,000 inhabitants. {nl} of its {nn} municipalities have them, home to {cov}% of the population. It ranks {rk} among Catalonia’s comarques by length.',
    descc='{C} has {km} km of bike lanes in {nl} of its {nn} municipalities. Map, ranking of every town, cycling routes and FAQs.', kmcar='km of lanes', mcar='towns with lanes',
    idxh='Bike lanes in every municipality of Catalonia', idxl='{km} km of bike lanes in {nl} of the 947 municipalities. Pick a comarca or a town.', idxd='Kilometres of bike lanes in all 947 municipalities and 43 comarques of Catalonia.',
    other='English', locale='en_GB', goto='Plan a bike route to {n} along the quietest streets', plan='How do I get there?')


def F(_s, **k):
    for a, b in k.items(): _s = _s.replace('{' + a + '}', str(b))
    return _s


def topnav(lg, up, cur):
    f = FTL[lg]
    lb = {'ca': ('Planificador', 'Rutes', 'Municipis', 'Rànquing', 'Normes'), 'es': ('Planificador', 'Rutas', 'Municipios', 'Ranking', 'Normas'), 'en': ('Route planner', 'Routes', 'Towns', 'Ranking', 'Rules')}[lg]
    items = list(zip([PLNP[lg], f"{RDIR[lg]}/index.html", f"{pre(lg)}{L[lg]['mdir']}/index.html", RKP[lg], GDP[lg]], lb))
    return "<nav class='tn' aria-label='Rodem'>" + ''.join(f"<a href='{up}{u}'{' aria-current=page' if u == cur else ''}>{E(t_)}</a>" for u, t_ in items) + '</nav>'
def page(lg, path, alt, title, desc, body, depth, faq=None, crumbs=None, extra=None, og=None):
    up = '../' * depth; T = L[lg]
    body = body.replace('<table>', "<div class='tw'><table>").replace('</table>', '</table></div>')
    title = title.replace(' · Rodem', ' | Mapa bici Catalunya')
    if len(title) > 62: title = title.replace(' | Mapa bici Catalunya', ' | Rodem')
    if len(title) > 62: title = title.replace(' | Rodem', '')
    if len(desc) > 158: desc = desc[:155].rsplit(' ', 1)[0].rstrip(',.;:') + '…'
    ld = (list(extra) if isinstance(extra, list) else [extra]) if extra else []
    if faq: ld.append({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]})
    if crumbs: ld.append({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': nm, 'item': f'{SITE}/{u}'} for i, (nm, u) in enumerate(crumbs)]})
    lds = ''.join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False).replace('<', '\\u003c') + '</script>' for x in ld)
    alt = dict(alt); alt[lg] = path; PATHALT[path] = alt
    if og: OGMAP[path] = og
    hl = ''.join(f'<link rel="alternate" hreflang="{k}" href="{SITE}/{v}">' for k, v in alt.items()) + f'<link rel="alternate" hreflang="x-default" href="{SITE}/{alt["ca"]}">'
    LN = {'ca': 'Català', 'es': 'Castellano', 'en': 'English'}
    lsw = ''.join(f'<a class="lng" href="{up}{v}" hreflang="{k}" lang="{k}" aria-label="{k.upper()} · {LN[k]}"><span class="lf">{LN[k]}</span><span class="ls">{k.upper()}</span></a>' for k, v in alt.items() if k != lg)
    hq = '' if lg == 'ca' else '?lang=' + lg
    alld = up + pre(lg) + T['mdir'] + '/index.html'
    h = (f'<!DOCTYPE html><html lang="{lg}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>'
         f'<meta name="description" content="{E(desc)}"><link rel="canonical" href="{SITE}/{path}">{hl}<meta property="og:type" content="website"><meta property="og:locale" content="{T["locale"]}">'
         f'<meta property="og:site_name" content="Rodem · Mapa bici Catalunya"><meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{SITE}/{path}">'
         f'<meta property="og:image" content="{SITE}/{og or 'og.png'}"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d4ecf3"><link rel="icon" href="{up}icon.svg">'
         f'<link rel="apple-touch-icon" href="{up}apple-touch-icon.png"><link rel="preload" href="{up}fonts/instrument-sans-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="{up}fonts/instrument-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>'
         f'<style>{(CSS + CSS2).replace("../fonts/", up + "fonts/")}</style>{lds}</head>\n'
         f'<body><header><a class="logo" href="{up}index.html{hq}">{LOGO}<span class="lw">Rodem<small>Mapa bici Catalunya</small></span></a>{topnav(lg, up, path)}<span class="lsw">{lsw}</span>'
         f'<a class="btn" href="{up}index.html{hq}#mapa">{T["open"]}</a></header><main>{body}</main>\n'
         + footer_html(lg, up, hq, T["foot"]) + '</body></html>')
    h = h.replace(f'{up}index.html?lang=es', f'{up}castellano.html').replace(f'{up}index.html?lang=en', f'{up}english.html')
    h = h.replace('@DATA@', DATA_TXT).replace('@MES@', MES_TXT[lg])
    fp = f'{D}/{path}'; os.makedirs(os.path.dirname(fp), exist_ok=True)
    if path not in ABANS: ABANS[path] = open(fp).read() if os.path.exists(fp) else None
    (CANVIADES.discard if ABANS[path] == h else CANVIADES.add)(path)
    open(fp, 'w').write(h)


OGSRC = []
urls = [f'{SITE}/', f'{SITE}/castellano.html', f'{SITE}/english.html']
PATHALT = {}
OGMAP = {}
for _p in ('', 'castellano.html', 'english.html'): PATHALT[_p] = {'ca': '', 'es': 'castellano.html', 'en': 'english.html'}
nl = S['tot']['nl']; TH = n(S['tot']['h'], 2)
def pre(lg): return '' if lg == 'ca' else lg + '/'
def mpath(lg, m): return f"{pre(lg)}{L[lg]['mdir']}/{m['s']}.html"
def cpath(lg, C): return f"{pre(lg)}{L[lg]['cdir']}/{C['s']}.html"
def ipath(lg): return f"{pre(lg)}{L[lg]['mdir']}/index.html"
LGS = ('ca', 'es', 'en')
def oth(lg): return [x for x in LGS if x != lg]

# ---------- pàgines de carrers ----------
SDIR = {'ca': 'carrers', 'es': 'es/calles', 'en': 'en/streets'}
SGEO = collections.defaultdict(list)
for u in OSM['lanes']:
    if u[0] in ('comp', 'proj') or u[3] < 0: continue
    SGEO[(u[3], OSM['names'][u[1]])].append((u[0], u[2], u[4]))
SPG = {}
for mi, cnt in streets.items():
    for nm, v in cnt.items():
        if v >= 1000: SPG[(mi, nm)] = f"{MUN[mi]['s']}-{slug(nm)}"
def spath(lg, key): return f"{SDIR[lg]}/{SPG[key]}.html"
# ---------- SEO 2.0: preposicions, proximitat, destinacions, FAQ visibles ----------
def prep(p, nm, lg):
    """'de'/'a'/'des de'/'fins a' + nom de municipi amb apostrofació i contraccions (ca/es)."""
    if lg == 'en': return f'{p} {nm}' if p else nm
    low = nm[0].lower() + nm[1:]
    if lg == 'ca':
        for art_, (de_, a_) in (('El ', ('del ', 'al ')), ('Els ', ('dels ', 'als ')), ('La ', ('de la ', 'a la ')), ('Les ', ('de les ', 'a les ')), ("L'", ("de l'", "a l'")), ('L’', ('de l’', 'a l’'))):
            if nm.startswith(art_):
                rest = nm[len(art_):]
                base = {'de': de_, 'a': a_}[p.split()[-1]]
                return (p.rsplit(' ', 1)[0] + ' ' if ' ' in p else '') + base + rest
        last = p.split()[-1]
        if last == 'de' and re.match(r'^[AEIOUÀÈÉÍÏÒÓÚÜaeiou]|^H[aeiouàèéíòóú]', nm):
            return (p.rsplit(' ', 1)[0] + ' ' if ' ' in p else '') + "d'" + nm
        return f'{p} {nm}'
    for art_, (de_, a_) in (('El ', ('del ', 'al ')),):
        if nm.startswith(art_):
            rest = nm[len(art_):]; last = p.split()[-1]
            if last in ('de', 'a'): return (p.rsplit(' ', 1)[0] + ' ' if ' ' in p else '') + {'de': de_, 'a': a_}[last] + rest
    return f'{p} {nm}'
def cap1(s): return s[0].upper() + s[1:]
def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a['y'], a['x'], b['y'], b['x']))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))
CAPS = {'Alt Camp': 'Valls', 'Alt Empordà': 'Figueres', 'Alt Penedès': 'Vilafranca del Penedès', 'Alt Urgell': "La Seu d'Urgell", 'Alta Ribagorça': 'El Pont de Suert', 'Anoia': 'Igualada', 'Bages': 'Manresa', 'Baix Camp': 'Reus', 'Baix Ebre': 'Tortosa', 'Baix Empordà': "La Bisbal d'Empordà", 'Baix Llobregat': 'Sant Feliu de Llobregat', 'Baix Penedès': 'El Vendrell', 'Barcelonès': 'Barcelona', 'Berguedà': 'Berga', 'Cerdanya': 'Puigcerdà', 'Conca de Barberà': 'Montblanc', 'Garraf': 'Vilanova i la Geltrú', 'Garrigues': 'Les Borges Blanques', 'Garrotxa': 'Olot', 'Gironès': 'Girona', 'Lluçanès': 'Prats de Lluçanès', 'Maresme': 'Mataró', 'Moianès': 'Moià', 'Montsià': 'Amposta', 'Noguera': 'Balaguer', 'Osona': 'Vic', 'Pallars Jussà': 'Tremp', 'Pallars Sobirà': 'Sort', "Pla d'Urgell": 'Mollerussa', "Pla de l'Estany": 'Banyoles', 'Priorat': 'Falset', "Ribera d'Ebre": "Móra d'Ebre", 'Ripollès': 'Ripoll', 'Segarra': 'Cervera', 'Segrià': 'Lleida', 'Selva': 'Santa Coloma de Farners', 'Solsonès': 'Solsona', 'Tarragonès': 'Tarragona', 'Terra Alta': 'Gandesa', 'Urgell': 'Tàrrega', "Val d'Aran": 'Vielha e Mijaran', 'Vallès Occidental': 'Sabadell', 'Vallès Oriental': 'Granollers'}
BYN = {}
for _m in MUN: BYN.setdefault(_m['n'].lower().replace('’', "'"), _m)
def findm(nm): return BYN.get(nm.lower())
CAPM = {c: findm(CAPS.get(C['nm'], '')) for c, C in COMS.items()}
import math as _mm
NEAR = {}
for _m in MUN:
    ds = sorted(((hav(_m, x), x) for x in MUN if x['i'] != _m['i']), key=lambda t: t[0])
    NEAR[_m['i']] = ds[:60]
def dests(m):
    """Destinacions útils en bici: capital de comarca + poblacions grans properes."""
    out = []; seen = {m['i']}
    cp = CAPM.get(m['c'])
    if cp and cp['i'] != m['i']:
        d = hav(m, cp)
        if d <= 45: out.append((d, cp)); seen.add(cp['i'])
    cand = [(d, x) for d, x in NEAR[m['i']] if 1.5 <= d <= 30 and x['pob'] >= 3000 and x['i'] not in seen]
    cand.sort(key=lambda t: -(t[1]['pob'] ** .5) / (t[0] + 3))
    for d, x in cand[:6 - len(out)]: out.append((d, x)); seen.add(x['i'])
    return sorted(out, key=lambda t: t[0])
RTPTS = {}
for _r in DATA['routes']:
    pts = []
    for s in _r['segs']: pts += dec5(s['p'])[::4] if 'dec5' in globals() else []
    RTPTS[_r['id']] = pts
def near_routes(m):
    res = []
    for r in DATA['routes']:
        pts = RTPTS.get(r['id']) or []
        if not pts: continue
        d = min(hav(m, {'y': p[0], 'x': p[1]}) for p in pts)
        if m['n'] in r['muns']: d = 0
        if d <= 20: res.append((d, r))
    return sorted(res, key=lambda t: t[0])
RDIR = {'ca': 'rutes', 'es': 'es/rutas', 'en': 'en/routes'}
def rpath(lg, r): return f"{RDIR[lg]}/{r['id']}.html"
def fixprep(s, nm, lg):
    """Corregeix 'de Abrera' → 'd'Abrera', 'a El Prat' → 'al Prat'... dins un text ja generat."""
    for form in {nm, E(nm)}:
        for p_ in ('de', 'a'):
            good = prep(p_, nm, lg)
            if form != nm: good = good.replace(nm, form) if nm in good else E(good)
            if good == f'{p_} {form}': continue
            s = re.sub(r'(?<![\wÀ-ÿ’\'])' + p_ + ' ' + re.escape(form) + r'(?![\wÀ-ÿ])', lambda _m: good, s)
            s = re.sub(r'(?<![\wÀ-ÿ’\'])' + p_.capitalize() + ' ' + re.escape(form) + r'(?![\wÀ-ÿ])', lambda _m: cap1(good), s)
    return s
def hmin(t): return f'{t} min' if t < 60 else f'{t // 60} h' + (f' {t % 60} min' if t % 60 else '')
MAPCAPC = {'ca': 'Carrils bici (blau) i camins i vies verdes (verd). Toca un municipi per veure’n la fitxa.', 'es': 'Carriles bici (azul) y caminos y vías verdes (verde). Toca un municipio para ver su ficha.', 'en': 'Bike lanes (blue) and paths and greenways (green). Tap a town to see its page.'}
L3 = {
 'ca': dict(faqh='Preguntes freqüents', q1='Quants quilòmetres de carril bici té la comarca {cd}?', a1='{C} té {km} km de carril bici, repartits en {nl} dels {nn} municipis.',
   q2='Quin municipi {cd} té més carril bici?', a2='{x}, amb {km} km{x2}.', a2b=', seguit {dx} ({km} km)', q3='Quin municipi {cd} té més carril bici per habitant?', a3='{x}, amb {h} km per cada 1.000 habitants (entre els municipis de més de 2.000 habitants).',
   q4='Quant carril bici té la capital {cd}?', a4='{x} té {km} km de carril bici.', q5='Quines rutes en bici passen per la comarca?', a5='{rs}.', rh='Rutes en bici {ca}', rkm='{k} km {ca}', sh='Carrers amb més carril bici {ca}'),
 'es': dict(faqh='Preguntas frecuentes', q1='¿Cuántos kilómetros de carril bici tiene la comarca {cd}?', a1='{C} tiene {km} km de carril bici, repartidos en {nl} de los {nn} municipios.',
   q2='¿Qué municipio {cd} tiene más carril bici?', a2='{x}, con {km} km{x2}.', a2b=', seguido {dx} ({km} km)', q3='¿Qué municipio {cd} tiene más carril bici por habitante?', a3='{x}, con {h} km por cada 1.000 habitantes (entre los municipios de más de 2.000 habitantes).',
   q4='¿Cuánto carril bici tiene la capital {cd}?', a4='{x} tiene {km} km de carril bici.', q5='¿Qué rutas en bici pasan por la comarca?', a5='{rs}.', rh='Rutas en bici {ca}', rkm='{k} km {ca}', sh='Calles con más carril bici {ca}'),
 'en': dict(faqh='Frequently asked questions', q1='How many kilometres of bike lanes does {cd} have?', a1='{C} has {km} km of bike lanes across {nl} of its {nn} municipalities.',
   q2='Which town in {cd} has the most bike lanes?', a2='{x}, with {km} km{x2}.', a2b=', followed by {x} ({km} km)', q3='Which town in {cd} has the most bike lane per person?', a3='{x}, with {h} km per 1,000 inhabitants (among towns of over 2,000 people).',
   q4='How many bike lanes does the capital of {cd} have?', a4='{x} has {km} km of bike lanes.', q5='Which cycle routes cross the comarca?', a5='{rs}.', rh='Cycle routes {ca}', rkm='{k} km {ca}', sh='Streets with the most bike lane {ca}'),
}
def bike_min(d): return max(3, round(d * 1.3 / 15 * 60 / 5) * 5)
def comrank(m):
    ms = sorted([x for x in MUN if x['c'] == m['c'] and x['km'] > 0], key=lambda x: -x['km'])
    return next((i + 1 for i, x in enumerate(ms) if x['i'] == m['i']), None), len([x for x in MUN if x['c'] == m['c']])
def ordc(k, lg):
    if lg == 'ca': return {1: '1r', 2: '2n', 3: '3r', 4: '4t'}.get(k, f'{k}è')
    return ordn(k, lg) if lg == 'en' else f'{k}.º'
L2 = {
 'ca': dict(near='Municipis propers', nearp='Els municipis més a prop {dn}, amb els seus quilòmetres de carril bici.', dist='Distància', go='Anar en bici {des}', gop='Distàncies en línia recta i temps aproximat a 15 km/h. Toca una destinació i el planificador et dona la ruta per carrils bici i carrers tranquils.',
   goa='{De} {ab} en bici', rnear='Rutes en bici a prop', rpass='hi passa', rkm='a {d} km', faqh='Preguntes freqüents',
   q3='Quin és el carrer {dn} amb més carril bici?', a3='{s1} ({l1}){s2}.', a3b=', seguit per {s2n} ({l2})',
   q4='Com puc anar en bici {des} {ab}?', a4='Hi ha uns {d} km en línia recta (uns {t} en bici). El planificador de Rodem et calcula la ruta que passa per més carrils bici i zones pacificades, amb indicacions pas a pas i navegació amb GPS.',
   q5='Quin és el municipi més proper amb carril bici?', a5='{x}, a {d} km, que té {k} km de carril bici.',
   q6='Quina posició ocupa {n} dins {cd}?', a6='És el {r} municipi {cd} en quilòmetres de carril bici, d’un total de {t} municipis.',
   q7='Quina part del carril bici {dn} està separada del trànsit?', a7='El {p}% dels {k} km són carril segregat o camí bici, separats dels cotxes.',
   sum='El {p}% de la xarxa està separada del trànsit, i {n} és el {r} municipi {cd} amb més quilòmetres.', sum0='El municipi amb carril bici més proper és {x}, a {d} km.'),
 'es': dict(near='Municipios cercanos', nearp='Los municipios más cercanos a {n}, con sus kilómetros de carril bici.', dist='Distancia', go='Ir en bici desde {n}', gop='Distancias en línea recta y tiempo aproximado a 15 km/h. Toca un destino y el planificador te da la ruta por carriles bici y calles tranquilas.',
   goa='{De} {ab} en bici', rnear='Rutas en bici cerca', rpass='pasa por aquí', rkm='a {d} km', faqh='Preguntas frecuentes',
   q3='¿Cuál es la calle de {n} con más carril bici?', a3='{s1} ({l1}){s2}.', a3b=', seguida de {s2n} ({l2})',
   q4='¿Cómo puedo ir en bici {dn} {ab}?', a4='Hay unos {d} km en línea recta (unos {t} en bici). El planificador de Rodem te calcula la ruta que pasa por más carriles bici y zonas pacificadas, con indicaciones paso a paso y navegación con GPS.',
   q5='¿Cuál es el municipio más cercano con carril bici?', a5='{x}, a {d} km, que tiene {k} km de carril bici.',
   q6='¿Qué posición ocupa {n} dentro {cd}?', a6='Es el {r} municipio {cd} en kilómetros de carril bici, de un total de {t} municipios.',
   q7='¿Qué parte del carril bici de {n} está separada del tráfico?', a7='El {p}% de los {k} km son carril segregado o camino bici, separados de los coches.',
   sum='El {p}% de la red está separada del tráfico, y {n} es el {r} municipio {cd} con más kilómetros.', sum0='El municipio con carril bici más cercano es {x}, a {d} km.'),
 'en': dict(near='Nearby towns', nearp='The towns closest to {n}, with their kilometres of bike lanes.', dist='Distance', go='Cycling from {n}', gop='Straight-line distances and approximate time at 15 km/h. Tap a destination and the planner gives you the route along bike lanes and quiet streets.',
   goa='{n} to {b} by bike', rnear='Cycle routes nearby', rpass='passes through', rkm='{d} km away', faqh='Frequently asked questions',
   q3='Which street in {n} has the most bike lane?', a3='{s1} ({l1}){s2}.', a3b=', followed by {s2n} ({l2})',
   q4='How can I cycle from {n} to {b}?', a4='It is about {d} km in a straight line (around {t} by bike). Rodem’s planner finds the route with the most bike lanes and traffic-calmed streets, with turn-by-turn directions and GPS navigation.',
   q5='What is the nearest town with bike lanes?', a5='{x}, {d} km away, which has {k} km of bike lanes.',
   q6='How does {n} rank within {cd}?', a6='It ranks {r} in {cd} by kilometres of bike lane, out of {t} municipalities.',
   q7='How much of the bike network in {n} is separated from traffic?', a7='{p}% of its {k} km are segregated lanes or bike paths, away from cars.',
   sum='{p}% of the network is separated from traffic, and {n} ranks {r} in {cd} by length.', sum0='The nearest town with bike lanes is {x}, {d} km away.'),
}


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
        sth = (f"<h2>{T['st']}</h2><table><tr><th>{T['via']}</th><th class='n'>{T['len']}</th></tr>" + ''.join(f"<tr><td>{(f'<a href=' + chr(39) + up + spath(lg, (m['i'], k)) + chr(39) + '>' + E(k) + '</a>') if (m['i'], k) in SPG else E(k)}</td><td class='n'>{km(v / 1000) + ' km' if v >= 1000 else n(v) + ' m'}</td></tr>" for k, v in st) + '</table>') if st else ''
        neigh = sorted([x for x in MUN if x['c'] == m['c'] and x['i'] != m['i']], key=lambda x: -x['km'])
        nh = (f"<h2>{F(T['others'], c=E(art(C['nm'], 'de', lg)))}</h2><table><tr><th>{T['mun']}</th><th class='n'>{T['kmc']}</th><th class='n'>{T['kmhc']}</th></tr>"
              + ''.join(f"<tr><td><a href='{x['s']}.html'>{E(x['n'])}</a></td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td></tr>" for x in neigh[:15]) + '</table>')
        U = L2[lg]; nm = m['n']
        kw2 = dict(n=nm, dn=prep('de', nm, lg) if lg != 'en' else 'in ' + nm, des=prep('des de', nm, lg) if lg == 'ca' else nm, De=cap1(prep('de', nm, lg)) if lg != 'en' else nm, cd=art(C['nm'], 'de', lg))
        faq = [(F(T['q1'], **kw), F(T['a1'], **kw))] if m['km'] > 0 else []
        if m['km'] > 0: faq.append((F(T['q2'], **kw), F(T['a2'], **kw)))
        if len(st) >= 1:
            fmt = lambda v: km(v / 1000) + ' km' if v >= 1000 else n(v) + ' m'
            s2 = F(U['a3b'], s2n=st[1][0], l2=fmt(st[1][1])) if len(st) > 1 else ''
            faq.append((F(U['q3'], **kw2), F(U['a3'], s1=st[0][0], l1=fmt(st[0][1]), s2=s2)))
        sep = m['seg'] + m['cam']; tot_ = m['seg'] + m['car'] + m['cam'] + m['comp']
        rc, rct = comrank(m)
        if m['km'] > 0 and tot_ > 0: faq.append((F(U['q7'], **kw2), F(U['a7'], p=round(sep / tot_ * 100), k=km(m['km']))))
        if rc: faq.append((F(U['q6'], **kw2), F(U['a6'], r=ordc(rc, lg), t=rct, **{k: v for k, v in kw2.items() if k != 'n'})))
        nl_ = next(((d, x) for d, x in NEAR[m['i']] if x['km'] > 0), None)
        if m['km'] == 0 and nl_: faq.append((U['q5'], F(U['a5'], x=nl_[1]['n'], d=km(nl_[0]), k=km(nl_[1]['km']))))
        DS = dests(m)
        if DS: faq.append((F(U['q4'], b=DS[0][1]['n'], ab=prep('a', DS[0][1]['n'], lg), **kw2), F(U['a4'], d=km(DS[0][0]), t=hmin(bike_min(DS[0][0])))))
        if m['km'] > 0 and tot_ > 0 and rc: summ = '<p>' + F(U['sum'], p=round(sep / tot_ * 100), r=ordc(rc, lg), **{k: v for k, v in kw2.items()}) + '</p>'
        elif nl_: summ = '<p>' + F(U['sum0'], x=nl_[1]['n'], d=km(nl_[0])) + '</p>'
        else: summ = ''
        nb = NEAR[m['i']][:8]
        nearh = (f"<h2>{U['near']}</h2><p class='muted'>{F(U['nearp'], **kw2)}</p><table><tr><th>{T['mun']}</th><th class='n'>{U['dist']}</th><th class='n'>{T['kmc']}</th></tr>"
                 + ''.join(f"<tr><td><a href='{x['s']}.html'>{E(x['n'])}</a></td><td class='n'>{km(d)} km</td><td class='n'>{km(x['km'])}</td></tr>" for d, x in nb) + '</table>')
        goh = ''
        if DS:
            goh = (f"<h2>{F(U['go'], **kw2)}</h2><p class='muted'>{U['gop']}</p><div class='cards'>"
                   + ''.join(f"<a href='{up}index.html{hq}#planifica/{m['y']:.5f},{m['x']:.5f},{_q(m['n'])}/{x['y']:.5f},{x['x']:.5f},{_q(x['n'])}/segur'><b>{E(F(U['goa'], b=x['n'], ab=prep('a', x['n'], lg), **kw2))}</b><span>{km(d)} km · ~{hmin(bike_min(d))}</span></a>" for d, x in DS) + '</div>')
        NR = near_routes(m)
        rth = (f"<h2>{U['rnear']}</h2><ul>" + ''.join(f"<li><a href='{up}{rpath(lg, r)}'>{E(r['name'])}</a> · {n(float(r['kmcat'] or r['km']))} km · <span class='muted'>{U['rpass'] if d == 0 else F(U['rkm'], d=km(d))}</span></li>" for d, r in NR[:6]) + '</ul>') if NR else ''
        faqh = f"<h2>{U['faqh']}</h2>" + ''.join(f"<h3>{E(q)}</h3><p>{E(a_)}</p>" for q, a_ in faq)
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='index.html'>{T['muns']}</a> › <a href='{up}{cpath(lg, C)}'>{E(C['nm'])}</a></nav>"
                f"<h1>{E(F(T['h1m'], n=m['n']))}</h1><p class='lead'>{lead}</p>{summ}{kv}"
                f"<figure style='margin:0'>{mun_svg(m)}<figcaption class='muted' style='font-size:13.5px'>{E(F(MAPCAP[lg], n=m['n']))}</figcaption></figure>"
                f"<div class='cta'><p>{E(F(T['seemap'], n=m['n']))}</p><a class='btn pink' href='{up}index.html{hq}#municipi-{m['i']}'>{T['open']}</a></div>"
                f"<div class='cta alt'><p>{E(F(T['goto'], n=m['n']))}</p><a class='btn' href='{up}index.html{hq}#planifica//{m['y']:.5f},{m['x']:.5f},{_q(m['n'])}/segur'>{T['plan']}</a></div>{goh}{types}{cmp}{sth}{rth}{nearh}{nh}{faqh}{morelinks(lg, up, PROVN[m['p']])}")
        if lg != 'en':
            body = fixprep(body, nm, lg)
        if lg != 'en':
            desc = fixprep(desc, nm, lg); faq = [(fixprep(q, nm, lg), fixprep(a_, nm, lg)) for q, a_ in faq]
        _og = f"og/m/{m['s']}.jpg" if os.path.exists(f"{D}/og/m/{m['s']}.jpg") else None
        if lg == 'ca' and m['km'] >= 1: OGSRC.append(dict(p=f"m/{m['s']}", s=m['s'], n=m['n'], km=km(m['km']), c=C['nm'], svg=mun_svg(m), rk=m['rk']))
        page(lg, mpath(lg, m), {k: mpath(k, m) for k in LGS}, fixprep(F(T['titm' if m['km'] > 0 else 'titm0'], **kw), nm, lg) if lg != 'en' else F(T['titm' if m['km'] > 0 else 'titm0'], **kw), desc, body, dep, faq, [('Rodem', ''), (T['muns'], ipath(lg)), (C['nm'], cpath(lg, C)), (m['n'], mpath(lg, m))], {'@context': 'https://schema.org', '@type': 'City', 'name': m['n'], 'containedInPlace': {'@type': 'AdministrativeArea', 'name': C['nm']}, 'geo': {'@type': 'GeoCoordinates', 'latitude': round(m['y'], 5), 'longitude': round(m['x'], 5)}, 'url': f'{SITE}/{mpath(lg, m)}'}, _og)
        urls.append(f"{SITE}/{mpath(lg, m)}")
    for c, C in COMS.items():
        ms = sorted([x for x in MUN if x['c'] == c], key=lambda x: (-x['km'], -x['pob']))
        kw = dict(C=E(art(C['nm'], '', lg, True)), km=km(C['km']), h=n(C['h'], 2), nl=C['nl'], nn=C['n'], cov=n(C['cov']), rk=ordn(C['rk'], lg), c=E(art(C['nm'], 'a', lg)))
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='{up}{ipath(lg)}'>{T['muns']}</a> › {E(C['nm'])}</nav><h1>{F(T['h1c'], c=kw['c'])}</h1>"
                f"<p class='lead'>{F(T['leadc'], **kw)}</p>"
                f"<div class='kv'><div><b>{km(C['km'])}</b><span>{T['kmcar']}</span></div><div><b>{n(C['h'], 2)}</b><span>{T['kmh']}</span></div><div><b>{C['nl']}/{C['n']}</b><span>{T['mcar']}</span></div><div><b>{n(C['pob'])}</b><span>{T['hab']}</span></div></div>"
                f"<figure style='margin:0'>{com_svg(c, lg, up)}<figcaption class='muted' style='font-size:13.5px'>{E(MAPCAPC[lg])}</figcaption></figure>"
                f"<div class='cta'><p>{F(T['exp'], c=E(art(C['nm'], '', lg)))}</p><a class='btn pink' href='{up}index.html{hq}#comarca-{c}'>{T['open']}</a></div>"
                f"<h2>{T['allm']}</h2><table><tr><th>{T['mun']}</th><th class='n'>{T['habc']}</th><th class='n'>{T['kmc']}</th><th class='n'>{T['kmhc']}</th></tr>"
                + ''.join(f"<tr><td><a href='{up}{mpath(lg, x)}'>{E(x['n'])}</a></td><td class='n'>{n(x['pob'])}</td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td></tr>" for x in ms) + '</table>')
        U = L3[lg]; cn = art(C['nm'], '', lg, True); cdn = art(C['nm'], 'de', lg); can = art(C['nm'], 'a', lg)
        withl = [x for x in ms if x['km'] > 0]
        cfaq = [(F(U['q1'], cd=cdn), F(U['a1'], C=cn, km=km(C['km']), nl=C['nl'], nn=C['n']))]
        if withl:
            t1 = withl[0]; cfaq.append((F(U['q2'], cd=cdn), F(U['a2'], x=t1['n'], km=km(t1['km']), x2=(F(U['a2b'], x=withl[1]['n'], dx=prep('de', withl[1]['n'], lg), km=km(withl[1]['km'])) if len(withl) > 1 else ''))))
            th_ = sorted([x for x in withl if x['pob'] >= 2000], key=lambda x: -x['h'])
            if th_: cfaq.append((F(U['q3'], cd=cdn), F(U['a3'], x=th_[0]['n'], h=n(th_[0]['h'], 2))))
        cp = CAPM.get(c)
        if cp: cfaq.append((F(U['q4'], cd=cdn), F(U['a4'], x=cp['n'], km=km(cp['km']))))
        crs = sorted([(k_, r) for r in DATA['routes'] for cc, k_ in r['coms'] if cc == c], key=lambda t: -t[0])
        if crs: cfaq.append((F(U['q5'], ca=can), F(U['a5'], rs=', '.join(f"{r['name']} ({km(k_)} km)" for k_, r in crs))))
        cst = sorted([k_ for k_ in SPG if MUN[k_[0]]['c'] == c], key=lambda k_: -streets[k_[0]][k_[1]])[:12]
        if cst: body += f"<h2>{F(U['sh'], ca=can)}</h2><ul class='tags'>" + ''.join(f"<li><a href='{up}{spath(lg, k_)}'>{E(k_[1])} <span class='muted'>· {E(MUN[k_[0]]['n'])} · {km(streets[k_[0]][k_[1]] / 1000)} km</span></a></li>" for k_ in cst) + '</ul>'
        body += ((f"<h2>{F(U['rh'], ca=can)}</h2><div class='cards'>" + ''.join(f"<a href='{up}{rpath(lg, r)}'><b>{E(r['name'])}</b><span>{F(U['rkm'], k=km(k_), ca=can)}</span></a>" for k_, r in crs) + '</div>') if crs else '')
        body += f"<h2>{U['faqh']}</h2>" + ''.join(f"<h3>{E(q)}</h3><p>{E(a_)}</p>" for q, a_ in cfaq) + (morelinks(lg, up, C['p'] if C.get('p') in PROVN.values() else PROVN.get(C.get('p'), 'Barcelona')))
        _ogc = f"og/c/{C['s']}.jpg" if os.path.exists(f"{D}/og/c/{C['s']}.jpg") else None
        if lg == 'ca': OGSRC.append(dict(p=f"c/{C['s']}", n=C['nm'], km=km(C['km']), c=f"{C['nl']} / {C['n']} municipis", svg=com_svg(c, lg, up)))
        page(lg, cpath(lg, C), {k: cpath(k, C) for k in LGS}, F(T['titc'], c=art(C['nm'], 'a', lg), km=km(C['km'])), F(T['descc'], **dict(kw, C=art(C['nm'], '', lg, True))), body, dep, cfaq,
             [('Rodem', ''), (T['muns'], ipath(lg)), (C['nm'], cpath(lg, C))],
             {'@context': 'https://schema.org', '@type': 'ItemList', 'name': F(T['h1c'], c=art(C['nm'], 'a', lg)), 'itemListOrder': 'https://schema.org/ItemListOrderDescending', 'numberOfItems': len(withl),
              'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': x['n'], 'url': f"{SITE}/{mpath(lg, x)}"} for i, x in enumerate(withl[:30])]}, _ogc)
        urls.append(f"{SITE}/{cpath(lg, C)}")
    byc = sorted(COMS.values(), key=lambda C: C['nm'])
    _ph = {'ca': 'Busca el teu municipi…', 'es': 'Busca tu municipio…', 'en': 'Find your town…'}[lg]
    _js = "<script>(function(){var q=document.getElementById('mq');if(!q)return;var n=function(s){return s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')};q.addEventListener('input',function(){var v=n(q.value.trim());document.querySelectorAll('.mgrp').forEach(function(g){var any=0;g.querySelectorAll('.grid a').forEach(function(a){var ok=!v||n(a.textContent).indexOf(v)>=0;a.style.display=ok?'':'none';if(ok)any=1});g.style.display=any?'':'none'})})})()</script>"
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {T['muns']}</nav><h1>{T['idxh']}</h1><p class='lead'>{F(T['idxl'], km=n(S['tot']['km']), nl=nl)}</p><input id='mq' class='mq' type='search' placeholder='{_ph}' aria-label='{_ph}' autocomplete='off'>"
            + ''.join(f"<section class='mgrp'><h2><a href='{up}{cpath(lg, C)}'>{E(C['nm'])}</a> <span class='muted' style='font-size:16px'>· {km(C['km'])} km</span></h2><div class='grid'>"
                      + ''.join(f"<a href='{x['s']}.html'>{E(x['n'])} <span class='muted'>{km(x['km'])} km</span></a>" for x in sorted([x for x in MUN if x['c'] == C['c']], key=lambda x: x['n'])) + '</div></section>' for C in byc) + _js)
    page(lg, ipath(lg), {k: ipath(k) for k in LGS}, T['idxh'] + ' · Rodem', T['idxd'], body, dep, None, [('Rodem', ''), (T['muns'], ipath(lg))])
    urls.append(f"{SITE}/{ipath(lg)}")

POPP = {'sants': ('Estació de Sants', 41.3791, 2.1400), 'sf': ('Sagrada Família', 41.4036, 2.1744), 'pcat': ('Plaça de Catalunya', 41.3870, 2.1700), 'bnta': ('Barceloneta', 41.3800, 2.1890), 'zu': ('Zona Universitària', 41.3847, 2.1129),
  'forum': ('Fòrum', 41.4110, 2.2190), 'bdn': ('Badalona', 41.4500, 2.2474), 'lh': ("L'Hospitalet", 41.3596, 2.0997), 'pesp': ("Plaça d'Espanya", 41.3750, 2.1491), 'prat': ('El Prat de Llobregat', 41.3264, 2.0950),
  'sc': ('Sant Cugat', 41.4721, 2.0845), 'uab': ('UAB Bellaterra', 41.5022, 2.1043), 'corn': ('Cornellà', 41.3557, 2.0717), 'cdf': ('Castelldefels', 41.2800, 1.9770), 'guell': ('Parc Güell', 41.4145, 2.1527),
  'glo': ('Glòries', 41.4036, 2.1872), 'sab': ('Sabadell', 41.5463, 2.1086), 'trs': ('Terrassa', 41.5632, 2.0089), 'gir': ('Girona · estació', 41.9791, 2.8169), 'girv': ('Girona · Barri Vell', 41.9870, 2.8250),
  'tgn': ('Tarragona', 41.1170, 1.2550), 'reus': ('Reus', 41.1550, 1.1070), 'mat': ('Mataró', 41.5400, 2.4440), 'grn': ('Granollers', 41.6080, 2.2880), 'lle': ('Lleida · estació', 41.6205, 0.6330), 'lleu': ('Lleida · Universitat', 41.6150, 0.6200)}
POPR = [('sants', 'sf'), ('pcat', 'bnta'), ('zu', 'forum'), ('pcat', 'bdn'), ('sants', 'lh'), ('pesp', 'prat'), ('guell', 'pcat'), ('glo', 'bnta'), ('sc', 'uab'), ('corn', 'cdf'), ('sab', 'trs'), ('gir', 'girv'), ('tgn', 'reus'), ('mat', 'grn'), ('lle', 'lleu')]
POPH = {'ca': ('Rutes populars en bici', 'Toca una ruta i el planificador te la calcula per carrils bici i carrers tranquils.'), 'es': ('Rutas populares en bici', 'Toca una ruta y el planificador te la calcula por carriles bici y calles tranquilas.'), 'en': ('Popular bike routes', 'Tap a route and the planner works it out along bike lanes and quiet streets.')}
def poplinks(lg, up, hq, only=None):
    out = []
    for a, b in POPR:
        if only and a not in only: continue
        A, B = POPP[a], POPP[b]; d = hav({'y': A[1], 'x': A[2]}, {'y': B[1], 'x': B[2]})
        lab = (f"{A[0]} → {B[0]}")
        out.append(f"<a href='{up}index.html{hq}#planifica/{A[1]:.5f},{A[2]:.5f},{_q(A[0])}/{B[1]:.5f},{B[2]:.5f},{_q(B[0])}/segur'><b>{E(lab)}</b><span>~{km(d * 1.3)} km · ~{hmin(bike_min(d))}</span></a>")
    return f"<h2>{POPH[lg][0]}</h2><p class='muted'>{POPH[lg][1]}</p><div class='cards'>{''.join(out)}</div>"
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
   f=['<b>Rutes curtes i llargues</b>: de casa a la feina o de punta a punta de Catalunya, partides en etapes i amb els pobles per on passes.', '<b>Quatre perfils</b>: amb nens, més segura, equilibrada o més directa. I pots evitar la terra o les pujades.', '<b>Navegació amb GPS</b> i indicacions per veu, que es recalculen si et desvies.', '<b>Quant fas per cada tipus de via</b>: carril bici, zona pacificada, carrer tranquil o amb trànsit.', '<b>Perfil d’altitud</b>, calories i CO₂ estalviat.', '<b>Fins a 8 parades</b>, Casa i Feina desats i rutes recents.', '<b>Aparcaments de bici</b> i Bicing a prop del destí.', '<b>Funciona sense connexió</b> un cop has fet servir una zona.'],
   q=[('Puc planificar una ruta de llarga distància?', 'Sí. Escriu l’origen i el destí encara que siguin a 200 km. Rodem et diu quants quilòmetres són sense asfaltar, quant puges, per quins pobles passes i com partir la ruta en etapes.'), ('Quina ruta tria el planificador?', 'Prioritza els carrils bici exclusius, després els carrils a la calçada, els carrers de prioritat invertida i superilles, les zones 30 i els carrers de vianants, i evita les vies principals amb molt trànsit. Respecta els sentits únics.'), ('És gratis?', 'Sí. Rodem és gratuït, sense registre i sense publicitat.'), ('D’on surten les dades?', 'Dels carrers d’OpenStreetMap (ODbL) i dels carrils bici de carrilbici.opendata.cat.')],
   ctab='Obre el planificador', qh='Preguntes freqüents', fh='Què pots fer'),
 'es': dict(path='es/planificador-rutas-bici.html', alt='planificador-rutes-bici.html', t='Planificador de rutas en bici por Barcelona y Cataluña · Rodem',
   d='Calcula la ruta en bici más segura: por carriles bici, zonas 30, supermanzanas y calles tranquilas. Indicaciones paso a paso, navegación con GPS, perfil de altitud y GPX. Gratis.',
   h1='Planificador de rutas en bici', lead='Dinos de dónde sales y adónde vas: Rodem busca el camino que pasa por más carriles bici y zonas pacificadas y evita las vías con mucho tráfico.',
   f=['<b>Rutas cortas y largas</b>: de casa al trabajo o de punta a punta de Cataluña, divididas en etapas y con los pueblos por donde pasas.', '<b>Cuatro perfiles</b>: con niños, más segura, equilibrada o más directa. Y puedes evitar la tierra o las subidas.', '<b>Navegación con GPS</b> e indicaciones por voz, que se recalculan si te desvías.', '<b>Cuánto haces por cada tipo de vía</b>: carril bici, zona pacificada, calle tranquila o con tráfico.', '<b>Perfil de altitud</b>, calorías y CO₂ ahorrado.', '<b>Hasta 8 paradas</b>, Casa y Trabajo guardados y rutas recientes.', '<b>Aparcamientos de bici</b> y Bicing cerca del destino.', '<b>Funciona sin conexión</b> una vez has usado una zona.'],
   q=[('¿Puedo planificar una ruta de larga distancia?', 'Sí. Escribe el origen y el destino aunque estén a 200 km. Rodem te dice cuántos kilómetros son sin asfaltar, cuánto subes, por qué pueblos pasas y cómo dividir la ruta en etapas.'), ('¿Qué ruta elige el planificador?', 'Prioriza los carriles bici exclusivos, después los carriles en la calzada, las calles de prioridad invertida y supermanzanas, las zonas 30 y las calles peatonales, y evita las vías principales con mucho tráfico. Respeta los sentidos únicos.'), ('¿Es gratis?', 'Sí. Rodem es gratuito, sin registro y sin publicidad.'), ('¿De dónde salen los datos?', 'De las calles de OpenStreetMap (ODbL) y de los carriles bici de carrilbici.opendata.cat.')],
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
   f=['<b>Short and long routes</b>: from home to work or right across Catalonia, split into stages and with the towns you ride through.', '<b>Four profiles</b>: with kids, safest, balanced or most direct. You can also avoid unpaved roads or climbs.', '<b>GPS navigation</b> with voice directions that reroute if you go off course.', '<b>How much of each type of street</b>: bike lane, calmed zone, quiet street or busy road.', '<b>Elevation profile</b>, calories and CO₂ saved.', '<b>Up to 8 stops</b>, saved Home and Work, and recent routes.', '<b>Bike parking</b> and bike share near your destination.', '<b>Works offline</b> once you have used an area.'],
   q=[('Can I plan a long-distance route?', 'Yes. Type the start and the destination even if they are 200 km apart. Rodem tells you how much is unpaved, how much you climb, which towns you ride through and how to split the route into stages.'), ('Which route does the planner choose?', 'It favours dedicated bike lanes, then on-road lanes, shared-surface streets and superblocks, 30 km/h zones and pedestrian streets, and avoids busy main roads. It respects one-way streets.'), ('Is it free?', 'Yes. Rodem is free, with no sign-up and no ads.'), ('Where does the data come from?', 'Streets from OpenStreetMap (ODbL) and bike lanes from carrilbici.opendata.cat.')],
   ctab='Open the planner', qh='Frequently asked questions', fh='What you can do')
for lg in LGS:
    CUR[0] = lg
    T = L[lg]; X = SP[lg]; dep = 0 if lg == 'ca' else 1; up = '../' * dep; hq = '' if lg == 'ca' else '?lang=' + lg
    kw = dict(km=n(round(akm)), pob=n(apob), h=n(akm / apob * 1000, 2), nl=anl)
    rows = ''.join(f"<tr><td><a href='{up}{mpath(lg, x)}'>{E(x['n'])}</a></td><td class='n'>{n(x['pob'])}</td><td class='n'>{km(x['km'])}</td><td class='n'>{n(x['h'], 2)}</td><td class='n'>{ordn(x['rk'], lg) if x['rk'] else '–'}</td></tr>" for x in AM)
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › AMB</nav><h1>{X['h1']}</h1><p class='lead'>{F(X['lead'], **kw)}</p>"
            f"<div class='kv'><div><b>{n(round(akm))}</b><span>{T['kmcar']}</span></div><div><b>{n(akm / apob * 1000, 2)}</b><span>{T['kmh']}</span></div><div><b>{anl}/36</b><span>{T['mcar']}</span></div><div><b>{n(apob)}</b><span>{T['hab']}</span></div></div>"
            f"<div class='cta alt'><p>{X['cta']}</p><a class='btn pink' href='{up}index.html{hq}#planifica'>{X['ctab']}</a></div>"
            f"<h2>{X['p1h']}</h2><p>{X['p1']}</p>{poplinks(lg, up, hq, {'sants', 'pcat', 'zu', 'pesp', 'guell', 'glo', 'sc', 'corn'})}<h2>{X['tab']}</h2><table><tr><th>{X['m']}</th><th class='n'>{X['hb']}</th><th class='n'>{X['k']}</th><th class='n'>{X['kh']}</th><th class='n'>{X['rk']}</th></tr>{rows}</table>")
    page(lg, X['path'], {k: SP[k]['path'] for k in LGS}, F(X['t'], **kw), F(X['d'], **kw), body, dep, None, [('Rodem', ''), ('AMB', X['path'])])
    urls.append(f"{SITE}/{X['path']}")
    Y = PP[lg]
    body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {Y['h1']}</nav><h1>{Y['h1']}</h1><p class='lead'>{Y['lead']}</p>"
            f"<div class='cta alt'><p>{Y['lead'].split(':')[0]}</p><a class='btn pink' href='{up}index.html{hq}#planifica'>{Y['ctab']}</a></div>"
            f"<h2>{Y['fh']}</h2><ul>" + ''.join(f'<li>{x}</li>' for x in Y['f']) + "</ul>" + poplinks(lg, up, hq) + f"<h2>{Y['qh']}</h2>" + ''.join(f'<h3>{E(q)}</h3><p>{E(a2)}</p>' for q, a2 in Y['q']))
    page(lg, Y['path'], {k: PP[k]['path'] for k in LGS}, Y['t'], Y['d'], body, dep, Y['q'], [('Rodem', ''), (Y['h1'], Y['path'])])
    urls.append(f"{SITE}/{Y['path']}")
exec(_EX[1])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_guides.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gen_streets.py')).read())
def _sm(u):
    pth = u.replace(SITE + '/', '')
    al = PATHALT.get(pth, {})
    x = ''.join(f'<xhtml:link rel="alternate" hreflang="{k}" href="{SITE}/{v}"/>' for k, v in al.items())
    im = f'<image:image><image:loc>{SITE}/{OGMAP[pth]}</image:loc></image:image>' if pth in OGMAP else ''
    return f'<url><loc>{u}</loc><lastmod>{AVUI if pth in CANVIADES else LASTMOD.get(u, AVUI)}</lastmod>{x}{im}</url>'
open(f'{D}/sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' + ''.join(_sm(u) for u in urls) + '</urlset>')
open(f'{D}/robots.txt', 'w').write(f'User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n')
CUR[0] = 'ca'
_top = sorted(MUN, key=lambda x: -x['km'])[:30]
open(f'{D}/llms.txt', 'w').write(f"""# Rodem · Mapa bici Catalunya

> Mapa gratuït dels carrils bici de tot Catalunya (947 municipis, {n(S['tot']['km'])} km), amb zones pacificades, vies verdes i un planificador de rutes en bici que prioritza carrils bici i carrers tranquils, per a trajectes urbans i de llarga distància per tot Catalunya (amb desnivell, etapes i fins a 8 parades). Funciona com a web i com a app (PWA) sense connexió. Dades obertes d'OpenStreetMap (ODbL) i carrilbici.opendata.cat. Disponible en català, castellà i anglès.

## Principal
- [Mapa i planificador]({SITE}/): mapa interactiu de carrils bici i planificador de rutes (català)
- [Mapa y planificador]({SITE}/castellano.html): versión en castellano
- [Map and route planner]({SITE}/english.html): English version
- [Planificador de rutes en bici]({SITE}/planificador-rutes-bici.html): com funciona el planificador
- [Carril bici a l'AMB]({SITE}/carril-bici-amb.html): els 36 municipis de l'Àrea Metropolitana de Barcelona
- [Rànquing de municipis]({SITE}/ranquing-carril-bici.html): municipis amb més carril bici
- [Rutes en bici i vies verdes]({SITE}/rutes/index.html)
- [Sortides en bici des de Barcelona]({SITE}/sortides-bici-barcelona.html): rutes des de la ciutat i combinades amb tren, i normes per portar la bici al tren
- [Normes per anar en bici a Catalunya i Barcelona]({SITE}/normes-bici-catalunya.html): casc, vorera, avançaments (reforma DGT d'octubre de 2026)
- [Tots els municipis]({SITE}/municipis/index.html): fitxa de carril bici de cada municipi
- [Anar a la feina en bici]({SITE}/anar-a-la-feina-en-bici.html): guia pràctica per anar a treballar en bici
- [Carrers amb carril bici]({SITE}/carrers/index.html): Diagonal, Gran Via, Meridiana i més de 200 carrers i vies amb mapa

## Municipis amb més carril bici
""" + ''.join(f"- [Carril bici a {x['n']}]({SITE}/{mpath('ca', x)}): {km(x['km'])} km\n" for x in _top) + f"""
## Optional
- [Sitemap]({SITE}/sitemap.xml)
""")
json.dump(OGSRC, open(os.path.join(__import__('tempfile').gettempdir(), 'og_src.json'), 'w'), ensure_ascii=False)
print(len(urls), 'urls')

open(f'{D}/404.html', 'w').write(f"""<!DOCTYPE html><html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pàgina no trobada · Rodem</title><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg"><style>{CSS.replace('../fonts/', '/fonts/')}</style></head><body><header><a class="logo" href="/">{LOGO}<span class="lw">Rodem<small>Mapa bici Catalunya</small></span></a><a class="btn" href="/#mapa" style="margin-left:auto">Obre el mapa</a></header><main><h1>Aquí no hi ha carril 🚲</h1><p class="lead">No hem trobat aquesta pàgina. · No hemos encontrado esta página. · We couldn’t find this page.</p><div class="cta"><p>Planifica una ruta o busca el teu poble.</p><a class="btn pink" href="/#planifica">Planifica una ruta</a></div><p><a href="/municipis/index.html">Tots els municipis</a> · <a href="/es/municipios/index.html">Todos los municipios</a> · <a href="/en/municipalities/index.html">All municipalities</a></p></main></body></html>""")
