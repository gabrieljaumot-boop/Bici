/* ================= TREN + BICI =================
   Combina bici fins a l'estació, tren i bici fins al destí. Les línies surten de tren.json (codi/dades/tren.py).
   Els minuts de tren són aproximats i sense horaris: per això sempre s'enllaça l'horari oficial. */
let TR=null;const trLoad=()=>TR?Promise.resolve(TR):(trLoad.p||(trLoad.p=getJson('tren.json').then(j=>{
  const st=j.st.map((s,i)=>({i,n:s[0],ll:[s[1]/1e5,s[2]/1e5],e:s[3],ln:[],w:[]})),ln=j.ln.map((l,i)=>({...l,i}));
  ln.forEach(l=>l.s.forEach((s,k)=>st[s].ln.push([l.i,k])));
  st.forEach((a,i)=>{for(let k=i+1;k<st.length;k++){const d=kmTo(a.ll,st[k].ll);if(d<.45){a.w.push([k,d]);st[k].w.push([i,d])}}});
  return TR={st,ln,av:j.av}}).catch(e=>{trLoad.p=null;throw e})));
const LINK={renfe:'https://rodalies.gencat.cat/',fgc:'https://www.fgc.cat/'};
/* trams on el tren no hi va (obres): no es poden travessar */
const trCut=(l,a,b)=>(l.av||[]).some(([i,j,k])=>k==='bus'&&Math.min(a,b)<j&&Math.max(a,b)>i);
const trNote=(l,a,b)=>(l.av||[]).filter(([i,j])=>Math.min(a,b)<j&&Math.max(a,b)>i).map(x=>x[3][lang]);
/* cost d'esperar el primer tren: amb pocs trens al dia t'has d'adaptar a l'horari */
const waitCost=f=>f<=20?6:f<=35?10:f<=75?18:35;
/* de l'estació s a totes, amb un màxim de 2 transbords. best[i]={c: cost, t: minuts, legs:[{l,a,b,t}]} */
function trFrom(s){const N=TR.st.length,best=new Array(N).fill(null);best[s]={c:0,t:0,legs:[]};let cur=[s];
  for(let r=0;r<3&&cur.length;r++){const nx=new Set();
    for(const i of cur){const B=best[i];for(const[q,wk]of[[i,0],...(r?TR.st[i].w.map(([k,d])=>[k,d*14]):[])])TR.st[q].ln.forEach(([li,k])=>{const l=TR.ln[li];if(B.legs.length&&B.legs[B.legs.length-1].l===li)return;
      for(const dir of[1,-1])for(let j=k+dir;j>=0&&j<l.s.length;j+=dir){if(trCut(l,k,j))break;const f=Math.max(l.f[k],l.f[j]),ride=Math.abs(l.m[j]-l.m[k]),wait=r?Math.min(30,f/2)+4:0,c=B.c+ride+wk+(r?wait+12:waitCost(f)),d=l.s[j];
        if(!best[d]||c<best[d].c-.5){best[d]={c,t:B.t+ride+wait+wk,legs:[...B.legs,{l:li,a:k,b:j,t:ride,f}]};nx.add(d)}}})}
    cur=[...nx]}
  return best}
const nearSt=(ll,max,n)=>TR.st.map(s=>({s,d:kmTo(s.ll,ll)})).filter(x=>x.d<=max&&x.s.ln.some(([li,k])=>{const l=TR.ln[li];return!(l.av||[]).some(([i,j,q])=>q==='bus'&&k>i&&k<j)})).sort((a,b)=>a.d-b.d).slice(0,n||99);
/* candidates per línia: les més properes, sense repetir sempre la mateixa línia */
function accSt(ll,max){const a=nearSt(ll,max,60),cnt={},o=[];a.forEach(x=>{const k=x.s.ln.map(([l])=>l);if(o.length<4||k.some(l=>(cnt[l]||0)<2)){k.forEach(l=>cnt[l]=(cnt[l]||0)+1);o.push(x)}});return o.slice(0,14)}
const TPREF=[{cap:4,w:1.5},{cap:12,w:1},{cap:30,w:.42}];   // poca bici · equilibrat · molta bici
const bikeMin=(km,up)=>km*1.32/14.5*60+Math.max(0,up||0)/VAM*60;
/* millors combinacions per anar d'a fins a b, abans de calcular les rutes de debò.
   mid: dos trens units per un tros en bici (per exemple, quan una línia està tallada per obres) */
