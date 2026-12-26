/* ================= CERCADOR =================
   1r, al mateix mòbil: municipis, llocs i carrers (web/cerca, generat per codi/dades/cerca.py). Funciona sense connexió i aguanta errades.
   2n, adreces amb número i topònims: geocodificador oficial de l'ICGC. 3r, Photon (OpenStreetMap). */
const cnorm=s=>norm(String(s).replace(/[ñÑ]/g,'ny')).replace(/[/()]/g,' ').replace(/\s+/g,' ').trim();
const CGEN=new Set('carrer avinguda passeig placa rambla ronda via travessera travessia cami passatge carretera baixada pujada de del dels la el les els l d i y en na a al n s los las torrent riera'.split(' '));
/* paraules que diuen que és una via: si s'escriuen, no volem un poble */
const CTYP=new Set('carrer avinguda passeig placa rambla ronda via travessera travessia cami passatge carretera baixada pujada'.split(' ')),CART=w=>CGEN.has(w)&&!CTYP.has(w);
const CSYN={cataluna:'catalunya',espana:'espanya',c:'carrer',cr:'carrer',cl:'carrer',calle:'carrer',av:'avinguda',avda:'avinguda',avgda:'avinguda',avd:'avinguda',avenida:'avinguda',avenue:'avinguda',pl:'placa',pza:'placa',plza:'placa',plaza:'placa',square:'placa',pg:'passeig',pso:'passeig',paseo:'passeig',ctra:'carretera',rbla:'rambla',rda:'ronda',pje:'passatge',ptge:'passatge',camino:'cami',estacion:'estacio',station:'estacio',playa:'platja',beach:'platja',san:'sant',st:'sant',sta:'santa',castillo:'castell',castle:'castell',museo:'museu',museum:'museu',puerto:'port',bcn:'barcelona',hospi:'hospitalet',lerida:'lleida',gerona:'girona',tarrasa:'terrassa',vich:'vic',rosas:'roses',figueras:'figueres',esplugas:'esplugues',banyolas:'banyoles',banolas:'banyoles',junquera:'jonquera',montblanch:'montblanc',villanueva:'vilanova',villafranca:'vilafranca',villa:'vila',seo:'seu'};
const CTAIL=['llobregat','besos','penedes','valles','mar','munt','geltru','segarra','emporda','ter','camp','valls'];
const ctoks=s=>s.split(' ').filter(Boolean);
/* distància d'edició amb transposicions, tallada a mx */
function edist(a,b,mx){const n=a.length,m=b.length;if(Math.abs(n-m)>mx)return mx+1;let p2=null,p=Array.from({length:m+1},(_,i)=>i);
  for(let i=1;i<=n;i++){const c=[i];let lo=i;for(let j=1;j<=m;j++){let v=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));if(p2&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,p2[j-2]+1);c.push(v);if(v<lo)lo=v}if(lo>mx)return mx+1;p2=p;p=c}return p[m]}
/* com de bé encaixa una paraula escrita amb una del nom: 0 igual · 0,25 comença igual · 1+ amb errades · null no */
function tokCost(q,w,last){if(q===w)return 0;if(w.startsWith(q)&&(last||q.length>2))return .25;if(q.length<4||w.length<4||q[0]!==w[0]&&q[1]!==w[1]&&q[1]!==w[0]&&q[0]!==w[1])return null;const mx=q.length>7?2:1;let d=edist(q,w,mx);if(d<=mx)return .8+d*.5;if(last&&w.length>q.length&&q.length>4){d=edist(q,w.slice(0,q.length),1);if(d<=1)return 1.6}return null}
/* cost d'un nom sencer per a les paraules buscades; null si alguna paraula important no hi és */
const ccore=s=>ctoks(s).filter(w=>!CART(w)).join(' ');
function nameCost(nn,qt,q){if(nn===q)return 0;const W=ctoks(nn),pq=qt.length>1?ccore(q):q,cn=ccore(nn);if(W[0]===qt[0]&&cn===pq)return .02;const used=new Set();let c=nn.startsWith(q)?-.1:.15;
  for(let i=0;i<qt.length;i++){const last=i===qt.length-1;let b=null,bi=-1;for(let j=0;j<W.length;j++){if(used.has(j))continue;const v=tokCost(qt[i],W[j],last);if(v!=null&&(b==null||v<b)){b=v;bi=j}}
    if(b==null){if(CART(qt[i])){c+=.12;continue}if(CTYP.has(qt[i])&&qt.length>1&&W.some(w=>CTYP.has(w))){c+=.45;continue}return null}used.add(bi);c+=b}
  const pre=(nn+' ').startsWith(pq+' ');for(let j=0;j<W.length;j++)if(!used.has(j))c+=CART(W[j])?.02:pre?.05:.16;return c}
