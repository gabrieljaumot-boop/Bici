/* ================= PLANIFICADOR DE RUTES A→B =================
   El càlcul és a motor.js i la cerca de llocs a cerca.js. Aquí hi ha l'estat, el mapa i el panell. */
const GCOL={cyc:'--blue',pac:'--pac',calm:'--mute',busy:'--orange',walk:'--mute'};
/* el motor corre en segon pla (Web Worker) perquè el mapa no s'encalli; si no es pot, aquí mateix */
let MW=null,mwN=0;const mwP=new Map();
const mwGot=d=>{const j=mwP.get(d.id);if(!j)return;if(d.type==='prog'){j.prog&&j.prog(d.p)}else if(d.type==='res'){j.ok(d.r);if(!j.cmp)mwP.delete(d.id)}else if(d.type==='cmp'){mwP.delete(d.id);j.cmp&&d.r&&j.cmp(d.r)}else{mwP.delete(d.id);const e=new Error(d.m);e.code=d.e;j.no(e)}};
function motor(msg,prog,cmp){const id=++mwN;return new Promise((ok,no)=>{mwP.set(id,{ok,no,prog,cmp});msg.id=id;
  const here=()=>motorHandle(msg,mwGot);
  if(MW===null){MW=false;if(!INFRAME&&window.Worker&&MOTOR_JS.endsWith('.js'))try{MW=new Worker(MOTOR_JS);MW.onmessage=e=>mwGot(e.data);MW.onerror=e=>{e.preventDefault&&e.preventDefault();MW=false;const q=[...mwP.entries()];q.forEach(([i,j])=>j.msg&&motorHandle(j.msg,mwGot))}}catch(e){MW=false}}
  mwP.get(id).msg=msg;MW?MW.postMessage(msg):here()})}
const MOTOR_JS='/*MOTOR_JS*/';   // l'omple build_html.py
/* --- estat i interfície --- */
/* vs: parades intermèdies ({ll,label}, o null si encara no s'ha triat) · opt: {asf: evita la terra, flat: menys pujades} */
const plan={a:null,b:null,vs:[],prof:store.get('prof','segur'),opt:store.get('popt',{}),res:null,busy:false,layer:null,mk:{},alt:null,day:store.get('pday',70)};
const PACE_K=[.78,1,1.3],rT=h=>h/PACE_K[pace];   // tranquil · normal · ràpid
const pinIcon=(txt,c)=>L.divIcon({className:'',html:`<div class="pin big" style="background:${c}">${txt}</div>`,iconSize:[34,34],iconAnchor:[17,17]});
const getP=w=>typeof w==='number'?plan.vs[w]:plan[w],putP=(w,v)=>{if(typeof w==='number')plan.vs[w]=v;else plan[w]=v};
const allP=()=>['a',...plan.vs.keys(),'b'];
function planHash(){const f=p=>p?p.ll[0].toFixed(5)+','+p.ll[1].toFixed(5):'';const vs=plan.vs.filter(Boolean),o=(plan.opt.asf?'a':'')+(plan.opt.flat?'p':'');
  if(plan.mode==='tren')return'trenbici'+(plan.a||plan.b?'/'+f(plan.a)+'/'+f(plan.b)+'/'+(plan.b?plan.tp:plan.tk):'');
  return'planifica'+(plan.a||plan.b?'/'+f(plan.a)+'/'+(plan.loop?'':f(plan.b))+'/'+plan.prof+(plan.loop?'/l'+plan.loop.km+'-'+plan.loop.seed:vs.length?'/'+vs.map(f).join(';'):o?'/':'')+(o?'/'+o:''):'')}
const saveHash=()=>history.replaceState(null,'','#'+planHash());
function setPoint(w,ll,label){if(w!=='a')plan.loop=null;const o={ll,label:label||null};putP(w,o);if(label&&label!==t('pl_mypos')){const rc=store.get('recents',[]).filter(r=>r.label!==label);rc.unshift({ll,label});store.set('recents',rc.slice(0,10))}if(!label)nameFor(ll).then(n=>{if(getP(w)===o){o.label=n;fillInputs()}});drawPins();saveHash();fillInputs();runPlan()}
async function nameFor(ll){const s=await motor({type:'name',ll}).catch(()=>null);const near=munAt(ll);return(s||t('pl_point'))+(near?' · '+near.n:'')}
function drawPins(){
  const keep=new Set();allP().forEach(w=>{const p=getP(w);if(!p)return;keep.add(String(w));const ic=pinIcon(w==='a'?'A':w==='b'?'B':String(w+1),w==='a'?css('--green'):w==='b'?'#0f1d26':css('--pac'));
    if(!plan.mk[w]){plan.mk[w]=L.marker(p.ll,{pane:'top',draggable:true,icon:ic,keyboard:false}).addTo(map);plan.mk[w].on('dragend',e=>{const ll=e.target.getLatLng();setPoint(w,[ll.lat,ll.lng])})}
    else{plan.mk[w].setLatLng(p.ll).setIcon(ic);plan.mk[w].addTo(map)}});
  Object.keys(plan.mk).forEach(k=>{if(!keep.has(k)){plan.mk[k].remove();delete plan.mk[k]}})
}
/* insereix una parada al lloc de la ruta on fa menys volta */
function addVia(ll,label){const R=plan.res;let at=plan.vs.length;if(R&&plan.vs.length){const pos=p=>{let b=1e9,bi=0;R.pts.forEach((q,i)=>{const d=(q[0]-p[0])**2+((q[1]-p[1])*.75)**2;if(d<b){b=d;bi=i}});return bi};const me=pos(ll);at=plan.vs.filter(v=>v&&pos(v.ll)<me).length}
  if(plan.vs.filter(Boolean).length>=8){toast(t('pl_maxv'));return}plan.vs=plan.vs.filter(Boolean);plan.vs.splice(at,0,null);Object.keys(plan.mk).forEach(k=>{if(k!=='a'&&k!=='b'){plan.mk[k].remove();delete plan.mk[k]}});plan.vs[at]={ll,label:label||null};showPlan();setPoint(at,ll,label)}