const flipL=L=>L.slice().reverse().map(g=>({...g,a:g.b,b:g.a}));
function trCombos(a,b,pref,cap){const P=TPREF[pref],mx=cap||P.cap,A=accSt(a,mx),B=accSt(b,mx),o=[];if(!A.length||!B.length)return[];
  const cost=(km,min,r,x)=>r+(pref===2?min*.3+Math.max(0,16-km)*4:min*P.w)+(x||0),FA=new Array(TR.st.length).fill(null),FB=FA.slice();
  const keep=(F,x,T)=>T.forEach((r,i)=>{if(!r||!r.legs.length)return;const c=r.c+bikeMin(x.d)*P.w;if(!F[i]||c<F[i].c)F[i]={c,r,x}});
  A.forEach(x=>{const T=trFrom(x.s.i);keep(FA,x,T);B.forEach(y=>{const r=T[y.s.i];if(!r||!r.legs.length||kmTo(x.s.ll,y.s.ll)<3)return;const m=bikeMin(x.d)+bikeMin(y.d);o.push({a:x.s,b:y.s,da:x.d,db:y.d,tr:r,c:cost(x.d+y.d,m,r.c),t:m+r.t})})});
  B.forEach(y=>keep(FB,y,trFrom(y.s.i)));const M=[];
  FA.forEach((f,u)=>{if(!f)return;const U=TR.st[u];FB.forEach((g,v)=>{if(!g||u===v||f.r.legs.length+g.r.legs.length>3)return;const V=TR.st[v],d=kmTo(U.ll,V.ll);if(d<.45||d>(pref?11:6))return;const m=bikeMin(f.x.d)+bikeMin(g.x.d)+bikeMin(d,V.e-U.e);
    M.push({a:f.x.s,b:g.x.s,da:f.x.d,db:g.x.d,tr:f.r,mid:{u:U,v:V,d,tr:{...g.r,legs:flipL(g.r.legs)}},c:cost(f.x.d+g.x.d+d,m,f.r.c+g.r.c,12),t:m+f.r.t+g.r.t+Math.min(30,g.r.legs[g.r.legs.length-1].f/2)})})});
  M.sort((x,y)=>x.c-y.c);o.sort((x,y)=>x.c-y.c);if(M.length&&(!o.length||M[0].t<o[0].t*.8))o.push(M[0],...M.slice(1).filter(x=>kmTo(x.mid.u.ll,M[0].mid.u.ll)>4||kmTo(x.mid.v.ll,M[0].mid.v.ll)>4).slice(0,1));
  o.sort((x,y)=>x.c-y.c);const out=[],r=pref===2?4:1.6,km=x=>x.da+x.db+(x.mid?x.mid.d:0),sig=z=>z.tr.legs.concat(z.mid?z.mid.tr.legs:[]).map(l=>TR.ln[l.l].id).join();
  for(const x of o){if(out.some(y=>sig(y)===sig(x)&&kmTo(y.a.ll,x.a.ll)<r&&kmTo(y.b.ll,x.b.ll)<r||pref<2&&km(y)<=km(x)+.4&&y.t<=x.t+2&&(y.b===x.b||y.a===x.a)))continue;out.push(x);if(out.length>=4)break}
  return out.filter(x=>x.c<out[0].c*1.9+15)}
/* idees: agafa el tren i torna a casa pedalant uns km quilòmetres, millor de baixada */
function trIdeas(a,km,down){const S=accSt(a,6).slice(0,6),reach=new Map();S.forEach(x=>trFrom(x.s.i).forEach((r,i)=>{if(!r||!r.legs.length)return;const c=r.c+bikeMin(x.d);const o=reach.get(i);if(!o||c<o.c)reach.set(i,{c,r,from:x.s,da:x.d})}));
  const e0=S.length?S[0].s.e:0,o=[];reach.forEach((v,i)=>{const s=TR.st[i],d=kmTo(s.ll,a)*1.32;if(d<km*.72||d>km*1.3)return;const drop=s.e-e0;o.push({s,...v,d,drop,sc:v.c*.45+Math.abs(d-km)/km*30-(down?Math.max(-250,Math.min(400,drop))*.14:0)})});
  o.sort((x,y)=>x.sc-y.sc);const out=[];for(const x of o){if(out.some(y=>kmTo(y.s.ll,x.s.ll)<Math.max(3,km*.16)))continue;out.push(x);if(out.length>=7)break}return out}
/* estacions al llarg d'una ruta: [{s, x (m), d (km)}] */
function trAlong(pts,cum,max=.9){const o=[];TR.st.forEach(s=>{let b=1e9,bi=0;const cs=Math.cos(s.ll[0]*RAD);for(let i=0;i<pts.length;i++){const dy=(pts[i][0]-s.ll[0]),dx=(pts[i][1]-s.ll[1])*cs,d=dy*dy+dx*dx;if(d<b){b=d;bi=i}}const d=Math.sqrt(b)*111.2;if(d<=max)o.push({s,x:cum[bi],d})});
  o.sort((x,y)=>x.x-y.x);return o.filter((x,i)=>!o.some((y,k)=>k!==i&&y.d<x.d-.001&&kmTo(y.s.ll,x.s.ll)<.45))}
