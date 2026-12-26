/* ================= MOTOR DE RUTES =================
   Va dins de l'app i també sol, com a Web Worker (motor.<hash>.js), perquè el mapa no s'encalli mentre calcula.
   Dades: teules de detall de 0,04° (v2, generades per codi/dades/catalunya.py; també entén les v1 antigues)
   i, per als trajectes llargs, la xarxa de llarga distància en teules de 0,2° (xarxa/l/). */
const PT=0.04,PBIG=5,PEXCL='motorway|motorway_link|construction|proposed|abandoned|platform|raceway|bus_guideway|elevator|via_ferrata|escape|rest_area|services|razed|disused';
const OVP=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter'];
/* classes: 1 carril bici exclusiu · 2 carril a la calçada · 3 zona pacificada (30, prioritat invertida) · 4 carrer de vianants / vorera compartida
   5 carrer tranquil o camí · 6 carrer amb trànsit · 7 via principal · 8 a peu amb la bici · 9 escales · 10 prioritat invertida · 11 carretera ràpida */
const PROF={nens:[0,1,1.3,1.22,1.35,2.4,6.5,14,3.5,15,1.15,25],segur:[0,1,1.1,1.18,1.55,1.6,2.9,5,5,15,1.12,9],equil:[0,1,1.05,1.12,1.45,1.35,1.8,2.6,4.5,13,1.08,4.5],rapid:[0,1,1,1.04,1.35,1.08,1.12,1.25,4,12,1.03,1.6]};
/* per perfil: pes de la terra ferma, de la terra dolenta, i metres plans que val cada metre de pujada */
const PEXT={nens:[1.2,3.5,14],segur:[1.15,2.6,10],equil:[1.2,2.8,8],rapid:[1.6,4,9]};
const SPD=[0,17,17,15,9,16,17,18,5,2,13,19],SPDU=[1,.85,.6],VAM=520;
const GRP=[null,'cyc','cyc','pac','pac','calm','busy','busy','walk','walk','pac','busy'];
const LANEV=new Set(['lane','track','opposite_lane','opposite_track','share_busway','shared_busway','opposite_share_busway']);
const NOB=new Set(['no','private','dismount']),OKB=new Set(['yes','designated','permissive']);
const PAVED=new Set(['asphalt','paved','concrete','concrete:plates','concrete:lanes','paving_stones','sett','unhewn_cobblestone','cobblestone','metal','wood','bricks','chipseal']),ROUGH=new Set(['sand','mud','grass','rock','stone','grass_paver']);
function pSpeed(v){if(!v)return null;v=String(v).trim().toLowerCase();if(v==='walk'||v==='es:zone20'||v==='es:living_street')return 10;if(v==='es:zone30')return 30;if(v==='es:urban')return 50;if(v==='es:rural')return 90;const n=parseFloat(v);return isNaN(n)?null:n}
/* [classe, sentit, paviment (0 asfalt · 1 terra ferma · 2 dolent)] — la mateixa lògica que catalunya.py */
function classify(t){
  const h=t.highway||'',bic=t.bicycle||'',acc=t.access||'';
  if((acc==='private'||acc==='no')&&!OKB.has(bic))return[0,0,0];
  if(t.motorroad==='yes'||bic==='use_sidepath'&&!['path','footway','cycleway'].includes(h))return[0,0,0];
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
  else if(/^(secondary|primary|trunk)(_link)?$/.test(h)){c=7;if(h.startsWith('trunk')){if(bic!=='yes'&&bic!=='designated')return[0,0,0];c=11}else if(ms&&ms>=(h.startsWith('primary')?80:90))c=11}
  else return[0,0,0];
  if(c===5||c===6||c===7||c===11){if(bic==='no')return[0,0,0];if(ln)c=2;else if(c!==11){if(t.motor_vehicle==='destination'||t.motor_vehicle==='no'||(ms&&ms<=20))c=h==='track'?5:10;else if(ms&&ms<=30)c=3}}
  const sf=(t.surface||'').split(';')[0].trim(),tt=t.tracktype;let u=0;
  if(PAVED.has(sf))u=0;else if(ROUGH.has(sf))u=2;else if(sf)u=1;else if(h==='track')u=tt==='grade1'?0:tt==='grade4'||tt==='grade5'?2:1;else if(h==='path'||h==='bridleway')u=c===1?0:1;
  if(['very_bad','horrible','very_horrible','impassable'].includes(t.smoothness)||!/^0?$/.test((t['mtb:scale']||'0')[0]))u=2;
  let o=0;const ow=t.oneway||'';
  if(ow==='yes'||ow==='true'||ow==='1'||t.junction==='roundabout'||t.junction==='circular')o=1;else if(ow==='-1')o=2;
  if((c===1||c===4)&&ow==='')o=0;
  if(t['oneway:bicycle']==='no'||['opposite','opposite_lane','opposite_track'].includes(t.cycleway)||t['cycleway:left:oneway']==='no'||t['cycleway:right:oneway']==='no'||t['cycleway:both:oneway']==='no')o=0;
  if(c===8||c===9)o=0;
  return[c,o,u];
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
const XT={},XL={};let XIDX=null;
async function xIndex(){if(XIDX)return XIDX;let r=null;try{const q=await fetch('xarxa/index.json',{cache:'no-cache'});if(q.ok)r=await q.json()}catch(e){}
  if(!r)return{v:1,tiles:[],set:new Set(),emp:new Set(),ple:new Set(),llarga:[],lset:new Set()};   // sense connexió: es tornarà a provar
  r.set=new Set(r.tiles||[]);r.emp=new Set(r.empty||[]);r.lset=new Set(r.llarga||[]);r.ple=new Set(r.ple||r.tiles||[]);return XIDX=r}
let ovpBusy=0;const ovpQ=[];const ovpSlot=()=>new Promise(r=>{if(ovpBusy<2){ovpBusy++;r()}else ovpQ.push(r)});const ovpFree=()=>{const n=ovpQ.shift();n?n():ovpBusy--};
const memo=(M,k,fn)=>{if(M[k])return M[k];const p=fn();M[k]=p;p.catch(()=>{delete M[k]});return p};
async function getJson(u){const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
/* fix: només la nostra còpia (a les vores de les dades parcials pot ser incompleta), sense demanar res a Overpass */
function xTile(ty,tx,fix){
  const k=ty+'_'+tx;
  return memo(XT,fix?k+'f':k,async()=>{
    const ix=await xIndex();
    if(ix.ple.has(k)||fix&&ix.set.has(k)){const j=await getJson('xarxa/'+k+'.json');j.k=k;return j}
    if(fix||ix.v>=2&&!ix.parcial||ix.emp.has(k))return{v:1,nm:[],n:[],w:[],k};       // mar, muntanya sense camins o fora de Catalunya
    let cache=null,old=null;const ck='./xarxa-rt/'+k+'.json';
    try{cache=await caches.open('rodem-xarxa');const m=await cache.match(ck);if(m){old=await m.json();old.k=k;if(Date.now()-old.t<30*864e5)return old}}catch(e){}
    const b=[ty*PT,tx*PT,(ty+1)*PT,(tx+1)*PT].map(v=>+v.toFixed(5));
    const bb=b.join(',');const q=`[out:json][timeout:60];(way["highway"]["highway"!~"^(${PEXCL})$"]["area"!="yes"]["footway"!~"^(sidewalk|crossing)$"]["service"!~"^(parking_aisle|driveway|drive-through)$"](${bb});way["highway"="footway"]["bicycle"~"^(yes|designated|permissive)$"](${bb}););out body geom qt;`;
    let err=null;await ovpSlot();
    try{const j=xConvert(await ovpFetch(q),b);j.t=Date.now();j.k=k;
      try{cache&&cache.put(ck,new Response(JSON.stringify(j),{headers:{'Content-Type':'application/json'}}))}catch(e){}return j}catch(e){err=e}
    finally{ovpFree()}
    if(old)return old;throw err||new Error('xarxa')});
}
const xLong=(Y,X)=>memo(XL,Y+'_'+X,async()=>{const j=await getJson('xarxa/l/'+Y+'_'+X+'.json');j.L=[Y,X];return j});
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
/* recorre les línies d'una teula, sigui v1 o v2: fn(classe, [[lat,lon]…]) */
function tileLines(T,fn){
  if(T.v>=2){const[ty,tx]=T.k.split('_').map(Number),y0=ty*4000,x0=tx*4000,j=T.j,s=T.s;
    for(let i=0;i<s.length;){const a=s[i]*4,b=s[i+1]*4,c=s[i+2]&15,n=s[i+6];let y=j[a+1],x=j[a+2];const ll=[[(y0+y)/1e5,(x0+x)/1e5]];i+=7;for(let k=0;k<n;k++,i+=2){x+=s[i];y+=s[i+1];ll.push([(y0+y)/1e5,(x0+x)/1e5])}ll.push([(y0+j[b+1])/1e5,(x0+j[b+2])/1e5]);fn(c,ll)}}
  else T.w.forEach(w=>{const ll=[];for(let i=3;i<w.length;i++){const q=w[i]*3;ll.push([T.n[q+1]/1e5,T.n[q+2]/1e5])}fn(w[0],ll)})}
/* Barcelona sense connexió: graf viari de l'Ajuntament (sense sentits de circulació) */
let bcnFb=null;const inBcn=p=>p[0]>41.317&&p[0]<41.47&&p[1]>2.052&&p[1]<2.23;
async function xBcnFallback(){
  if(bcnFb)return bcnFb;
  const o=await getJson('bcn_carrers.json');const grid=new Map();const gk=(la,lo)=>Math.round(la*2000)+','+Math.round(lo*1500);
  const L0=await getJson('osm.json').catch(()=>({lanes:[]}));
  L0.lanes.forEach(l=>{if(l[0]!=='seg'&&l[0]!=='carril'&&l[0]!=='cami')return;const a=l[4];let x=0,y=0;for(let i=0;i<a.length;i+=2){x+=a[i];y+=a[i+1];const p=[y/1e5,x/1e5];if(p[0]>41.3&&p[0]<41.48&&p[1]>2.05&&p[1]<2.24){const k=gk(p[0],p[1]);(grid.get(k)||grid.set(k,[]).get(k)).push(p)}}});
  const near=(la,lo)=>{const y=Math.round(la*2000),x=Math.round(lo*1500);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const a=grid.get((y+i)+','+(x+j));if(a)for(const p of a)if((p[0]-la)**2+((p[1]-lo)*.75)**2<1.44e-8)return true}return false};
  const nidx=new Map(),nodes=[],ways=[];const CM=[4,10,5,7];
  o.s.forEach(s=>{const e=s[3];let x=0,y=0;const ids=[];for(let i=0;i<e.length;i+=2){x+=e[i];y+=e[i+1];const key=x*1e7+y;let k=nidx.get(key);if(k==null){k=nodes.length/3;nidx.set(key,k);nodes.push(-key,y,x)}ids.push(k)}
    let c=CM[s[0]]??5;if(c>=5){const m=Math.floor(ids.length/2);if(near(nodes[ids[m]*3+1]/1e5,nodes[ids[m]*3+2]/1e5))c=2}
    if(ids.length>1)ways.push([c,0,s[1],...ids])});
  return bcnFb={v:1,approx:1,b:[41.317,2.052,41.47,2.23],nm:o.names,n:nodes,w:ways,k:'bcn'};
}
/* --- graf ---
   Les arestes van per parelles: e és l'anada i e^1 la tornada. Les de les teules v2 van de cruïlla a cruïlla i
   guarden la forma a part (gs, gn, gy, gx). Marge: nodes i arestes lliures per inserir-hi els punts de sortida i arribada. */
const XTRA=32;
function buildGraph(tiles){
  const fine=new Set(tiles.filter(t=>!t.L).map(t=>t.k));let nN=0,nE=0,nG=0;
  tiles.forEach(t=>{if(t.v>=2){nN+=t.j.length/4;const s=t.s;for(let i=0;i<s.length;i+=7+s[i+6]*2){nE+=2;nG+=s[i+6]}}else{nN+=t.n.length/3;t.w.forEach(w=>nE+=(w.length-4)*2)}});
  nN+=XTRA;nE+=XTRA*4;
  const id2i=new Map(),lat=new Float64Array(nN),lon=new Float64Array(nN),el=new Int16Array(nN),deg=new Uint8Array(nN);let hasEl=false;
  const head=new Int32Array(nN).fill(-1),nxt=new Int32Array(nE),to=new Int32Array(nE),len=new Float32Array(nE),cl=new Uint8Array(nE),su=new Uint8Array(nE),wn=new Int32Array(nE),rev=new Uint8Array(nE),up=new Float32Array(nE),b0=new Float32Array(nE),b1=new Float32Array(nE);
  const gs=new Int32Array(nE>>1),gn=new Uint16Array(nE>>1),gy=new Int32Array(nG),gx=new Int32Array(nG);
  const names=[],nmap=new Map();
  const G={N:0,E:0,lat,lon,el,deg,head,nxt,to,len,cl,su,wn,rev,up,b0,b1,gs,gn,gy,gx,names,xg:{},spare:XTRA};
  let ng=0;const nameI=t=>t.nm.map(s=>{let g=nmap.get(s);if(g==null){g=names.length;names.push(s);nmap.set(s,g)}return g});
  const node=(id,y,x,h)=>{let g=id2i.get(id);if(g==null){g=G.N++;id2i.set(id,g);lat[g]=y/1e5;lon[g]=x/1e5;el[g]=h}return g};
  tiles.forEach(t=>{const nmI=nameI(t);
    if(t.v>=2){let ty,tx;if(t.L){ty=t.L[0]*PBIG;tx=t.L[1]*PBIG}else[ty,tx]=t.k.split('_').map(Number);
      const y0=ty*4000,x0=tx*4000,j=t.j,s=t.s,loc=new Int32Array(j.length/4);let id=0;
      for(let i=0;i<j.length;i+=4){id+=j[i];loc[i/4]=node(id,y0+j[i+1],x0+j[i+2],j[i+3]);if(j[i+3])hasEl=true}
      /* a la xarxa llarga, salta els trams de les teules que ja tenim amb tot el detall */
      let gi=-2,left=Infinity,skip=false;const T=t.t;const next=()=>{gi+=2;left=T[gi+1];skip=fine.has((ty+Math.floor(T[gi]/PBIG))+'_'+(tx+T[gi]%PBIG))};if(T&&T.length)next();
      for(let i=0;i<s.length;){const n=s[i+6];if(T){if(left===0)next();left--}
        if(skip){i+=7+n*2;continue}
        const f=s[i+2],p=G.E>>1;gs[p]=ng;gn[p]=n;let y=y0+j[s[i]*4+1],x=x0+j[s[i]*4+2];
        for(let k=0,q=i+7;k<n;k++,q+=2){x+=s[q];y+=s[q+1];gx[ng]=x;gy[ng++]=y}
        addPair(G,loc[s[i]],loc[s[i+1]],f&15,f>>4&3,f>>7&3,nmI[s[i+3]],s[i+4],s[i+5],f>>6&1);i+=7+n*2}
    }else{const loc=new Int32Array(t.n.length/3);for(let i=0;i<t.n.length;i+=3)loc[i/3]=node(t.n[i],t.n[i+1],t.n[i+2],0);
      t.w.forEach(w=>{for(let i=3;i<w.length-1;i++){const a=loc[w[i]],b=loc[w[i+1]];if(a!==b)addPair(G,a,b,w[0],0,w[1],nmI[w[2]],0,0,0)}})}});
  G.hasEl=hasEl;return G;
}
/* punts d'una parella d'arestes, en el sentit a→b */
function pairPts(G,p){const e=p*2,a=G.to[e+1],b=G.to[e],o=[[G.lat[a],G.lon[a]]];const x=G.xg[p];if(x)o.push(...x);else for(let i=G.gs[p],m=i+G.gn[p];i<m;i++)o.push([G.gy[i]/1e5,G.gx[i]/1e5]);o.push([G.lat[b],G.lon[b]]);return o}
const RAD=Math.PI/180,MLAT=111195;
const segLen=(y0,x0,y1,x1)=>{const dy=(y1-y0)*MLAT,dx=(x1-x0)*MLAT*Math.cos((y0+y1)/2*RAD);return Math.sqrt(dx*dx+dy*dy)};
const brgOf=(y0,x0,y1,x1)=>Math.atan2((x1-x0)*Math.cos(y0*RAD),y1-y0);
function addPair(G,a,b,c,u,o,nm,upm,dnm,rt){
  const e=G.E,p=e>>1;G.E+=2;let L=0,py=G.lat[a],px=G.lon[a],first=null,ly=py,lx=px;
  const x=G.xg[p],n=x?x.length:G.gn[p],s=G.gs[p];
  for(let i=0;i<=n;i++){let y,q;if(i===n){y=G.lat[b];q=G.lon[b]}else if(x){y=x[i][0];q=x[i][1]}else{y=G.gy[s+i]/1e5;q=G.gx[s+i]/1e5}
    if(y===py&&q===px&&i<n)continue;L+=segLen(py,px,y,q);if(first==null)first=brgOf(py,px,y,q);ly=py;lx=px;py=y;px=q}
  const last=brgOf(ly,lx,py,px);
  G.to[e]=b;G.to[e+1]=a;G.len[e]=G.len[e+1]=L;G.cl[e]=G.cl[e+1]=c;G.su[e]=G.su[e+1]=u|rt<<2;G.wn[e]=G.wn[e+1]=nm;G.up[e]=upm;G.up[e+1]=dnm;
  G.b0[e]=first;G.b1[e]=last;G.b0[e+1]=last+Math.PI;G.b1[e+1]=first+Math.PI;
  G.rev[e]=o===2?1:0;G.rev[e+1]=o===1?1:0;
  G.nxt[e]=G.head[a];G.head[a]=e;G.nxt[e+1]=G.head[b];G.head[b]=e+1;G.deg[a]=Math.min(255,G.deg[a]+1);G.deg[b]=Math.min(255,G.deg[b]+1);return e}
function comps(G){if(G.comp)return G.comp;const c=new Int32Array(G.lat.length).fill(-1),sz=[],st=[];
  for(let i=0;i<G.N;i++){if(c[i]>=0)continue;const id=sz.length;let n=0;c[i]=id;st.push(i);while(st.length){const u=st.pop();for(let e=G.head[u];e!==-1;e=G.nxt[e]){n+=G.len[e]/2;const v=G.to[e];if(c[v]<0){c[v]=id;st.push(v)}}}sz.push(n)}
  G.comp=c;G.csz=sz;return c}
/* projecció d'un punt sobre els carrers: el millor per a cada component connex, fins a rad metres */
function nearEdges(G,ll,rad,walk,only){const c=comps(G),out=new Map(),cs=Math.cos(ll[0]*RAD)*MLAT;
  const X=v=>(v-ll[1])*cs,Y=v=>(v-ll[0])*MLAT;
  for(let e=0;e<G.E;e+=2){const k=G.cl[e];if(!walk&&(k===8||k===9))continue;const a=G.to[e+1],b=G.to[e],id=c[a];if(only!=null&&id!==only)continue;
    let ax=X(G.lon[a]),ay=Y(G.lat[a]);const bx=X(G.lon[b]),by=Y(G.lat[b]);
    if(Math.min(Math.hypot(ax,ay),Math.hypot(bx,by))-G.len[e]>rad)continue;      // ni de lluny
    const p=e>>1,x=G.xg[p],n=x?x.length:G.gn[p],s=G.gs[p];const o=out.get(id);let bd=o?o.d+1e-3:rad,hit=null;
    for(let i=0;i<=n;i++){let qx,qy;if(i===n){qx=bx;qy=by}else if(x){qx=X(x[i][1]);qy=Y(x[i][0])}else{qx=X(G.gx[s+i]/1e5);qy=Y(G.gy[s+i]/1e5)}
      const dx=qx-ax,dy=qy-ay,l2=dx*dx+dy*dy||1e-9;let f=-(ax*dx+ay*dy)/l2;f=f<0?0:f>1?1:f;const hx=ax+f*dx,hy=ay+f*dy,d=Math.sqrt(hx*hx+hy*hy);
      if(d<=bd){bd=d;hit={e,i,f,d,p:[ll[0]+hy/MLAT,ll[1]+hx/cs]}}ax=qx;ay=qy}
    if(hit)out.set(id,hit)}
  return out}
/* insereix un punt a la xarxa: parteix l'aresta on cau i en retorna el node */
function splitAt(G,h){const e=h.e,p=e>>1,a=G.to[e+1],b=G.to[e];
  const P=pairPts(G,p);const d0=[0];for(let i=1;i<P.length;i++)d0.push(d0[i-1]+segLen(P[i-1][0],P[i-1][1],P[i][0],P[i][1]));
  const at=d0[h.i]+h.f*(d0[h.i+1]-d0[h.i]),tot=d0[d0.length-1]||1;if(at<1)return a;if(tot-at<1)return b;
  if(G.spare--<=0)return at<tot/2?a:b;
  const f=at/tot,n=G.N++;G.lat[n]=h.p[0];G.lon[n]=h.p[1];G.el[n]=Math.round(G.el[a]+(G.el[b]-G.el[a])*f);G.comp[n]=G.comp[a];
  const o=G.rev[e]?2:G.rev[e+1]?1:0,u=G.su[e]&3,rt=G.su[e]>>2;
  const add=(x,y,g,r)=>{G.xg[G.E>>1]=g;addPair(G,x,y,G.cl[e],u,o,G.wn[e],G.up[e]*r,G.up[e+1]*r,rt)};
  add(a,n,P.slice(1,h.i+1),f);add(n,b,P.slice(h.i+1,-1),1-f);return n}
/* enganxa tots els punts a un mateix component de la xarxa; retorna [node, metres fins al carrer] per a cadascun */
function snapAll(G,pts){
  for(const[rad,walk]of[[250,0],[600,0],[1500,1],[4000,1]]){
    const C=pts.map(p=>nearEdges(G,p,rad,walk));let best=null;
    if(C.some(m=>!m.size))continue;
    C[0].forEach((h,k)=>{let s=0;for(const m of C){const x=m.get(k);if(!x)return;s+=x.d}s+=G.csz[k]<20000?pts.length*200:0;if(!best||s<best[0])best=[s,k]});
    if(!best)continue;
    return pts.map(p=>{const h=nearEdges(G,p,rad+1,walk,best[1]).get(best[1]);return[splitAt(G,h),h.d]})}
  return null}
/* --- camí òptim --- */
const heapNew=n=>({k:new Float64Array(n),v:new Int32Array(n),n:0});
function hPush(H,key,val){if(H.n===H.k.length){const k=new Float64Array(H.n*2),v=new Int32Array(H.n*2);k.set(H.k);v.set(H.v);H.k=k;H.v=v}
  let i=H.n++;const k=H.k,v=H.v;while(i>0){const p=(i-1)>>1;if(k[p]<=key)break;k[i]=k[p];v[i]=v[p];i=p}k[i]=key;v[i]=val}
function hPop(H){const k=H.k,v=H.v,r=v[0],n=--H.n;if(n>0){const lk=k[n],lv=v[n];let i=0;for(;;){let a=2*i+1;if(a>=n)break;if(a+1<n&&k[a+1]<k[a])a++;if(k[a]>=lk)break;k[i]=k[a];v[i]=v[a];i=a}k[i]=lk;v[i]=lv}return r}
/* o.asf: evita la terra · o.flat: evita les pujades */
function weights(G,prof,o){const W=PROF[prof]||PROF.segur;let[s1,s2,ku]=PEXT[prof]||PEXT.segur;if(o&&o.asf){s1=5;s2=14}if(o&&o.flat)ku*=3.5;
  const key=prof+(o&&o.asf?'a':'')+(o&&o.flat?'f':'');const M=G.wc||(G.wc={});let w=M[key],i=0;if(w){if(w.done===G.E)return w;i=w.done}else{w=M[key]=new Float32Array(G.len.length)}
  for(;i<G.E;i++){const q=G.su[i]&3;w[i]=(G.rev[i]?G.len[i]*W[8]*1.15:G.len[i]*W[G.cl[i]]*(q===2?s2:q===1?s1:1)*(G.su[i]>>2?.9:1))+G.up[i]*ku}w.done=G.E;return w}
function astar(G,s,g,prof,o){
  /* A* sobre arestes (no sobre nodes) per poder penalitzar girs i canvis de carrer: rutes més fàcils de seguir */
  if(s===g)return[];const E=G.E,w=weights(G,prof,o),gs=new Float64Array(E).fill(Infinity),pe=new Int32Array(E).fill(-1),done=new Uint8Array(E);
  const gla=G.lat[g],glo=G.lon[g],cg=Math.cos(gla*RAD),{to,nxt,head,deg,wn,cl,b0,b1,lat,lon}=G;const hfn=i=>{const dy=lat[i]-gla,dx=(lon[i]-glo)*cg;return Math.sqrt(dy*dy+dx*dx)*99800};   // 0,9 × 111 km: sempre per sota del cost real
  const H=heapNew(4096);
  for(let e=head[s];e!==-1;e=nxt[e])if(w[e]<gs[e]){gs[e]=w[e];hPush(H,w[e]+hfn(to[e]),e)}
  let end=-1;
  while(H.n){const e=hPop(H);if(done[e])continue;done[e]=1;const v=to[e];if(v===g){end=e;break}
    const ba=b1[e],nm=wn[e],ce=cl[e],dg=deg[v];
    for(let f=head[v];f!==-1;f=nxt[f]){if(done[f]||f===(e^1)&&dg>1)continue;
      let c=w[f];
      if(dg>2||wn[f]!==nm){let d=b0[f]-ba;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;const ad=d<0?-d:d;
        if(ad>0.6)c+=d>0?18:30;else if(ad>0.3)c+=6;
        if(wn[f]!==nm)c+=10;
        if(ad>0.6&&(cl[f]===6||cl[f]===7||cl[f]===11||ce===6||ce===7||ce===11))c+=20}
      const n=gs[e]+c;if(n<gs[f]){gs[f]=n;pe[f]=e;hPush(H,n+hfn(to[f]),f)}}}
  if(end<0)return null;
  const es=[];for(let x=end;x!==-1;x=pe[x])es.push(x);es.cost=gs[end];
  return es.reverse()}
const pathLen=(G,x)=>x.reduce((t,e)=>t+G.len[e],0);
/* --- resultats: trams, estadístiques i indicacions --- */
const bearing=(a,b)=>brgOf(a[0],a[1],b[0],b[1])*180/Math.PI;
/* de les arestes a peces {p:[[lat,lon]…], c, nm, d, up, dn, u, rt, h:[altitud inicial, final]} */
function pieces(G,es){return es.map(e=>{const p=pairPts(G,e>>1);if(e&1)p.reverse();const a=G.to[e^1],b=G.to[e];return{p,c:G.rev[e]?8:G.cl[e],rev:!!G.rev[e],nm:G.names[G.wn[e]]||'',d:G.len[e],up:G.up[e],dn:G.up[e^1],u:G.su[e]&3,rt:G.su[e]>>2,h:G.hasEl?[G.el[a],G.el[b]]:null}})}
function describe(P){
  const pts=[P[0].p[0]],segs=[],by={cyc:0,pac:0,calm:0,busy:0,walk:0},cum=[0],sf=[0,0,0];let dist=0,time=0,up=0,dn=0,rt=0,fast=0,inU=0;const prof=P[0].h?[[0,P[0].h[0]]]:null;const at=[];
  P.forEach(q=>{at.push(pts.length-1);const g=GRP[q.c];let L=0;for(let i=1;i<q.p.length;i++)L+=segLen(q.p[i-1][0],q.p[i-1][1],q.p[i][0],q.p[i][1]);const k=L?q.d/L:0;
    for(let i=1;i<q.p.length;i++){const d=segLen(q.p[i-1][0],q.p[i-1][1],q.p[i][0],q.p[i][1])*k;pts.push(q.p[i]);cum.push(cum[cum.length-1]+d)}
    dist+=q.d;by[g]+=q.d;sf[q.u]+=q.d;if(q.rt)rt+=q.d;if(q.c===11)fast+=q.d;up+=q.up;dn+=q.dn;time+=q.d/1000/(SPD[q.c]*SPDU[q.u]);
    if(q.h){const x=q.up-Math.max(0,q.h[1]-q.h[0]);if(x>3)inU+=x}
    if(prof&&q.h)prof.push([dist,q.h[1]]);
    const l=segs[segs.length-1];if(l&&l.g===g)l.ll.push(...q.p.slice(1));else segs.push({g,ll:q.p.slice()})});
  /* indicacions: agrupa per nom de via i tipus */
  const runs=[];P.forEach((q,i)=>{const n=q.p.length,ba=bearing(q.p[0],q.p[1]),bb=bearing(q.p[n-2],q.p[n-1]),L=q.d;
    const r=runs[runs.length-1];if(r&&r.nm===q.nm&&(q.nm||GRP[r.c]===GRP[q.c])){r.d+=L;r.b1=bb;r.cd[q.c]=(r.cd[q.c]||0)+L}else runs.push({i:at[i],nm:q.nm,c:q.c,d:L,b0:ba,b1:bb,start:q.p[0],rev:q.rev,cd:{[q.c]:L}})});
  runs.forEach(r=>{let bc=r.c,bv=-1;for(const k in r.cd)if(r.cd[k]>bv){bv=r.cd[k];bc=+k}r.c=bc;r.rev=r.rev&&bc===8});
  const eat=i=>{const p=runs[i-1],r=runs[i];p.d+=r.d;p.b1=r.b1;runs.splice(i,1)};const lim=dist>25000?60:20;
  for(let i=1;i<runs.length-1;i++){const r=runs[i];if(r.d<lim&&!r.nm||r.d<15){eat(i);i--}}
  for(let i=1;i<runs.length;i++){const p=runs[i-1],r=runs[i];if(p.nm===r.nm&&(p.nm||GRP[p.c]===GRP[r.c])){eat(i);i--}}
  const steps=runs.map((r,i)=>{let turn='start';if(i>0){let d=r.b0-runs[i-1].b1;while(d>180)d-=360;while(d<-180)d+=360;const a=Math.abs(d);turn=a<25?'str':a<60?(d>0?'sr':'sl'):a<150?(d>0?'r':'l'):'u'}return{turn,nm:r.nm,c:r.rev?8:r.c,d:r.d,at:r.start,i:r.i}});
  /* desnivell: només compten les pujades de més de 4 m seguits; sumar cada tram inflaria el total amb el soroll del terreny */
  if(prof){up=inU;let ref=prof[0][1];prof.forEach(([,v])=>{if(v>ref+4){up+=v-ref;ref=v}else if(v<ref-4)ref=v});dn=Math.max(0,up-(prof[prof.length-1][1]-prof[0][1]))}
  time+=up/VAM;
  const R={pts,segs,dist,time,by,steps,cum,sf,rt,fast};
  if(prof){R.up=up;R.dn=dn;R.el=profile(prof,dist,up,dn)}
  return R}
/* perfil d'altitud repartit de manera uniforme */
function profile(raw,dist,up,dn){const n=Math.min(240,Math.max(12,Math.round(dist/80))),d=[],e=[];let j=0;
  for(let k=0;k<n;k++){const x=dist*k/(n-1);while(j<raw.length-2&&raw[j+1][0]<x)j++;const a=raw[j],b=raw[j+1]||a,f=b[0]>a[0]?Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0]))):0;d.push(x);e.push(a[1]+(b[1]-a[1])*f)}
  const sm=e.map((v,i)=>{let s=0,c=0;for(let k=Math.max(0,i-1);k<=Math.min(n-1,i+1);k++){s+=e[k];c++}return s/c});let mx=0;for(let i=1;i<n;i++)mx=Math.max(mx,(sm[i]-sm[i-1])/Math.max(1,d[i]-d[i-1])*100);
  return{d,e:sm,up,dn,mx}}
