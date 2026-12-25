/* Compara la ruta calculada amb la xarxa llarga amb la que surt de fer servir tots els carrers.
   node codi/proves/llarga_vs_detall.js [carpeta xarxa] [n] [s,w,n,e] */
const{M,check}=require('./motor_test.js');const n=+(process.argv[3]||30),B=(process.argv[4]||'41.28,1.96,41.66,2.70').split(',').map(Number);
let rnd=7;const R=()=>{rnd=(rnd*16807)%2147483647;return rnd/2147483647};
const uniq=a=>[...new Map(a.map(x=>[x.join('_'),x])).values()];const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
const near=(p,m)=>{const dy=m/111195,dx=dy/Math.cos(p[0]*Math.PI/180),o=[];for(let y=Math.floor((p[0]-dy)/.04);y<=Math.floor((p[0]+dy)/.04);y++)for(let x=Math.floor((p[1]-dx)/.04);x<=Math.floor((p[1]+dx)/.04);x++)o.push([y,x]);return o};
(async()=>{const ix=await M.xIndex();const F=x=>x.filter(t=>ix.set.has(t.join('_'))),L=x=>x.filter(t=>ix.lset.has(t.join('_')));const res={},ms=[];let done=0,bad=0,tries=0;
  while(done<n&&tries++<n*20){const a=[B[0]+R()*(B[2]-B[0]),B[1]+R()*(B[3]-B[1])],b=[B[0]+R()*(B[2]-B[0]),B[1]+R()*(B[3]-B[1])];const crow=Math.hypot(a[0]-b[0],(a[1]-b[1])*.75)*111;if(crow<25||![a,b].every(p=>ix.set.has(Math.floor(p[0]/.04)+'_'+Math.floor(p[1]/.04))))continue;
    const pts=[a,b];const big=M.legs(pts,true);const all=uniq(big.flatMap(([Y,X])=>{const o=[];for(let i=0;i<5;i++)for(let j=0;j<5;j++)o.push([Y*5+i,X*5+j]);return o}).concat(near(a,5000),near(b,5000)));
    const G1=await M.fetchNet(F(all),[],pts,()=>{},true),t0=Date.now(),G2=await M.fetchNet(F(uniq(near(a,5000).concat(near(b,5000)))),L(big),pts,()=>{},true);
    const s1=M.snapAll(G1,pts),s2=M.snapAll(G2,pts);if(!s1||!s2)continue;let first=1;
    for(const p of['nens','segur','equil','rapid']){const e1=M.solve(G1,s1.map(x=>x[0]),p,{});if(!e1)break;const e2=M.solve(G2,s2.map(x=>x[0]),p,{});if(first)ms.push(Date.now()-t0);first=0;if(!e2){bad++;console.log('sense camí',a,b,p);continue}
      if(check(G1,e1,s1.map(x=>x[0]))||check(G2,e2,s2.map(x=>x[0]))){bad++;console.log('camí trencat',a,b,p)}
      (res[p]=res[p]||[]).push([e2.reduce((s,e)=>s+M.weights(G2,p,{})[e],0)/e1.reduce((s,e)=>s+M.weights(G1,p,{})[e],0),M.pathLen(G2,e2)/M.pathLen(G1,e1),e2,a,b])}
    done++}
  for(const p in res){const c=res[p].map(x=>x[0]);console.log(p.padEnd(6),c.length,'rutes · cost llarga/detall: mediana',med(c.slice()).toFixed(4),'pitjor',Math.max(...c).toFixed(3),'· longitud pitjor',Math.max(...res[p].map(x=>x[1])).toFixed(3))}
  console.log('temps medià (xarxa + 1 perfil)',med(ms),'ms ·',bad,'errors');process.exit(bad?1:0)})();