/* --- peces de la interfície --- */
const lnChip=l=>{const c=l.c,lum=(parseInt(c.slice(0,2),16)*3+parseInt(c.slice(2,4),16)*6+parseInt(c.slice(4),16))/10;return`<span class="lnc" style="background:#${c};color:${lum>150?'#0f1d26':'#fff'}">${esc(l.id)}</span>`};
const inBus=(li,k)=>(TR.ln[li].av||[]).some(([i,j,q])=>q==='bus'&&k>=i&&k<j);
const stLines=s=>[...new Map(s.ln.filter(([li,k])=>!inBus(li,k)).map(([li])=>[TR.ln[li].id,TR.ln[li]])).values()];
const freqT=f=>t(f<=20?'tr_f1':f<=35?'tr_f2':f<=75?'tr_f3':'tr_f4');
const legDir=g=>{const l=TR.ln[g.l];return TR.st[l.s[g.b>g.a?l.s.length-1:0]].n};
const legSt=g=>{const l=TR.ln[g.l],o=[];for(let i=g.a;;i+=g.b>g.a?1:-1){o.push(TR.st[l.s[i]]);if(i===g.b)break}return o};
const legsHtml=L=>L.map(g=>lnChip(TR.ln[g.l])).join('<i>›</i>');
const trMin=m=>fmtMin(m/60);
/* --- estat: dins del planificador, plan.mode='tren' --- */
plan.mode='bici';plan.tp=store.get('tp',1);plan.tk=store.get('tk',25);plan.tdn=store.get('tdn',true);
let trSeq=0;const trLeg=(p,q)=>motor({type:'route',pts:[p,q],prof:plan.prof,opt:plan.opt,quick:1});
function trClear(){trSeq++;plan.tl&&plan.tl.remove();plan.tl=null}
/* tenim els carrers d'aquest tram? Si no, el calcula BRouter, un servei gratuït: només ho demanem per a l'opció triada */
const trOwn=(ix,p,q)=>!ix.parcial||[p,q,[(p[0]+q[0])/2,(p[1]+q[1])/2]].every(z=>ix.ple.has(Math.floor(z[0]/PT)+'_'+Math.floor(z[1]/PT)));
async function trCalc(c,force,live,step){const ix=await xIndex(),L=[['ra',plan.a.ll,c.a.ll,c.da],['rb',c.b.ll,plan.b.ll,c.db]];if(c.mid)L.push(['rm',c.mid.u.ll,c.mid.v.ll,c.mid.d]);c.lazy=0;let km=0,h=0;plan.tw=c;
  for(const[k,p,q,d]of L){if(d<.12){c[k]=null;continue}if(c[k]===undefined){if(!force&&!trOwn(ix,p,q))c.lazy=1;else{const R=await trLeg(p,q).catch(()=>null);if(!live())return;if(R){c[k]=R;step&&step()}else c.lazy=2}}const R=c[k];km+=R?R.dist/1000:d*1.32;h+=R?rT(R.time):bikeMin(d)/60}
  if(plan.tw===c)plan.tw=null;c.bk=km*1000;c.t=h*60+c.tr.t+(c.mid?c.mid.tr.t+Math.min(30,c.mid.tr.legs[0].f/2):0)+5}