/* --- dades --- */
let CIDX=null,CLL=null;const CSH={},CSHP={};
const cIdx=()=>CIDX?Promise.resolve(CIDX):(cIdx.p||(cIdx.p=getJson('cerca/index.json').then(j=>{j.sset=new Set(j.sh);CIDX=j;if(j.llocs)cIdx.l=getJson('cerca/llocs.json').then(cPlaces).catch(()=>{});return j}).catch(e=>{cIdx.p=null;throw e})));
/* índex dels llocs per les dues primeres lletres de cada paraula: així no cal mirar-los tots a cada lletra. Es fa a trossos per no encallar el mòbil */
async function cPlaces(a){const X=new Map(),L=[];for(let i=0;i<a.length;i++){const e=a[i],o={n:e[0],k:e[1],m:e[2],ll:[e[3]/1e5,e[4]/1e5],w:e[5],nn:cnorm(e[0]),al:e[6]?e[6].split(' | '):null};L.push(o);
    const K=new Set();for(const s of o.al?[o.nn,...o.al]:[o.nn])for(const w of s.split(' '))if(w&&!CART(w))K.add(w.slice(0,2));K.forEach(k=>{const b=X.get(k);b?b.push(o):X.set(k,[o])});
    if(i%3000===2999)await new Promise(z=>setTimeout(z,0))}
  L.x=X;CLL=L}
/* candidats per a unes paraules: les de la paraula més llarga (i més distintiva) */
const cCand=T=>{const s=T.filter(w=>!CGEN.has(w)),u=s.length?s:T.filter(w=>!CART(w));const k=u.slice().sort((a,b)=>b.length-a.length)[0];return k?k.length>1?CLL.x.get(k.slice(0,2))||[]:[...CLL.x.entries()].filter(([p])=>p[0]===k).flatMap(q=>q[1]):[]};
const cBig=e=>Math.max(0,Math.log10((MUNN().get(CIDX.m[e.m])||{pob:0}).pob+10)-4)*.14;
const shKey=w=>(w.slice(0,2)+'__').slice(0,2).replace(/[^a-z0-9]/g,'_');
const cShard=k=>CSH[k]?Promise.resolve(CSH[k]):(CSHP[k]||(CSHP[k]=getJson('cerca/c/'+k+'.json').then(a=>CSH[k]=a.map(e=>({n:e[0],m:e[1],ll:[e[2]/1e5,e[3]/1e5],w:e[4],nn:cnorm(e[0])}))).catch(e=>{delete CSHP[k];throw e})));
/* centre del poble (no el centre del terme, que pot caure al mig del bosc) */
function munLL(m){const i=CIDX?CIDX.m.indexOf(m.n):-1;const c=i>=0&&CIDX.c[i];return c?[c[0]/1e5,c[1]/1e5]:[m.y,m.x]}
/* si d'un municipi només en sabem el centre del terme, busca on és el poble abans de fer-hi una ruta */
async function townLL(m){await cIdx().catch(()=>{});const ll=munLL(m);if(ll[0]!==m.y||ll[1]!==m.x||INFRAME)return ll;
  const ok=a=>a.find(x=>kmTo(x.ll,ll)<14&&cnorm(x.lbl)===cnorm(m.n));const ask=(async()=>{const h=ok(await icgc(m.n).catch(()=>[]))||ok(await photon(m.n+', Catalunya'));return h?h.ll:ll})();
  const r=await Promise.race([ask,new Promise(z=>setTimeout(()=>z(ll),2500))]);if(r!==ll){m.y=r[0];m.x=r[1]}return r}
