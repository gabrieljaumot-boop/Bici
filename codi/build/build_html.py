import re,os,tempfile
_B=os.path.dirname(os.path.abspath(__file__));_C=os.path.dirname(_B)   # codi/build, codi
N=os.path.join(_C,'node_modules');S=os.path.join(_C,'src');W=os.path.join(os.path.dirname(_C),'web');TMP=tempfile.mkdtemp(prefix='rodem_')
s=open(f'{S}/template.html').read()
css=open(f'{N}/leaflet/dist/leaflet.css').read();css=re.sub(r'/\*.*?\*/','',css,flags=re.S);css=re.sub(r'\s+',' ',css)
app=open(f'{S}/app.js').read().replace('/*I18N*/',open(f'{S}/i18n.js').read()).replace('/*MOTOR*/',open(f'{S}/motor.js').read()).replace('/*CERCA*/',open(f'{S}/cerca.js').read()).replace('/*PLANNER*/',open(f'{S}/planner.js').read()).replace('/*TREN*/',open(f'{S}/tren.js').read())
import json as _j
app=app.replace('/*OSM_DATE*/',_j.load(open(f'{W}/osm.json'))['date'])
import subprocess
import hashlib,glob
# el motor de rutes, sol, per al Web Worker
open(f'{TMP}/motor.js','w').write(open(f'{S}/motor.js').read())
subprocess.run([f'{N}/.bin/esbuild',f'{TMP}/motor.js','--minify','--target=es2020',f'--outfile={TMP}/motor_min.js','--log-level=error'],check=True)
_m=open(f'{TMP}/motor_min.js').read();MJ='motor.'+hashlib.md5(_m.encode()).hexdigest()[:8]+'.js'
for f in glob.glob(f'{W}/motor.*.js'): os.remove(f)
open(f'{W}/{MJ}','w').write(_m);app=app.replace('/*MOTOR_JS*/',MJ)
open(f'{TMP}/app_src.js','w').write(app)
subprocess.run([f'{N}/.bin/esbuild',f'{TMP}/app_src.js','--minify','--target=es2020',f'--outfile={TMP}/app_min.js','--log-level=error'],check=True)
bundle=open(f'{N}/leaflet/dist/leaflet.js').read()+'\n'+open(f'{N}/topojson-client/dist/topojson-client.min.js').read()+'\n'+open(f'{TMP}/app_min.js').read()
import hashlib;h=hashlib.md5(bundle.encode()).hexdigest()[:8]
import glob,os
for f in glob.glob(f'{W}/app.*.js'): os.remove(f)
open(f'{W}/app.{h}.js','w').write(bundle)
import json as _j
_faq=_j.loads(subprocess.run(['node','-e',open(f'{S}/i18n.js').read().replace('const T=','global.T=',1)+';process.stdout.write(JSON.stringify(T.ca.faq))'],capture_output=True,text=True,check=True).stdout)
s=s.replace('<!--FAQLD-->','<script type="application/ld+json">'+_j.dumps({'@context':'https://schema.org','@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in _faq]},ensure_ascii=False).replace('<','\\u003c')+'</script>')
_S=_j.load(open(f'{W}/stats.json'))
import unicodedata as _u,re as _r
def _slug(x):
    x=_u.normalize('NFD',x.lower().replace('’',"'")).encode('ascii','ignore').decode();return _r.sub(r'[^a-z0-9]+','-',x).strip('-')
_top=sorted(_S['mun'],key=lambda m:-m[3])[:24]
_cl=''.join(f'<a class="noframe" href="municipis/{_slug(m[0])}.html" data-href-ca="municipis/{_slug(m[0])}.html" data-href-es="es/municipios/{_slug(m[0])}.html" data-href-en="en/municipalities/{_slug(m[0])}.html"><b>{m[0]}</b><span>{m[5]:.0f} km</span></a>' for m in _top)
s=s.replace('<!--CITYLINKS-->',_cl)
_cms=sorted(_S['com'].values(),key=lambda c:c['nm'])
s=s.replace('<!--COMLINKS-->',' · '.join(f'<a class="noframe" href="comarques/{_slug(c["nm"])}.html" data-href-ca="comarques/{_slug(c["nm"])}.html" data-href-es="es/comarcas/{_slug(c["nm"])}.html" data-href-en="en/comarques/{_slug(c["nm"])}.html">{c["nm"]}</a>' for c in _cms))
s=s.replace('/*LEAFLET_CSS*/',css).replace('/*APP_CSS*/',open(f'{S}/app.css').read())
s=s.replace('<script>/*LEAFLET_JS*/</script>\n<script>/*TOPO_JS*/</script>\n<script>/*APP_JS*/</script>',f'<script src="app.{h}.js" defer></script>')
open(f'{W}/index.html','w').write(s)
print(len(s))

import re as _re
sw=open(f'{W}/sw.js').read()
sw=_re.sub(r"'app\.[0-9a-f]{8}\.js',",'',sw)
sw=_re.sub(r"'motor\.[0-9a-f]{8}\.js',",'',sw)
sw=sw.replace("const CORE=['./','index.html',",f"const CORE=['./','index.html','app.{h}.js','{MJ}',")
# la versió canvia si canvia l'app o les dades: així l'app instal·lada es posa al dia i esborra la memòria antiga
_v=hashlib.md5(h.encode()+b''.join(open(f'{W}/{f}','rb').read() for f in ('index.html','data.json','geo.topo.json','stats.json','osm.json','bcn_carrers.json','tren.json'))).hexdigest()[:8]
sw=_re.sub(r"const V='rodem-[^']*';",f"const V='rodem-{_v}';",sw)
if "'cerca/index.json'" not in sw: sw=sw.replace("'xarxa/index.json',","'xarxa/index.json','cerca/index.json',")
if "'tren.json'" not in sw: sw=sw.replace("'cerca/index.json',","'cerca/index.json','tren.json',",1)
if "'plan_demo.json'" not in sw: sw=sw.replace("'stats.json',","'stats.json','plan_demo.json','xarxa/index.json',")
open(f'{W}/sw.js','w').write(sw)

# ---------- portades estàtiques en castellà i anglès (per al SEO) ----------
_T=_j.loads(subprocess.run(['node','-e',open(f'{S}/i18n.js').read().replace('const T=','global.T=',1)+';process.stdout.write(JSON.stringify({...T,_AR:AR}))'],capture_output=True,text=True,check=True).stdout)
T_AR={'es':{k:v[0] for k,v in _T['_AR'].items()},'en':{k:v[1] for k,v in _T['_AR'].items()}}
SITE='https://mapabicicatalunya.com'
META={'es':dict(f='castellano.html',loc='es_ES',title='Mapa bici Cataluña: carriles bici y planificador de rutas | Rodem',
  desc='Mapa de carril bici de Barcelona y toda Cataluña, zonas 30 y vías verdes, con un planificador de rutas por las calles más tranquilas. Gratis, también como app.'),
 'en':dict(f='english.html',loc='en_GB',title='Catalonia bike map: bike lanes and route planner (Barcelona) | Rodem',
  desc='Bike lane map of Barcelona and all of Catalonia, 30 km/h zones and greenways, with a route planner along the quietest streets. Free, also as an app.')}
for lg,M in META.items():
    T=_T[lg];x=s
    def rep(m):
        k=m.group(3);v=T.get(k)
        return m.group(1)+_html.escape(v,quote=False)+m.group(4) if isinstance(v,str) else m.group(0)
    import html as _html
    x=_re.sub(r'(<(\w+)\b[^>]*\sdata-i="([\w-]+)"[^>]*>)([^<]*)(?=</\2>)',lambda m:(m.group(1)+_html.escape(T[m.group(3)],quote=False)) if isinstance(T.get(m.group(3)),str) else m.group(0),x)
    x=_re.sub(r'(<input\b[^>]*\sdata-ip="([\w-]+)"[^>]*\splaceholder=")[^"]*"',lambda m:m.group(1)+_html.escape(T.get(m.group(2),''))+'"',x)
    _ar=T_AR[lg];x=_re.sub(r'aria-label="([^"]*)"',lambda m:f'aria-label="{_ar.get(m.group(1),m.group(1))}"',x)
    x=x.replace('<html lang="ca"',f'<html lang="{lg}"',1)
    x=_re.sub(r'<title>[^<]*</title>',f'<title>{M["title"]}</title>',x,count=1)
    x=_re.sub(r'<meta name="description" content="[^"]*">',f'<meta name="description" content="{_html.escape(M["desc"])}">',x,count=1)
    x=_re.sub(r'<meta property="og:title" content="[^"]*">',f'<meta property="og:title" content="{_html.escape(M["title"])}">',x,count=1)
    x=_re.sub(r'<meta property="og:description" content="[^"]*">',f'<meta property="og:description" content="{_html.escape(M["desc"])}">',x,count=1)
    x=x.replace(f'<link rel="canonical" href="{SITE}/">',f'<link rel="canonical" href="{SITE}/{M["f"]}">',1)
    x=x.replace(f'<meta property="og:url" content="{SITE}/">',f'<meta property="og:url" content="{SITE}/{M["f"]}">',1)
    x=x.replace('<meta property="og:locale" content="ca_ES">',f'<meta property="og:locale" content="{M["loc"]}">',1)
    for a_,b_ in [('municipis/','es/municipios/' if lg=='es' else 'en/municipalities/')]:
        x=_re.sub(r'href="municipis/([^"]+)" data-href-ca',lambda m:f'href="{b_}{m.group(1)}" data-href-ca',x)
    def _rh(m_):
        tag=m_.group(0); alt=_re.search(r'data-href-'+lg+r'="([^"]*)"',tag)
        return _re.sub(r'\bhref="[^"]*"','href="'+alt.group(1)+'"',tag,count=1) if alt else tag
    x=_re.sub(r'<a [^>]*data-href-'+lg+r'="[^"]*"[^>]*>',_rh,x)
    x=x.replace('</head>',f'<script>window.RODEM_LANG="{lg}"</script></head>',1)
    _faqL=T['faq'];x=_re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema.org", "@type": "FAQPage".*?</script>','<script type="application/ld+json">'+_j.dumps({'@context':'https://schema.org','@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in _faqL]},ensure_ascii=False).replace('<','\\u003c')+'</script>',x,count=1,flags=_re.S)
    open(f'{W}/{M["f"]}','w').write(x)