async function runTren(){const seq=++trSeq;planSeq++;plan.res=null;plan.err=null;plan.layer&&plan.layer.remove();plan.layer=null;plan.stg&&plan.stg.remove();plan.stg=null;plan.tl&&plan.tl.remove();plan.tl=null;plan.tc=null;plan.ti=null;plan.ts=0;
  if(!plan.a){plan.busy=false;renderPlan();return}plan.busy=true;renderPlan();
  try{await trLoad()}catch(e){if(seq===trSeq){plan.busy=false;plan.err='net';renderPlan()}return}if(seq!==trSeq)return;
  if(plan.b){let C=trCombos(plan.a.ll,plan.b.ll,plan.tp);plan.tfar=0;for(let p=plan.tp+1;!C.length&&p<=2;p++){C=trCombos(plan.a.ll,plan.b.ll,p);plan.tfar=1}if(!C.length){C=trCombos(plan.a.ll,plan.b.ll,2,65);plan.tfar=1}plan.tc=C;plan.busy=false;if(!C.length){renderPlan();return}renderPlan();
    drawTren();trShow();for(const c of C){await trCalc(c,c===C[0],()=>seq===trSeq,()=>{if(c===C[plan.ts]){renderPlan();drawTren(1)}});if(seq!==trSeq)return;const sel=C[plan.ts];renderPlan();if(c===sel)drawTren(1)}
    const s0=C[plan.ts],P=TPREF[plan.tp];const good=C.slice();{good.sort((x,y)=>(x.t+x.bk/1000*(P.w-1)*3.5)-(y.t+y.bk/1000*(P.w-1)*3.5));plan.tc=good;plan.ts=Math.max(0,plan.tPick?good.indexOf(s0):0)}plan.tPick=0;const nw=plan.tc[plan.ts];nw!==s0?trPick(plan.ts,1):renderPlan();trShow()}
  else{const I=trIdeas(plan.a.ll,plan.tk,plan.tdn);plan.ti=I;plan.busy=false;plan.ts=-1;renderPlan();if(!I.length)return;const ix=await xIndex();let ext=0;
    /* primer les que tenim amb carrers propis; BRouter, com a molt per a dues, per no abusar d'un servei gratuït */
    const own=x=>trOwn(ix,x.s.ll,plan.a.ll);
    for(const x of I.slice().sort((p,q)=>own(q)-own(p))){if(!own(x)&&++ext>2){x.ok=false;continue}const R=await trLeg(x.s.ll,plan.a.ll).catch(()=>null);if(seq!==trSeq)return;if(R&&R.dist>plan.tk*600&&R.dist<plan.tk*1750){x.R=R;x.ok=true;x.q=(R.by.cyc+R.by.pac+R.by.calm)/R.dist}else x.ok=false;
      plan.ti=I.filter(y=>y.ok!==false).sort((p,q)=>(q.ok?1:0)-(p.ok?1:0)||trRank(q)-trRank(p));renderPlan()}
    plan.ti=plan.ti.filter(y=>y.ok).slice(0,5);renderPlan();if(plan.ti.length)trPick(0,1);trShow()}}
/* al mòbil, deixa la primera opció a la vista sota el mapa; i posa nom als punts triats al mapa */
function trShow(){const b=$('#pbody'),o=$('#plout');if(innerWidth<=760&&b&&o&&b.scrollTop<40&&!b.contains(document.activeElement))b.scrollTop+=o.getBoundingClientRect().top-b.getBoundingClientRect().top-6;
  ['a','b'].forEach(w=>{const p=plan[w];if(p&&!p.label)nameFor(p.ll).then(n=>{if(plan[w]===p){p.label=n;fillInputs();if(plan.mode==='tren')renderPlan()}})})}
const trRank=x=>x.R?x.q*60+(x.R.by.cyc+x.R.by.pac)/x.R.dist*40-(x.R.up||0)/plan.tk*(plan.tdn?.9:.3)-x.r.c*.22-Math.abs(x.R.dist/1000-plan.tk)/plan.tk*25-(x.R.fast||0)/200:-99;
function trPick(i,quiet){plan.ts=i;renderPlan();drawTren();const c=plan.tc&&plan.tc[i],sq=trSeq;if(c&&c.lazy)trCalc(c,true,()=>sq===trSeq,()=>{if(plan.tc[plan.ts]===c){renderPlan();drawTren(1)}}).then(()=>{if(sq===trSeq){renderPlan();if(plan.tc[plan.ts]===c)drawTren(1)}});if(!quiet){plan.tPick=1;if(innerWidth<=760)sheet('mid')}}
const allL=c=>c.tr.legs.concat(c.mid?c.mid.tr.legs:[]);
const bikeLayer=R=>[L.polyline(R.pts,{pane:'top',color:css('--ink'),weight:10,opacity:.85,interactive:false,lineCap:'round',lineJoin:'round'}),L.polyline(R.pts,{pane:'top',color:css('--land'),weight:7,interactive:false}),...R.segs.map(s=>L.polyline(s.ll,{pane:'top',color:css(GCOL[s.g]),weight:5.5,interactive:false,lineCap:'round',dashArray:s.g==='walk'?'2 9':null}))];
const railLayer=legs=>legs.flatMap(g=>{const p=legSt(g).map(s=>s.ll),c='#'+TR.ln[g.l].c;return[L.polyline(p,{pane:'top',color:css('--panel'),weight:9,opacity:.9,interactive:false}),L.polyline(p,{pane:'top',color:c,weight:5,interactive:false}),L.polyline(p,{pane:'top',color:css('--panel'),weight:2,dashArray:'3 9',interactive:false})]});
const stMark=(s,txt)=>L.marker(s.ll,{pane:'top',interactive:false,icon:L.divIcon({className:'',html:`<div class="stgm">🚆 ${esc(txt||s.n)}</div>`,iconSize:[0,24],iconAnchor:[14,12]})});
function drawTren(nofit){plan.tl&&plan.tl.remove();plan.tl=null;const o=[];let box=[];
  if(plan.tc&&plan.tc[plan.ts]){const c=plan.tc[plan.ts];const LG=allL(c);o.push(...railLayer(LG));[c.ra,c.rm,c.rb].forEach(R=>{if(R){o.push(...bikeLayer(R));box.push(...R.pts)}});o.push(stMark(c.a),stMark(c.b));if(c.mid)o.push(stMark(c.mid.u),stMark(c.mid.v));box.push(plan.a.ll,plan.b.ll);LG.forEach(g=>legSt(g).forEach(s=>box.push(s.ll)))}
  else if(plan.ti&&plan.ti[plan.ts]){const x=plan.ti[plan.ts];o.push(...railLayer(x.r.legs));if(x.R){o.push(...bikeLayer(x.R));box.push(...x.R.pts)}o.push(stMark(x.from),stMark(x.s))}
  if(!o.length)return;plan.tl=L.layerGroup(o).addTo(map);Object.values(plan.mk).forEach(m=>m.setZIndexOffset(1000));if(box.length&&!nofit)fit(L.latLngBounds(box))}
