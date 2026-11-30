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
