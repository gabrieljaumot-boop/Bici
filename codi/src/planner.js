/* ================= PLANIFICADOR DE RUTES A→B ================= */
const PT=0.04,PEXCL='motorway|motorway_link|construction|proposed|abandoned|platform|raceway|bus_guideway|elevator|via_ferrata|escape|rest_area|services|razed|disused';
const OVP=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter'];
/* classes: 1 carril bici exclusiu · 2 carril a la calçada · 3 zona pacificada (30, prioritat invertida) · 4 carrer de vianants / vorera compartida
   5 carrer tranquil · 6 carrer amb trànsit · 7 via principal · 8 a peu amb la bici · 9 escales */
const PROF={nens:[0,1,1.3,1.22,1.35,2.4,7,16,3.5,15,1.15],segur:[0,1,1.1,1.18,1.55,1.6,3.2,6.5,5,15,1.12],equil:[0,1,1.05,1.12,1.45,1.35,2,3.2,4.5,13,1.08],rapid:[0,1,1,1.04,1.35,1.08,1.2,1.45,4,12,1.03]};
const SPD=[0,17,17,15,9,16,17,18,5,2,13];
const GRP=[null,'cyc','cyc','pac','pac','calm','busy','busy','walk','walk','pac'];
const GCOL={cyc:'--blue',pac:'--pac',calm:'--mute',busy:'--orange',walk:'--mute'};
const LANEV=new Set(['lane','track','opposite_lane','opposite_track','share_busway','shared_busway','opposite_share_busway']);
const NOB=new Set(['no','private','dismount']);
function pSpeed(v){if(!v)return null;v=String(v).trim().toLowerCase();if(v==='walk'||v==='es:zone20'||v==='es:living_street')return 10;if(v==='es:zone30')return 30;const n=parseFloat(v);return isNaN(n)?null:n}
function classify(t){
  const h=t.highway||'',bic=t.bicycle||'',acc=t.access||'';
  if((acc==='private'||acc==='no')&&!['yes','designated','permissive'].includes(bic))return[0,0];
  const ln=[t.cycleway,t['cycleway:both'],t['cycleway:left'],t['cycleway:right']].some(v=>LANEV.has(v));
  const ms=pSpeed(t.maxspeed)||pSpeed(t['zone:maxspeed'])||pSpeed(t['maxspeed:type']);
  let c=0;
  if(h==='cycleway'||(['path','footway','bridleway','track','service','pedestrian'].includes(h)&&bic==='designated'))c=1;
  else if(['footway','path','bridleway','corridor'].includes(h))c=(bic==='yes'||bic==='permissive')?4:8;
  else if(h==='steps')c=9;
  else if(h==='pedestrian')c=NOB.has(bic)?8:4;
  else if(h==='living_street'||t.cyclestreet==='yes'||t.bicycle_road==='yes')c=10;
  else if(['residential','service','unclassified','road','track','busway'].includes(h))c=5;
  else if(h==='tertiary'||h==='tertiary_link')c=6;
  else if(/^(secondary|primary|trunk)(_link)?$/.test(h)){c=7;if(h.startsWith('trunk')&&bic!=='yes'&&bic!=='designated')return[0,0]}
  else return[0,0];
  if(c>=5&&c<=7){if(bic==='no')return[0,0];if(ln)c=2;else if(t.motor_vehicle==='destination'||t.motor_vehicle==='no'||(ms&&ms<=20))c=10;else if(ms&&ms<=30)c=3}
  let o=0;const ow=t.oneway||'';
  if(ow==='yes'||ow==='true'||ow==='1'||t.junction==='roundabout'||t.junction==='circular')o=1;else if(ow==='-1')o=2;
  if((c===1||c===4||c===8||c===9)&&ow==='')o=0;
  if(t['oneway:bicycle']==='no'||['opposite','opposite_lane','opposite_track'].includes(t.cycleway)||t['cycleway:left:oneway']==='no'||t['cycleway:right:oneway']==='no'||t['cycleway:both:oneway']==='no')o=0;
  if(c===8||c===9)o=0;
  return[c,o];
}
function xConvert(osm,b){
  const names=new Map(),nidx=new Map(),nodes=[],ways=[];
  for(const el of osm.elements||[]){
    if(el.type!=='way'||!el.geometry)continue;const tg=el.tags||{};const[c,o]=classify(tg);if(!c)continue;
    const nm=tg.name||tg.ref||'';if(!names.has(nm))names.set(nm,names.size);
    const ids=[];for(let i=0;i<el.nodes.length;i++){const g=el.geometry[i];if(!g)continue;const id=el.nodes[i];let k=nidx.get(id);if(k==null){k=nodes.length/3;nidx.set(id,k);nodes.push(id,Math.round(g.lat*1e5),Math.round(g.lon*1e5))}ids.push(k)}
    if(ids.length>1)ways.push([c,o,names.get(nm),...ids]);
  }
  return{v:1,b,nm:[...names.keys()],n:nodes,w:ways};
}
/* --- teules --- */
const XT={};let XIDX=null,xOnline=true;
async function xIndex(){if(XIDX)return XIDX;try{const r=await fetch('xarxa/index.json',{cache:'no-cache'});XIDX=r.ok?await r.json():{tiles:[]}}catch(e){XIDX={tiles:[]}}XIDX.set=new Set(XIDX.tiles||[]);return XIDX}
let ovpBusy=0;const ovpQ=[];const ovpSlot=()=>new Promise(r=>{if(ovpBusy<2){ovpBusy++;r()}else ovpQ.push(r)});const ovpFree=()=>{const n=ovpQ.shift();n?n():ovpBusy--};
function xTile(ty,tx){
  const k=ty+'_'+tx;if(XT[k])return XT[k];
  const pr=(async()=>{
    const ix=await xIndex();
    if(ix.set.has(k)){try{const r=await fetch('xarxa/'+k+'.json');if(r.ok){const j=await r.json();j.k=k;return j}}catch(e){}}
    let cache=null,old=null;const ck='./xarxa-rt/'+k+'.json';
    try{cache=await caches.open('rodem-xarxa');const m=await cache.match(ck);if(m){old=await m.json();old.k=k;if(Date.now()-old.t<30*864e5)return old}}catch(e){}
    const b=[ty*PT,tx*PT,(ty+1)*PT,(tx+1)*PT].map(v=>+v.toFixed(5));
    const bb=b.join(',');const q=`[out:json][timeout:60];(way["highway"]["highway"!~"^(${PEXCL})$"]["area"!="yes"]["footway"!~"^(sidewalk|crossing)$"]["service"!~"^(parking_aisle|driveway|drive-through)$"](${bb});way["highway"="footway"]["bicycle"~"^(yes|designated|permissive)$"](${bb}););out body geom qt;`;
    let err=null;await ovpSlot();
    try{const j=xConvert(await ovpFetch(q),b);j.t=Date.now();j.k=k;xOnline=true;
      if(j.w.length||!j.partial)try{cache&&cache.put(ck,new Response(JSON.stringify(j),{headers:{'Content-Type':'application/json'}}))}catch(e){}return j}catch(e){err=e}
    finally{ovpFree()}
    if(old)return old;
    xOnline=false;throw err||new Error('xarxa');
  })();
  XT[k]=pr;pr.catch(()=>{delete XT[k]});return pr;
}
/* petició robusta a Overpass: servidor principal i rèpliques, reintents en 429/504 i detecció d'errors interns
   (Overpass respon 200 amb "remark: runtime error" quan s'esgota el temps o la memòria: això NO és una resposta bona) */
const OVPLOG=[];
async function ovpFetch(q){let last=null;
  for(let at=0;at<5;at++){const url=OVP[at<2?0:at-2];if(!url)break;const t0=Date.now();
    try{const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),90000);let j;
      try{const r=await fetch(url,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:ctl.signal});
        if(r.status===429||r.status===504){OVPLOG.push([url,r.status,Date.now()-t0]);last=new Error('HTTP '+r.status);await new Promise(z=>setTimeout(z,2500+at*2000));continue}
        if(!r.ok)throw new Error('HTTP '+r.status);j=await r.json()}finally{clearTimeout(to)}
      if(j.remark&&/error|timed out|out of memory/i.test(j.remark)){OVPLOG.push([url,'remark',Date.now()-t0]);last=new Error(j.remark);continue}
      if(!Array.isArray(j.elements))throw new Error('bad json');
      OVPLOG.push([url,'ok',Date.now()-t0,j.elements.length]);return j}
    catch(e){OVPLOG.push([url,String(e.message||e).slice(0,60),Date.now()-t0]);last=e}}
  throw last||new Error('overpass')}
/* Barcelona sense connexió: graf viari de l'Ajuntament (sense sentits de circulació) */
let bcnFb=null;
async function xBcnFallback(){
  if(bcnFb)return bcnFb;
  const o=await (await fetch('bcn_carrers.json')).json();const lanes=await lanesP().catch(()=>[]);
  const grid=new Map();const gk=(la,lo)=>Math.round(la*2000)+','+Math.round(lo*1500);
  lanes.forEach(l=>{if(l.c!=='seg'&&l.c!=='carril'&&l.c!=='cami')return;l.ll.forEach(p=>{if(p[0]>41.3&&p[0]<41.48&&p[1]>2.05&&p[1]<2.24){const k=gk(p[0],p[1]);(grid.get(k)||grid.set(k,[]).get(k)).push(p)}})});
  const near=(la,lo)=>{const y=Math.round(la*2000),x=Math.round(lo*1500);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const a=grid.get((y+i)+','+(x+j));if(a)for(const p of a)if((p[0]-la)**2+((p[1]-lo)*.75)**2<1.44e-8)return true}return false};
  const nidx=new Map(),nodes=[],ways=[];const CM=[4,10,5,7];
  o.s.forEach(s=>{const e=s[3];let x=0,y=0;const ids=[];for(let i=0;i<e.length;i+=2){x+=e[i];y+=e[i+1];const key=x*1e7+y;let k=nidx.get(key);if(k==null){k=nodes.length/3;nidx.set(key,k);nodes.push(-key,y,x)}ids.push(k)}
    let c=CM[s[0]]??5;if(c>=5){const m=Math.floor(ids.length/2);if(near(nodes[ids[m]*3+1]/1e5,nodes[ids[m]*3+2]/1e5))c=2}
    if(ids.length>1)ways.push([c,0,s[1],...ids])});
  return bcnFb={v:1,approx:1,b:[41.317,2.052,41.47,2.23],nm:o.names,n:nodes,w:ways,k:'bcn'};
}
/* --- graf --- */
function buildGraph(tiles){
  let nN=0,nE=0;tiles.forEach(t=>{nN+=t.n.length/3;t.w.forEach(w=>nE+=(w.length-4)*2)});
  const id2i=new Map(),lat=new Float64Array(nN),lon=new Float64Array(nN);
  const head=new Int32Array(nN).fill(-1),nxt=new Int32Array(nE),to=new Int32Array(nE),len=new Float32Array(nE),cl=new Uint8Array(nE),wn=new Int32Array(nE),rev=new Uint8Array(nE);
  const names=[],nmap=new Map();let N=0,E=0;
  const R=6371000,rad=Math.PI/180;
  tiles.forEach(t=>{
    const loc=new Int32Array(t.n.length/3);
    for(let i=0;i<t.n.length;i+=3){const id=t.n[i];let g=id2i.get(id);if(g==null){g=N++;id2i.set(id,g);lat[g]=t.n[i+1]/1e5;lon[g]=t.n[i+2]/1e5}loc[i/3]=g}
    const nmI=t.nm.map(s=>{let g=nmap.get(s);if(g==null){g=names.length;names.push(s);nmap.set(s,g)}return g});
    t.w.forEach(w=>{const c=w[0],o=w[1],nm=nmI[w[2]];
      for(let i=3;i<w.length-1;i++){const a=loc[w[i]],b=loc[w[i+1]];if(a===b)continue;
        const dy=(lat[b]-lat[a])*rad,dx=(lon[b]-lon[a])*rad*Math.cos((lat[a]+lat[b])/2*rad);const d=Math.sqrt(dx*dx+dy*dy)*R;
        const add=(u,v,r)=>{to[E]=v;len[E]=d;cl[E]=c;wn[E]=nm;rev[E]=r;nxt[E]=head[u];head[u]=E++};
        add(a,b,o===2?1:0);add(b,a,o===1?1:0)}})});
  return{N,E,lat,lon,head,nxt,to,len,cl,wn,rev,names};
}
function nearestNode(G,ll){let best=-1,bd=Infinity;const cs=Math.cos(ll[0]*Math.PI/180);
  for(let i=0;i<G.N;i++){let ok=false;for(let e=G.head[i];e!==-1;e=G.nxt[e])if(G.cl[e]<8&&!G.rev[e]){ok=true;break}if(!ok)continue;
    const dy=G.lat[i]-ll[0],dx=(G.lon[i]-ll[1])*cs,d=dy*dy+dx*dx;if(d<bd){bd=d;best=i}}
  return[best,Math.sqrt(bd)*111320]}