/* --- panell --- */
const trWarn=(legs,ops)=>{const w=[...new Set(legs.flatMap(g=>trNote(TR.ln[g.l],g.a,g.b)))];const low=legs.some(g=>g.f>75);return w.map(x=>`<p class="note warn">⚠️ ${esc(x)}</p>`).join('')+(low?`<p class="note">🕐 ${esc(t('tr_low'))}</p>`:'')};
const trRules=legs=>{const op=new Set(legs.map(g=>TR.ln[g.l].op));return`<p class="hint sm" style="margin-top:12px">🚲 ${esc([op.has('renfe')?t('tr_rr'):'',op.has('fgc')?t('tr_rf'):''].filter(Boolean).join(' '))}</p><div class="cta2">${op.has('renfe')?`<a class="btn ghost" href="${LINK.renfe}" target="_blank" rel="noopener">${esc(t('tr_tt'))} Rodalies</a>`:''}${op.has('fgc')?`<a class="btn ghost" href="${LINK.fgc}" target="_blank" rel="noopener">${esc(t('tr_tt'))} FGC</a>`:''}</div>`};
const tlTrain=legs=>legs.map((g,i)=>{const l=TR.ln[g.l],S=legSt(g);return`<li class="tl-r" style="--c:#${l.c}"><span class="tn">🚆</span><span><b>${esc(S[0].n)} → ${esc(S[S.length-1].n)}</b><small>${lnChip(l)} ${esc(t('tr_dir',{s:legDir(g)}))} · ${esc(t(S.length===2?'tr_stop1':'tr_stops',{n:S.length-1}))} · ${esc(freqT(g.f))}</small></span><span class="k">~${trMin(g.t)}</span></li>${i<legs.length-1?`<li class="tl-x"><span class="tn">⇄</span><span>${esc(t('tr_change'))}</span><span></span></li>`:''}`}).join('');
const tlBike=(R,from,to,k,d)=>!R&&d>.12?`<li class="tl-b"><span class="tn">🚲</span><span><b>${esc(from)} → ${esc(to)}</b><small>~${fmt1(d*1.32)} km${plan.tw&&plan.tw===(plan.tc||[])[plan.ts]?' · '+esc(t('tr_calc')):''}</small></span><span class="k">~${trMin(bikeMin(d))}</span></li>`:R?`<li class="tl-b"><span class="tn">🚲</span><span><b>${esc(from)} → ${esc(to)}</b><small>${fmtD(R.dist)}${R.up!=null?` · ↑ ${fmt(Math.round(R.up/5)*5)} m`:''} · ${esc(t('tr_quiet',{p:Math.round((R.by.cyc+R.by.pac+R.by.calm)/R.dist*100)}))}</small><button class="chip" data-nav="${k}">${esc(t('tr_open'))}</button></span><span class="k">${fmtMin(rT(R.time))}</span></li>`:'';
function renderTren(o){const name=p=>p&&p.label?p.label.split(' · ')[0]:t('pl_point');
  const seg=(id,cur,L)=>`<div class="seg full sm" id="${id}">${L.map(([v,l])=>`<button data-v="${v}" aria-pressed="${cur===v}">${esc(l)}</button>`).join('')}</div>`;
  if(plan.busy){o.innerHTML=`<div class="plbusy"><p class="hint">${esc(t('tr_busy'))}</p></div>`;return}
  if(plan.err){o.innerHTML=`<p class="note" role="alert">${esc(t('pl_e_net'))}</p>`;return}
  const sm=$('#plsum');if(sm)sm.textContent=t('tr_t');
  if(!plan.a){o.innerHTML=`<div class="plintro"><p class="hint">${esc(t('tr_intro'))}</p><button class="btn pink plgo" id="trme"><svg><use href="#i-loc"/></svg>${esc(t('pl_fromme'))}</button>${trCurated()}</div>`;$('#trme').onclick=()=>locate(ll=>setPoint('a',ll,t('pl_mypos')));bindItems(o);return}
  if(!plan.b){const I=plan.ti||[];
    o.innerHTML=`<div class="sech" style="margin-top:14px"><h3>${esc(t('tr_idea'))}</h3></div><p class="hint">${esc(t('tr_idea_p'))}</p>${seg('trk',plan.tk,[[15,'15 km'],[25,'25 km'],[40,'40 km'],[60,'60 km']])}<button class="chip trdn" id="trdn" aria-pressed="${plan.tdn}"><span aria-hidden="true">⬇️</span> ${esc(t('tr_down'))}</button>
     <div class="tropts">${I.map((x,i)=>x.ok?`<button class="tropt" data-i="${i}" aria-pressed="${plan.ts===i}"><span class="h"><b>${esc(x.s.n)}</b><b>${fmtD(x.R.dist)}</b></span><span class="lg">${legsHtml(x.r.legs)} ~${trMin(x.r.t)}<i>›</i>🚲 ${fmtMin(rT(x.R.time))}</span><small>${x.R.up!=null?`↑ ${fmt(Math.round(x.R.up/10)*10)} m · ↓ ${fmt(Math.round((x.R.dn||0)/10)*10)} m · `:''}${esc(t('tr_quiet',{p:Math.round(x.q*100)}))}</small></button>`:`<div class="tropt sk"><span class="h"><b>${esc(x.s.n)}</b></span><small>${esc(t('tr_calc'))}</small></div>`).join('')||`<p class="note">${esc(t('tr_none_i'))}</p>`}</div>
     ${plan.ti&&plan.ti[plan.ts]&&plan.ti[plan.ts].R?(x=>`<ol class="trtl">${x.da>.12?`<li class="tl-b"><span class="tn">🚲</span><span><b>${esc(name(plan.a))} → ${esc(x.from.n)}</b><small>~${fmt1(x.da*1.32)} km</small></span><span class="k">~${trMin(bikeMin(x.da))}</span></li>`:''}${tlTrain(x.r.legs)}${tlBike(x.R,x.s.n,name(plan.a),'i')}</ol>${trWarn(x.r.legs)}${trRules(x.r.legs)}`)(plan.ti[plan.ts]):''}${trCurated()}`;
    $('#trk').querySelectorAll('button').forEach(b=>b.onclick=()=>{plan.tk=+b.dataset.v;store.set('tk',plan.tk);runTren()});$('#trdn').onclick=()=>{plan.tdn=!plan.tdn;store.set('tdn',plan.tdn);runTren()};
    o.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>trPick(+b.dataset.i));o.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{const x=plan.ti[plan.ts];trOpen({ll:x.s.ll,label:x.s.n},plan.a)});bindItems(o);return}
  const C=plan.tc||[],only=kmTo(plan.a.ll,plan.b.ll)*1.3;
  o.innerHTML=`${seg('trp',plan.tp,[[0,t('tr_p0')],[1,t('tr_p1')],[2,t('tr_p2')]])}
   ${plan.tfar&&C.length?`<p class="note">${esc(t('tr_far'))}</p>`:''}${C.length?`<div class="tropts">${C.map((c,i)=>`<button class="tropt" data-i="${i}" aria-pressed="${plan.ts===i}"><span class="h"><b>~${trMin(c.t)}</b><b>🚲 ${c.bk!=null?fmtD(c.bk):'~'+fmt1((c.da+c.db+(c.mid?c.mid.d:0))*1.32)+' km'}</b></span><span class="lg">${c.da>.12?'🚲<i>›</i>':''}${legsHtml(c.tr.legs)}${c.mid?`<i>›</i>🚲<i>›</i>${legsHtml(c.mid.tr.legs)}`:''}${c.db>.12?'<i>›</i>🚲':''}</span><small>${esc(c.a.n)} → ${esc(c.b.n)}</small></button>`).join('')}</div>`:`<p class="note">${esc(t('tr_none'))}</p>`}
   ${C[plan.ts]?(c=>`<ol class="trtl">${tlBike(c.ra,name(plan.a),c.a.n,'a',c.da)}${tlTrain(c.tr.legs)}${c.mid?tlBike(c.rm,c.mid.u.n,c.mid.v.n,'m',c.mid.d)+tlTrain(c.mid.tr.legs):''}${tlBike(c.rb,c.b.n,name(plan.b),'b',c.db)}</ol>${trWarn(allL(c))}<p class="hint sm" style="margin-top:10px">${esc(t('tr_approx'))}</p>${trRules(allL(c))}<div class="cta2"><button class="btn ghost" id="trsh"><svg><use href="#i-share"/></svg>${esc(t('p_share'))}</button><button class="btn ghost" id="trback">${ARROWS}${esc(t('pl_return'))}</button></div>`)(C[plan.ts]):''}
   <button class="btn ghost" id="tronly" style="width:100%;margin-top:10px">🚲 ${esc(t('tr_only',{k:fmt(Math.round(only))}))}</button>`;
  $('#trp').querySelectorAll('button').forEach(b=>b.onclick=()=>{plan.tp=+b.dataset.v;store.set('tp',plan.tp);runTren()});o.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>trPick(+b.dataset.i));
  o.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{const c=C[plan.ts];b.dataset.nav==='m'?trOpen({ll:c.mid.u.ll,label:c.mid.u.n},{ll:c.mid.v.ll,label:c.mid.v.n}):b.dataset.nav==='a'?trOpen(plan.a,{ll:c.a.ll,label:c.a.n}):trOpen({ll:c.b.ll,label:c.b.n},plan.b)});
  $('#tronly').onclick=()=>setPM('bici');$('#trback')&&($('#trback').onclick=()=>$('#plsw').click());
  $('#trsh')&&($('#trsh').onclick=async()=>{const u=location.href.split('#')[0]+'#'+planHash();try{if(navigator.share&&window.self===window.top){await navigator.share({title:'Rodem',url:u});return}await navigator.clipboard.writeText(u);toast(t('p_copied'))}catch(e){if(!e||e.name!=='AbortError')toast(u)}})}