/* --- quines teules calen --- */
function tilesFor(a,b,big,pd){
  const T=big?PT*PBIG:PT,s=Math.min(a[0],b[0]),n=Math.max(a[0],b[0]),w=Math.min(a[1],b[1]),e=Math.max(a[1],b[1]);
  const span=Math.max(n-s,e-w),pad=pd!=null?pd:big?Math.max(.1,Math.min(.35,span*.25)):Math.max(.012,span*.18);const out=[];
  const cs=Math.cos(a[0]*RAD);const vx=(b[1]-a[1])*cs,vy=b[0]-a[0],L2=vx*vx+vy*vy||1e-12;
  for(let ty=Math.floor((s-pad)/T);ty<=Math.floor((n+pad)/T);ty++)for(let tx=Math.floor((w-pad)/T);tx<=Math.floor((e+pad)/T);tx++){
    const cy=(ty+.5)*T,cx=(tx+.5)*T;const px=(cx-a[1])*cs,py=cy-a[0];let k=(px*vx+py*vy)/L2;k=Math.max(0,Math.min(1,k));const dx=px-k*vx,dy=py-k*vy;
    if(Math.sqrt(dx*dx+dy*dy)<=pad+T*.75)out.push([ty,tx])}
  return out}
function tilesNear(p,m){const dy=m/MLAT,dx=dy/Math.cos(p[0]*RAD),o=[];for(let ty=Math.floor((p[0]-dy)/PT);ty<=Math.floor((p[0]+dy)/PT);ty++)for(let tx=Math.floor((p[1]-dx)/PT);tx<=Math.floor((p[1]+dx)/PT);tx++){
  const ey=Math.max(ty*PT-p[0],0,p[0]-(ty+1)*PT),ex=Math.max(tx*PT-p[1],0,p[1]-(tx+1)*PT);if(Math.hypot(ey/dy,ex/dx)<=1)o.push([ty,tx])}return o}