function clearPlan(){trClear();plan.hl&&plan.hl.remove();plan.hl=null;plan.stg&&plan.stg.remove();plan.stg=null;plan.layer&&plan.layer.remove();plan.layer=null;Object.values(plan.mk).forEach(m=>m.remove());plan.mk={}}
let planSeq=0;
async function runPlan(keepView){
  if(plan.mode==='tren')return runTren();
  const vs=plan.vs.filter(Boolean),lp=plan.loop&&plan.a;
  if(!lp&&(!plan.a||!plan.b)){planSeq++;plan.busy=false;plan.err=null;plan.res=null;plan.stg&&plan.stg.remove();plan.layer&&plan.layer.remove();plan.layer=null;renderPlan();return}
  const seq=++planSeq;plan.busy=true;plan.err=null;plan.res=null;plan.prog=null;renderPlan();const prof=plan.prof;
  const msg={type:'route',pts:lp?[plan.a.ll]:[plan.a.ll,...vs.map(v=>v.ll),plan.b.ll],prof,opt:plan.opt,loop:lp?{km:plan.loop.km,seed:plan.loop.seed}:null};let R;
  try{R=await motor(msg,p=>{if(seq===planSeq){plan.prog=p;renderProg()}},c=>{if(plan.res!==R||!R)return;Object.assign(R.cmp,c);drawPlan(1);renderPlan()})}
  catch(e){if(seq!==planSeq)return;plan.busy=false;plan.err=e.code||'net';renderPlan();return}
  if(seq!==planSeq)return;plan.busy=false;R.prof=prof;R.cmp={[prof]:{t:R.time,d:R.dist,up:R.up,s:(R.by.cyc+R.by.pac)/R.dist}};plan.res=R;
  drawPlan(keepView);renderPlan();
  if(!lp)setTimeout(()=>{if(plan.res!==R)return;const la=plan.a&&plan.a.label,lb=plan.b&&plan.b.label;if(!la||!lb||la===lb)return;const rr=store.get('routes',[]).filter(x=>!(x.a.label===la&&x.b.label===lb));rr.unshift({a:{ll:plan.a.ll,label:la},b:{ll:plan.b.ll,label:lb},vs:plan.vs.filter(Boolean),km:Math.round(R.dist/1000)});store.set('routes',rr.slice(0,8))},2500);
  /* ara que tenim els carrers carregats, posa nom als punts que no en tenien */
  allP().forEach(w=>{const p=getP(w);if(p&&(!p.label||p.label.startsWith(t('pl_point'))))nameFor(p.ll).then(n=>{if(getP(w)===p){p.label=n;fillInputs()}})});
}
function drawPlan(nofit){
  plan.hl&&plan.hl.remove();plan.hl=null;plan.layer&&plan.layer.remove();const R=plan.res;if(!R)return;const land=css('--land');
  const cas=L.polyline(R.pts,{pane:'top',color:css('--ink'),weight:11,opacity:.85,interactive:false,lineCap:'round',lineJoin:'round'});
  const inner=L.polyline(R.pts,{pane:'top',color:land,weight:8,opacity:1,interactive:false,lineCap:'round',lineJoin:'round'});
  const gaps=(R.gap||[]).map((g,k)=>{if(g<40)return null;const w=[plan.a,...plan.vs.filter(Boolean),plan.b][k];if(!w)return null;let b=1e9,q=null;R.pts.forEach(p=>{const d=(p[0]-w.ll[0])**2+((p[1]-w.ll[1])*.75)**2;if(d<b){b=d;q=p}});return q&&L.polyline([w.ll,q],{pane:'top',color:css('--mute'),weight:4,dashArray:'1 8',lineCap:'round',interactive:false})}).filter(Boolean);
  const parts=R.segs.map(s=>L.polyline(s.ll,{pane:'top',color:css(GCOL[s.g]),weight:6,opacity:1,interactive:false,lineCap:'round',lineJoin:'round',dashArray:s.g==='walk'?'2 9':null}));
  const alts=[];const seen=new Set();Object.entries(R.cmp||{}).forEach(([k,c])=>{if(k===plan.prof||!c.pts)return;const key=Math.round(c.t*600)+'_'+c.pts.length;if(seen.has(key))return;seen.add(key);
    const pl=L.polyline(c.pts,{pane:'lines',color:css('--mute'),weight:6,opacity:.55,lineCap:'round',lineJoin:'round'});pl.bindTooltip(`${esc(t('pl_p_'+k))} · ${fmtMin(rT(c.t))} · ${Math.round(c.s*100)}%`,{sticky:true});
    pl.on('click',e=>{e.originalEvent._hit=true;L.DomEvent.stop(e);plan.prof=k;store.set('prof',k);$('#plprof')&&$('#plprof').querySelectorAll('button').forEach(y=>y.setAttribute('aria-pressed',y.dataset.p===k));saveHash();runPlan(1)});alts.push(pl)});
  plan.layer=L.layerGroup([...alts,cas,inner,...parts,...gaps]).addTo(map);
  Object.values(plan.mk).forEach(m=>m.setZIndexOffset(1000));
  if(!nofit)fit(L.latLngBounds(R.pts));
}
const fmtMin=h=>{const m=Math.max(1,Math.round(h*60));return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'};
const fmtD=m=>m<1000?Math.round(m/10)*10+' m':fmt1(m/1000)+' km';
const fmtMin2=h=>h>=10?fmt(Math.round(h))+' h':fmtMin(h);
const TURN={start:'↑',str:'↑',sr:'↗',sl:'↖',r:'→',l:'←',u:'↩'};
function stepText(s,i,last){
  const via=s.nm?s.nm:t('pl_c'+(GRP[s.c]||'calm'));
  const kind=s.nm&&GRP[s.c]==='cyc'?' ('+t('pl_lane')+')':s.nm&&GRP[s.c]==='pac'?' ('+t('pl_pacz')+')':'';
  const v=s.c===8?t('pl_walk',{v:via}):via+kind;
  const out=t(i===0?'pl_t_start':'pl_t_'+s.turn,{v});return lang==='ca'?out.replace(/\bper el /g,'pel ').replace(/\bper els /g,'pels '):out}
function renderProg(){const el=$('#plprog');if(el&&plan.prog)el.style.width=(plan.prog[0]/Math.max(1,plan.prog[1])*100)+'%';const tx=$('#plprogt');if(tx&&plan.prog&&plan.prog[1]>1)tx.textContent='('+plan.prog[0]+'/'+plan.prog[1]+')'}
const pidOf=w=>typeof w==='number'?'plv'+w:'pl'+w;
function fillInputs(){allP().forEach(w=>{const e=$('#'+pidOf(w)),p=getP(w);if(e&&document.activeElement!==e)e.value=p?(p.label||t('pl_point')):''})}
/* suggeriments quan el camp és buit: la meva ubicació, casa, feina, recents i triar al mapa */
function placeBase(){const P=store.get('places',{});const out=[{lbl:t('pl_mypos'),ic:'i-loc',me:1}];['casa','feina'].forEach(k=>{if(P[k])out.push({lbl:t('pl_'+k),sub:P[k].label,ll:P[k].ll,ic:'i-pin',emo:PLI[k],keep:t('pl_'+k)})});store.get('recents',[]).slice(0,5).forEach(r=>out.push({lbl:r.label,ll:r.ll,ic:'i-clock',sub:t('pl_recent')}));out.push({lbl:t('pl_onmap'),ic:'i-pin',map:1});return out}
function bindPlace(w){const inp=$('#'+pidOf(w)),res=$('#'+pidOf(w)+'res');
  suggest(inp,res,{base:placeBase,chosen:()=>getP(w),blur:fillInputs,pick:h=>{inp.blur();if(h.me){locate(ll=>setPoint(w,ll,t('pl_mypos')));return}if(h.map){toast(t('pl_tapmap'));plan.pickNext=w;sheet('peek');return}
    setPoint(w,h.ll,h.lbl+(h.k==='st'&&h.sub?', '+h.sub.split(' · ')[0]:''));if(w==='a'&&!plan.b)setTimeout(()=>$('#plb')&&$('#plb').focus(),innerWidth>760?0:180)}});
  /* al mòbil, puja el panell perquè els resultats es vegin per sobre del teclat */
  inp.addEventListener('focus',()=>{if(innerWidth<=760){sheet('full');setTimeout(()=>{const b=$('#pbody'),r=inp.closest('.plbox');if(b&&r)b.scrollTop=Math.max(0,b.scrollTop+r.getBoundingClientRect().top-b.getBoundingClientRect().top-8)},60)}})}
const ARROWS='<svg viewBox="0 0 24 24"><path d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function showPlan(){
  app.view={v:'plan'};stageSel=null;clearMun();restyle();hideHi();startEnd&&startEnd.remove();
  if(!app.layers.pac){app.layers.pac=true;applyLayers()}
  const row=(w,dot,ph,btn)=>{const id=pidOf(w);return`<div class="plrow"><i class="dot ${typeof w==='number'?'v':w}">${dot}</i><div class="srch"><input id="${id}" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}" aria-label="${esc(ph)}" aria-controls="${id}res"><div class="results" id="${id}res" role="listbox"></div></div>${btn}</div>`};
  const tr=plan.mode==='tren';
  const b=panel(`<div class="rhead plhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button><span class="hint plsum" id="plsum">${esc(t('pl_title'))}</span></div>
    <div class="seg full plmode" id="plmode">${[['bici','🚲'],['tren','🚆']].map(([k,e])=>`<button data-m2="${k}" aria-pressed="${plan.mode===k}"><span aria-hidden="true">${e}</span> ${esc(t('md_'+k))}</button>`).join('')}</div>
    <div class="plbox">${row('a','A',t('pl_from'),`<button class="ibtn sm" id="plme" aria-label="${esc(t('pl_me'))}" title="${esc(t('pl_me'))}"><svg><use href="#i-loc"/></svg></button>`)}
    ${plan.vs.map((v,i)=>row(i,i+1,t('pl_via'),`<button class="ibtn sm" data-vx="${i}" aria-label="${esc(t('pl_viax'))}" title="${esc(t('pl_viax'))}"><svg><use href="#i-x"/></svg></button>`)).join('')}
    ${row('b','B',t('pl_to'),`<button class="ibtn sm" id="plsw" aria-label="${esc(t('pl_swap'))}" title="${esc(t('pl_swap'))}">${ARROWS}</button>`)}</div>
    ${tr?'':`${plan.vs.length<8?`<button class="pladdv" id="pladdv">+ ${esc(t('pl_addv'))}</button>`:''}<div class="seg full sm plprof" id="plprof">${CHAIN.map(k=>`<button data-p="${k}" aria-pressed="${plan.prof===k}">${esc(t('pl_p_'+k))}</button>`).join('')}</div>
    <div class="plopt" id="plopt">${[['asf','🛣️'],['flat','⛰️']].map(([k,e])=>`<button class="chip" data-o="${k}" aria-pressed="${!!plan.opt[k]}"><span aria-hidden="true">${e}</span> ${esc(t('pl_o_'+k))}</button>`).join('')}</div>`}</div>
    <div id="plout" aria-live="polite"></div>`);
  $('#pback').onclick=()=>{location.hash='mapa'};
  $('#plsw').onclick=()=>{const x=plan.a;plan.a=plan.b;plan.b=x;plan.vs.reverse();drawPins();saveHash();fillInputs();runPlan()};
  $('#plme').onclick=()=>locate(ll=>setPoint('a',ll,t('pl_mypos')));
  $('#plmode').querySelectorAll('button').forEach(x=>x.onclick=()=>setPM(x.dataset.m2));
  if(!tr)$('#plprof').querySelectorAll('button').forEach(x=>x.onclick=()=>{plan.prof=x.dataset.p;store.set('prof',plan.prof);$('#plprof').querySelectorAll('button').forEach(y=>y.setAttribute('aria-pressed',y===x));saveHash();runPlan(1)});
  if(!tr)$('#plopt').querySelectorAll('button').forEach(x=>x.onclick=()=>{const k=x.dataset.o;plan.opt={...plan.opt,[k]:!plan.opt[k]};store.set('popt',plan.opt);x.setAttribute('aria-pressed',plan.opt[k]);saveHash();runPlan(1)});
  allP().forEach(bindPlace);
  b.querySelectorAll('[data-vx]').forEach(x=>x.onclick=()=>{const had=plan.vs[+x.dataset.vx];plan.vs.splice(+x.dataset.vx,1);drawPins();saveHash();showPlan();if(had)runPlan(1)});
  $('#pladdv')&&($('#pladdv').onclick=()=>{plan.vs.push(null);plan.loop=null;showPlan();setTimeout(()=>{const e=$('#'+pidOf(plan.vs.length-1));e&&e.focus()},50)});
  fillInputs();drawPins();renderPlan();drawStations();
  if(plan.loop&&$('#plb')){$('#plb').value='';$('#plb').placeholder='🔁 '+t('lp_lbl',{k:plan.loop.km})+' — '+t('pl_to');}
  if(!plan.a&&!plan.b)setTimeout(()=>{if(innerWidth>760)$('#pla')&&$('#pla').focus()},60);
  if(!plan.a&&!plan.b&&!INFRAME){cIdx().catch(()=>{});const c=map.getCenter();if(map.getZoom()>=12)xTile(Math.floor(c.lat/PT),Math.floor(c.lng/PT)).catch(()=>{})}
  sheet('mid');
}
/* altitud a una distància donada */
function elAt(R,x){const{d,e}=R.el;let lo=0,hi=d.length-1;while(hi-lo>1){const m=(lo+hi)>>1;d[m]<=x?lo=m:hi=m}const f=(x-d[lo])/Math.max(1e-6,d[hi]-d[lo]);return e[lo]+(e[hi]-e[lo])*Math.max(0,Math.min(1,f))}
const idxAt=(R,x)=>{const c=R.cum;let lo=0,hi=c.length-1;while(hi-lo>1){const m=(lo+hi)>>1;c[m]<=x?lo=m:hi=m}return lo};
/* municipis per on passa, en ordre: [{m, x0, x1}] (metres d'entrada i sortida) */
function townsOn(R){if(R.tw)return R.tw;const o=[],st=Math.max(150,Math.min(500,R.dist/300));for(let x=0;x<=R.dist;x+=st){const m=munAt(R.pts[idxAt(R,x)]);const l=o[o.length-1];if(l&&l.m===m)l.x1=x;else o.push({m,x0:x,x1:x})}
  if(o.length)o[o.length-1].x1=R.dist;return R.tw=o.filter((q,i)=>i===0||i===o.length-1||q.x1-q.x0>=st)}