const settle=async h=>h&&h.k==='mun'?{...h,ll:await townLL(MUN[h.mi])}:h;
/* --- interpretació del que s'escriu --- */
function parseLL(q){let m=/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(q)||/^\s*(?:geo:)?\(?(-?\d{1,2}[.,]\d{2,})\s*[,;\s]\s*(-?\d{1,3}[.,]\d{2,})\)?\s*$/.exec(q)||/[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d+)(?:,|%2C)(-?\d{1,3}\.\d+)/i.exec(q);
  if(!m)return null;let a=+m[1].replace(',','.'),b=+m[2].replace(',','.');if(a<10&&b>35)[a,b]=[b,a];return a>39&&a<44&&b>-1&&b<5?[a,b]:null}
/* «de X a Y», «X → Y», «from X to Y» */
function parseTrip(q){const m=/^\s*(?:des\s+de\s+|desde\s+|de\s+|d[’']|from\s+)(.{2,}?)\s+(?:fins\s+a\s+|hasta\s+|a\s+l[’']|als?\s+|a\s+|to\s+)(.{2,})$/i.exec(q)||/^\s*(.{2,}?)\s*(?:→|–>|->|=>|>|\s[-–—]\s)\s*(.{2,})$/.exec(q);return m?[m[1].trim(),m[2].trim()]:null}
function cQuery(q){const parts=q.split(',').map(s=>s.trim()).filter(Boolean);const fix=s=>ctoks(cnorm(s)).map((t,i)=>t==='c'&&i>0?t:CSYN[t]||t);let head=fix(parts[0]||'');const tail=parts.length>1?fix(parts.slice(1).join(' ')):[];
  let num=null;const all=head.concat(tail);if(all.length>1){const i=head.findIndex((t,j)=>j>0&&/^\d{1,4}[a-z]?$/.test(t));if(i>0){num=head[i]}else{const k=tail.findIndex(t=>/^\d{1,4}$/.test(t));if(k>=0)num=tail.splice(k,1)[0]}}
  return{q:head.concat(tail).filter(t=>t!==num).join(' '),head,tail,num}}
/* municipis esmentats a la cerca: [{m, rest}] */
function cMunis(Q){const out=[];const all=Q.head.filter(t=>t!==Q.num).concat(Q.tail);
  MUN.forEach(m=>{const nn=m.cn||(m.cn=cnorm(m.n)),W=m.cw||(m.cw=ctoks(nn).filter(w=>!CGEN.has(w)));if(!W.length)return;
    if(Q.tail.length){const t=Q.tail.filter(x=>!CGEN.has(x));if(t.length&&t.every((x,i)=>W.some(w=>w===x||(x.length>2&&w.startsWith(x)))))out.push({m,rest:Q.head.filter(x=>x!==Q.num),n:t.length+5});return}
    /* sense coma: el nom del poble al final o al principi. S'accepta la forma curta («Sant Cugat», «Hospitalet») */
    const core=W.filter((w,i)=>i===0||!CTAIL.includes(w));for(const V of W.length===core.length?[W]:[W,core]){const T=all.filter(x=>!CART(x));if(T.length<=V.length)continue;
      const at=i=>V.every((w,j)=>T[i+j]===w);const i=at(T.length-V.length)?T.length-V.length:at(0)?0:-1;if(i<0)continue;const drop=new Set(T.slice(i,i+V.length));const rest=all.filter(x=>!drop.has(x));while(rest.length&&CART(rest[rest.length-1]))rest.pop();if(!rest.length)continue;out.push({m,rest,n:V.length+Math.min(.9,m.pob/2e6)});break}});
  return out.sort((a,b)=>b.n-a.n||b.m.pob-a.m.pob).slice(0,Q.tail.length?6:3)}