function astar(G,s,g,prof){
  /* A* sobre arestes (no sobre nodes) per poder penalitzar girs i canvis de carrer: rutes més fàcils de seguir */
  const W=PROF[prof]||PROF.segur;const E=G.E;const gs=new Float64Array(E).fill(Infinity),pe=new Int32Array(E).fill(-1),done=new Uint8Array(E);
  const R=111320,cg=Math.cos(G.lat[g]*Math.PI/180),rad=Math.PI/180;const hfn=i=>{const dy=G.lat[i]-G.lat[g],dx=(G.lon[i]-G.lon[g])*cg;return Math.sqrt(dy*dy+dx*dx)*R};
  const brg=e=>{const a=G.to[e^1],b=G.to[e];return Math.atan2((G.lon[b]-G.lon[a])*Math.cos(G.lat[a]*rad),G.lat[b]-G.lat[a])};
  const wt=e=>G.rev[e]?W[8]*1.15:W[G.cl[e]];
  const hp=[],hk=[];const push=(n,k)=>{hp.push(n);hk.push(k);let i=hp.length-1;while(i>0){const p=(i-1)>>1;if(hk[p]<=hk[i])break;[hp[p],hp[i]]=[hp[i],hp[p]];[hk[p],hk[i]]=[hk[i],hk[p]];i=p}};
  const pop=()=>{const n=hp[0],l=hp.pop(),lk=hk.pop();if(hp.length){hp[0]=l;hk[0]=lk;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<hp.length&&hk[a]<hk[m])m=a;if(b<hp.length&&hk[b]<hk[m])m=b;if(m===i)break;[hp[m],hp[i]]=[hp[i],hp[m]];[hk[m],hk[i]]=[hk[i],hk[m]];i=m}}return n};
  if(s===g)return[];
  for(let e=G.head[s];e!==-1;e=G.nxt[e]){const c=G.len[e]*wt(e);if(c<gs[e]){gs[e]=c;push(e,c+hfn(G.to[e]))}}
  let it=0,end=-1;
  while(hp.length){const e=pop();if(done[e])continue;done[e]=1;const v=G.to[e];if(v===g){end=e;break}if(++it>2500000)break;
    const b0=brg(e),nm=G.wn[e],ce=G.cl[e];let deg=0;for(let f=G.head[v];f!==-1;f=G.nxt[f])deg++;
    for(let f=G.head[v];f!==-1;f=G.nxt[f]){if(f===(e^1)&&deg>1)continue;if(done[f])continue;
      let c=G.len[f]*wt(f);
      if(deg>2||G.wn[f]!==nm){let d=brg(f)-b0;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;const ad=Math.abs(d);
        if(ad>0.6)c+=d>0?18:30;else if(ad>0.3)c+=6;
        if(G.wn[f]!==nm)c+=10;
        if(ad>0.6&&G.cl[f]>=6||ad>0.6&&ce>=6)c+=20}
      const ng=gs[e]+c;if(ng<gs[f]){gs[f]=ng;pe[f]=e;push(f,ng+hfn(G.to[f]))}}}
  if(end<0)return null;
  const es=[];let x=end;while(x!==-1){es.push(x);x=pe[x]}
  return es.reverse();
}
/* --- resultats: trams, estadístiques i indicacions --- */
const bearing=(a,b)=>Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0])*180/Math.PI;
function describe(G,es){
  const pts=[[G.lat[G.to[es[0]^1]],G.lon[G.to[es[0]^1]]]];const segs=[];let dist=0,time=0;const by={cyc:0,pac:0,calm:0,busy:0,walk:0};
  const cum=[0];es.forEach(e=>{const v=G.to[e];const p=[G.lat[v],G.lon[v]];pts.push(p);cum.push(cum[cum.length-1]+G.len[e]);const c=G.rev[e]?8:G.cl[e];const g=GRP[c];const d=G.len[e];dist+=d;time+=d/1000/SPD[c];by[g]+=d;
    const last=segs[segs.length-1];if(last&&last.g===g)last.ll.push(p);else segs.push({g,ll:[pts[pts.length-2],p]})});
  /* indicacions: agrupa per nom de via i tipus */
  const runs=[];es.forEach((e,i)=>{const c=G.rev[e]?8:G.cl[e];const nm=G.names[G.wn[e]]||'';const a=pts[i],b=pts[i+1];const L=G.len[e];
    const r=runs[runs.length-1];if(r&&r.nm===nm&&(nm||GRP[r.c]===GRP[c])){r.d+=L;r.b1=bearing(a,b);r.end=b;r.cd[c]=(r.cd[c]||0)+L}else runs.push({i,nm,c,d:L,b0:bearing(a,b),b1:bearing(a,b),start:a,end:b,rev:!!G.rev[e],cd:{[c]:L}})});
  runs.forEach(r=>{let bc=r.c,bv=-1;for(const k in r.cd)if(r.cd[k]>bv){bv=r.cd[k];bc=+k}r.c=bc;r.rev=r.rev&&bc===8});
  for(let i=1;i<runs.length-1;i++){const r=runs[i];if(r.d<20&&!r.nm){runs[i-1].d+=r.d;runs[i-1].end=r.end;runs[i-1].b1=r.b1;runs.splice(i,1);i--}}
  for(let i=1;i<runs.length-1;i++){const r=runs[i];if(r.d<15){const p=runs[i-1];p.d+=r.d;p.end=r.end;p.b1=r.b1;runs.splice(i,1);i--}}
  for(let i=1;i<runs.length;i++){const p=runs[i-1],r=runs[i];if(p.nm===r.nm&&(p.nm||GRP[p.c]===GRP[r.c])){p.d+=r.d;p.end=r.end;p.b1=r.b1;runs.splice(i,1);i--}}
  const steps=runs.map((r,i)=>{let turn='start';if(i>0){let d=r.b0-runs[i-1].b1;while(d>180)d-=360;while(d<-180)d+=360;const a=Math.abs(d);turn=a<25?'str':a<60?(d>0?'sr':'sl'):a<150?(d>0?'r':'l'):'u'}return{turn,nm:r.nm,c:r.rev?8:r.c,d:r.d,at:r.start,i:r.i}});
  return{pts,segs,dist,time,by,steps,cum};
}
/* --- estat i interfície --- */
const plan={a:null,b:null,prof:store.get('prof','segur'),res:null,busy:false,layer:null,mk:{},alt:null};
const pinIcon=(txt,c)=>L.divIcon({className:'',html:`<div class="pin big" style="background:${c}">${txt}</div>`,iconSize:[34,34],iconAnchor:[17,17]});
function planHash(){const f=p=>p?p.ll[0].toFixed(5)+','+p.ll[1].toFixed(5):'';return'planifica'+(plan.a||plan.b?'/'+f(plan.a)+'/'+(plan.loop?'':f(plan.b))+'/'+plan.prof+(plan.loop?'/l'+plan.loop.km+'-'+plan.loop.seed:plan.v?'/'+f(plan.v):''):'')}
function setPoint(w,ll,label){if(w==='b'||w==='v')plan.loop=null;plan[w]={ll,label:label||null};if(label&&label!==t('pl_mypos')){const rc=store.get('recents',[]).filter(r=>r.label!==label);rc.unshift({ll,label});store.set('recents',rc.slice(0,8))}if(!label)nameFor(ll).then(n=>{if(plan[w]&&plan[w].ll===ll){plan[w].label=n;fillInputs()}});drawPins();history.replaceState(null,'','#'+planHash());fillInputs();runPlan()}
async function nameFor(ll){
  let near=munAt(ll);
  const G=plan.G;if(G){const[n,d]=nearestNode(G,ll);if(n>=0&&d<400){near=munAt([G.lat[n],G.lon[n]]);for(let e=G.head[n];e!==-1;e=G.nxt[e]){const s=G.names[G.wn[e]];if(s)return s+(near?' · '+near.n:'')}}}
  return(t('pl_point'))+(near?' · '+near.n:'');
}
function drawPins(){
  ['a','b','v'].forEach(w=>{const p=plan[w];if(!p){plan.mk[w]&&plan.mk[w].remove();delete plan.mk[w];return}
    if(!plan.mk[w]){plan.mk[w]=L.marker(p.ll,{pane:'top',draggable:true,icon:pinIcon(w==='a'?'A':w==='b'?'B':'●',w==='a'?css('--green'):w==='b'?'#0f1d26':css('--pac')),keyboard:false}).addTo(map);plan.mk[w].on('dragend',e=>{const ll=e.target.getLatLng();setPoint(w,[ll.lat,ll.lng])})}
    else{plan.mk[w].setLatLng(p.ll);plan.mk[w].addTo(map)}});
}
function clearPlan(){plan.hl&&plan.hl.remove();plan.hl=null;plan.layer&&plan.layer.remove();plan.layer=null;Object.values(plan.mk).forEach(m=>m.remove());plan.mk={}}
function tilesFor(a,b){
  const s=Math.min(a[0],b[0]),n=Math.max(a[0],b[0]),w=Math.min(a[1],b[1]),e=Math.max(a[1],b[1]);
  const span=Math.max(n-s,e-w),pad=Math.max(.012,span*.18);const out=[];
  const cs=Math.cos(a[0]*Math.PI/180);const vx=(b[1]-a[1])*cs,vy=b[0]-a[0],L2=vx*vx+vy*vy||1e-12;
  for(let ty=Math.floor((s-pad)/PT);ty<=Math.floor((n+pad)/PT);ty++)for(let tx=Math.floor((w-pad)/PT);tx<=Math.floor((e+pad)/PT);tx++){
    const cy=(ty+.5)*PT,cx=(tx+.5)*PT;const px=(cx-a[1])*cs,py=cy-a[0];let k=(px*vx+py*vy)/L2;k=Math.max(0,Math.min(1,k));const dx=px-k*vx,dy=py-k*vy;
    if(Math.sqrt(dx*dx+dy*dy)<=pad+PT*.75)out.push([ty,tx])}
  return out;
}
let planSeq=0;
async function runPlan(){
  if(plan.loop&&plan.a)return runLoop();
  if(!plan.a||!plan.b){renderPlan();return}
  const seq=++planSeq;plan.busy=true;plan.err=null;plan.res=null;renderPlan();
  const a=plan.a.ll,b=plan.b.ll,v=plan.v&&plan.v.ll;const tl=v?[...new Map(tilesFor(a,v).concat(tilesFor(v,b)).map(x=>[x.join('_'),x])).values()]:tilesFor(a,b);
  if(tl.length>36){plan.busy=false;plan.err='far';renderPlan();return}
  let tiles=[],approx=false;
  try{
    let doneN=0;plan.prog=[0,tl.length];renderProg();
    const rs=await Promise.allSettled(tl.map(([y,x])=>xTile(y,x).then(v=>{doneN++;plan.prog=[doneN,tl.length];renderProg();return v})));
    tiles=rs.filter(r=>r.status==='fulfilled').map(r=>r.value);
    const inB=p=>p[0]>41.317&&p[0]<41.47&&p[1]>2.052&&p[1]<2.23;
    if(tiles.length<tl.length*.6){if(inB(a)&&inB(b)){tiles=[await xBcnFallback()];approx=true}else throw new Error('net')}
  }catch(e){if(seq!==planSeq)return;plan.busy=false;plan.err='net';renderPlan();return}
  if(seq!==planSeq)return;
  await new Promise(r=>setTimeout(r,0));
  const G=buildGraph(tiles);plan.G=G;
  let es,s,g,capped=null;
  if(v){const s1=snapPair(G,a,v),s2=snapPair(G,v,b);if(!s1||!s2){plan.busy=false;plan.err='snap';renderPlan();return}s=s1[0][0];g=s2[1][0];const e1=astar(G,s,s1[1][0],plan.prof),e2=astar(G,s2[0][0],g,plan.prof);es=e1&&e2?e1.concat(e2):null}
  else{const sp=snapPair(G,a,b);if(!sp){plan.busy=false;plan.err='snap';renderPlan();return}s=sp[0][0];g=sp[1][0];es=astar(G,s,g,plan.prof);
    /* protecció contra desviaments exagerats: si la ruta tranquil·la és molt més llarga que la directa, baixem un nivell */
    if(es&&plan.prof!=='rapid'){const er=astar(G,s,g,'rapid');if(er){const L=x=>x.reduce((t,e)=>t+G.len[e],0),dr=L(er);const CH=['nens','segur','equil','rapid'];let k=CH.indexOf(plan.prof);
      while(k<3&&L(es)>dr*1.7+300){k++;es=k===3?er:astar(G,s,g,CH[k])||es;capped=CH[k]}}}}
  if(seq!==planSeq)return;plan.busy=false;
  if(!es||!es.length){plan.err='none';renderPlan();return}
  const R=describe(G,es);R.approx=approx;R.prof=plan.prof;R.capped=capped;plan.res=R;
  /* comparativa: ruta directa per saber quant allarguem per anar segurs */
  if(plan.prof!=='rapid'&&!v){const e2=astar(G,s,g,'rapid');if(e2){const d2=describe(G,e2);R.alt={dist:d2.dist,time:d2.time,cyc:(d2.by.cyc+d2.by.pac)/d2.dist}}}
  /* resum dels tres perfils per poder comparar d'un cop d'ull */
  R.cmp={};R.cmp[plan.prof]={t:R.time,s:(R.by.cyc+R.by.pac)/R.dist};
  if(!v)setTimeout(()=>{if(plan.res!==R)return;['nens','segur','equil','rapid'].forEach(k=>{if(R.cmp[k])return;const e3=astar(G,s,g,k);if(e3){const d3=describe(G,e3);R.cmp[k]={t:d3.time,s:(d3.by.cyc+d3.by.pac)/d3.dist,pts:d3.pts}}});if(plan.res===R){drawPlan(1);renderPlan()}},60);
  drawPlan();renderPlan();
  setTimeout(()=>{if(plan.res!==R)return;const la=plan.a&&plan.a.label,lb=plan.b&&plan.b.label;if(!la||!lb||la===lb)return;const rr=store.get('routes',[]).filter(x=>!(x.a.label===la&&x.b.label===lb));rr.unshift({a:{ll:plan.a.ll,label:la},b:{ll:plan.b.ll,label:lb}});store.set('routes',rr.slice(0,6));},2500);
  if(!plan.a.label)nameFor(a).then(n=>{plan.a&&(plan.a.label=plan.a.label||n);fillInputs()});
  if(!plan.b.label)nameFor(b).then(n=>{plan.b&&(plan.b.label=plan.b.label||n);fillInputs()});
  if(plan.v&&!plan.v.label)nameFor(v).then(n=>{plan.v&&(plan.v.label=plan.v.label||n);fillInputs()});
}
function drawPlan(nofit){
  plan.hl&&plan.hl.remove();plan.hl=null;plan.layer&&plan.layer.remove();const R=plan.res;if(!R)return;const land=css('--land');
  const cas=L.polyline(R.pts,{pane:'top',color:css('--ink'),weight:11,opacity:.85,interactive:false,lineCap:'round',lineJoin:'round'});
  const inner=L.polyline(R.pts,{pane:'top',color:land,weight:8,opacity:1,interactive:false,lineCap:'round',lineJoin:'round'});
  const parts=R.segs.map(s=>L.polyline(s.ll,{pane:'top',color:css(GCOL[s.g]),weight:6,opacity:1,interactive:false,lineCap:'round',lineJoin:'round',dashArray:s.g==='walk'?'2 9':null}));
  const alts=[];const seen=new Set();Object.entries(R.cmp||{}).forEach(([k,c])=>{if(k===plan.prof||!c.pts)return;const key=Math.round(c.t*600)+'_'+c.pts.length;if(seen.has(key))return;seen.add(key);
    const pl=L.polyline(c.pts,{pane:'lines',color:css('--mute'),weight:6,opacity:.55,lineCap:'round',lineJoin:'round'});pl.bindTooltip(`${esc(t('pl_p_'+k))} · ${fmtMin(c.t)} · ${Math.round(c.s*100)}%`,{sticky:true});
    pl.on('click',e=>{e.originalEvent._hit=true;L.DomEvent.stop(e);plan.prof=k;store.set('prof',k);$('#plprof')&&$('#plprof').querySelectorAll('button').forEach(y=>y.setAttribute('aria-pressed',y.dataset.p===k));history.replaceState(null,'','#'+planHash());runPlan()});alts.push(pl)});
  plan.layer=L.layerGroup([...alts,cas,inner,...parts]).addTo(map);
  Object.values(plan.mk).forEach(m=>m.setZIndexOffset(1000));
  if(!nofit)fit(L.latLngBounds(R.pts));
}
const fmtMin=h=>{const m=Math.max(1,Math.round(h*60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'};
const fmtD=m=>m<1000?Math.round(m/10)*10+' m':fmt1(m/1000)+' km';
const TURN={start:'↑',str:'↑',sr:'↗',sl:'↖',r:'→',l:'←',u:'↩'};
function stepText(s,i,last){
  const via=s.nm?s.nm:t('pl_c'+(GRP[s.c]||'calm'));
  const kind=s.nm&&GRP[s.c]==='cyc'?' ('+t('pl_lane')+')':s.nm&&GRP[s.c]==='pac'?' ('+t('pl_pacz')+')':'';
  const v=s.c===8?t('pl_walk',{v:via}):via+kind;
  const out=t(i===0?'pl_t_start':'pl_t_'+s.turn,{v});return lang==='ca'?out.replace(/\bper el /g,'pel ').replace(/\bper els /g,'pels '):out}
function renderProg(){const el=$('#plprog');if(el&&plan.prog)el.style.width=(plan.prog[0]/Math.max(1,plan.prog[1])*100)+'%';const tx=$('#plprogt');if(tx&&plan.prog&&plan.prog[1]>1)tx.textContent='('+plan.prog[0]+'/'+plan.prog[1]+')'}
function fillInputs(){const V=$('#plv');if(V&&document.activeElement!==V)V.value=plan.v?(plan.v.label||t('pl_point')):'';const A=$('#pla'),B=$('#plb');if(A&&document.activeElement!==A)A.value=plan.a?(plan.a.label||t('pl_point')):'';if(B&&document.activeElement!==B)B.value=plan.b?(plan.b.label||t('pl_point')):''}
function showPlan(){
  app.view={v:'plan'};stageSel=null;clearMun();restyle();hideHi();startEnd&&startEnd.remove();
  if(!app.layers.pac){app.layers.pac=true;applyLayers()}
  const b=panel(`<div class="rhead plhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button><span class="hint plsum" id="plsum">${esc(t('pl_title'))}</span></div>
    <div class="plbox"><div class="plrow"><i class="dot a">A</i><div class="srch"><input id="pla" autocomplete="off" placeholder="${esc(t('pl_from'))}" aria-label="${esc(t('pl_from'))}"><div class="results" id="plares" role="listbox"></div></div><button class="ibtn sm" id="plme" aria-label="${esc(t('pl_me'))}" title="${esc(t('pl_me'))}"><svg><use href="#i-loc"/></svg></button></div>
    ${plan.v||plan.addv?`<div class="plrow"><i class="dot v">·</i><div class="srch"><input id="plv" autocomplete="off" placeholder="${esc(t('pl_via'))}" aria-label="${esc(t('pl_via'))}"><div class="results" id="plvres" role="listbox"></div></div><button class="ibtn sm" id="plvx" aria-label="${esc(t('pl_viax'))}" title="${esc(t('pl_viax'))}"><svg><use href="#i-x"/></svg></button></div>`:''}
    <div class="plrow"><i class="dot b">B</i><div class="srch"><input id="plb" autocomplete="off" placeholder="${esc(t('pl_to'))}" aria-label="${esc(t('pl_to'))}"><div class="results" id="plbres" role="listbox"></div></div><button class="ibtn sm" id="plsw" aria-label="${esc(t('pl_swap'))}" title="${esc(t('pl_swap'))}"><svg viewBox="0 0 24 24"><path d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>
    ${!plan.v&&!plan.addv?`<button class="pladdv" id="pladdv">+ ${esc(t('pl_addv'))}</button>`:''}<div class="seg full sm plprof" id="plprof">${['nens','segur','equil','rapid'].map(k=>`<button data-p="${k}" aria-pressed="${plan.prof===k}">${esc(t('pl_p_'+k))}</button>`).join('')}</div></div>
    <div id="plout" aria-live="polite"></div>`);
  $('#pback').onclick=()=>{location.hash='mapa'};
  $('#plsw').onclick=()=>{const x=plan.a;plan.a=plan.b;plan.b=x;drawPins();history.replaceState(null,'','#'+planHash());fillInputs();runPlan()};
  $('#plme').onclick=()=>locate(ll=>setPoint('a',ll,t('pl_mypos')));
  $('#plprof').querySelectorAll('button').forEach(x=>x.onclick=()=>{plan.prof=x.dataset.p;store.set('prof',plan.prof);$('#plprof').querySelectorAll('button').forEach(y=>y.setAttribute('aria-pressed',y===x));history.replaceState(null,'','#'+planHash());runPlan()});
  bindPlace($('#pla'),$('#plares'),'a');bindPlace($('#plb'),$('#plbres'),'b');
  if($('#plv')){bindPlace($('#plv'),$('#plvres'),'v');$('#plvx').onclick=()=>{plan.v=null;plan.addv=false;drawPins();history.replaceState(null,'','#'+planHash());showPlan();runPlan()};if(plan.addv&&!plan.v)setTimeout(()=>$('#plv').focus(),50)}
  $('#pladdv')&&($('#pladdv').onclick=()=>{plan.addv=true;showPlan()});
  fillInputs();drawPins();renderPlan();
  if(plan.loop&&$('#plb')){$('#plb').value='';$('#plb').placeholder='🔁 '+t('lp_lbl',{k:plan.loop.km})+' — '+t('pl_to');}
  if(!plan.a&&!plan.b)setTimeout(()=>{if(innerWidth>760)$('#pla')&&$('#pla').focus()},60);
  if(!plan.a&&!plan.b&&!INFRAME){const c=map.getCenter();if(map.getZoom()>=12)xTile(Math.floor(c.lat/PT),Math.floor(c.lng/PT)).catch(()=>{})}
  sheet('mid');
}
function renderPlan(){
  const o=$('#plout');if(!o||app.view.v!=='plan')return;const R=plan.res;
  if(plan.busy){o.innerHTML=`<div class="plbusy"><div class="bar"><i id="plprog"></i></div><p class="hint">${esc(t('pl_busy'))} <span id="plprogt"></span></p></div>`;renderProg();return}
  if(plan.err){o.innerHTML=`<p class="note" role="alert">${esc(t('pl_e_'+plan.err))}</p>${plan.err==='net'||plan.err==='none'?`<button class="btn ghost" id="plretry" style="width:100%;margin-top:10px">${esc(t('pl_retry'))}</button>`:''}`;$('#plretry')&&($('#plretry').onclick=()=>runPlan());return}
  if(!R&&plan.a&&!plan.b&&!plan.loop){o.innerHTML=`<div class="plintro"><div class="sech"><h3>${esc(t('lp_t'))}</h3></div><p class="hint">${esc(t('lp_p'))}</p><div class="lpch">${[5,10,20,30].map(k=>`<button class="chip" data-lp="${k}">${k} km</button>`).join('')}</div></div>`;o.querySelectorAll('[data-lp]').forEach(b=>b.onclick=()=>startLoop(+b.dataset.lp));return}
  if(!R&&plan.b&&!plan.a){o.innerHTML=`<button class="btn pink plgo" id="plfromme"><svg><use href="#i-loc"/></svg>${esc(t('pl_fromme'))}</button><p class="hint" style="margin-top:10px">${esc(t('pl_orpick'))}</p>`;$('#plfromme').onclick=()=>locate(ll=>setPoint('a',ll,t('pl_mypos')));return}
  if(!R){o.innerHTML=`<div class="plintro"><p class="hint">${esc(t('pl_intro'))}</p><ul class="plfeat"><li><i style="background:var(--blue)"></i>${esc(t('pl_f1'))}</li><li><i style="background:var(--pac)"></i>${esc(t('pl_f2'))}</li><li><i style="background:var(--orange)"></i>${esc(t('pl_f3'))}</li></ul>${planRecentHtml()}<div class="sech"><h3>${esc(t('lp_t'))}</h3></div><p class="hint">${esc(t('lp_p2'))}</p><div class="lpch">${[5,10,20,30].map(k=>`<button class="chip" data-lp="${k}">${k} km</button>`).join('')}</div><p class="hint sm" style="margin-top:14px">${esc(t('pl_tip'))}</p></div>`;o.querySelectorAll('[data-lp]').forEach(b=>b.onclick=()=>{if(plan.a)startLoop(+b.dataset.lp);else locate(ll=>{plan.a={ll,label:t('pl_mypos')};startLoop(+b.dataset.lp)})});o.querySelectorAll('[data-rr]').forEach(b=>b.onclick=()=>{const x=planRecentList()[+b.dataset.rr];plan.a={...x.a};plan.b={...x.b};drawPins();history.replaceState(null,'','#'+planHash());fillInputs();runPlan()});return}
  if(R.cmp)$('#plprof')&&$('#plprof').querySelectorAll('button').forEach(b=>{const c=R.cmp[b.dataset.p];b.innerHTML=esc(t('pl_p_'+b.dataset.p))+(c?`<small>${fmtMin(c.t)}<span class="pc"> · ${Math.round(c.s*100)}%</span></small>`:'')});
  const sm=$('#plsum');if(sm)sm.innerHTML=`<b>${fmtMin(R.time)}</b> · ${fmtD(R.dist)}`;
  const tot=R.dist||1;const G4=[['cyc','--blue'],['pac','--pac'],['calm','--mute'],['busy','--orange'],['walk','--line2']];
  const safe=(R.by.cyc+R.by.pac)/tot;
  const alt=R.alt&&R.alt.dist<R.dist-60?`<p class="hint plalt">${esc(t('pl_alt',{d:fmtD(R.dist-R.alt.dist),p:Math.round(safe*100),q:Math.round(R.alt.cyc*100)}))}</p>`:'';
  o.innerHTML=`<div class="plres"><div class="plbig"><b>${fmtMin(R.time)}</b><span>${fmtD(R.dist)} · ${esc(t('pl_eta',{h:new Date(Date.now()+R.time*3600e3).toLocaleTimeString(lang==='en'?'en-GB':lang+'-ES',{hour:'2-digit',minute:'2-digit'})}))}</span></div>
   <div class="plsafe"><span class="ring" style="--p:${Math.round(safe*100)}"><b>${Math.round(safe*100)}%</b></span><span>${esc(t('pl_safe'))}</span></div></div>
   ${plan.loop?`<div class="lpbar"><span>🔁 ${esc(t('lp_lbl',{k:plan.loop.km}))}</span><button class="chip" id="lpnew">${esc(t('lp_new'))}</button><button class="chip" id="lpx">✕</button></div>`:''}
   <div class="plbar">${G4.map(([g,c])=>R.by[g]>0?`<i style="width:${R.by[g]/tot*100}%;background:var(${c})"></i>`:'').join('')}</div>
   <div class="pllegend">${G4.map(([g,c])=>R.by[g]>0?`<span><i style="background:var(${c})"></i>${esc(t('pl_g_'+g))} <b>${fmtD(R.by[g])}</b></span>`:'').join('')}</div>${alt}
   ${R.approx?`<p class="note">${esc(t('pl_approx'))}</p>`:''}
   ${R.capped?`<p class="note">${esc(t('pl_capped',{p:t('pl_p_'+R.capped)}))}</p>`:''}
   ${navigator.geolocation?`<button class="btn pink plgo" id="plgo"><svg viewBox="0 0 24 24"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" fill="currentColor"/></svg>${esc(t('nav_start'))}</button>`:''}
   <div class="cta2"><button class="btn ghost" id="pldl"><svg><use href="#i-dl"/></svg>GPX</button>${plan.b&&!plan.loop?`<button class="btn ghost" id="plback"><svg viewBox="0 0 24 24"><path d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(t('pl_return'))}</button>`:''}<button class="btn ghost" id="plsh"><svg><use href="#i-share"/></svg>${esc(t('p_share'))}</button></div>
   <div class="pleco"><span>🔥 ${esc(t('pl_kcal',{n:fmt(Math.round(R.time*70*(R.dist/1000/R.time>15?7.5:6.2)/10)*10)}))}</span><span>🌱 ${esc(t('pl_co2',{n:fmt1(R.dist/1000*.17)}))}</span><span id="plclimb"></span></div>
   <div id="plelev" class="plelev"></div>
   <div id="plpark"></div>
   <div id="plwx"></div>
   <div class="sech"><h3>${esc(t('pl_steps'))}</h3><span class="hint">${R.steps.length}</span></div>
   <ol class="plsteps">${R.steps.map((s,i)=>`<li data-i="${i}"><span class="tn g-${GRP[s.c]}">${TURN[i===0?'start':s.turn]}</span><span>${esc(stepText(s,i))}</span><span class="k">${fmtD(s.d)}</span></li>`).join('')}<li class="fin"><span class="tn">●</span><span>${esc(t('pl_arrive',{v:plan.b&&plan.b.label?' · '+plan.b.label:''}))}</span><span></span></li></ol>
   ${plan.b&&!plan.b.me?`<div class="plsave"><span>${esc(t('pl_saveas'))}</span>${['casa','feina'].map(k=>`<button class="chip" data-sv="${k}">${PLI[k]} ${esc(t('pl_'+k))}</button>`).join('')}</div>`:''}
   <p class="src">${esc(t('pl_src'))} <a href="https://www.openstreetmap.org/note/new#map=17/${R.pts[Math.floor(R.pts.length/2)][0].toFixed(5)}/${R.pts[Math.floor(R.pts.length/2)][1].toFixed(5)}" target="_blank" rel="noopener">${esc(t('pl_fix'))}</a></p>`;
  $('#plgo')&&($('#plgo').onclick=()=>startNav());
  $('#plback')&&($('#plback').onclick=()=>{$('#plsw')&&$('#plsw').click()});
  $('#lpnew')&&($('#lpnew').onclick=()=>{plan.loop.seed=(plan.loop.seed+1)%12;history.replaceState(null,'','#'+planHash());runPlan()});$('#lpx')&&($('#lpx').onclick=()=>{plan.loop=null;plan.res=null;clearPlan();drawPins();history.replaceState(null,'','#'+planHash());showPlan()});
  elevFor(R).then(()=>drawElev(R)).catch(()=>{});parkNear(R);wxFor(R);
  o.querySelectorAll('[data-sv]').forEach(b=>b.onclick=()=>{const P=store.get('places',{});P[b.dataset.sv]={ll:plan.b.ll,label:plan.b.label};store.set('places',P);toast(t('pl_saved',{k:t('pl_'+b.dataset.sv)}))});
  $('#pldl').onclick=()=>planGpx(R);
  $('#plsh').onclick=async()=>{const u=location.href.split('#')[0]+'#'+planHash();try{if(navigator.share&&window.self===window.top){await navigator.share({title:'Rodem',text:(plan.a&&plan.a.label||'A')+' → '+(plan.b&&plan.b.label||'B')+': '+fmtMin(R.time)+' · '+fmtD(R.dist)+' · '+Math.round((R.by.cyc+R.by.pac)/R.dist*100)+'% '+t('pl_safe'),url:u});return}await navigator.clipboard.writeText(u);toast(t('p_copied'))}catch(e){toast(u)}};
  o.querySelectorAll('.plsteps li[data-i]').forEach(li=>li.onclick=()=>{const k=+li.dataset.i,s=R.steps[k];const e=k+1<R.steps.length?R.steps[k+1].i+1:R.pts.length;const seg=R.pts.slice(s.i,e+1);plan.hl&&plan.hl.remove();plan.hl=L.polyline(seg,{pane:'top',color:css('--pink'),weight:9,opacity:.9,lineCap:'round',interactive:false}).addTo(map);seg.length>1?fit(L.latLngBounds(seg).pad(.3)):map.setView(s.at,17);if(innerWidth<=760)sheet('peek');o.querySelectorAll('.plsteps li').forEach(x=>x.classList.toggle('on',x===li))});
}
function planGpx(R){
  const nm=(plan.a&&plan.a.label||'A')+' → '+(plan.b&&plan.b.label||'B');
  const x=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rodem" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(nm)}</name></metadata><trk><name>${esc(nm)}</name><trkseg>${R.pts.map(p=>`<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"/>`).join('')}</trkseg></trk></gpx>`;
  dlFile('rodem-ruta.gpx',x,'application/gpx+xml');
}
function dlFile(name,txt,type){
  if(INFRAME&&window.claude&&window.claude.use){try{window.claude.use('downloads').then(d=>d.download({filename:name,content:txt,mimeType:type})).catch(()=>toast(t('dl_err')));return}catch(e){}}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}
function locate(cb){if(!navigator.geolocation){toast(t('loc_err'));return}navigator.geolocation.getCurrentPosition(p=>cb([p.coords.latitude,p.coords.longitude]),()=>toast(t('loc_err')),{enableHighAccuracy:true,timeout:9000})}
/* --- cerca de llocs: municipis, carrers de BCN, i adreces (Photon) --- */
let BST=null;const bstP=()=>BST?Promise.resolve(BST):fetch('bcn_carrers.json').then(r=>r.json()).then(o=>{const best={};o.s.forEach(s=>{const e=s[3];let x=0,y=0,c=[];for(let i=0;i<e.length;i+=2){x+=e[i];y+=e[i+1];c.push([y/1e5,x/1e5])}const nm=o.names[s[1]];if(!nm)return;(best[nm]||(best[nm]=[])).push(c[Math.floor(c.length/2)])});BST=Object.entries(best).map(([n,a])=>({n,k:norm(n),ll:a[Math.floor(a.length/2)]}));return BST}).catch(()=>BST=[]);
function localPlaces(q){const k=norm(q);if(k.length<2)return[];const out=[];
  MUN.forEach(m=>{const nk=norm(m.n);if(nk.startsWith(k)||nk.includes(' '+k))out.push({lbl:m.n,sub:comName(m.c),ll:[m.y,m.x],sc:nk.startsWith(k)?0:1,ic:'i-town'})});
  (BST||[]).forEach(s=>{const sk=s.k.replace(/^(carrer|avinguda|passeig|placa|rambla|ronda|via|travessera|gran via) (de |del |de la |d |dels |de les )?/,'');if(sk.startsWith(k)||s.k.startsWith(k)||s.k.includes(' '+k))out.push({lbl:s.n,sub:'Barcelona',ll:s.ll,sc:sk.startsWith(k)?.5:1.5,ic:'i-pin'})});
  return out.sort((a,b)=>a.sc-b.sc||a.lbl.length-b.lbl.length).slice(0,7)}
async function photon(q){if(INFRAME||q.length<3)return[];try{const u='https://photon.komoot.io/api/?limit=6&bbox=0.15,40.5,3.35,42.9&q='+encodeURIComponent(q);const r=await fetch(u);if(!r.ok)return[];const j=await r.json();
  return j.features.map(f=>{const p=f.properties;const st=p.street?(p.street+(p.housenumber?' '+p.housenumber:'')):'';const lbl=p.name&&p.name!==p.street?p.name:(st||p.name||'');const sub=[p.name&&st&&p.name!==st?st:'',p.city||p.county||''].filter(Boolean).join(' · ');return{lbl,sub,ll:[f.geometry.coordinates[1],f.geometry.coordinates[0]],ic:'i-pin'}}).filter(x=>x.lbl)}catch(e){return[]}}
function bindPlace(inp,res,w){
  let items=[],sel=-1,tmr=null,qn=0;
  const draw=()=>{res.innerHTML=items.map((h,i)=>`<button role="option" class="${i===sel?'sel':''}" data-i="${i}"><span class="ri">${h.emo?h.emo:`<svg><use href="#${h.ic}"/></svg>`}</span><span>${esc(h.lbl)}${h.sub?`<small>${esc(h.sub)}</small>`:''}</span></button>`).join('');res.classList.toggle('on',items.length>0);
    res.querySelectorAll('button').forEach(b=>b.onmousedown=e=>{e.preventDefault();pick(items[+b.dataset.i])})};
  const pick=h=>{res.classList.remove('on');inp.blur();if(h.me){locate(ll=>setPoint(w,ll,t('pl_mypos')));return}if(h.map){toast(t('pl_tapmap'));plan.pickNext=w;sheet('peek');return}setPoint(w,h.ll,h.lbl);if(innerWidth>760&&w==='a'&&!plan.b)$('#plb').focus()};
  const base=()=>{const P=store.get('places',{});const out=[{lbl:t('pl_mypos'),ic:'i-loc',me:1}];['casa','feina'].forEach(k=>{if(P[k])out.push({lbl:t('pl_'+k),sub:P[k].label,ll:P[k].ll,ic:'i-pin',emo:PLI[k],keep:t('pl_'+k)})});store.get('recents',[]).slice(0,5).forEach(r=>out.push({lbl:r.label,ll:r.ll,ic:'i-clock',sub:t('pl_recent')}));out.push({lbl:t('pl_onmap'),ic:'i-pin',map:1});return out};
  inp.addEventListener('focus',()=>{bstP();inp.select();if(!inp.value||plan[w]){items=base();sel=-1;draw()}});
  inp.addEventListener('blur',()=>setTimeout(()=>{res.classList.remove('on');fillInputs()},150));
  inp.addEventListener('input',()=>{const q=inp.value.trim();sel=-1;if(!q){items=base();draw();return}items=localPlaces(q);draw();clearTimeout(tmr);const my=++qn;
    tmr=setTimeout(async()=>{const ph=await photon(q);if(my!==qn)return;const seen=new Set(items.map(i=>norm(i.lbl)));items=items.concat(ph.filter(p=>!seen.has(norm(p.lbl)))).slice(0,9);draw()},350)});
  inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){sel=Math.min(items.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'){if(items.length)pick(items[Math.max(0,sel)]);e.preventDefault()}else if(e.key==='Escape'){res.classList.remove('on')}});
}
/* clic al mapa en mode planificador, i menú contextual (clic dret / pulsació llarga) a qualsevol vista */
let ctxPop=null;
function initPlanMap(){
  map.on('click',e=>{if(app.view.v!=='plan')return;if(e.originalEvent&&e.originalEvent._hit)return;const ll=[e.latlng.lat,e.latlng.lng];
    const w=plan.pickNext||(!plan.a?'a':!plan.b?'b':null);plan.pickNext=null;if(w){setPoint(w,ll);if(w==='b')sheet('mid')}else ctxMenu(e.latlng)});
  map.on('contextmenu',e=>ctxMenu(e.latlng));
}
function ctxMenu(latlng){
  ctxPop&&ctxPop.remove();const ll=[latlng.lat,latlng.lng];
  const el=document.createElement('div');el.className='ctx';el.innerHTML=`<button data-w="a"><i class="dot a">A</i>${esc(t('pl_from_here'))}</button><button data-w="b"><i class="dot b">B</i>${esc(t('pl_to_here'))}</button>`;
  el.querySelectorAll('button').forEach(b=>b.onclick=ev=>{ev.stopPropagation();ctxPop.remove();const w=b.dataset.w;if(app.view.v!=='plan'){plan.res=null;location.hash='planifica';setTimeout(()=>setPoint(w,ll),30)}else setPoint(w,ll)});
  ctxPop=L.popup({closeButton:false,className:'ctxpop',offset:[0,-4]}).setLatLng(latlng).setContent(el).openOn(map);
}
/* --- capa de zones pacificades --- */
let pacL=null,pacT={},pacTimer=null,pacFb=null;
function pacStuff(){
  if(!map)return;clearTimeout(pacTimer);
  const on=app.layers.pac&&map.getZoom()>=14;
  if(!on){pacL&&pacL.remove();return}
  if(!pacL)pacL=L.layerGroup();pacL.addTo(map);
  pacTimer=setTimeout(async()=>{
    const b=map.getBounds();const tl=[];for(let ty=Math.floor(b.getSouth()/PT);ty<=Math.floor(b.getNorth()/PT);ty++)for(let tx=Math.floor(b.getWest()/PT);tx<=Math.floor(b.getEast()/PT);tx++)tl.push([ty,tx]);
    if(tl.length>9)return;
    const col=css('--pac');let fail=0;
    await Promise.all(tl.map(async([ty,tx])=>{const k=ty+'_'+tx;if(pacT[k])return;
      try{const tile=await xTile(ty,tx);if(pacT[k])return;const lines=[],lines2=[];const n=tile.n;
        tile.w.forEach(w=>{if(w[0]!==3&&w[0]!==4&&w[0]!==10)return;const ll=[];for(let i=3;i<w.length;i++){const j=w[i]*3;ll.push([n[j+1]/1e5,n[j+2]/1e5])}(w[0]===3?lines:lines2).push(ll)});
        pacT[k]=L.layerGroup([L.polyline(lines,{pane:'base',color:col,weight:7,opacity:.22,interactive:false,lineCap:'round'}),L.polyline(lines2,{pane:'base',color:col,weight:7,opacity:.5,interactive:false,lineCap:'round'})]);
        pacT[k].addTo(pacL);if(pacFb){pacFb.remove();pacFb=null}}
      catch(e){fail++}}));
    if(fail&&!Object.keys(pacT).length&&BCNB.intersects(b)&&!pacFb){try{const fb=await xBcnFallback();const n=fb.n;const lines=[];fb.w.forEach(w=>{if(w[0]!==3&&w[0]!==4&&w[0]!==10)return;const ll=[];for(let i=3;i<w.length;i++){const j=w[i]*3;ll.push([n[j+1]/1e5,n[j+2]/1e5])}lines.push(ll)});pacFb=L.polyline(lines,{pane:'base',color:col,weight:7,opacity:.38,interactive:false,lineCap:'round'}).addTo(pacL)}catch(e){}}
  },350);
}
function restylePac(){if(!pacL)return;const z=map.getZoom();const w=z<15?5:z<16?7:z<17?10:14;const c=css('--pac');pacL.eachLayer(g=>g.eachLayer?g.eachLayer(l=>l.setStyle&&l.setStyle({weight:w,color:c})):g.setStyle({weight:w,color:c}))}
/* --- secció del planificador a la portada --- */
async function geoFirst(q){q=q.trim();if(!q)return null;await bstP();const l=localPlaces(q);if(l.length)return l[0];const p=await photon(q);return p[0]||null}
function initLandingPlan(){
  const f=$('#plform');if(!f||f._b)return;f._b=1;
  f.addEventListener('submit',async e=>{e.preventDefault();const qa=$('#lpa').value,qb=$('#lpb').value;
    const btn=f.querySelector('button');btn.disabled=true;
    const one=async(inp,q)=>{if(inp._me)return await new Promise(r=>locate(ll=>r({ll,lbl:t('pl_mypos')})));if(inp._ll)return{ll:inp._ll,lbl:q};return geoFirst(q)};
    try{const[a,b]=await Promise.all([one($('#lpa'),qa),one($('#lpb'),qb)]);
      if((qa&&!a)||(qb&&!b))toast(t('pl_notfound'));
      plan.a=a?{ll:a.ll,label:a.lbl}:null;plan.b=b?{ll:b.ll,label:b.lbl}:null;plan.res=null;
      location.hash=planHash();}finally{btn.disabled=false}});
  ['lpa','lpb'].forEach(id=>bindLandingInput($('#'+id)));
}
let DEMO=null;
function renderPhone3(){const box=$('#phone3');if(!box)return;
  if(!DEMO){const io=new IntersectionObserver(es=>{if(!es.some(x=>x.isIntersecting))return;io.disconnect();Promise.all([fetch('plan_demo.json').then(r=>r.json()),lanesP()]).then(([d])=>{DEMO=d;renderPhone3()}).catch(()=>{})},{rootMargin:'300px'});io.observe(box);return}
  const all=DEMO.segs.flatMap(s=>s.ll);let b=[180,90,-180,-90];all.forEach(p=>{b=[Math.min(b[0],p[1]),Math.min(b[1],p[0]),Math.max(b[2],p[1]),Math.max(b[3],p[0])]});
  const W=300,H=470;const cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2;const sp=Math.max((b[2]-b[0])*1.35,(b[3]-b[1])*1.9*0.75)/2;b=[cx-sp*1.15,cy-sp*1.85,cx+sp*1.15,cy+sp*1.6];
  const P=proj(b,W,H,0);const col={cyc:'var(--blue)',pac:'var(--pac)',calm:'var(--mute)',busy:'var(--orange)',walk:'var(--mute)'};
  const rt=`<path d="${pathOf([all],P)}" fill="none" stroke="var(--ink)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`+DEMO.segs.map(s=>`<path d="${pathOf([s.ll],P)}" fill="none" stroke="${col[s.g]}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')
    +[[all[0],'var(--green)','A'],[all[all.length-1],'var(--ink)','B']].map(([p,c,l])=>{const[x,y]=P(p[1],p[0]);return`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="${c}" stroke="#fff" stroke-width="3"/><text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${l}</text>`}).join('');
  const tot=DEMO.dist,by=DEMO.by,safe=Math.round((by.cyc+by.pac)/tot*100);
  box.innerHTML=phoneSvg(b,W,H,0,rt)+`<div class="pcard"><div><i class="dot a">A</i>Sant Andreu</div><div><i class="dot b">B</i>Plaça de Catalunya</div></div><div class="sheet"><b>${fmtMin(DEMO.time)} · ${fmtD(tot)}</b><small>${safe}% ${esc(t('pl_safe'))}</small><div class="plbar">${['cyc','pac','calm','busy','walk'].map(g=>by[g]>0?`<i style="width:${by[g]/tot*100}%;background:${col[g]}"></i>`:'').join('')}</div></div>`;
}

function pip(pt,ring){let ins=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];if(((yi>pt[1])!==(yj>pt[1]))&&(pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi))ins=!ins}return ins}
function munAt(ll){const pt=[ll[1],ll[0]];const cand=MUN.map((m,i)=>[(m.y-ll[0])**2+(m.x-ll[1])**2,i]).sort((a,b)=>a[0]-b[0]).slice(0,14);
  for(const[,i]of cand){const g=MUNF[i]&&MUNF[i].geometry;if(!g)continue;const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;if(polys.some(pl=>pip(pt,pl[0])&&!pl.slice(1).some(h=>pip(pt,h))))return MUN[i]}
  return MUN[cand[0][1]]}

function comps(G){if(G.comp)return G.comp;const c=new Int32Array(G.N).fill(-1),sz=[];const st=[];
  for(let i=0;i<G.N;i++){if(c[i]>=0)continue;const id=sz.length;let n=0;c[i]=id;st.push(i);while(st.length){const u=st.pop();n++;for(let e=G.head[u];e!==-1;e=G.nxt[e]){const v=G.to[e];if(c[v]<0){c[v]=id;st.push(v)}}}sz.push(n)}
  G.comp=c;G.csz=sz;return c}
function snapPair(G,a,b){const c=comps(G);const near=ll=>{const cs=Math.cos(ll[0]*Math.PI/180),m=new Map();
  for(let i=0;i<G.N;i++){const dy=G.lat[i]-ll[0],dx=(G.lon[i]-ll[1])*cs;const d=Math.sqrt(dy*dy+dx*dx)*111320;if(d>400)continue;
    let ok=false;for(let e=G.head[i];e!==-1;e=G.nxt[e])if(G.cl[e]<8&&!G.rev[e]){ok=true;break}if(!ok)continue;const k=c[i];const o=m.get(k);if(!o||d<o[1])m.set(k,[i,d])}return m};
  const A=near(a),B=near(b);let best=null;
  A.forEach((va,k)=>{const vb=B.get(k);if(!vb)return;const sc=va[1]+vb[1]+(G.csz[k]<300?400:0);if(!best||sc<best[0])best=[sc,va,vb]});
  return best?[best[1],best[2]]:null}

const PLI={casa:'🏠',feina:'💼'};
/* ===== Mode navegació: segueix la ruta amb el GPS ===== */
const nav={on:false,wid:null,idx:0,off:0,follow:true,voice:store.get('voice',true),said:-1,me:null,acc:null,lock:null,ui:null};
/* seguir una ruta del catàleg: no té indicacions de carrer, però diu quant falta i avisa si te'n desvies */
function followRoute(r){if(!navigator.geolocation){toast(t('loc_err'));return}
  const pts=[],cum=[];r.lines.forEach(l=>l.forEach(p=>{const q=pts[pts.length-1];cum.push(q?cum[cum.length-1]+map.distance(q,p):0);pts.push(p)}));
  startNav({pts,cum,dist:cum[cum.length-1],steps:[],name:r.name,to:r.to})}
function startNav(rt){
  nav.R=rt&&rt.pts?rt:null;nav.lockd=false;const R=nav.R||plan.res;if(!R||!navigator.geolocation)return;
  nav.on=true;nav.idx=0;nav.off=0;nav.follow=true;nav.said=-1;nav.arr=false;nav.was=false;
  document.body.classList.add('navon');sheet('peek');
  if(!nav.ui){nav.ui=document.createElement('div');nav.ui.className='navui';nav.ui.innerHTML=`<div class="navtop" role="status" aria-live="polite"><span class="na" id="nva">↑</span><span class="nt"><b id="nvd"></b><span id="nvt"></span><small id="nvn" style="display:none"></small></span><button class="nvv" id="nvv" aria-label="Veu"></button></div>
    <div class="navbot"><span class="nr" id="nvr"></span><button class="btn ghost sm" id="nvc">${esc(t('nav_center'))}</button><button class="btn sm" id="nvs">${esc(t('nav_stop'))}</button></div>`;$('#app').appendChild(nav.ui);
    $('#nvs').onclick=stopNav;$('#nvc').onclick=()=>{nav.follow=true;$('#nvc').style.display='none';nav.me&&map.setView(nav.me.getLatLng(),Math.max(map.getZoom(),17))};
    $('#nvv').onclick=()=>{nav.voice=!nav.voice;store.set('voice',nav.voice);voiceBtn()};
    map.on('dragstart',()=>{if(nav.on){nav.follow=false;$('#nvc').style.display=''}})}
  nav.ui.style.display='';$('#nvc').style.display='none';voiceBtn();
  navText(t('nav_wait'),'',R.steps[0]?TURN.start:'↑');
  try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>nav.lock=l).catch(()=>{})}catch(e){}
  nav.wid=navigator.geolocation.watchPosition(onNavPos,e=>{if(e&&e.code===1){toast(t('loc_err'));stopNav()}},{enableHighAccuracy:true,maximumAge:3000});
  map.setView(R.pts[0],17);
}
function stopNav(){nav.on=false;nav.R=null;if(nav.wid!=null)navigator.geolocation.clearWatch(nav.wid);nav.wid=null;try{nav.lock&&nav.lock.release()}catch(e){}nav.lock=null;
  nav.ui&&(nav.ui.style.display='none');document.body.classList.remove('navon');nav.me&&nav.me.remove();nav.acc&&nav.acc.remove();nav.me=nav.acc=null;try{speechSynthesis.cancel()}catch(e){}sheet('mid')}
function voiceBtn(){const b=$('#nvv');if(!b)return;b.textContent=nav.voice?'🔊':'🔇';b.setAttribute('aria-pressed',nav.voice)}
function navText(d,txt,arrow){$('#nvd').textContent=d;$('#nvt').textContent=txt;$('#nva').textContent=arrow}
function say(s){if(!nav.voice||!('speechSynthesis' in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(s);u.lang=lang==='ca'?'ca-ES':lang==='es'?'es-ES':'en-GB';speechSynthesis.speak(u)}catch(e){}}
function onNavPos(pos){
  if(!nav.on)return;const R=nav.R||plan.res;if(!R)return;const ll=[pos.coords.latitude,pos.coords.longitude],acc=pos.coords.accuracy||20;
  if(!nav.me){nav.acc=L.circle(ll,{radius:acc,pane:'top',color:css('--blue'),weight:0,fillOpacity:.15,interactive:false}).addTo(map);nav.me=L.marker(ll,{pane:'top',interactive:false,icon:L.divIcon({className:'',html:'<div class="medot"></div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(map)}
  else{nav.me.setLatLng(ll);nav.acc.setLatLng(ll).setRadius(acc)}
  if(nav.follow)map.panTo(ll,{animate:true});
  /* projecció sobre la ruta */
  const P=R.pts,cs=Math.cos(ll[0]*Math.PI/180),M=111320;let best=[Infinity,0,0];
  const all=nav.R&&!nav.lockd;const i0=all?0:Math.max(0,nav.idx-40),i1=all?P.length-1:Math.min(P.length-1,nav.idx+400);
  for(let i=i0;i<i1;i++){const ax=(P[i][1]-ll[1])*cs*M,ay=(P[i][0]-ll[0])*M,bx=(P[i+1][1]-ll[1])*cs*M,by=(P[i+1][0]-ll[0])*M;
    const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1e-9;let k=-(ax*dx+ay*dy)/l2;k=Math.max(0,Math.min(1,k));const px=ax+k*dx,py=ay+k*dy;const d=Math.hypot(px,py);if(d<best[0])best=[d,i,k]}
  const off=best[0]>Math.max(45,acc*1.2);
  if(nav.R){
    if(off){nav.off++;if(nav.off>3)nav.lockd=false;navText(fmtD(best[0]),t(nav.was?'nav_off':'nav_tostart'),'↔');$('#nvr').textContent='';if(nav.was&&nav.off===3)say(t('nav_off'));return}
    nav.off=0;nav.lockd=nav.was=true;nav.idx=best[1];const al=R.cum[best[1]]+best[2]*(R.cum[best[1]+1]-R.cum[best[1]]),lf=R.dist-al;$('#nvr').textContent=fmtMin(lf/1000/15)+' · '+fmtD(lf);
    if(lf<40&&al>R.dist*.5){if(!nav.arr){nav.arr=true;navText(t('nav_arrived'),R.to,'●');say(t('nav_arrived'))}return}
    navText(fmtD(lf),t('nav_line',{v:R.to}),'↑');return}
  if(off){if(++nav.off>=3&&!plan.busy){nav.off=0;toast(t('nav_reroute'));say(t('nav_reroute'));plan.a={ll,label:t('pl_mypos')};nav.idx=0;runPlan().then(()=>{if(nav.on&&plan.res)nav.said=-1})}return}
  nav.off=0;nav.idx=best[1];const along=R.cum[best[1]]+best[2]*(R.cum[best[1]+1]-R.cum[best[1]]);
  const left=R.dist-along;
  $('#nvr').textContent=fmtMin(left/1000/15)+' · '+fmtD(left);
  if(left<25){if(!nav.arr){nav.arr=true;navText(t('nav_arrived'),plan.b&&plan.b.label||'','●');say(t('nav_arrived'))}return}
  let k=R.steps.findIndex((s,j)=>j>0&&R.cum[s.i]>along+3);
  if(k<0){navText(fmtD(left),t('pl_arrive',{v:plan.b&&plan.b.label?' · '+plan.b.label:''}),'●');return}
  const s=R.steps[k],dd=R.cum[s.i]-along,txt=stepText(s,k);
  navText(fmtD(dd),txt,TURN[s.turn]);const s2=R.steps[k+1];const nx=$('#nvn');if(nx){nx.textContent=s2?t('nav_then')+' '+TURN[s2.turn]+' '+(s2.nm||t('pl_c'+(GRP[s2.c]||'calm'))):'';nx.style.display=s2&&dd<250?'':'none'}
  if(dd<70&&nav.said!==k){nav.said=k;say((lang==='en'?'In ':lang==='es'?'En ':'D’aquí a ')+fmtD(Math.max(10,Math.round(dd/10)*10))+', '+txt)}
}
/* --- formulari de la portada amb suggeriments --- */
function bindLandingInput(inp){
  const wrap=inp.closest('.plf');const res=document.createElement('div');res.className='results lres';res.setAttribute('role','listbox');wrap.appendChild(res);
  let items=[],sel=-1,tmr=null,qn=0;
  const draw=()=>{res.innerHTML=items.map((h,i)=>`<button type="button" role="option" class="${i===sel?'sel':''}" data-i="${i}"><span class="ri">${h.emo||`<svg><use href="#${h.ic}"/></svg>`}</span><span>${esc(h.lbl)}${h.sub?`<small>${esc(h.sub)}</small>`:''}</span></button>`).join('');res.classList.toggle('on',items.length>0);
    res.querySelectorAll('button').forEach(b=>b.onmousedown=e=>{e.preventDefault();pick(items[+b.dataset.i])})};
  const pick=h=>{res.classList.remove('on');if(h.me){inp.value=t('pl_mypos');inp._ll=null;inp._me=1;return}inp.value=h.lbl;inp._ll=h.ll;inp._me=0;const nx=inp.id==='lpa'?$('#lpb'):null;nx&&!nx.value?nx.focus():inp.blur()};
  const base=()=>{const P=store.get('places',{});const o=[{lbl:t('pl_mypos'),ic:'i-loc',me:1}];['casa','feina'].forEach(k=>{if(P[k])o.push({lbl:t('pl_'+k),sub:P[k].label,ll:P[k].ll,emo:PLI[k]})});store.get('recents',[]).slice(0,4).forEach(r=>o.push({lbl:r.label,ll:r.ll,ic:'i-clock'}));return o};
  inp.addEventListener('focus',()=>{bstP();if(!inp.value){items=base();sel=-1;draw()}});
  inp.addEventListener('blur',()=>setTimeout(()=>res.classList.remove('on'),150));
  inp.addEventListener('input',()=>{inp._ll=null;inp._me=0;const q=inp.value.trim();sel=-1;if(!q){items=base();draw();return}items=localPlaces(q);draw();clearTimeout(tmr);const my=++qn;
    tmr=setTimeout(async()=>{const ph=await photon(q);if(my!==qn)return;const seen=new Set(items.map(i=>norm(i.lbl)));items=items.concat(ph.filter(p=>!seen.has(norm(p.lbl)))).slice(0,8);draw()},350)});
  inp.addEventListener('keydown',e=>{if(!res.classList.contains('on'))return;if(e.key==='ArrowDown'){sel=Math.min(items.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'&&sel>=0){pick(items[sel]);e.preventDefault()}else if(e.key==='Escape')res.classList.remove('on')});
}

const EXR=[[['Estació de Sants',41.3792,2.1404],['Sagrada Família',41.4036,2.1744]],[['Plaça del Sol, Gràcia',41.4017,2.1567],['Platja de la Barceloneta',41.3784,2.1925]],[['Plaça d’Orfila, Sant Andreu',41.4355,2.1898],['Plaça de Catalunya',41.387,2.17]]];
function planRecentList(){const r=store.get('routes',[]);return r.length?r:EXR.map(([x,y])=>({a:{ll:[x[1],x[2]],label:x[0]},b:{ll:[y[1],y[2]],label:y[0]},ex:1}))}
function planRecentHtml(){const L0=planRecentList();const ex=L0[0]&&L0[0].ex;return`<div class="sech"><h3>${esc(t(ex?'pl_examples':'pl_recents'))}</h3></div><div class="plrec">${L0.map((x,i)=>`<button data-rr="${i}"><svg><use href="#${ex?'i-route':'i-clock'}"/></svg><span><b>${esc(x.a.label)}</b><i>→</i><b>${esc(x.b.label)}</b></span></button>`).join('')}</div>`}

/* --- perfil d'altitud (Open-Meteo, Copernicus DEM; alternativa: Open Topo Data) --- */
async function elevFor(R){
  if(R.el)return R.el;if(INFRAME)throw 0;
  const n=Math.min(100,Math.max(12,Math.round(R.dist/60)));const tot=R.dist;const s=[],d=[];let j=0;
  for(let k=0;k<n;k++){const x=tot*k/(n-1);while(j<R.cum.length-2&&R.cum[j+1]<x)j++;const f=(x-R.cum[j])/Math.max(1e-6,R.cum[j+1]-R.cum[j]);const a=R.pts[j],b=R.pts[j+1]||a;s.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);d.push(x)}
  let e=null;
  try{const r=await fetch('https://api.open-meteo.com/v1/elevation?latitude='+s.map(p=>p[0].toFixed(5)).join(',')+'&longitude='+s.map(p=>p[1].toFixed(5)).join(','));if(r.ok){const j2=await r.json();if(j2.elevation&&j2.elevation.length===n)e=j2.elevation}}catch(x){}
  if(!e){try{const r=await fetch('https://api.opentopodata.org/v1/eudem25m?locations='+s.map(p=>p[0].toFixed(5)+','+p[1].toFixed(5)).join('|'));if(r.ok){const j2=await r.json();e=j2.results.map(x=>x.elevation)}}catch(x){}}
  if(!e||e.some(v=>v==null))throw 0;
  const sm=e.map((v,i)=>{let s0=0,c=0;for(let k=Math.max(0,i-1);k<=Math.min(e.length-1,i+1);k++){s0+=e[k];c++}return s0/c});
  let up=0,dn=0,mx=0;for(let i=1;i<sm.length;i++){const dh=sm[i]-sm[i-1];if(dh>0)up+=dh;else dn-=dh;const g=dh/Math.max(1,d[i]-d[i-1])*100;if(g>mx)mx=g}
  return R.el={d,e:sm,up,dn,mx};
}
function gradCol(g){return g<3?'var(--green)':g<6?'#e6b800':g<9?'var(--orange)':'#e0245e'}
function drawElev(R){const box=$('#plelev');if(!box||plan.res!==R||!R.el)return;const{d,e,up,dn,mx}=R.el;
  const W=360,H=96,lo=Math.min(...e),hi=Math.max(...e,lo+20),X=x=>x/R.dist*W,Y=v=>H-6-(v-lo)/(hi-lo)*(H-22);
  let bars='';for(let i=1;i<d.length;i++){const g=(e[i]-e[i-1])/Math.max(1,d[i]-d[i-1])*100;bars+=`<path d="M${X(d[i-1]).toFixed(1)} ${H}L${X(d[i-1]).toFixed(1)} ${Y(e[i-1]).toFixed(1)}L${X(d[i]).toFixed(1)} ${Y(e[i]).toFixed(1)}L${X(d[i]).toFixed(1)} ${H}Z" fill="${gradCol(g)}" opacity=".55"/>`}
  const line=e.map((v,i)=>(i?'L':'M')+X(d[i]).toFixed(1)+' '+Y(v).toFixed(1)).join('');
  box.innerHTML=`<div class="sech"><h3>${esc(t('pl_elev'))}</h3><span class="hint">↑ ${fmt(Math.round(up))} m · ↓ ${fmt(Math.round(dn))} m</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t('pl_elev'))}">${bars}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="1.6"/><text x="4" y="12" font-size="10" fill="var(--mute)">${Math.round(hi)} m</text><text x="4" y="${H-8}" font-size="10" fill="var(--mute)">${Math.round(lo)} m</text></svg>
   <div class="gleg"><span><i style="background:var(--green)"></i>&lt;3%</span><span><i style="background:#e6b800"></i>3–6%</span><span><i style="background:var(--orange)"></i>6–9%</span><span><i style="background:#e0245e"></i>&gt;9%</span>${mx>=6?`<b>${esc(t('pl_steep',{g:Math.round(mx)}))}</b>`:''}</div>`;
  const c=$('#plclimb');if(c)c.textContent='⛰️ ↑ '+fmt(Math.round(up))+' m';
}
/* --- serveis per a la bici: aparcaments, Bicing/AMBici, punts de reparació, botigues i fonts (OSM) --- */
const POI={},POIT={};let poiL=null,poiTimer=null;
const PIC={bicycle_parking:['P','--blue'],bicycle_rental:['B','#e2001a'],bicycle_repair_station:['🔧','--ink'],shop:['🛠','--ink'],drinking_water:['💧','--pac']};
function poiTile(ty,tx){const k=ty+'_'+tx;if(POIT[k])return POIT[k];
  const pr=(async()=>{const ck='./poi-rt/'+k+'.json';let cache=null;try{cache=await caches.open('rodem-xarxa');const m=await cache.match(ck);if(m){const j=await m.json();if(Date.now()-j.t<14*864e5)return j}}catch(e){}
    const b=[ty*PT,tx*PT,(ty+1)*PT,(tx+1)*PT].map(v=>+v.toFixed(5)).join(',');
    const q=`[out:json][timeout:40];(node["amenity"~"^(bicycle_parking|bicycle_rental|bicycle_repair_station|drinking_water)$"](${b});node["shop"="bicycle"](${b});way["amenity"="bicycle_parking"](${b}););out center tags qt;`;
    await ovpSlot();let err;try{{try{const o=await ovpFetch(q);
      const j={t:Date.now(),p:o.elements.map(e=>{const tg=e.tags||{};const la=e.lat??(e.center&&e.center.lat),lo=e.lon??(e.center&&e.center.lon);if(la==null||lo==null)return null;const ty2=tg.shop==='bicycle'?'shop':tg.amenity;return[ty2,+la.toFixed(5),+lo.toFixed(5),tg.name||tg.network||tg.operator||'',tg.capacity||'',tg.covered==='yes'?1:0]}).filter(Boolean)};
      try{cache&&cache.put(ck,new Response(JSON.stringify(j)))}catch(e){}return j}catch(e){err=e}}}finally{ovpFree()}throw err})();
  POIT[k]=pr;pr.catch(()=>{delete POIT[k]});return pr}
function poiStuff(){if(!map)return;clearTimeout(poiTimer);const on=app.layers.poi&&map.getZoom()>=16;if(!on){poiL&&poiL.remove();return}
  if(!poiL)poiL=L.layerGroup();poiL.addTo(map);
  poiTimer=setTimeout(()=>{const b=map.getBounds();for(let ty=Math.floor(b.getSouth()/PT);ty<=Math.floor(b.getNorth()/PT);ty++)for(let tx=Math.floor(b.getWest()/PT);tx<=Math.floor(b.getEast()/PT);tx++){const k=ty+'_'+tx;if(POI[k])continue;POI[k]=1;
    poiTile(ty,tx).then(j=>{const g=L.layerGroup();j.p.forEach(([ty2,la,lo,nm,cap,cov])=>{const ic=PIC[ty2]||PIC.bicycle_parking;const col=ic[1].startsWith('--')?css(ic[1]):ic[1];
      const m=L.marker([la,lo],{pane:'top',keyboard:false,icon:L.divIcon({className:'',html:`<div class="poi" style="background:${col}">${ic[0]}</div>`,iconSize:[22,22],iconAnchor:[11,11]})});
      m.bindTooltip(`<b>${esc(t('poi_'+ty2))}</b>${nm?'<br>'+esc(nm):''}${cap?'<br>'+esc(t('poi_cap',{n:cap})):''}${cov?' · '+esc(t('poi_cov')):''}`,{direction:'top',offset:[0,-8]});
      m.on('click',e=>{e.originalEvent._hit=true;if(app.view.v==='plan'){setPoint(plan.a?'b':'a',[la,lo],nm||t('poi_'+ty2))}});g.addLayer(m)});g.addTo(poiL)}).catch(()=>{delete POI[k]})}},400)}
async function parkNear(R){const box=$('#plpark');if(!box||!plan.b)return;const b=plan.b.ll;const ty=Math.floor(b[0]/PT),tx=Math.floor(b[1]/PT);
  try{const j=await poiTile(ty,tx);if(plan.res!==R)return;const cs=Math.cos(b[0]*Math.PI/180);
    const near=j.p.filter(p=>p[0]==='bicycle_parking'||p[0]==='bicycle_rental').map(p=>[Math.hypot(p[1]-b[0],(p[2]-b[1])*cs)*111320,p]).filter(x=>x[0]<250).sort((x,y)=>x[0]-y[0]);
    if(!near.length)return;const pk=near.filter(x=>x[1][0]==='bicycle_parking'),bs=near.filter(x=>x[1][0]==='bicycle_rental');
    box.innerHTML=`<div class="plpark">🅿️ ${esc(t('pl_park',{n:pk.length,m:pk[0]?Math.round(pk[0][0]):0}))}${bs.length?` · <span style="color:#e2001a;font-weight:700">B</span> ${esc(t('pl_bike',{n:bs.length}))}`:''}</div>`;
    if(pk[0]){const p=pk[0][1];plan.pk&&plan.pk.remove();plan.pk=L.marker([p[1],p[2]],{pane:'top',icon:L.divIcon({className:'',html:'<div class="poi big" style="background:'+css('--blue')+'">P</div>',iconSize:[28,28],iconAnchor:[14,14]})}).bindTooltip(esc(t('pl_parkhere'))).addTo(plan.layer||map)}}catch(e){}}

/* --- el temps ara (Open-Meteo) --- */
const WXC={0:'☀️',1:'🌤️',2:'⛅',3:'☁️',45:'🌫️',48:'🌫️',51:'🌦️',53:'🌦️',55:'🌧️',61:'🌧️',63:'🌧️',65:'🌧️',80:'🌦️',81:'🌧️',82:'⛈️',95:'⛈️',96:'⛈️',99:'⛈️'};
let WX=null;
async function wxFor(R){const box=$('#plwx');if(!box||INFRAME)return;const p=R.pts[0];
  try{if(!WX||Date.now()-WX.t>15*60e3||Math.abs(WX.la-p[0])>.1){const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p[0].toFixed(3)}&longitude=${p[1].toFixed(3)}&current=temperature_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation_probability&forecast_hours=3&timezone=auto`);if(!r.ok)return;const j=await r.json();WX={t:Date.now(),la:p[0],c:j.current,pp:Math.max(...(j.hourly&&j.hourly.precipitation_probability||[0]))}}
    if(plan.res!==R)return;const c=WX.c;const rain=WX.pp>=50||c.precipitation>0;const wind=c.wind_speed_10m>=30;
    box.innerHTML=`<div class="plwx${rain||wind?' warn':''}"><span class="wi">${WXC[c.weather_code]||'🌡️'}</span><span><b>${Math.round(c.temperature_2m)} °C</b> · ${esc(t('wx_wind',{n:Math.round(c.wind_speed_10m)}))} · ${esc(t('wx_rain',{n:WX.pp}))}${rain?`<br><small>${esc(t('wx_rainy'))}</small>`:wind?`<br><small>${esc(t('wx_windy'))}</small>`:''}</span></div>`}catch(e){}}