/* etapes: parteix la ruta en dies de ~km i acaba cada dia al poble més gran que hi hagi a prop d'aquell punt */
function stagesOf(R,km){const n=Math.max(1,Math.ceil(R.dist/1000/km-.15));if(n<2)return[];const T=townsOn(R),cut=[0],L=R.dist/n;
  for(let k=1;k<n;k++){const lo=cut[k-1]+L*.65,tg=L*k,hi=Math.min(R.dist-L*.35,tg+L*.22);const c=T.filter(q=>q.x1>=Math.max(lo,tg-L*.22)&&q.x0<=hi);let best=null;
    c.forEach(q=>{const C=munLL(q.m);let bx=Math.max(q.x0,Math.min(q.x1,tg)),bd=1e9;for(let x=Math.max(q.x0,lo);x<=Math.min(q.x1,hi);x+=250){const p=R.pts[idxAt(R,x)],d=kmTo(p,C);if(d<bd){bd=d;bx=x}}const s=Math.log10(q.m.pob+10)-Math.max(0,bd-1)*.5-Math.abs(bx-tg)/L*2;if(!best||s>best[0])best=[s,bx,q.m]});
    cut.push(best?best[1]:tg)}
  cut.push(R.dist);return cut.slice(1).map((x,i)=>{const a=cut[i],i0=idxAt(R,a),i1=idxAt(R,x);let up=null;if(R.el){up=0;let ref=elAt(R,a);for(let y=a;y<=x;y+=200){const v=elAt(R,y);if(v>ref+4){up+=v-ref;ref=v}else if(v<ref-4)ref=v}}
    return{x0:a,x1:x,i0,i1,from:munAt(R.pts[i0]).n,to:munAt(R.pts[i1]).n,d:x-a,up,t:R.time*(x-a)/R.dist}})}