const trOpen=(a,b)=>{plan.mode='bici';trClear();plan.a={...a};plan.b={...b};plan.vs=[];plan.loop=null;plan.res=null;location.hash=planHash()};
/* rutes de tren + bici ja fetes, les més properes primer */
function trCurated(){const R=D.routes.filter(r=>r.kind==='tren');if(!R.length)return'';const p=plan.a?plan.a.ll:null;const st=r=>{const s=r.segs[0].p;return[s[1]/1e5,s[0]/1e5]};const l=p?R.slice().sort((a,b)=>kmTo(p,st(a))-kmTo(p,st(b))):R;
  return`<div class="sech"><h3>${esc(t('tr_made'))}</h3><span class="hint">${R.length}</span></div><div class="rlist">${l.slice(0,plan.a?6:R.length).map(itemHtml).join('')}</div>`}
function setPM(m){if(plan.mode===m)return;plan.mode=m;trClear();plan.res=null;plan.err=null;plan.busy=false;plan.layer&&plan.layer.remove();plan.layer=null;if(m==='tren'){plan.vs=[];plan.loop=null;Object.keys(plan.mk).forEach(k=>{if(k!=='a'&&k!=='b'){plan.mk[k].remove();delete plan.mk[k]}})}saveHash();showPlan();runPlan()}
/* dins d'una ruta normal: tornar en tren i estacions per on passa */
async function trForRoute(R){const el=$('#pltr');if(!el||plan.loop||!plan.a||!plan.b||R.dist<7000)return;try{await trLoad()}catch(e){return}if(plan.res!==R)return;
  const C=trCombos(plan.b.ll,plan.a.ll,0).filter(c=>c.da+c.db<7&&!c.mid);const al=R.dist>12000?trAlong(R.pts,R.cum):[];const c=C[0];if(!c&&al.length<2)return;
  el.innerHTML=`${c?`<div class="sech"><h3>${esc(t('tr_ret'))}</h3></div><button class="tropt" id="trret"><span class="h"><b>${esc(c.a.n)} → ${esc(c.b.n)}</b><b>~${trMin(c.t)}</b></span><span class="lg">🚲 ${fmt1(c.da*1.32)} km<i>›</i>${legsHtml(c.tr.legs)}<i>›</i>🚲 ${fmt1(c.db*1.32)} km</span><small>${esc(freqT(Math.max(...c.tr.legs.map(g=>g.f))))}</small></button>`:''}
   ${al.length>1?`<div class="sech"><h3>${esc(t('tr_along'))}</h3><span class="hint">${al.length}</span></div><p class="hint sm">${esc(t('tr_along_p'))}</p><div class="pltw">${al.map((x,i)=>`<button data-st="${i}">${esc(x.s.n)}<small>km ${fmt(Math.round(x.x/1000))} · ${stLines(x.s).slice(0,3).map(l=>l.id).join(' ')}</small></button>`).join('')}</div>`:''}`;
  $('#trret')&&($('#trret').onclick=()=>{const a=plan.a;plan.a=plan.b;plan.b=a;plan.vs=[];plan.res=null;plan.mode='tren';plan.tp=0;clearPlan();location.hash=planHash()});
  el.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{const x=al[+b.dataset.st];map.setView(x.s.ll,15);showHi(x.s.ll);if(innerWidth<=760)sheet('peek')})}
