import re
N='/home/claude/node_modules';S='/home/claude/site/src'
s=open(f'{S}/template.html').read()
css=open(f'{N}/leaflet/dist/leaflet.css').read();css=re.sub(r'/\*.*?\*/','',css,flags=re.S);css=re.sub(r'\s+',' ',css)
app=open(f'{S}/app.js').read().replace('/*I18N*/',open(f'{S}/i18n.js').read()).replace('/*PLANNER*/',open(f'{S}/planner.js').read())
import subprocess
open('/tmp/app_src.js','w').write(app)
subprocess.run(['/home/claude/node_modules/.bin/esbuild','/tmp/app_src.js','--minify','--target=es2020','--outfile=/tmp/app_min.js','--log-level=error'],check=True)
bundle=open(f'{N}/leaflet/dist/leaflet.js').read()+'\n'+open(f'{N}/topojson-client/dist/topojson-client.min.js').read()+'\n'+open('/tmp/app_min.js').read()
import hashlib;h=hashlib.md5(bundle.encode()).hexdigest()[:8]
import glob,os
for f in glob.glob('/home/claude/site/dist/app.*.js'): os.remove(f)
open(f'/home/claude/site/dist/app.{h}.js','w').write(bundle)
open('/home/claude/site/dist/.appjs','w').write(f'app.{h}.js')
import json as _j
_faq=_j.loads(subprocess.run(['node','-e',open(f'{S}/i18n.js').read().replace('const T=','global.T=',1)+';process.stdout.write(JSON.stringify(T.ca.faq))'],capture_output=True,text=True,check=True).stdout)
s=s.replace('<!--FAQLD-->','<script type="application/ld+json">'+_j.dumps({'@context':'https://schema.org','@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in _faq]},ensure_ascii=False).replace('<','\\u003c')+'</script>')
_S=_j.load(open('/home/claude/site/dist/stats.json'))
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
open('/home/claude/site/dist/index.html','w').write(s)
open('/tmp/app.js','w').write(app)
print(len(s))

import re as _re
sw=open('/home/claude/site/dist/sw.js').read()
sw=_re.sub(r"'app\.[0-9a-f]{8}\.js',",'',sw)
sw=sw.replace("const CORE=['./','index.html',",f"const CORE=['./','index.html','app.{h}.js',")
sw=_re.sub(r"const V='rodem-v[^']*';",f"const V='rodem-{h}';",sw)
if "'plan_demo.json'" not in sw: sw=sw.replace("'stats.json',","'stats.json','plan_demo.json','xarxa/index.json',")
open('/home/claude/site/dist/sw.js','w').write(sw)

# ---------- portades estàtiques en castellà i anglès (per al SEO) ----------
_T=_j.loads(subprocess.run(['node','-e',open(f'{S}/i18n.js').read().replace('const T=','global.T=',1)+';process.stdout.write(JSON.stringify(T))'],capture_output=True,text=True,check=True).stdout)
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
    x=x.replace('<html lang="ca"',f'<html lang="{lg}"',1)
    x=_re.sub(r'<title>[^<]*</title>',f'<title>{M["title"]}</title>',x,1)
    x=_re.sub(r'<meta name="description" content="[^"]*">',f'<meta name="description" content="{_html.escape(M["desc"])}">',x,1)
    x=_re.sub(r'<meta property="og:title" content="[^"]*">',f'<meta property="og:title" content="{_html.escape(M["title"])}">',x,1)
    x=_re.sub(r'<meta property="og:description" content="[^"]*">',f'<meta property="og:description" content="{_html.escape(M["desc"])}">',x,1)
    x=x.replace(f'<link rel="canonical" href="{SITE}/">',f'<link rel="canonical" href="{SITE}/{M["f"]}">',1)
    x=x.replace(f'<meta property="og:url" content="{SITE}/">',f'<meta property="og:url" content="{SITE}/{M["f"]}">',1)
    x=x.replace('<meta property="og:locale" content="ca_ES">',f'<meta property="og:locale" content="{M["loc"]}">',1)
    for a_,b_ in [('municipis/','es/municipios/' if lg=='es' else 'en/municipalities/')]:
        x=_re.sub(r'href="municipis/([^"]+)" data-href-ca',lambda m:f'href="{b_}{m.group(1)}" data-href-ca',x)
    def _rh(m_):
        tag=m_.group(0); alt=_re.search(r'data-href-'+lg+r'="([^"]*)"',tag)
        return _re.sub(r'\bhref="[^"]*"','href="'+alt.group(1)+'"',tag,1) if alt else tag
    x=_re.sub(r'<a [^>]*data-href-'+lg+r'="[^"]*"[^>]*>',_rh,x)
    x=x.replace('</head>',f'<script>window.RODEM_LANG="{lg}"</script></head>',1)
    _faqL=T['faq'];x=_re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema.org", "@type": "FAQPage".*?</script>','<script type="application/ld+json">'+_j.dumps({'@context':'https://schema.org','@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in _faqL]},ensure_ascii=False).replace('<','\\u003c')+'</script>',x,1,flags=_re.S)
    open(f'/home/claude/site/dist/{M["f"]}','w').write(x)