const uniq=a=>[...new Map(a.map(x=>[x.join('_'),x])).values()];
const legs=(pts,big)=>uniq(pts.slice(1).flatMap((p,i)=>tilesFor(pts[i],p,big)));
const FINE=30,NEARM=5000;
class RErr extends Error{constructor(c){super(c);this.code=c}}
/* carrega la xarxa per a un trajecte: tot el detall si és curt; si és llarg, detall a prop de cada punt i xarxa llarga entremig */
async function loadNet(pts,prog,quick){
  const ix=await xIndex();let fine=legs(pts),long=[],fix=false;
  const no=x=>{const k=x.join('_');return!ix.ple.has(k)&&!ix.emp.has(k)};
  if(ix.v>=2&&ix.parcial){
    const core=uniq(pts.slice(1).flatMap((p,i)=>tilesFor(pts[i],p,false,.004))),miss=core.filter(no).length;fix=!miss||fine.length>FINE;
    if(quick&&miss)throw new RErr('ext');       // trams de tren + bici: BRouter respon en un segon; Overpass pot trigar mig minut
    if(fine.length>FINE?miss>core.length*.12:fine.filter(no).length>4&&miss)throw new RErr('ext');       // tros sense dades al mig: millor BRouter que esperar minuts
    if(fine.length>FINE){fine=uniq(pts.flatMap(p=>tilesNear(p,NEARM)));long=legs(pts,true).filter(x=>ix.lset.has(x.join('_')))}}
  else if(ix.v>=2){
    if(pts.some(p=>!tilesNear(p,2500).some(x=>ix.set.has(x.join('_')))))throw new RErr('out');
    if(fine.length>FINE){fine=uniq(pts.flatMap(p=>tilesNear(p,NEARM)));long=legs(pts,true).filter(x=>ix.lset.has(x.join('_')))}
    fine=fine.filter(x=>ix.set.has(x.join('_')))}
  else if(fine.length>36||fine.filter(no).length>8)throw new RErr('ext');
  return fetchNet(fine,long,pts,prog,fix)}