/* capa d'estacions al mapa */
let trLy=null;function drawStations(){const pk=()=>app.view.v==='plan'&&plan.mode==='tren'&&!(plan.a&&plan.b),want=()=>app.layers.tren||pk()&&!plan.a,on=app.ready&&map&&want()&&map.getZoom()>=8.5;if(!on){trLy&&trLy.remove();trLy=null;return}
  trLoad().then(()=>{if(!want())return;const b=map.getBounds().pad(.1),z=map.getZoom();trLy&&trLy.remove();const S=TR.st.filter(s=>b.contains(s.ll));trLy=L.layerGroup(S.map(s=>{const big=z>=13,m=L.marker(s.ll,{pane:'top',keyboard:false,title:s.n,icon:L.divIcon({className:'',html:big?`<div class="stm big">🚆 ${esc(s.n.replace('Barcelona ',''))}</div>`:`<div class="stm" style="background:#${TR.ln[s.ln[0][0]].c}"></div>`,iconSize:big?[0,24]:[14,14],iconAnchor:big?[12,12]:[7,7]})});m.on('click',e=>{e.originalEvent&&(e.originalEvent._hit=true);L.DomEvent.stop(e);if(pk())setPoint(plan.a?'b':'a',s.ll,s.n);else location.hash=llocHash({ll:s.ll,lbl:s.n,sub:t('ck_estacio')})});return m})).addTo(map)}).catch(()=>{})}