const CKIND={poble:['',"i-town"],barri:['',"i-area"],indret:['',"i-pin"],metro:['🚇'],estacio:['🚆'],bus:['🚌'],aeroport:['✈️'],port:['⚓'],platja:['🏖️'],cim:['⛰️'],coll:['🚵'],monument:['🏰'],museu:['🖼️'],mirador:['🔭'],camping:['🏕️'],refugi:['🛖'],'pic-nic':['🧺'],parc:['🌳'],esport:['🏟️'],aigua:['💧'],hospital:['🏥'],universi:['🎓'],equipament:['🏛️'],taller:['🔧']};
/* paraules que indiquen un tipus: «estació sants» troba «Sants» de tipus estació */
const CKW={estacio:['estacio','metro'],metro:['metro'],platja:['platja'],castell:['monument'],hospital:['hospital'],museu:['museu','monument'],parc:['parc'],refugi:['refugi'],coll:['coll'],mirador:['mirador'],camping:['camping'],barri:['barri'],aeroport:['aeroport'],port:['port']};
const cFocus=()=>{try{if(plan.a&&plan.a.ll&&app.view.v==='plan')return plan.a.ll;if(map&&map.getZoom()>=10){const c=map.getCenter();return[c.lat,c.lng]}}catch(e){}return null};
const kmTo=(a,b)=>segLen(a[0],a[1],b[0],b[1])/1000;
/* cerca local: retorna una llista ordenada de {lbl, sub, ll, k, sc} */
async function cLocal(q,opt={}){
  const ll=parseLL(q);if(ll)return[{lbl:ll[0].toFixed(5)+', '+ll[1].toFixed(5),sub:t('pl_point')+' · '+munAt(ll).n,ll,ic:'i-pin',sc:-9,k:'lloc'}];
  const Q=cQuery(q),out=[],F=cFocus();if(Q.q.length<2)return out;const far=p=>F?Math.min(.35,kmTo(F,p)/250):0;const qt=ctoks(Q.q);
  const push=(o)=>out.push(o);
  MUN.forEach(m=>{const nn=m.cn||(m.cn=cnorm(m.n));let c=nameCost(nn,qt,Q.q);if(c==null||Q.num)return;push({lbl:m.n,sub:t('r_mun')+' · '+comName(m.c),ll:munLL(m),ic:'i-town',k:'mun',mi:m.i,sc:c-.35-Math.log10(m.pob+10)*.09+far([m.y,m.x])*.3})});
  await cIdx().catch(()=>{});const MU=cMunis(Q);
  if(CLL){const kw=qt.length>1?CKW[qt[0]]:null;const tests=[[qt,Q.q,null]];if(kw)tests.push([qt.slice(1).filter((x,i)=>i||!CGEN.has(x)),null,kw]);MU.forEach(x=>{const r=x.rest.filter((y,i)=>i||!CGEN.has(y));if(r.length)tests.push([r,null,null,x.m])});
    const best=new Map();if(!Q.num)for(const[T,qq,ks,mm]of tests){if(!T.length)continue;const s=qq||T.join(' ');for(const e of cCand(T)){if(ks&&!ks.includes(e.k)||mm&&CIDX.m[e.m]!==mm.n)continue;let c=nameCost(e.nn,T,s);if(e.al)for(const a of e.al){const v=nameCost(a,T,s);if(v!=null&&(c==null||v+.05<c))c=v+.05}
        if(c!=null&&(ks||mm))c-=.25;if(c!=null&&c<=.02&&T.length>1&&!mm)c-=.6;const b=best.get(e);if(c!=null&&(b==null||c<b))best.set(e,c)}}
    best.forEach((b,e)=>push({lbl:e.n,sub:t('ck_'+e.k)+' · '+CIDX.m[e.m],ll:e.ll,emo:CKIND[e.k][0],ic:CKIND[e.k][1],k:'lloc',ki:e.k,sc:b+.3-e.w*.055+far(e.ll)-cBig(e)+(e.k==='indret'?.2:0)}))}
  /* carrers */
  const tries=[{rest:qt,m:null},...MU.filter(x=>x.rest.length)];const seen=new Set();
  if(CIDX&&!opt.nost)for(const T of tries){const r=T.rest.filter((x,i,a)=>a.length===1||!(i===a.length-1&&CART(x)));const sig=r.filter(x=>!CGEN.has(x)&&!/^\d+$/.test(x));const key=(sig.length?sig:r).slice().sort((a,b)=>b.length-a.length)[0];if(!key||key.length<2)continue;
    const sk=shKey(key);if(!CIDX.sset.has(sk))continue;let S;try{S=await cShard(sk)}catch(e){continue}
    const s=r.join(' ');for(const e of S){if(T.m&&CIDX.m[e.m]!==T.m.n||!sig.length&&!e.nn.split(' ').every(w=>CGEN.has(w)))continue;const c=nameCost(e.nn,r,s);if(c==null)continue;const id=e.n+e.m+e.ll[0];if(seen.has(id))continue;seen.add(id);
      const mm=MUNN().get(CIDX.m[e.m]);push({lbl:e.n+(Q.num?' '+Q.num:''),sub:CIDX.m[e.m]+(Q.num?' · '+t('s_approx'):''),ll:e.ll,ic:'i-pin',k:'st',sc:c+.6-(T.m?.75:0)-Math.min(.3,e.w*.012)-Math.log10((mm?mm.pob:100)+10)*.09+far(e.ll)*1.4,num:Q.num})}}
  out.sort((a,b)=>a.sc-b.sc||a.lbl.length-b.lbl.length);return dedupe(out.slice(0,40)).slice(0,opt.n||8)}