function drawStages(R,S){plan.stg&&plan.stg.remove();plan.stg=null;if(S.length<2)return;plan.stg=L.layerGroup(S.slice(0,-1).map((s,i)=>L.marker(R.pts[s.i1],{pane:'top',interactive:false,icon:L.divIcon({className:'',html:`<div class="stgm">🛏️ ${i+1}</div>`,iconSize:[44,24],iconAnchor:[22,12]})}))).addTo(map)}
function renderPlan(){
  const o=$('#plout');if(!o||app.view.v!=='plan')return;if(plan.mode==='tren'){renderTren(o);return}const R=plan.res;
  if(!R)$('#plprof')&&$('#plprof').querySelectorAll('button').forEach(b=>{b.textContent=t('pl_p_'+b.dataset.p)});
  if(plan.busy){const far=plan.a&&plan.b&&kmTo(plan.a.ll,plan.b.ll);o.innerHTML=`<div class="plbusy"><div class="bar"><i id="plprog"></i></div><p class="hint">${esc(t(far>25?'pl_busy_l':'pl_busy'))} <span id="plprogt"></span></p></div>`;renderProg();return}
  if(plan.err){const c=T.ca['pl_e_'+plan.err]?plan.err:'net';o.innerHTML=`<p class="note" role="alert">${esc(t('pl_e_'+c))}</p>${['net','none','out'].includes(c)?`<button class="btn ghost" id="plretry" style="width:100%;margin-top:10px">${esc(t('pl_retry'))}</button>`:''}`;$('#plretry')&&($('#plretry').onclick=()=>runPlan());return}
  const loops=`<div class="lpch">${[5,10,20,30,50,80].map(k=>`<button class="chip" data-lp="${k}">${k} km</button>`).join('')}</div>`;
  if(!R&&plan.a&&!plan.b&&!plan.loop){o.innerHTML=`<div class="plintro"><div class="sech"><h3>${esc(t('lp_t'))}</h3></div><p class="hint">${esc(t('lp_p'))}</p>${loops}</div>`;o.querySelectorAll('[data-lp]').forEach(b=>b.onclick=()=>startLoop(+b.dataset.lp));return}
  if(!R&&plan.b&&!plan.a){o.innerHTML=`<button class="btn pink plgo" id="plfromme"><svg><use href="#i-loc"/></svg>${esc(t('pl_fromme'))}</button><p class="hint" style="margin-top:10px">${esc(t('pl_orpick'))}</p>`;$('#plfromme').onclick=()=>locate(ll=>setPoint('a',ll,t('pl_mypos')));return}
  if(!R){o.innerHTML=`<div class="plintro"><p class="hint">${esc(t('pl_intro'))}</p>${planRecentHtml()}<ul class="plfeat"><li><i style="background:var(--blue)"></i>${esc(t('pl_f1'))}</li><li><i style="background:var(--pac)"></i>${esc(t('pl_f2'))}</li><li><i style="background:var(--orange)"></i>${esc(t('pl_f3'))}</li></ul><div class="sech"><h3>${esc(t('lp_t'))}</h3></div><p class="hint">${esc(t('lp_p2'))}</p>${loops}<p class="hint sm" style="margin-top:14px">${esc(t('pl_tip'))}</p></div>`;o.querySelectorAll('[data-lp]').forEach(b=>b.onclick=()=>{if(plan.a)startLoop(+b.dataset.lp);else locate(ll=>{plan.a={ll,label:t('pl_mypos')};startLoop(+b.dataset.lp)})});o.querySelectorAll('[data-rr]').forEach(b=>b.onclick=()=>{const x=planRecentList()[+b.dataset.rr];plan.a={...x.a};plan.b={...x.b};plan.vs=(x.vs||[]).map(v=>({...v}));plan.loop=null;saveHash();showPlan();runPlan()});return}
  if(R.cmp)$('#plprof')&&$('#plprof').querySelectorAll('button').forEach(b=>{const c=R.cmp[b.dataset.p];b.innerHTML=esc(t('pl_p_'+b.dataset.p))+(c?`<small>${fmtMin2(rT(c.t))}${R.dist<25000?`<span class="pc"> · ${Math.round(c.s*100)}%</span>`:''}</small>`:'')});
  const time=rT(R.time),far=R.dist>25000;
  const sm=$('#plsum');if(sm)sm.innerHTML=`<b>${fmtMin2(time)}</b> · ${fmtD(R.dist)}`;
  const tot=R.dist||1;const G4=[['cyc','--blue'],['pac','--pac'],['calm','--mute'],['busy','--orange'],['walk','--line2']];
  const safe=(R.by.cyc+R.by.pac)/tot,quiet=safe+R.by.calm/tot;const ur=(R.sf[1]+R.sf[2])/tot;
  const alt=R.alt&&R.alt.dist<R.dist-60?`<p class="hint plalt">${esc(t('pl_alt',{d:fmtD(R.dist-R.alt.dist),p:Math.round(safe*100),q:Math.round(R.alt.cyc*100)}))}</p>`:'';
  const tw=far?townsOn(R):[],S=R.dist>55000&&!plan.loop?stagesOf(R,plan.day):[];const eta=time<14?` · ${esc(t('pl_eta',{h:new Date(Date.now()+time*3600e3).toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'})}))}`:'';
  const nS=R.steps.length,lim=30;
  o.innerHTML=`<div class="plres"><div class="plbig"><b>${fmtMin2(time)}</b><span>${fmtD(R.dist)}${R.up!=null?` · ↑ ${fmt(Math.round(R.up/10)*10)} m`:''}${eta}</span></div>
   <div class="plsafe"><span class="ring" style="--p:${Math.round((far?quiet:safe)*100)}"><b>${Math.round((far?quiet:safe)*100)}%</b></span><span>${esc(t(far?'pl_quiet':'pl_safe'))}</span></div></div>
   ${plan.loop?`<div class="lpbar"><span>🔁 ${esc(t('lp_lbl',{k:plan.loop.km}))}</span><button class="chip" id="lpnew">${esc(t('lp_new'))}</button><button class="chip" id="lpx" aria-label="${esc(t('close'))}">✕</button></div>`:''}
   <div class="plbar">${G4.map(([g,c])=>R.by[g]>0?`<i style="width:${R.by[g]/tot*100}%;background:var(${c})"></i>`:'').join('')}</div>
   <div class="pllegend">${G4.map(([g,c])=>R.by[g]>0?`<span><i style="background:var(${c})"></i>${esc(t('pl_g_'+g))} <b>${fmtD(R.by[g])}</b></span>`:'').join('')}</div>${alt}
   ${ur>.02?`<p class="plfact">🟤 ${esc(t('pl_unp',{d:fmtD(R.sf[1]+R.sf[2]),p:Math.round(ur*100)}))}${R.sf[2]>300?' '+esc(t('pl_rough',{d:fmtD(R.sf[2])})):''}</p>`:''}
   ${R.rt>1500?`<p class="plfact">🪧 ${esc(t('pl_signed',{d:fmtD(R.rt)}))}</p>`:''}
   ${R.fast>400?`<p class="note warn">⚠️ ${esc(t('pl_fast',{d:fmtD(R.fast)}))}</p>`:''}
   ${R.approx?`<p class="note">${esc(t('pl_approx'))}</p>`:''}
   ${R.capped?`<p class="note">${esc(t('pl_capped',{p:t('pl_p_'+R.capped)}))}</p>`:''}
   ${R.ext&&(plan.opt.asf||plan.opt.flat)?`<p class="note">${esc(t('pl_extopt'))}</p>`:''}
   ${(R.gap||[]).some(g=>g>250)?`<p class="note">${esc(t('pl_gap',{d:fmtD(Math.max(...R.gap))}))}</p>`:''}
   ${navigator.geolocation?`<button class="btn pink plgo" id="plgo"><svg viewBox="0 0 24 24"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z" fill="currentColor"/></svg>${esc(t('nav_start'))}</button>`:''}
   <div class="cta2"><button class="btn ghost" id="pldl"><svg><use href="#i-dl"/></svg>GPX</button>${plan.b&&!plan.loop?`<button class="btn ghost" id="plback">${ARROWS}${esc(t('pl_return'))}</button>`:''}<button class="btn ghost" id="plsh"><svg><use href="#i-share"/></svg>${esc(t('p_share'))}</button></div>
   <div class="plpace"><span>${esc(t('pl_pace'))}</span><div class="seg sm" id="plpc">${['pace_easy','pace_norm','pace_fast'].map((k,i)=>`<button data-p="${i}" aria-pressed="${pace===i}">${esc(t(k))}</button>`).join('')}</div></div>
   <div class="pleco"><span>🔥 ${esc(t('pl_kcal',{n:fmt(Math.round((R.time*70*6.2+(R.up||0)*.9)/10)*10)}))}</span><span>🌱 ${esc(t('pl_co2',{n:fmt1(R.dist/1000*.17)}))}</span></div>
   <div id="plelev" class="plelev"></div>
   ${S.length>1||R.dist>55000&&!plan.loop?`<div class="sech"><h3>${esc(t('pl_stages'))}</h3><span class="plday"><button class="ibtn sm" data-dk="-10" aria-label="−10 km">−</button><b>${plan.day} ${esc(t('pl_kmday'))}</b><button class="ibtn sm" data-dk="10" aria-label="+10 km">+</button></span></div>
    ${S.length>1?`<div class="stages">${S.map((s,i)=>`<button class="stage" data-sg="${i}"><span class="no">${i+1}</span><span>${esc(s.from+' → '+s.to)}<small>${s.up!=null?'↑ '+fmt(Math.round(s.up/10)*10)+' m · ':''}${fmtMin2(rT(s.t))}</small></span><span class="k">${fmtD(s.d)}</span></button>`).join('')}</div>`:`<p class="hint">${esc(t('pl_oneday'))}</p>`}`:''}
   ${tw.length>2?`<div class="sech"><h3>${esc(t('pl_towns'))}</h3><span class="hint">${tw.length}</span></div><div class="pltw">${tw.map((q,i)=>`<button data-tw="${i}">${esc(q.m.n)}<small>km ${fmt(Math.round(q.x0/1000))}</small></button>`).join('<i>›</i>')}</div>`:''}
   <div id="plpark"></div>
   <div id="pltr"></div>
   <div id="plwx"></div>
   <div class="sech"><h3>${esc(t('pl_steps'))}</h3><span class="hint">${nS}</span></div>
   <ol class="plsteps${nS>lim+5?' cut':''}" id="plsteps">${R.steps.map((s,i)=>`<li data-i="${i}"${nS>lim+5&&i>=lim?' class="ex"':''}><span class="tn g-${GRP[s.c]}">${TURN[i===0?'start':s.turn]}</span><span>${esc(stepText(s,i))}</span><span class="k">${fmtD(s.d)}</span></li>`).join('')}<li class="fin"><span class="tn">●</span><span>${esc(t('pl_arrive',{v:plan.b&&plan.b.label?' · '+plan.b.label:''}))}</span><span></span></li></ol>
   ${nS>lim+5?`<button class="btn ghost" id="plall" style="width:100%;margin-top:8px">${esc(t('pl_all',{n:nS}))}</button>`:''}
   ${plan.b&&!plan.b.me?`<div class="plsave"><span>${esc(t('pl_saveas'))}</span>${['casa','feina'].map(k=>`<button class="chip" data-sv="${k}">${PLI[k]} ${esc(t('pl_'+k))}</button>`).join('')}</div>`:''}
   <p class="src">${esc(t(R.ext?'pl_srcx':'pl_src'))} <a href="https://www.openstreetmap.org/note/new#map=17/${R.pts[Math.floor(R.pts.length/2)][0].toFixed(5)}/${R.pts[Math.floor(R.pts.length/2)][1].toFixed(5)}" target="_blank" rel="noopener">${esc(t('pl_fix'))}</a></p>`;
  const seg=(i0,i1)=>{const g=R.pts.slice(i0,i1+1);plan.hl&&plan.hl.remove();plan.hl=L.polyline(g,{pane:'top',color:css('--pink'),weight:9,opacity:.9,lineCap:'round',interactive:false}).addTo(map);g.length>1?fit(L.latLngBounds(g).pad(.15)):map.setView(g[0],17)};
  drawStages(R,S);
  $('#plgo')&&($('#plgo').onclick=()=>startNav());
  $('#plback')&&($('#plback').onclick=()=>{$('#plsw')&&$('#plsw').click()});
  $('#plpc').querySelectorAll('button').forEach(b=>b.onclick=()=>{pace=+b.dataset.p;store.set('pace',pace);renderPlan()});
  $('#plall')&&($('#plall').onclick=()=>{$('#plsteps').classList.remove('cut');$('#plall').remove()});
  $('#lpnew')&&($('#lpnew').onclick=()=>{plan.loop.seed=(plan.loop.seed+1)%12;saveHash();runPlan()});$('#lpx')&&($('#lpx').onclick=()=>{plan.loop=null;plan.res=null;clearPlan();drawPins();saveHash();showPlan()});
  o.querySelectorAll('[data-dk]').forEach(b=>b.onclick=()=>{plan.day=Math.max(30,Math.min(150,plan.day+ +b.dataset.dk));store.set('pday',plan.day);const y=$('#pbody').scrollTop;renderPlan();$('#pbody').scrollTop=y});
  o.querySelectorAll('[data-sg]').forEach(b=>b.onclick=()=>{const s=S[+b.dataset.sg];const on=b.getAttribute('aria-current')==='true';o.querySelectorAll('[data-sg]').forEach(x=>x.setAttribute('aria-current',x===b&&!on));if(on){plan.hl&&plan.hl.remove();plan.hl=null;fit(L.latLngBounds(R.pts))}else seg(s.i0,s.i1)});
  o.querySelectorAll('[data-tw]').forEach(b=>b.onclick=()=>{const q=tw[+b.dataset.tw];map.setView(R.pts[idxAt(R,(q.x0+q.x1)/2)],14);if(innerWidth<=760)sheet('peek')});
  elevFor(R).then(()=>drawElev(R)).catch(()=>{});parkNear(R);wxFor(R);trForRoute(R);
  o.querySelectorAll('[data-sv]').forEach(b=>b.onclick=()=>{const P=store.get('places',{});P[b.dataset.sv]={ll:plan.b.ll,label:plan.b.label};store.set('places',P);toast(t('pl_saved',{k:t('pl_'+b.dataset.sv)}))});
  $('#pldl').onclick=()=>planGpx(R);
  $('#plsh').onclick=async()=>{const u=location.href.split('#')[0]+'#'+planHash();try{if(navigator.share&&window.self===window.top){await navigator.share({title:'Rodem',text:(plan.a&&plan.a.label||'A')+' → '+(plan.b&&plan.b.label||'B')+': '+fmtMin2(time)+' · '+fmtD(R.dist),url:u});return}await navigator.clipboard.writeText(u);toast(t('p_copied'))}catch(e){if(!e||e.name!=='AbortError')toast(u)}};
  o.querySelectorAll('.plsteps li[data-i]').forEach(li=>li.onclick=()=>{const k=+li.dataset.i,s=R.steps[k];seg(s.i,k+1<R.steps.length?R.steps[k+1].i:R.pts.length-1);if(innerWidth<=760)sheet('peek');o.querySelectorAll('.plsteps li').forEach(x=>x.classList.toggle('on',x===li))});
}
function planGpx(R){
  const nm=(plan.a&&plan.a.label||'A')+' → '+(plan.b&&plan.b.label||'B');
  const x=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rodem" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(nm)}</name></metadata>${allP().map(w=>getP(w)).filter(Boolean).map(p=>`<wpt lat="${p.ll[0].toFixed(6)}" lon="${p.ll[1].toFixed(6)}"><name>${esc(p.label||'')}</name></wpt>`).join('')}<trk><name>${esc(nm)}</name><trkseg>${R.pts.map((p,i)=>`<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}">${R.el?`<ele>${elAt(R,R.cum[i]).toFixed(1)}</ele>`:''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
  dlFile('rodem-'+(slugOf(nm).slice(0,60)||'ruta')+'.gpx',x,'application/gpx+xml');
}
function dlFile(name,txt,type){
  if(INFRAME&&window.claude&&window.claude.use){try{window.claude.use('downloads').then(d=>d.download({filename:name,content:txt,mimeType:type})).catch(()=>toast(t('dl_err')));return}catch(e){}}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}
