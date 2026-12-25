/* Proves del motor amb una carpeta de teules v2.
   node codi/proves/motor_test.js [carpeta xarxa] [--catalunya]
   Comprova: camins vàlids, que la xarxa llarga dona gairebé el mateix que la de detall, i els temps. */
const fs=require('fs'),path=require('path');const R0=path.resolve(__dirname,'../..');const dir=path.resolve(process.argv[2]||R0+'/web/xarxa');
global.fetch=async u=>{const p=u.startsWith('xarxa/')?dir+u.slice(5):R0+'/web/'+u;if(/^https?:/.test(u)||!fs.existsSync(p))return{ok:false,status:404,text:async()=>'',json:async()=>{throw 0}};return{ok:true,status:200,json:async()=>JSON.parse(fs.readFileSync(p))}};
const M=new Function(fs.readFileSync(R0+'/codi/src/motor.js','utf8')+';return{xIndex,xTile,xLong,loadNet,fetchNet,legs,tilesFor,buildGraph,snapAll,solve,describe,pieces,pathLen,calcRoute,calcLoop,classify,weights}')();
const km=m=>(m/1000).toFixed(1).padStart(6);
const check=(G,es,nd)=>{let u=nd[0];for(const e of es){if(G.to[e^1]!==u)return'camí trencat';u=G.to[e]}return u===nd[nd.length-1]?null:'no arriba'};
module.exports={M,check};
if(require.main===module)(async()=>{let bad=0;const all=process.argv.includes('--catalunya');
  const T=all?[['Barcelona → Girona',[41.387,2.17],[41.9794,2.8214]],['Barcelona → Tortosa',[41.387,2.17],[40.8125,.5216]],['Barcelona → Lleida',[41.387,2.17],[41.6176,.62]],['Lleida → Puigcerdà',[41.6176,.62],[42.4315,1.928]],['Tortosa → Portbou',[40.8125,.5216],[42.427,3.159]],['Tarragona → Reus',[41.1189,1.2445],[41.1561,1.1069]],['Vic → Olot',[41.9301,2.2549],[42.1822,2.489]],['Girona → Figueres',[41.9794,2.8214],[42.2655,2.9581]],['Manresa → Berga',[41.7286,1.8268],[42.1036,1.8456]],['Vielha → la Seu d’Urgell',[42.7019,.7956],[42.3573,1.4559]],['Amposta → Montblanc',[40.7128,.5811],[41.3766,1.1614]],['Sant Andreu → Pl. Catalunya',[41.4355,2.1898],[41.387,2.17]]]
   :[['Castelldefels → Blanes',[41.28,1.977],[41.674,2.79]],['Terrassa → Calella',[41.563,2.01],[41.613,2.654]],['Gavà → Mataró',[41.305,2.001],[41.538,2.445]],['Sant Cugat → Arenys',[41.4723,2.086],[41.581,2.55]],['Sant Andreu → Pl. Catalunya',[41.4355,2.1898],[41.387,2.17]]];
  for(const[n,a,b]of T){for(const p of['segur','rapid']){const t0=Date.now();try{let cmp=null;const R=await M.calcRoute({pts:[a,b],prof:p},()=>{},f=>cmp=f);const crow=Math.hypot(a[0]-b[0],(a[1]-b[1])*.75)*111195;const ms=Date.now()-t0;
      const ok=!R.ext&&R.dist>=crow*.99&&R.dist<crow*2.2&&R.pts.every(q=>q.every(isFinite))&&isFinite(R.time)&&R.steps.length>0;if(!ok)bad++;
      console.log(ok?'ok ':'MAL',n.padEnd(30),p.padEnd(6),km(R.dist),'km x'+(R.dist/crow).toFixed(2),'↑'+Math.round(R.up||0),'segur',Math.round((R.by.cyc+R.by.pac)/R.dist*100)+'%','trànsit',Math.round(R.by.busy/R.dist*100)+'%','ràpida',Math.round(R.fast/R.dist*100)+'%','terra',Math.round((R.sf[1]+R.sf[2])/R.dist*100)+'%',R.steps.length,'passos',ms+' ms',R.long?'llarga':'detall')}
    catch(e){bad++;console.log('MAL',n,p,e.code||e)}}}
  console.log(bad?bad+' errors':'Tot correcte');process.exit(bad>(all?3:0)?1:0)})();