let _munn=null;const MUNN=()=>_munn||(_munn=new Map(MUN.map(m=>[m.n,m])));
function dedupe(a){const o=[];for(const x of a)if(!o.some(y=>cnorm(y.lbl)===cnorm(x.lbl)&&(x.k!=='mun'||y.k==='mun')&&kmTo(x.ll,y.ll)<(x.k==='mun'||y.k==='mun'?.05:.6)))o.push(x);return o}
/* --- a internet --- */
async function icgc(q,sig){if(INFRAME)return[];const Q=cQuery(q),M=cMunis(Q)[0];let tx=q.trim();if(M&&!q.includes(',')&&M.rest.length)tx=M.rest.join(' ')+(Q.num?' '+Q.num:'')+','+M.m.n;const F=cFocus();
  const r=await fetch('https://eines.icgc.cat/geocodificador/autocompletar?text='+encodeURIComponent(tx)+'&size=5&layers=address,topo1,topo2'+(F?`&focus.point.lat=${F[0].toFixed(3)}&focus.point.lon=${F[1].toFixed(3)}`:''),{signal:sig});if(!r.ok)return[];const j=await r.json();
  return(j.features||[]).map(f=>{const p=f.properties||{},g=f.geometry&&f.geometry.coordinates||[];const ll=g[0]>35?[g[0],g[1]]:[g[1],g[0]];if(!ll.every(isFinite))return null;const ad=p.addendum||{};const et=String(p.etiqueta||'');
    if(p.layer==='address'){const via=p.nom||[p.tipus_via,p.nexe_via,p.nom_via].filter(Boolean).join(' ');return{lbl:(via||et.split(',')[0])+(p.portal&&!String(via).endsWith(' '+p.portal)?' '+p.portal:''),sub:p.municipi||et.split(',').slice(1).join(',').trim(),ll,ic:'i-pin',k:'ad',num:p.portal?String(p.portal):null}}
    return{lbl:p.nom||et.split(',')[0],sub:[ad.tipus||p['addendum.tipus'],p.municipi].filter(Boolean).join(' · '),ll,ic:'i-pin',k:'lloc'}}).filter(x=>x&&x.lbl)}