function locate(cb){if(!navigator.geolocation){toast(t('loc_err'));return}navigator.geolocation.getCurrentPosition(p=>{UPOS=[p.coords.latitude,p.coords.longitude];cb(UPOS.slice())},()=>toast(t('loc_err')),{enableHighAccuracy:true,timeout:9000})}
/* clic al mapa en mode planificador, i menú contextual (clic dret / pulsació llarga) a qualsevol vista */
let ctxPop=null;
function initPlanMap(){
  map.on('click',e=>{if(app.view.v!=='plan')return;if(e.originalEvent&&e.originalEvent._hit)return;const ll=[e.latlng.lat,e.latlng.lng];
    const w=plan.pickNext!=null?plan.pickNext:(!plan.a?'a':!plan.b?'b':null);plan.pickNext=null;if(w!=null){setPoint(w,ll);if(w==='b')sheet('mid')}else ctxMenu(e.latlng)});
  map.on('contextmenu',e=>ctxMenu(e.latlng));
}
function ctxMenu(latlng){
  ctxPop&&ctxPop.remove();const ll=[latlng.lat,latlng.lng];
  const el=document.createElement('div');el.className='ctx';el.innerHTML=`<button data-w="a"><i class="dot a">A</i>${esc(t('pl_from_here'))}</button><button data-w="b"><i class="dot b">B</i>${esc(t('pl_to_here'))}</button>${app.view.v==='plan'&&plan.mode==='bici'&&plan.a&&plan.b&&!plan.loop?`<button data-w="v"><i class="dot v">+</i>${esc(t('pl_via_here'))}</button>`:''}`;
  el.querySelectorAll('button').forEach(b=>b.onclick=ev=>{ev.stopPropagation();ctxPop.remove();const w=b.dataset.w;if(w==='v'){addVia(ll);return}if(app.view.v!=='plan'){plan.res=null;location.hash='planifica';setTimeout(()=>setPoint(w,ll),30)}else setPoint(w,ll)});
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
      try{const tile=await xTile(ty,tx);if(pacT[k])return;const lines=[],lines2=[];tileLines(tile,(c,ll)=>{if(c===3)lines.push(ll);else if(c===4||c===10)lines2.push(ll)});
        pacT[k]=L.layerGroup([L.polyline(lines,{pane:'base',color:col,weight:7,opacity:.22,interactive:false,lineCap:'round'}),L.polyline(lines2,{pane:'base',color:col,weight:7,opacity:.5,interactive:false,lineCap:'round'})]);
        pacT[k].addTo(pacL);if(pacFb){pacFb.remove();pacFb=null}}
      catch(e){fail++}}));
    if(fail&&!Object.keys(pacT).length&&BCNB.intersects(b)&&!pacFb){try{const fb=await xBcnFallback();const lines=[];tileLines(fb,(c,ll)=>{if(c===3||c===4||c===10)lines.push(ll)});pacFb=L.polyline(lines,{pane:'base',color:col,weight:7,opacity:.38,interactive:false,lineCap:'round'}).addTo(pacL)}catch(e){}}
  },350);
}
function restylePac(){if(!pacL)return;const z=map.getZoom();const w=z<15?5:z<16?7:z<17?10:14;const c=css('--pac');pacL.eachLayer(g=>g.eachLayer?g.eachLayer(l=>l.setStyle&&l.setStyle({weight:w,color:c})):g.setStyle({weight:w,color:c}))}
/* --- secció del planificador a la portada --- */
function initLandingPlan(){
  const f=$('#plform');if(!f||f._b)return;f._b=1;
  f.addEventListener('submit',async e=>{e.preventDefault();const qa=$('#lpa').value,qb=$('#lpb').value;
    const btn=f.querySelector('button');btn.disabled=true;
    const one=async(inp,q)=>{if(inp._me)return await new Promise(r=>locate(ll=>r({ll,lbl:t('pl_mypos')})));if(inp._ll)return{ll:inp._ll,lbl:q};return geoFirst(q)};
    try{const[a,b]=await Promise.all([one($('#lpa'),qa),one($('#lpb'),qb)]);
      if((qa&&!a)||(qb&&!b))toast(t('pl_notfound'));
      plan.a=a?{ll:a.ll,label:a.lbl}:null;plan.b=b?{ll:b.ll,label:b.lbl}:null;plan.vs=[];plan.loop=null;plan.res=null;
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
  if(off){if(++nav.off>=3&&!plan.busy){nav.off=0;toast(t('nav_reroute'));say(t('nav_reroute'));plan.a={ll,label:t('pl_mypos')};plan.vs=plan.vs.filter(v=>{if(!v)return false;let b=1e9,bi=0;P.forEach((q,i)=>{const d=(q[0]-v.ll[0])**2+((q[1]-v.ll[1])*.75)**2;if(d<b){b=d;bi=i}});return bi>nav.idx});nav.idx=0;runPlan(1).then(()=>{if(nav.on&&plan.res)nav.said=-1})}return}
  nav.off=0;nav.idx=best[1];const along=R.cum[best[1]]+best[2]*(R.cum[best[1]+1]-R.cum[best[1]]);
  const left=R.dist-along;
  $('#nvr').textContent=fmtMin(rT(R.time)*left/R.dist)+' · '+fmtD(left);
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
  suggest(inp,res,{base:()=>placeBase().filter(h=>!h.map),chosen:()=>inp._ll||inp._me,edit:()=>{inp._ll=null;inp._me=0},free:1,pick:h=>{if(h.me){inp.value=t('pl_mypos');inp._ll=null;inp._me=1}else{inp.value=h.keep||h.lbl;inp._ll=h.ll;inp._me=0}const nx=inp.id==='lpa'?$('#lpb'):null;nx&&!nx.value?nx.focus():inp.blur()}});
}

const EXR=[[['Castelldefels',41.2800,1.9770],['Blanes',41.6740,2.7900]],[['Estació de Sants',41.3792,2.1404],['Sagrada Família',41.4036,2.1744]],[['Plaça del Sol, Gràcia',41.4017,2.1567],['Platja de la Barceloneta',41.3784,2.1925]],[['Plaça d’Orfila, Sant Andreu',41.4355,2.1898],['Plaça de Catalunya',41.387,2.17]]];
function planRecentList(){const r=store.get('routes',[]);return r.length?r:EXR.map(([x,y])=>({a:{ll:[x[1],x[2]],label:x[0]},b:{ll:[y[1],y[2]],label:y[0]},ex:1}))}
function planRecentHtml(){const L0=planRecentList();const ex=L0[0]&&L0[0].ex;return`<div class="sech"><h3>${esc(t(ex?'pl_examples':'pl_recents'))}</h3></div><div class="plrec">${L0.map((x,i)=>`<button data-rr="${i}"><svg><use href="#${ex?'i-route':'i-clock'}"/></svg><span><b>${esc(x.a.label)}</b><i>→</i><b>${esc(x.b.label)}</b>${x.km?`<i>${fmt(x.km)} km</i>`:''}</span></button>`).join('')}</div>`}

/* --- perfil d'altitud quan la xarxa no en porta (Open-Meteo; alternativa: Open Topo Data) --- */
async function elevFor(R){
  if(R.el)return R.el;if(INFRAME)throw 0;
  const n=Math.min(R.dist>20000?300:100,Math.max(12,Math.round(R.dist/60)));const tot=R.dist;const s=[],d=[];let j=0;
  for(let k=0;k<n;k++){const x=tot*k/(n-1);while(j<R.cum.length-2&&R.cum[j+1]<x)j++;const f=(x-R.cum[j])/Math.max(1e-6,R.cum[j+1]-R.cum[j]);const a=R.pts[j],b=R.pts[j+1]||a;s.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);d.push(x)}
  let e=null;const cut=[];for(let k=0;k<n;k+=100)cut.push(s.slice(k,k+100));
  try{e=(await Promise.all(cut.map(async c=>{const r=await fetch('https://api.open-meteo.com/v1/elevation?latitude='+c.map(p=>p[0].toFixed(5)).join(',')+'&longitude='+c.map(p=>p[1].toFixed(5)).join(','));if(!r.ok)throw 0;const j2=await r.json();if(!j2.elevation||j2.elevation.length!==c.length)throw 0;return j2.elevation}))).flat()}catch(x){e=null}
  if(!e&&n<=100){try{const r=await fetch('https://api.opentopodata.org/v1/eudem25m?locations='+s.map(p=>p[0].toFixed(5)+','+p[1].toFixed(5)).join('|'));if(r.ok){const j2=await r.json();e=j2.results.map(x=>x.elevation)}}catch(x){}}
  if(!e||e.some(v=>v==null))throw 0;
  const sm=e.map((v,i)=>{let s0=0,c=0;for(let k=Math.max(0,i-1);k<=Math.min(e.length-1,i+1);k++){s0+=e[k];c++}return s0/c});
  let up=0,dn=0,mx=0,ref=sm[0];for(let i=1;i<sm.length;i++){const v=sm[i];if(v>ref+4){up+=v-ref;ref=v}else if(v<ref-4){dn+=ref-v;ref=v}const g=(v-sm[i-1])/Math.max(1,d[i]-d[i-1])*100;if(g>mx)mx=g}
  R.el={d,e:sm,up,dn,mx};
  /* si la xarxa no portava desnivells, ara el temps sí que els ha de comptar */
  if(R.up==null&&R.time){R.up=up;R.dn=dn;const x=up/VAM;R.time+=x;Object.values(R.cmp||{}).forEach(c=>{c.t+=x;c.up=c.up??up});if(plan.res===R)setTimeout(()=>plan.res===R&&renderPlan(),0)}
  return R.el;
}
function gradCol(g){return g<3?'var(--green)':g<6?'#e6b800':g<9?'var(--orange)':'#e0245e'}
function drawElev(R){const box=$('#plelev');if(!box||plan.res!==R||!R.el)return;const{d,e,up,dn,mx}=R.el;
  const W=360,H=96,lo=Math.min(...e),hi=Math.max(...e,lo+20),X=x=>x/R.dist*W,Y=v=>H-6-(v-lo)/(hi-lo)*(H-22);
  let bars='';for(let i=1;i<d.length;i++){const g=(e[i]-e[i-1])/Math.max(1,d[i]-d[i-1])*100;bars+=`<path d="M${X(d[i-1]).toFixed(1)} ${H}L${X(d[i-1]).toFixed(1)} ${Y(e[i-1]).toFixed(1)}L${X(d[i]).toFixed(1)} ${Y(e[i]).toFixed(1)}L${X(d[i]).toFixed(1)} ${H}Z" fill="${gradCol(g)}" opacity=".55"/>`}
  const line=e.map((v,i)=>(i?'L':'M')+X(d[i]).toFixed(1)+' '+Y(v).toFixed(1)).join('');
  box.innerHTML=`<div class="sech"><h3>${esc(t('pl_elev'))}</h3><span class="hint">↑ ${fmt(Math.round(up))} m · ↓ ${fmt(Math.round(dn))} m</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t('pl_elev'))}" id="elsvg">${bars}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="1.6"/><text x="4" y="12" font-size="10" fill="var(--mute)">${Math.round(hi)} m</text><text x="4" y="${H-8}" font-size="10" fill="var(--mute)">${Math.round(lo)} m</text></svg>
   <div class="gleg"><span><i style="background:var(--green)"></i>&lt;3%</span><span><i style="background:#e6b800"></i>3–6%</span><span><i style="background:var(--orange)"></i>6–9%</span><span><i style="background:#e0245e"></i>&gt;9%</span>${mx>=6?`<b>${esc(t('pl_steep',{g:Math.round(mx)}))}</b>`:''}</div>`;
  
}
/* --- serveis per a la bici: aparcaments, Bicing/AMBici, punts de reparació, botigues i fonts (OSM) --- */
const POI={},POIT={},POIS={},PKS=['bicycle_parking','bicycle_rental','bicycle_repair_station','shop','drinking_water'];let poiL=null,poiTimer=null;
const PIC={bicycle_parking:['P','--blue'],bicycle_rental:['B','#e2001a'],bicycle_repair_station:['🔧','--ink'],shop:['🛠','--ink'],drinking_water:['💧','--pac']};
function poiTile(ty,tx){const k=ty+'_'+tx;if(POIT[k])return POIT[k];
  const pr=(async()=>{const ix=await cIdx().catch(()=>null);
    if(ix&&ix.serveis){const Y=Math.floor(ty/PBIG),X=Math.floor(tx/PBIG),b=Y+'_'+X;if(!ix.serveis.includes(b))return{p:[]};const a=await memo(POIS,b,()=>getJson('serveis/'+b+'.json'));return{p:a.filter(e=>Math.floor(e[1]/4000)===ty&&Math.floor(e[2]/4000)===tx).map(e=>[PKS[e[0]],e[1]/1e5,e[2]/1e5,e[3],e[4],e[5]])}}
    const ck='./poi-rt/'+k+'.json';let cache=null;try{cache=await caches.open('rodem-xarxa');const m=await cache.match(ck);if(m){const j=await m.json();if(Date.now()-j.t<14*864e5)return j}}catch(e){}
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
function startLoop(km){plan.loop={km,seed:0};plan.b=null;plan.vs=[];plan.res=null;drawPins();saveHash();showPlan();runPlan()}
/* dreceres de teclat: / cerca · P planificador · Esc tanca menús */
addEventListener('keydown',e=>{const tg=e.target;if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.isContentEditable)||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='/'){const q=document.body.classList.contains('in-app')?$('#q'):$('#hq');if(q){e.preventDefault();q.focus()}}
  else if(e.key==='p'||e.key==='P'){e.preventDefault();location.hash='planifica'}
  else if(e.key==='Escape'){ctxPop&&map&&map.closePopup(ctxPop)}});
/* ===== Prova del planificador amb dades reals: index.html#prova-planificador ===== */
const STEST=[['Sant Andreu → Pl. Catalunya',[41.4355,2.1898],[41.3870,2.1700]],['Badalona → Fòrum',[41.4500,2.2470],[41.4110,2.2210]],['El Prat → Sants',[41.3260,2.0950],[41.3792,2.1404]],['Sant Cugat → Cerdanyola',[41.4723,2.0860],[41.4910,2.1400]],
 ['Girona: Estació → Devesa',[41.9790,2.8170],[41.9880,2.8150]],['Lleida: Estació → Seu Vella',[41.6200,0.6330],[41.6180,0.6260]],['Castelldefels → Blanes',[41.28,1.977],[41.674,2.79]],['Barcelona → Girona',[41.387,2.17],[41.9794,2.8214]],['Barcelona → Lleida',[41.387,2.17],[41.6176,.62]],['Vic → Olot',[41.9301,2.2549],[42.1822,2.489]],['Tortosa → Portbou',[40.8125,.5216],[42.427,3.159]]];
async function planSelfTest(){
  let box=$('#stest');if(!box){box=document.createElement('div');box.id='stest';document.body.appendChild(box)}const ix=await xIndex();
  const rows=[];const draw=done=>{box.innerHTML=`<div class="sti"><h2>Prova del planificador</h2><p>${done?'Fet.':'Calculant rutes reals…'} Dades: ${esc(ix.date||'?')}${ix.parcial?' (parcials)':''}</p><table><tr><th>Trajecte</th><th>Resultat</th><th>Km</th><th>↑</th><th>Segur</th><th>Font</th><th>Temps</th></tr>${rows.map(r=>`<tr class="${r.ok===false?'ko':'ok'}"><td>${esc(r.n)}</td><td>${r.ok===undefined?'⏳ '+esc(r.p||''):r.ok?'✅':'❌ '+esc(r.e||'')}</td><td>${r.km||''}</td><td>${r.up||''}</td><td>${r.s||''}</td><td>${r.src||''}</td><td>${r.ms?fmt(r.ms/1000,1)+' s':''}</td></tr>`).join('')}</table>${done?`<p><b>${rows.filter(r=>r.ok).length}/${rows.length} correctes</b></p><button class="btn" id="stcp">Copia el resultat</button> <a class="btn ghost" id="sttc" href="#mapa">Tanca</a>`:''}</div>`;
    $('#sttc')&&($('#sttc').onclick=()=>box.remove());$('#stcp')&&($('#stcp').onclick=()=>{const tx=rows.map(r=>[r.n,r.ok?'OK':'FAIL '+(r.e||''),r.km,r.up,r.s,r.src,(r.ms||0)+' ms'].join(' | ')).join('\n')+'\n'+navigator.userAgent;navigator.clipboard.writeText(tx).then(()=>toast(t('p_copied'))).catch(()=>prompt('',tx))})};
  draw(false);
  for(const[n,a,b]of STEST){const t0=Date.now();const r={n};rows.push(r);draw(false);
    try{const D=await motor({type:'route',pts:[a,b],prof:'segur',opt:{}},p=>{r.p=p.join('/');draw(false)});r.ok=true;r.km=fmt1(D.dist/1000);r.up=D.up!=null?fmt(Math.round(D.up))+' m':'';r.s=Math.round((D.by.cyc+D.by.pac)/D.dist*100)+'%';r.src=D.ext?'BRouter':D.long?'pròpia (llarga)':'pròpia'}
    catch(e){r.ok=false;r.e=e.code||'error'}r.ms=Date.now()-t0;draw(false)}
  draw(true);
}
