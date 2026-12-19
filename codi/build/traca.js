/* Traça rutes sobre la xarxa de web/xarxa amb el mateix motor que el planificador de l'app.
   Entrada (stdin): [{id, prof, way:[[lat,lon],...]}]   Sortida (stdout): {id:{pts,dist,by,snap}} */
const fs=require('fs'),path=require('path');const R0=path.resolve(__dirname,'../..');global.addEventListener=()=>{};
const P=new Function('store','lang',fs.readFileSync(R0+'/codi/src/planner.js','utf8')+';return{buildGraph,astar,describe,comps}')({get:(k,d)=>d},'ca');
const idx=JSON.parse(fs.readFileSync(R0+'/web/xarxa/index.json')).tiles;
const out={};
for(const r of JSON.parse(fs.readFileSync(0))){
  const la=r.way.map(w=>w[0]),lo=r.way.map(w=>w[1]),p=.03,b=[Math.min(...la)-p,Math.min(...lo)-p,Math.max(...la)+p,Math.max(...lo)+p];
  const G=P.buildGraph(idx.filter(k=>{const[y,x]=k.split('_').map(Number);return y*.04<b[2]&&(y+1)*.04>b[0]&&x*.04<b[3]&&(x+1)*.04>b[1]}).map(k=>JSON.parse(fs.readFileSync(`${R0}/web/xarxa/${k}.json`))));
  const c=P.comps(G),cnt={};for(let i=0;i<G.N;i++)cnt[c[i]]=(cnt[c[i]]||0)+1;const big=+Object.keys(cnt).sort((x,y)=>cnt[y]-cnt[x])[0];
  const nd=r.way.map(w=>{let best=-1,bd=1e9;const cs=Math.cos(w[0]*Math.PI/180);for(let i=0;i<G.N;i++){if(c[i]!==big)continue;let ok=false;for(let e=G.head[i];e!==-1;e=G.nxt[e])if(G.cl[e]<8&&!G.rev[e]){ok=true;break}if(!ok)continue;const d=Math.hypot(G.lat[i]-w[0],(G.lon[i]-w[1])*cs);if(d<bd){bd=d;best=i}}return[best,Math.round(bd*111320)]});
  let es=[];for(let i=1;i<nd.length;i++){if(nd[i][0]===nd[i-1][0])continue;const e=P.astar(G,nd[i-1][0],nd[i][0],r.prof||'segur');if(!e)throw new Error(r.id+': sense camí al punt '+i);es=es.concat(e)}
  /* treu les anades i tornades curtes que queden als punts de pas */
  const st=[];es.forEach(e=>{if(st.length&&st[st.length-1]===(e^1))st.pop();else st.push(e)});es=st;
  const D=P.describe(G,es);/* la carretera de les Aigües és un camí tancat als cotxes, encara que OSM la classifiqui com a pista */
  let ai=0;es.forEach(e=>{if(G.cl[e]===5&&G.names[G.wn[e]]==='Carretera de les Aigües')ai+=G.len[e]});D.by.calm-=ai;D.by.pac+=ai;
  out[r.id]={pts:D.pts,dist:D.dist,by:D.by,snap:nd.map(n=>n[1]),bad:D.steps.filter(s=>(s.c===6||s.c===7||s.c===8)&&s.d>150).map(s=>`${s.nm||'?'}(${s.c}) ${Math.round(s.d)}m`)};
}
console.log(JSON.stringify(out));