async function fetchNet(fine,long,pts,prog,fix){
  const tot=fine.length+long.length;let n=0;prog(0,tot);const tick=v=>{prog(++n,tot);return v};
  const rs=await Promise.allSettled([...fine.map(([y,x])=>xTile(y,x,fix).then(tick)),...long.map(([y,x])=>xLong(y,x).then(tick))]);
  let tiles=rs.filter(r=>r.status==='fulfilled').map(r=>r.value),approx=false;
  if(tiles.length<tot*(long.length?.85:.6)){if(pts.every(inBcn)){tiles=[await xBcnFallback()];approx=true}else throw new RErr('net')}
  const G=buildGraph(tiles);G.approx=approx;G.long=long.length>0;return G}
/* --- xarxa de seguretat: BRouter (servidor públic i gratuït amb dades d'OSM), quan no tenim els carrers d'una zona --- */
const BRP={nens:'safety',segur:'safety',equil:'trekking',rapid:'fastbike'};
async function brouter(pts,prof,ms){const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),ms||60000);
  try{const r=await fetch('https://brouter.de/brouter?lonlats='+pts.map(p=>p[1].toFixed(5)+','+p[0].toFixed(5)).join('|')+'&profile='+(BRP[prof]||'safety')+'&alternativeidx=0&format=geojson',{signal:ctl.signal});
    const tx=await r.text();if(!r.ok||tx[0]!=='{')throw new RErr(/not mapped|island|datafile/.test(tx)?'none':'net');return fromBrouter(JSON.parse(tx))}
  catch(e){throw e instanceof RErr?e:new RErr('net')}finally{clearTimeout(to)}}
