/* Rodem · service worker: app sense connexió */
const V='rodem-f43cff0e';
const CORE=['./','index.html','app.c9036cd6.js','motor.39bd5777.js','data.json','geo.topo.json','stats.json','plan_demo.json','xarxa/index.json','cerca/index.json','tren.json','osm.json','bcn_carrers.json','icon.svg','hero.webp','hero-s.webp','hero-dark.webp','icon-192.png','icon-512.png','manifest.webmanifest','fonts/instrument-sans-latin-400-normal.woff2','fonts/instrument-sans-latin-500-normal.woff2','fonts/instrument-sans-latin-600-normal.woff2','fonts/instrument-sans-latin-700-normal.woff2'];
const TILES='rodem-tiles',FONTS='rodem-fonts',MAXT=6000;
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('rodem-')&&!['rodem-tiles','rodem-fonts','rodem-xarxa'].includes(k)&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
async function trim(){const c=await caches.open(TILES);const ks=await c.keys();if(ks.length>MAXT)for(const k of ks.slice(0,ks.length-MAXT))await c.delete(k)}
async function tile(req){const c=await caches.open(TILES);const hit=await c.match(req);if(hit)return hit;try{const r=await fetch(req);if(r.ok||r.type==='opaque'){c.put(req,r.clone());if(Math.random()<.02)trim()}return r}catch(e){return new Response('',{status:504})}}
async function swr(cacheName,req){const c=await caches.open(cacheName);const hit=await c.match(req);const net=fetch(req).then(r=>{if(r.ok||r.type==='opaque')c.put(req,r.clone());return r}).catch(()=>hit);return hit||net}
async function netFirst(req){const c=await caches.open(V);try{const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r}catch(e){return (await c.match(req))||(await c.match('index.html'))}}
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;const u=new URL(req.url);
  if(u.hostname.endsWith('basemaps.cartocdn.com')||u.hostname==='geoserveis.icgc.cat')return e.respondWith(tile(req));
  if(u.hostname.includes('fonts.g'))return e.respondWith(swr(FONTS,req));
  if(u.origin!==location.origin)return;
  if(req.mode==='navigate'||u.pathname.endsWith('.html')||u.pathname.endsWith('/'))return e.respondWith(netFirst(req));
  e.respondWith(swr(V,req));
});
/* desar una zona per a ús sense connexió */
self.addEventListener('message',async e=>{
  if(!e.data||e.data.type!=='save-tiles')return;const urls=e.data.urls||[];const c=await caches.open(TILES);let done=0,fail=0;
  const src=e.source;const step=async u=>{try{if(!(await c.match(u))){const r=await fetch(u,{mode:'no-cors'});await c.put(u,r)}}catch(x){fail++}done++;if(done%25===0||done===urls.length)src&&src.postMessage({type:'save-progress',done,total:urls.length,fail})};
  for(let i=0;i<urls.length;i+=6)await Promise.all(urls.slice(i,i+6).map(step));
});