async function photon(q,sig){if(INFRAME||q.length<3)return[];try{const F=cFocus();const r=await fetch('https://photon.komoot.io/api/?limit=6&bbox=0.15,40.5,3.35,42.9'+(F?`&lat=${F[0].toFixed(3)}&lon=${F[1].toFixed(3)}`:'')+'&q='+encodeURIComponent(q),{signal:sig});if(!r.ok)return[];const j=await r.json();
  return j.features.map(f=>{const p=f.properties;const st=p.street?(p.street+(p.housenumber?' '+p.housenumber:'')):'';const lbl=p.name&&p.name!==p.street?p.name:(st||p.name||'');const sub=[p.name&&st&&p.name!==st?st:'',p.city||p.county||''].filter(Boolean).join(' · ');return{lbl,sub,ll:[f.geometry.coordinates[1],f.geometry.coordinates[0]],ic:'i-pin',k:'ad',num:p.housenumber||null}}).filter(x=>x.lbl)}catch(e){return[]}}
async function cRemote(q,sig){const Q=cQuery(q);const[a,b]=await Promise.all([icgc(q,sig).catch(()=>[]),photon(q,sig)]);const fits=x=>{const T=ctoks(Q.q).filter(w=>!CGEN.has(w)),W=ctoks(cnorm(x.lbl+' '+x.sub));return T.filter(w=>W.some(v=>tokCost(w,v,true)!=null)).length/Math.max(1,T.length)};
  return dedupe([...a,...b].map((x,i)=>({...x,f:fits(x)-i*.01+(Q.num&&x.num===Q.num?1:0)})).filter(x=>x.f>.45).sort((x,y)=>y.f-x.f)).slice(0,6)}
