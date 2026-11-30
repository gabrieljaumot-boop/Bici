const fs=require('fs');
global.addEventListener=()=>{};const src=fs.readFileSync('/home/claude/site/src/planner.js','utf8');
const P=new Function('store','lang',src+';return{xConvert,buildGraph,astar,describe,snapPair,tilesFor}')({get:(k,d)=>d},'ca');
const osm=JSON.parse(fs.readFileSync('/tmp/mock_bcn.json'));
// split into 0.04 tiles like the real app (each tile = ways intersecting bbox), to test tile seams
const PT=0.04,tiles={};
osm.elements.forEach(e=>{const ks=new Set(e.geometry.map(g=>Math.floor(g.lat/PT)+'_'+Math.floor(g.lon/PT)));ks.forEach(k=>(tiles[k]=tiles[k]||[]).push(e))});
const T=Object.entries(tiles).map(([k,els])=>{const[ty,tx]=k.split('_').map(Number);return P.xConvert({elements:els},[ty*PT,tx*PT,(ty+1)*PT,(tx+1)*PT])});
const t0=Date.now();const G=P.buildGraph(T);console.log('tiles',T.length,'nodes',G.N,'edges',G.E,'build',Date.now()-t0+'ms');
let rnd=1;const R=()=>{rnd=(rnd*16807)%2147483647;return rnd/2147483647};
const stats={ok:0,nosnap:0,noroute:0,broken:0,wrongway:0,ms:[],ratio:[],safe:[]};
for(let i=0;i<300;i++){
  const a=[41.36+R()*0.09,2.10+R()*0.11],b=[41.36+R()*0.09,2.10+R()*0.11];
  const prof=['nens','segur','equil','rapid'][i%4];
  const sp=P.snapPair(G,a,b);if(!sp){stats.nosnap++;continue}
  const t=Date.now();let es=P.astar(G,sp[0][0],sp[1][0],prof);if(es&&prof!=='rapid'){const er=P.astar(G,sp[0][0],sp[1][0],'rapid');const L=x=>x.reduce((q,e)=>q+G.len[e],0),dr=L(er);const CH=['nens','segur','equil','rapid'];let k=CH.indexOf(prof);while(k<3&&L(es)>dr*1.7+300){k++;es=k===3?er:P.astar(G,sp[0][0],sp[1][0],CH[k])||es}}stats.ms.push(Date.now()-t);
  if(!es){stats.noroute++;continue}
  let ok=true;for(let j=1;j<es.length;j++)if(G.to[es[j-1]]!==G.to[es[j]^1])ok=false;
  if(es.length&&(G.to[es[0]^1]!==sp[0][0]||G.to[es[es.length-1]]!==sp[1][0]))ok=false;
  if(!ok){stats.broken++;continue}
  const D=P.describe(G,es);
  // wrong-way edges must be shown as walking
  const ww=es.filter(e=>G.rev[e]).length;const walkM=D.by.walk;if(ww&&walkM<=0)stats.wrongway++;
  const crow=Math.hypot(a[0]-b[0],(a[1]-b[1])*0.75)*111320;if(crow>500){stats.ratio.push(D.dist/crow);(stats['r_'+prof]=stats['r_'+prof]||[]).push([D.dist/crow,Math.round(crow),Math.round(D.dist),Math.round(D.by.walk)])}
  stats.safe.push((D.by.cyc+D.by.pac)/D.dist);
  if(!D.steps.length||!isFinite(D.time))stats.broken++;else stats.ok++;
}
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,mx=a=>Math.max(...a);
console.log({ok:stats.ok,nosnap:stats.nosnap,noroute:stats.noroute,broken:stats.broken,wrongwayUnmarked:stats.wrongway,
  msAvg:Math.round(avg(stats.ms)),msMax:mx(stats.ms),detourAvg:avg(stats.ratio).toFixed(2),detourMax:mx(stats.ratio).toFixed(2),safeAvg:(avg(stats.safe)*100).toFixed(0)+'%'});
for(const p of ['nens','segur','equil','rapid']){const r=stats['r_'+p];console.log(p,'avg',avg(r.map(x=>x[0])).toFixed(2),'worst',r.sort((x,y)=>y[0]-x[0]).slice(0,3).map(x=>x.map(v=>typeof v==='number'?+v.toFixed(2):v).join('/')).join('  '))}