function fromBrouter(j){const F=j.features[0],C=F.geometry.coordinates,M=F.properties.messages||[],H=M[0]||[],iT=H.indexOf('WayTags'),iX=H.indexOf('Longitude'),iY=H.indexOf('Latitude');
  const P=[];let k=0;const cut=(m,tags)=>{if(m<=k)return;const t={};(tags||'').split(' ').forEach(s=>{const q=s.indexOf('=');if(q>0)t[s.slice(0,q)]=s.slice(q+1)});let[c,,u]=classify(t);if(!c)c=5;
    const p=[];let d=0;for(let i=k;i<=m;i++){p.push([C[i][1],C[i][0]]);if(i>k)d+=segLen(C[i-1][1],C[i-1][0],C[i][1],C[i][0])}
    P.push({p,c,rev:false,nm:t.ref||'',d,up:0,dn:0,u,rt:/yes/.test((t.route_bicycle_icn||'')+(t.route_bicycle_ncn||'')+(t.route_bicycle_rcn||'')+(t.route_bicycle_lcn||''))?1:0,h:C[k].length>2?[C[k][2],C[m][2]]:null});k=m};
  for(let r=1;r<M.length;r++){const x=+M[r][iX],y=+M[r][iY];let m=k+1;while(m<C.length&&(Math.abs(C[m][0]*1e6-x)>1.5||Math.abs(C[m][1]*1e6-y)>1.5))m++;if(m<C.length)cut(m,M[r][iT])}
  if(k<C.length-1)cut(C.length-1,M.length>1?M[M.length-1][iT]:'');
  if(!P.length)throw new RErr('none');
  const up=+F.properties['filtered ascend']||0,he=C[0].length>2,dn=he?Math.max(0,up-(C[C.length-1][2]-C[0][2])):0;const tot=P.reduce((s,q)=>s+q.d,0);
  P.forEach(q=>{q.up=up*q.d/tot;q.dn=dn*q.d/tot});const R=describe(P);
  if(he){let d=0;const raw=[[0,C[0][2]]];for(let i=1;i<C.length;i++){d+=segLen(C[i-1][1],C[i-1][0],C[i][1],C[i][0]);raw.push([d,C[i][2]])}R.el=profile(raw,d,up,dn)}
  R.ext=1;return R}
