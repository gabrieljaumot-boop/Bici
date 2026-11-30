import asyncio,json,sys,urllib.parse
from playwright.async_api import async_playwright
M=json.load(open('/tmp/mock_bcn.json'))['elements']
BB=[]
for e in M:
    la=[g['lat'] for g in e['geometry']];lo=[g['lon'] for g in e['geometry']];BB.append((min(la),min(lo),max(la),max(lo)))
calls=[]
async def ovp(route,req):
    q=urllib.parse.unquote_plus(req.post_data.split('=',1)[1]);import re
    s,w,n,e=map(float,re.search(r'\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)',q).groups())
    if 'amenity' in q:
        import random;rnd=random.Random(int(s*1000+w*1000));els=[{'type':'node','id':i,'lat':s+rnd.random()*(n-s),'lon':w+rnd.random()*(e-w),'tags':{'amenity':rnd.choice(['bicycle_parking','bicycle_parking','bicycle_rental','drinking_water','bicycle_repair_station']),'capacity':'8','name':'Test'}} for i in range(400)]
    else: els=[M[i] for i,b in enumerate(BB) if b[0]<=n and b[2]>=s and b[1]<=e and b[3]>=w]
    calls.append((s,w,len(els)))
    await route.fulfill(status=200,content_type='application/json',body=json.dumps({'elements':els}),headers={'Access-Control-Allow-Origin':'*'})
async def meteo(route,req):
    import urllib.parse as U,math
    if 'forecast' in req.url:
        await route.fulfill(status=200,content_type='application/json',body=json.dumps({'current':{'temperature_2m':16.4,'precipitation':0,'weather_code':2,'wind_speed_10m':14},'hourly':{'precipitation_probability':[10,20,60]}}),headers={'Access-Control-Allow-Origin':'*'});return
    qs=U.parse_qs(U.urlparse(req.url).query);la=[float(x) for x in qs['latitude'][0].split(',')]
    await route.fulfill(status=200,content_type='application/json',body=json.dumps({'elevation':[round(12+ (x-41.38)*2600+ 6*math.sin(i/3),1) for i,x in enumerate(la)]}),headers={'Access-Control-Allow-Origin':'*'})
async def photon(route,req):
    await route.fulfill(status=200,content_type='application/json',body=json.dumps({'features':[{'geometry':{'coordinates':[2.1744,41.4036]},'properties':{'name':'Sagrada Família','city':'Barcelona'}}]}),headers={'Access-Control-Allow-Origin':'*'})
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        mob='mob' in sys.argv
        c=await b.new_context(viewport={'width':390,'height':844} if mob else {'width':1400,'height':900},device_scale_factor=2 if mob else 1,service_workers='block',is_mobile=mob,has_touch=mob)
        await c.route('**/api/interpreter',ovp);await c.route('**/api.open-meteo.com/**',meteo);await c.route('**/photon.komoot.io/**',photon)
        pg=await c.new_page();errs=[]
        pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None);pg.on('pageerror',lambda e:errs.append(str(e)))
        h=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].startswith('#') else '#planifica/41.43550,2.18980/41.38700,2.17000/segur'
        await pg.goto('http://localhost:8765/index.html'+h);await pg.wait_for_timeout(6000)
        await pg.evaluate("document.getElementById('coach')&&document.getElementById('coach').classList.remove('on')")
        await pg.screenshot(path='/tmp/pl1.png')
        txt=await pg.evaluate("document.querySelector('#plout')&&document.querySelector('#plout').innerText.slice(0,500)")
        print(txt);print('calls',len(calls),calls[:3]);print('ERR',[e for e in errs if 'TUNNEL' not in e and '504' not in e and 'cartocdn' not in e][:5])
        if 'search' in sys.argv:
            await pg.goto('http://localhost:8765/index.html#planifica');await pg.wait_for_timeout(2500)
            await pg.fill('#pla','Sagrada');await pg.wait_for_timeout(900);await pg.screenshot(path='/tmp/pl2.png')
            await pg.keyboard.press('Enter');await pg.fill('#plb','Diagonal');await pg.wait_for_timeout(900);await pg.keyboard.press('Enter');await pg.wait_for_timeout(4000);await pg.screenshot(path='/tmp/pl3.png')
            print(await pg.evaluate("location.hash"))
        await b.close()
if __name__=="__main__": asyncio.run(m())