/* fitxa d'una estació: línies i on arriben */
async function trCard(ll){const el=$('#llst');if(!el)return;try{await trLoad()}catch(e){return}const n=nearSt(ll,.25,1)[0]||TR.st.map(s=>({s,d:kmTo(s.ll,ll)})).filter(x=>x.d<.25)[0];if(!n||!document.contains(el))return;const s=n.s,B=trFrom(s.i),L0=stLines(s);
  const G=['Barcelona Sants','Girona','Tarragona','Lleida Pirineus','Manresa','Vic','Figueres','Reus','Sitges','Mataró','Terrassa Estació del Nord'].map(x=>TR.st.find(q=>q.n===x)).filter(q=>q&&q!==s&&B[q.i]&&kmTo(q.ll,s.ll)>4).map(q=>({q,r:B[q.i]})).sort((a,b)=>a.r.c-b.r.c).slice(0,4);
  const av=[...new Set(s.ln.flatMap(([li,k])=>(TR.ln[li].av||[]).filter(([i,j])=>k>=i&&k<=j).map(x=>x[3][lang])))];
  el.innerHTML=`<div class="stl">${L0.map(l=>lnChip(l)).join(' ')}</div>${av.map(x=>`<p class="note warn">⚠️ ${esc(x)}</p>`).join('')}<button class="btn ghost" id="trhere" style="width:100%;margin-top:10px">🚆 ${esc(t('tr_ideas_here'))}</button>${G.length?`<div class="sech"><h3>${esc(t('tr_reach'))}</h3></div>${G.map(({q,r})=>`<div class="mrow st"><span>${esc(q.n)}<small>${legsHtml(r.legs)}</small></span><span class="k">~${trMin(r.t)}</span></div>`).join('')}`:''}`;
  $('#trhere').onclick=()=>{plan.mode='tren';plan.a={ll:s.ll,label:s.n};plan.b=null;plan.vs=[];plan.loop=null;plan.res=null;location.hash=planHash()}}
/* estacions a prop d'una gran ruta o via verda */
async function trOnRoute(r){try{await trLoad()}catch(e){return}const el=$('#rst');if(!el||app.view.id!==r.id)return;if(!r._st){const p=r.lines.flat(),c=[0];for(let i=1;i<p.length;i++)c.push(c[i-1]+kmTo(p[i-1],p[i])*1000);const A=trAlong(p,c,1.6),gap=A.length>16?4000:0;r._st=A.filter((x,i)=>{if(i&&x.x-(A._l||0)<gap)return false;A._l=x.x;return true})}const S=r._st;if(!S.length)return;
  el.innerHTML=`<div class="sech"><h3>${esc(t('tr_st_r'))}</h3><span class="hint">${S.length}</span></div><p class="hint sm">${esc(t('tr_st_rp'))}</p><div class="pltw">${S.map((x,i)=>`<button data-st2="${i}">${esc(x.s.n)}<small>km ${fmt(Math.round(x.x/1000))} · ${stLines(x.s).slice(0,3).map(l=>l.id).join(' ')}</small></button>`).join('')}</div>`;
  el.querySelectorAll('[data-st2]').forEach(b=>b.onclick=()=>{const s=S[+b.dataset.st2].s;location.hash=llocHash({ll:s.ll,lbl:s.n,sub:t('ck_estacio')})})}