/* --- càlcul complet --- */
let LASTG=null;
const CHAIN=['nens','segur','equil','rapid'];
function solve(G,nodes,prof,o){let es=[];for(let i=1;i<nodes.length;i++){if(nodes[i]===nodes[i-1])continue;const x=astar(G,nodes[i-1],nodes[i],prof,o);if(!x)return null;es=es.concat(x)}return es}
async function calcRoute(q,prog,more){
  const{pts,prof}=q,o=q.opt||{};let G;
  try{G=await loadNet(pts,prog,q.quick)}catch(e){
    
    prog(0,1);try{return await brouter(pts,prof,q.quick?15000:0)}catch(x){
      if(q.quick)throw x;if(e.code!=='ext')throw e.code==='out'?new RErr(x.code==='net'?'net':'out'):x;
      const fine=legs(pts);if(fine.length>36)throw x;G=await fetchNet(fine,[],pts,prog)}}
  LASTG=G;const sn=snapAll(G,pts);if(!sn){if(!G.approx)try{return await brouter(pts,prof)}catch(e){}throw new RErr('snap')}
  const nd=sn.map(s=>s[0]);let es=solve(G,nd,prof,o);if(es&&!es.length)throw new RErr('same');
  if(!es){try{return await brouter(pts,prof)}catch(e){throw new RErr('none')}}
  /* protecció contra desviaments exagerats: si la ruta tranquil·la és molt més llarga que la directa, baixem un nivell */
  let capped=null,er=null;if(prof!=='rapid'){er=solve(G,nd,'rapid',o);const dr=pathLen(G,er);let k=CHAIN.indexOf(prof);
    while(k<3&&pathLen(G,es)>dr*1.7+300){k++;es=k===3?er:solve(G,nd,CHAIN[k],o)||es;capped=CHAIN[k]}}
  const R=describe(pieces(G,es));R.approx=G.approx;R.capped=capped;R.gap=sn.map(s=>s[1]);R.long=G.long;
  if(er){const d2=describe(pieces(G,er));R.alt={dist:d2.dist,time:d2.time,cyc:(d2.by.cyc+d2.by.pac)/d2.dist}}
  /* els altres perfils, per comparar-los d'un cop d'ull; s'envien després per no fer esperar */
  more&&more(()=>{const cmp={};CHAIN.forEach(k=>{if(k===prof)return;const x=k==='rapid'&&er?er:solve(G,nd,k,o);if(x&&x.length){const d=describe(pieces(G,x));cmp[k]={t:d.time,d:d.dist,up:d.up,s:(d.by.cyc+d.by.pac)/d.dist,pts:d.pts}}});return cmp});
  return R}
