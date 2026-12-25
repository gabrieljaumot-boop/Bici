/* Traça rutes sobre la xarxa de web/xarxa amb el mateix motor que el planificador de l'app.
   Entrada (stdin): [{id, prof, way:[[lat,lon],...]}]   Sortida (stdout): {id:{pts,dist,by,snap}} */
const fs=require('fs');const{M}=require('../proves/motor_test.js');
(async()=>{const out={},ix=await M.xIndex();
for(const r of JSON.parse(fs.readFileSync(0))){
  const la=r.way.map(w=>w[0]),lo=r.way.map(w=>w[1]),p=.03,fine=[];
  for(let y=Math.floor((Math.min(...la)-p)/.04);y<=Math.floor((Math.max(...la)+p)/.04);y++)for(let x=Math.floor((Math.min(...lo)-p)/.04);x<=Math.floor((Math.max(...lo)+p)/.04);x++)if(ix.set.has(y+'_'+x))fine.push([y,x]);
  const G=await M.fetchNet(fine,[],r.way,()=>{},true),sn=M.snapAll(G,r.way);if(!sn)throw new Error(r.id+': un punt de pas queda lluny de tot');
  let es=M.solve(G,sn.map(s=>s[0]),r.prof||'segur',{});if(!es)throw new Error(r.id+': sense camí');
  /* treu les anades i tornades curtes que queden als punts de pas */
  const st=[];es.forEach(e=>{if(st.length&&st[st.length-1]===(e^1))st.pop();else st.push(e)});es=st;
  const D=M.describe(M.pieces(G,es));/* la carretera de les Aigües és un camí tancat als cotxes, encara que OSM la classifiqui com a pista */
  let ai=0;es.forEach(e=>{if(G.cl[e]===5&&G.names[G.wn[e]]==='Carretera de les Aigües')ai+=G.len[e]});D.by.calm-=ai;D.by.pac+=ai;
  out[r.id]={pts:D.pts,dist:D.dist,by:D.by,snap:sn.map(n=>Math.round(n[1])),bad:D.steps.filter(s=>[6,7,8,11].includes(s.c)&&s.d>150).map(s=>`${s.nm||'?'}(${s.c}) ${Math.round(s.d)}m`)};
}
console.log(JSON.stringify(out))})();