/* --- voltes circulars (lleure) --- */
function startLoop(km){plan.loop={km,seed:0};plan.b=null;plan.v=null;plan.res=null;drawPins();history.replaceState(null,'','#'+planHash());showPlan();runPlan()}
async function runLoop(){
  const seq=++planSeq;plan.busy=true;plan.err=null;plan.res=null;renderPlan();
  const S=plan.a.ll,km=plan.loop.km,seed=plan.loop.seed;const r=km*1000/(2*Math.PI)*.74*(plan.loop.f||1);const dLat=r/111320,cs=Math.cos(S[0]*Math.PI/180),dLon=dLat/cs;
  const th=(seed*137.5+(Math.round(S[0]*1e3)%7)*40)*Math.PI/180;
  const C=[S[0]+dLat*Math.cos(th),S[1]+dLon*Math.sin(th)];
  const W=[1,2,3].map(k=>{const a=th+Math.PI+k*Math.PI/2;return[C[0]+dLat*Math.cos(a),C[1]+dLon*Math.sin(a)]});
  const pad=dLat*2.4;const tl=[];for(let ty=Math.floor((Math.min(S[0],C[0])-pad)/PT);ty<=Math.floor((Math.max(S[0],C[0])+pad)/PT);ty++)for(let tx=Math.floor((Math.min(S[1],C[1])-pad/cs)/PT);tx<=Math.floor((Math.max(S[1],C[1])+pad/cs)/PT);tx++)tl.push([ty,tx]);
  if(tl.length>36){plan.busy=false;plan.err='far';renderPlan();return}
  let tiles=[];try{let dn=0;plan.prog=[0,tl.length];const rs=await Promise.allSettled(tl.map(([y,x])=>xTile(y,x).then(v=>{plan.prog=[++dn,tl.length];renderProg();return v})));tiles=rs.filter(x=>x.status==='fulfilled').map(x=>x.value);
    if(tiles.length<tl.length*.5){const inB=p=>p[0]>41.317&&p[0]<41.47&&p[1]>2.052&&p[1]<2.23;if(inB(S))tiles=[await xBcnFallback()];else throw 0}}
  catch(e){if(seq!==planSeq)return;plan.busy=false;plan.err='net';renderPlan();return}
  if(seq!==planSeq)return;await new Promise(z=>setTimeout(z,0));
  const G=buildGraph(tiles);plan.G=G;const P=[S,...W,S];let es=[];
  for(let i=0;i<P.length-1;i++){const sp=snapPair(G,P[i],P[i+1]);if(!sp)continue;const e=astar(G,sp[0][0],sp[1][0],plan.prof);if(e)es=es.concat(e)}
  /* treu els tram iniciats en un altre punt (si un punt de pas no s'ha pogut enganxar) */
  const ok=[];for(const e of es){if(ok.length&&G.to[ok[ok.length-1]]!==G.to[e^1])continue;ok.push(e)}
  plan.busy=false;if(seq!==planSeq)return;
  if(ok.length<5){plan.err='none';renderPlan();return}
  const R=describe(G,ok);R.prof=plan.prof;R.loop=1;
  if(!plan.loop.tried&&(R.dist>km*1300||R.dist<km*700)){plan.loop.tried=1;plan.loop.f=(plan.loop.f||1)*Math.max(.5,Math.min(1.6,km*1000/R.dist));return runLoop()}
  plan.loop.tried=0;plan.loop.f=1;plan.res=R;plan.b=null;
  drawPlan();renderPlan();
  if(!plan.a.label)nameFor(S).then(n=>{plan.a&&(plan.a.label=plan.a.label||n);fillInputs()});
}
/* dreceres de teclat: / cerca · P planificador · Esc tanca menús */
addEventListener('keydown',e=>{const tg=e.target;if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.isContentEditable)||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='/'){const q=document.body.classList.contains('in-app')?$('#q'):$('#hq');if(q){e.preventDefault();q.focus()}}
  else if(e.key==='p'||e.key==='P'){e.preventDefault();location.hash='planifica'}
  else if(e.key==='Escape'){ctxPop&&map&&map.closePopup(ctxPop)}});