/* voltes circulars */
/* si la volta cau al mar o en una zona sense camins, la gira i ho torna a provar */
async function calcLoop(q,prog){let er;for(let k=0;k<6;k++)try{return await calcLoop1(q,prog,k*1.05)}catch(e){er=e;if(e.code!=='none')throw e}throw er}
async function calcLoop1(q,prog,gir){
  const S=q.pts[0],{km,seed}=q.loop,o=q.opt||{};let fct=1,best=null;const cs=Math.cos(S[0]*RAD),th=(seed*137.5+(Math.round(S[0]*1e3)%7)*40)*RAD+gir;
  const ring=f=>{const dLat=km*1000/(2*Math.PI)*.74*f/MLAT,dLon=dLat/cs,C=[S[0]+dLat*Math.cos(th),S[1]+dLon*Math.sin(th)];return[S,...[1,2,3].map(k=>{const a=th+Math.PI+k*Math.PI/2;return[C[0]+dLat*Math.cos(a),C[1]+dLon*Math.sin(a)]}),S]};
  for(let at=0;at<3;at++){const P=ring(fct);let G;
    try{const ix=await xIndex();if(ix.v>=2){let fine=legs(P),long=[];if(fine.length>FINE+10){fine=tilesNear(S,NEARM);long=legs(P,true).filter(x=>ix.lset.has(x.join('_')))}G=await fetchNet(fine.filter(x=>ix.set.has(x.join('_'))),long,[S],prog,true)}else{const fine=legs(P);if(fine.length>36)throw new RErr('far');G=await fetchNet(fine,[],[S],prog)}}catch(e){throw e instanceof RErr?e:new RErr('net')}
    LASTG=G;const s0=snapAll(G,[S]);if(!s0)throw new RErr('snap');const comp=G.comp[s0[0][0]];
    const nd=[s0[0][0]];P.slice(1,4).forEach(p=>{const h=nearEdges(G,p,km*120,0,comp).get(comp);if(h)nd.push(splitAt(G,h))});nd.push(nd[0]);if(nd.length<4)throw new RErr('none');
    /* evita tornar pel mateix lloc: els carrers ja fets costen més */
    let es=[];const base=weights(G,q.prof,o),used=[];for(let i=1;i<nd.length;i++){const x=nd[i]===nd[i-1]?[]:astar(G,nd[i-1],nd[i],q.prof,o);if(!x)throw new RErr('none');x.forEach(e=>[e,e^1].forEach(f=>{used.push([f,base[f]]);base[f]*=2.2}));es=es.concat(x)}used.reverse().forEach(([f,v])=>base[f]=v);
    const st=[];es.forEach(e=>{if(st.length&&st[st.length-1]===(e^1))st.pop();else st.push(e)});if(st.length<3)throw new RErr('none');
    const R=describe(pieces(G,st));R.gap=[s0[0][1]];const off=Math.abs(R.dist-km*1000);if(!best||off<best[0])best=[off,R];if(off<km*200)break;fct*=Math.max(.5,Math.min(1.7,km*1000/R.dist))}
  best[1].loop=1;return best[1]}