/* barreja: una adreça amb el número exacte guanya el carrer sencer */
function cMerge(loc,rem,q){const num=cQuery(q).num;const ex=num?rem.filter(x=>x.num===num):[],ot=rem.filter(x=>!ex.includes(x));const L0=ex.length?loc.filter(x=>!(x.num&&ex.some(y=>kmTo(x.ll,y.ll)<3))):loc;const good=L0.filter(x=>x.sc<.75),weak=L0.filter(x=>x.sc>=.75);return dedupe([...ex,...good,...ot,...weak]).slice(0,9)}
/* millor resultat per a un text: quan es prem Cerca o es comparteix «de X a Y» */
const geoFirst=q=>geoFirst0(q).then(settle);
async function geoFirst0(q){q=(q||'').trim();if(!q)return null;await cIdx().catch(()=>{});if(!CLL&&cIdx.l)await Promise.race([cIdx.l,new Promise(z=>setTimeout(z,4000))]);const l=await cLocal(q);if(l.length&&!l[0].num&&l[0].sc<.6)return l[0];
  const r=cMerge(l,await cRemote(q).catch(()=>[]),q);if(r.length)return r[0];
  try{const x=await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=es,ad,fr&viewbox=0.15,42.9,3.35,40.5&bounded=1&q='+encodeURIComponent(q));if(x[0])return{lbl:x[0].name||x[0].display_name.split(',')[0],sub:'',ll:[+x[0].lat,+x[0].lon],k:'ad'}}catch(e){}return null}
/* suggeriments mentre s'escriu: mostra els locals a l'instant i hi afegeix els d'internet quan arriben.
   on(items, estat) amb estat: 'loc' (encara busca) o 'fi' */
function cLive(on){let n=0,tm=null,ctl=null;return q=>{const my=++n;clearTimeout(tm);ctl&&ctl.abort();if(!q){on([],'fi');return}let loc=[],fin=false;
  cLocal(q).then(a=>{loc=a;if(my===n&&!fin)on(a,q.length>=3&&navigator.onLine!==false?'loc':'fi')}).catch(()=>{});
  if(q.length>=3)tm=setTimeout(async()=>{ctl=new AbortController();const[r]=await Promise.all([cRemote(q,ctl.signal).catch(()=>[]),cLocal(q).then(a=>loc=a).catch(()=>{})]);if(my!==n)return;fin=true;on(cMerge(loc,r,q),'fi')},320)}}
const hl=(s,q)=>{const T=ctoks(cnorm(q||'')).filter(x=>x.length>1);if(!T.length)return esc(s);return String(s).split(/(\s+)/).map(w=>{const n=cnorm(w.replace(/^[ldLD][’']/,''));const x=T.find(y=>n.startsWith(y));return x?`<mark>${esc(w)}</mark>`:esc(w)}).join('')};
/* la distància només es mostra si sabem des d'on: l'origen triat o el GPS */
let UPOS=null;
function hitHtml(h,i,sel,q){const F=app.view.v==='plan'&&plan.a?plan.a.ll:UPOS;const d=F&&h.ll&&!h.me?kmTo(F,h.ll):null;return`<button type="button" role="option" aria-selected="${i===sel}" class="${i===sel?'sel act':''}" data-i="${i}"><span class="ri">${h.emo?h.emo:`<svg><use href="#${h.ic||'i-pin'}"/></svg>`}</span><span>${hl(h.lbl,q)}${h.sub?`<small>${esc(h.sub)}</small>`:''}</span>${d!=null&&d>=.5?`<span class="rk">${d<10?fmt1(d):fmt(Math.round(d))} km</span>`:''}</button>`}
/* camp de text amb suggeriments (planificador i portada). o: {base:()=>items quan és buit, pick, blur} */
function suggest(inp,res,o){
  let items=[],sel=-1,q='',st='fi';inp.setAttribute('role','combobox');inp.setAttribute('aria-autocomplete','list');inp.setAttribute('aria-expanded','false');inp.setAttribute('autocapitalize','off');inp.setAttribute('enterkeyhint','search');
  const draw=()=>{const on=items.length>0||(q.length>1);res.innerHTML=items.map((h,i)=>hitHtml(h,i,sel,q)).join('')+(st==='loc'?`<div class="srx"><i></i>${esc(t('s_more'))}</div>`:!items.length&&q.length>1?`<div class="empty">${esc(t('r_none'))}</div>`:'');res.classList.toggle('on',on);inp.setAttribute('aria-expanded',on);
    res.querySelectorAll('button').forEach(b=>b.onmousedown=e=>{e.preventDefault();pick(items[+b.dataset.i])})};
  const close=()=>{res.classList.remove('on');inp.setAttribute('aria-expanded','false')};const pick=async h=>{close();live('');q='';if(h.k==='mun')inp.value=h.lbl;o.pick(await settle(h))};
  const live=cLive((a,s)=>{if(!q)return;items=a;st=s;sel=-1;draw()});const base=()=>{q='';st='fi';items=o.base();sel=-1;draw()};
  inp.addEventListener('focus',()=>{cIdx().catch(()=>{});inp.select();if(!inp.value||o.chosen())base()});
  inp.addEventListener('blur',()=>setTimeout(()=>{close();o.blur&&o.blur()},160));
  inp.addEventListener('input',()=>{o.edit&&o.edit();q=inp.value.trim();if(!q){live('');base();return}live(q)});
  inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){sel=Math.min(items.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'){if(!res.classList.contains('on')&&o.free)return;e.preventDefault();if(items.length&&(sel>=0||!q||st==='fi'))pick(items[Math.max(0,sel)]);else if(q){const x=q;geoFirst(x).then(h=>h?pick(h):toast(t('r_none')))}}else if(e.key==='Escape')close()});
  return{draw}}