/* ===== Prova del planificador amb dades reals: index.html#prova-planificador ===== */
const STEST=[['Sant Andreu → Pl. Catalunya',[41.4355,2.1898],[41.3870,2.1700]],['Sants → Sagrada Família',[41.3792,2.1404],[41.4036,2.1744]],['Gràcia → Barceloneta',[41.4017,2.1567],[41.3784,2.1925]],
 ['Badalona → Fòrum',[41.4500,2.2470],[41.4110,2.2210]],['L’Hospitalet → Diagonal (Zona Univ.)',[41.3596,2.0997],[41.3850,2.1150]],['El Prat → Sants',[41.3260,2.0950],[41.3792,2.1404]],
 ['Sant Cugat → Cerdanyola',[41.4723,2.0860],[41.4910,2.1400]],['Castelldefels → Gavà',[41.2800,1.9770],[41.3050,2.0010]],['Girona: Estació → Devesa',[41.9790,2.8170],[41.9880,2.8150]],['Lleida: Estació → Seu Vella',[41.6200,0.6330],[41.6180,0.6260]]];
async function planSelfTest(){
  let box=$('#stest');if(!box){box=document.createElement('div');box.id='stest';document.body.appendChild(box)}
  const rows=[];const draw=done=>{box.innerHTML=`<div class="sti"><h2>Prova del planificador</h2><p>${done?'Fet.':'Provant amb dades reals d’OpenStreetMap… (la primera vegada pot tardar uns minuts)'}</p><table><tr><th>Trajecte</th><th>Resultat</th><th>Km</th><th>Segur</th><th>Contrasentit</th><th>Temps</th></tr>${rows.map(r=>`<tr class="${r.ok===false?'ko':'ok'}"><td>${esc(r.n)}</td><td>${r.ok===undefined?'⏳ '+esc(r.p||''):r.ok?'✅':'❌ '+esc(r.e||'')}</td><td>${r.km||''}</td><td>${r.s||''}</td><td>${r.w||''}</td><td>${r.ms?Math.round(r.ms/1000)+' s':''}</td></tr>`).join('')}</table>${done?`<p><b>${rows.filter(r=>r.ok).length}/${rows.length} correctes</b></p><button class="btn" id="stcp">Copia el resultat</button> <a class="btn ghost" id="sttc" href="#mapa">Tanca</a>`:''}</div>`;
    $('#sttc')&&($('#sttc').onclick=()=>box.remove());
    $('#stcp')&&($('#stcp').onclick=()=>{const tx=rows.map(r=>[r.n,r.ok?'OK':'FAIL '+(r.e||''),r.km,r.s,r.w,Math.round((r.ms||0)/1000)+'s'].join(' | ')).join('\n')+'\n\nOverpass:\n'+OVPLOG.slice(-40).map(x=>x.join(' ')).join('\n')+'\n'+navigator.userAgent;navigator.clipboard.writeText(tx).then(()=>toast(t('p_copied'))).catch(()=>prompt('',tx))})};
  draw(false);
  for(const[n,a,b]of STEST){const t0=Date.now();const r={n};rows.push(r);draw(false);
    try{const tl=tilesFor(a,b);let dn=0;r.p='0/'+tl.length+' zones';draw(false);const ts=await Promise.all(tl.map(([y,x])=>xTile(y,x).then(v=>{r.p=(++dn)+'/'+tl.length+' zones';draw(false);return v})));const G=buildGraph(ts);const sp=snapPair(G,a,b);if(!sp)throw new Error('punt lluny dels carrers');
      const es=astar(G,sp[0][0],sp[1][0],'segur');if(!es||!es.length)throw new Error('sense camí');const D=describe(G,es);
      r.ok=true;r.km=fmt1(D.dist/1000);r.s=Math.round((D.by.cyc+D.by.pac)/D.dist*100)+'%';r.w=fmtD(es.filter(e=>G.rev[e]).reduce((x,e)=>x+G.len[e],0));r.tiles=tl.length}
    catch(e){r.ok=false;r.e=String(e.message||e).slice(0,50)}r.ms=Date.now()-t0;draw(false)}
  draw(true);
}