/* nom del carrer més proper, amb l'última xarxa carregada */
function streetAt(ll){const G=LASTG;if(!G)return null;let best=null;nearEdges(G,ll,150,0).forEach(h=>{if(!best||h.d<best.d)best=h});if(!best)return null;const a=G.to[best.e],b=G.to[best.e+1];
  const nm=G.names[G.wn[best.e]];if(nm)return nm;for(const v of[a,b])for(let e=G.head[v];e!==-1;e=G.nxt[e]){const s=G.names[G.wn[e]];if(s)return s}return null}
async function motorHandle(m,post){
  try{if(m.type==='name'){post({id:m.id,type:'res',r:streetAt(m.ll)});return}
    const prog=(a,b)=>post({id:m.id,type:'prog',p:[a,b]});let later=null;
    const r=m.loop?await calcLoop(m,prog):await calcRoute(m,prog,f=>{later=f});post({id:m.id,type:'res',r});
    if(later)setTimeout(()=>{let c={};try{c=later()}catch(e){}post({id:m.id,type:'cmp',r:c})},30);else post({id:m.id,type:'cmp',r:null})}
  catch(e){post({id:m.id,type:'err',e:e&&e.code||'net',m:String(e&&e.message||e)})}}
if(typeof window==='undefined'&&typeof importScripts==='function')onmessage=e=>motorHandle(e.data,m=>postMessage(m));
