{
/*I18N*/
let lang='ca';try{const qs=new URLSearchParams(location.search).get('lang')||window.RODEM_LANG;const s=T[qs]?qs:localStorage.getItem('rodem_lang');if(T[s])lang=s;else if(/^es/.test(navigator.language))lang='es';else if(/^en/.test(navigator.language))lang='en'}catch(e){}
const t=(k,v)=>{let s=T[lang][k]??T.ca[k]??k;if(v)for(const x in v)s=s.split('{'+x+'}').join(v[x]);return s};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LOC=()=>lang==='en'?'en-GB':lang==='es'?'es-ES':'ca-ES';
const fmt=(n,d=0)=>Number(n).toLocaleString(LOC(),{maximumFractionDigits:d,minimumFractionDigits:0});
const fmt1=n=>Number(n).toLocaleString(LOC(),{maximumFractionDigits:n<10?1:0});
const norm=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[’'·.,-]/g,' ').replace(/\s+/g,' ').trim();
const $=s=>document.querySelector(s);
const dec=a=>{const o=[];let x=0,y=0;for(let i=0;i<a.length;i+=2){x+=a[i];y+=a[i+1];o.push([y/1e5,x/1e5])}return o};
const PROVN={B:'Barcelona',G:'Girona',L:'Lleida',T:'Tarragona'};
let D,G,S,OSM=null,COMF,MUNF,MUN=[];
const store={get(k,d){try{return JSON.parse(localStorage.getItem('rodem_'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('rodem_'+k,JSON.stringify(v))}catch(e){}}};
let pace=store.get('pace',1),saved=store.get('saved',[]);
const PACES=[[12,400],[16,600],[22,900]];
const hoursFor=(km,g)=>km/PACES[pace][0]+(g||0)/PACES[pace][1];
const fmtH=h=>{if(h>=9){const d=Math.ceil(h/5);return`${fmt(Math.round(h))} h · ${d} ${t('days')}`}const m5=Math.round(h*12)*5,hh=Math.floor(m5/60),mm=m5%60;return hh?`${hh} h${mm?' '+mm+' min':''}`:`${mm} min`};
/* colours: resolve css vars to real colours for canvas */
const _cs=document.createElement('span');_cs.style.display='none';document.body.appendChild(_cs);
const css=v=>{_cs.style.color='var('+v+')';return getComputedStyle(_cs).color};
/* metrics for municipalities */
const MET={km:{i:5,br:[1,5,10,25,50],u:'u_km'},h:{i:9,br:[0.1,0.25,0.5,1,2],u:'u_h'},d:{i:10,br:[0.05,0.15,0.4,1,2],u:'u_d'}};
let metric=store.get('metric','km');
const cls=(v,br)=>{if(!v)return 0;let c=1;for(const b of br)if(v>=b)c++;return Math.min(c,5)};
const QV=['--q0','--q1','--q2','--q3','--q4','--q5'];

/* ---------- textos ---------- */
const fmtD8=s=>new Date(s+'T12:00:00').toLocaleDateString(LOC(),{day:'numeric',month:'long',year:'numeric'});
const fmtMY=s=>new Date(s+'T12:00:00').toLocaleDateString(LOC(),{month:'long',year:'numeric'});
const D8_TRACES='/*OSM_DATE*/';   // l'omple build_html.py amb la data d'osm.json
function applyLang(){
  document.documentElement.lang=lang;
  document.querySelectorAll('[aria-label]').forEach(e=>{const k=e._al||(AR_CA(e.getAttribute('aria-label')));if(!k)return;e._al=k;e.setAttribute('aria-label',lang==='ca'?k:AR[k][lang==='es'?0:1])});
  document.querySelectorAll('[data-i]').forEach(e=>{e.textContent=t(e.dataset.i)});
  document.querySelectorAll('.lang button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===lang));
  $('#hq').placeholder=t('ph_hero');document.querySelectorAll('[data-ip]').forEach(e=>e.placeholder=t(e.dataset.ip));document.querySelectorAll('[data-href-'+lang+']').forEach(e=>e.setAttribute('href',e.getAttribute('data-href-'+lang)));$('#q').placeholder=t('ph_app');$('#exq').placeholder=t('ex_ph');
  $('#faqlist').innerHTML=t('faq').map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  renderSteps();
  if(D){renderFigs();renderQuick();renderSort();renderFilter();renderCards();{const dd=$('#dades');if(dd&&!dd._rd){nearVis(dd,()=>{dd._rd=1;renderData()})}else renderData()}renderPhone();renderPhone2();renderPhone3();initLandingPlan();renderSources();if(app.ready){renderPop();refreshPanel();renderLegend();renderChips()}}
}
document.querySelectorAll('.lang button').forEach(b=>b.addEventListener('click',()=>{lang=b.dataset.l;store.set('lang',lang);try{localStorage.setItem('rodem_lang',lang)}catch(e){}applyLang()}));

/* ---------- nav ---------- */
addEventListener('scroll',()=>$('#nav').classList.toggle('scrolled',scrollY>40),{passive:true});
$('#menuBtn').onclick=()=>$('#drawer').classList.add('on');
$('#drawer').onclick=e=>{if(e.target.id==='drawer'||e.target.closest('a')||e.target.closest('#drawerX'))$('#drawer').classList.remove('on')};

/* ---------- carrega ---------- */
async function load(){
  const [d,g,s]=await Promise.all(['data.json','geo.topo.json','stats.json'].map(u=>fetch(u).then(r=>r.json())));
  D=d;G=g;S=s;COMF=topojson.feature(g,g.objects.com).features;MUNF=topojson.feature(g,g.objects.mun).features;
  MUN=S.mun.map((m,i)=>({i,n:m[0],c:m[1],p:m[2],pob:m[3],a:m[4],km:m[5],kmt:m[6],comp:m[7],trams:m[8],h:m[9],d:m[10],rk:m[11],rh:m[12],rh5:m[13],seg:m[14],car:m[15],cam:m[16],lit:m[17],pav:m[18],x:D.muns[i][2],y:D.muns[i][3],b:D.muns[i][4],nn:norm(m[0])}));
  D.routes.forEach(r=>{r.lines=r.segs.map(s=>dec(s.p));if(r.nm)Object.defineProperty(r,'name',{get:()=>r.nm[lang]})});
  applyLang();route();setTimeout(initReveal,50);
}

/* ---------- portada ---------- */
const CF=new Set(["Alta Ribagorça", "Anoia", "Cerdanya", "Conca de Barberà", "Garrotxa", "Noguera", "Osona", "Ribera d'Ebre", "Segarra", "Selva", "Terra Alta", "Val d'Aran"]);function cArt(nm,prep){const pl=nm==='Garrigues',f=CF.has(nm),v=/^[AEIOUÀÈÉÍÒÓÚH]/i.test(nm);if(prep==='a')return pl?'a les '+nm:v?'a l’'+nm:f?'a la '+nm:'al '+nm;if(prep==='de')return pl?'de les '+nm:v?'de l’'+nm:f?'de la '+nm:'del '+nm;return pl?'les '+nm:v?'l’'+nm:f?'la '+nm:'el '+nm}
function renderFigs(){
  const T_=S.tot;
  const F=[[T_.km,0,'',t('f_km')],[T_.nl,0,'',t('f_mun')],[D.totals.rutes,0,'',t('f_rut')],[T_.cov,1,' %',t('f_cov')]];
  $('#figs').innerHTML=F.map(([v,d,s,l])=>`<div><b data-v="${v}" data-d="${d}" data-s="${s}">${fmt(v,d)}${s}</b><span>${esc(l)}</span></div>`).join('');

}
function renderQuick(){
  const Q=[['bcn','var(--blue)','q_bcn',()=>openMunByName('Barcelona')],['fam','var(--green)','q_fam',()=>{rf='fam';renderFilter();renderCards();document.getElementById('rutes').scrollIntoView()}],['pir','var(--pink)','q_pir',()=>{location.hash='ruta-pirinexus'}],['gi','var(--blue)','q_gi',()=>openMunByName('Girona')]];
  $('#quick').innerHTML=Q.map(q=>`<button data-q="${q[0]}"><i style="background:${q[1]}"></i>${esc(t(q[2]))}</button>`).join('');
  $('#quick').querySelectorAll('button').forEach((b,i)=>b.onclick=Q[i][3]);
}
function openMunByName(n){const m=MUN.find(x=>x.n===n);if(m)location.hash='municipi-'+m.i}
function proj(b,W,H,pad){
  const k=Math.cos(((b[1]+b[3])/2)*Math.PI/180),sx=(b[2]-b[0])*k||1e-6,sy=(b[3]-b[1])||1e-6;
  const s=Math.min((W-pad*2)/sx,(H-pad*2)/sy),ox=(W-sx*s)/2,oy=(H-sy*s)/2;
  return(lon,lat)=>[ox+(lon-b[0])*k*s,oy+(b[3]-lat)*s];
}
const pathOf=(lines,P)=>lines.map(l=>'M'+l.map(p=>P(p[1],p[0]).map(v=>v.toFixed(1)).join(',')).join('L')).join('');
function polyPath(f,P){const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;return polys.map(pl=>pl.map(r=>'M'+r.map(c=>P(c[0],c[1]).map(v=>v.toFixed(1)).join(',')).join('L')+'Z').join('')).join('')}
const CATB=[0.15,40.5,3.35,42.9];
function drawHero(){
  const box=$('#heroFig');
  const draw=()=>{
    const W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
    const wide=W>700;const P0=proj(CATB,wide?W*0.96:W,H,wide?30:14);const P=wide?((x,y)=>{const p=P0(x,y);return[p[0]+W*0.04,p[1]]}):P0;
    const br=MET.km.br;const groups=[[],[],[],[],[],[]];
    MUNF.forEach((f,i)=>groups[cls(MUN[i].km,br)].push(polyPath(f,P)));
    const muns=groups.map((g,k)=>`<path d="${g.join('')}" fill="var(${QV[k]})" stroke="var(--land)" stroke-width=".5"/>`).join('');
    const coms=`<path d="${COMF.map(f=>polyPath(f,P)).join('')}" fill="none" stroke="var(--line2)" stroke-width="1"/>`;
    const rts=BASE().filter(r=>r.id!=='transcat-costa').map((r,i)=>`<path class="draw" style="--len:3000;animation-delay:${.2*i}s" d="${pathOf(r.lines,P)}" stroke="${r.kind!=='verda'?'var(--pink)':'var(--green)'}" stroke-width="${r.kind==='gran'?3:3.4}"/>`).join('');
    const call=[['Barcelona',2.17,41.39],['Girona',2.82,41.98],['Lleida',0.62,41.62],['Tarragona',1.25,41.12]].map(([n,x,y])=>{const p=P(x,y);const m=MUN.find(z=>z.n===n);return`<g class="fade" transform="translate(${p[0].toFixed(0)},${p[1].toFixed(0)})"><circle r="5" fill="var(--ink)" stroke="var(--land)" stroke-width="2"/><g transform="translate(10,-14)"><rect width="${(n.length*7.6+64).toFixed(0)}" height="28" rx="14" fill="var(--panel)" stroke="var(--line)"/><text x="12" y="19" font-size="13" font-weight="600" fill="var(--ink)">${esc(n)} <tspan fill="var(--blue)" font-weight="700">${fmt(m?m.km:0)} km</tspan></text></g></g>`}).join('');
    box.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img"><defs><filter id="sh" x="-5%" y="-5%" width="115%" height="115%"><feDropShadow dx="7" dy="8" stdDeviation="0" flood-color="#0f1d26" flood-opacity=".14"/></filter></defs><g filter="url(#sh)">${muns}</g>${coms}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${rts}</g>${W>420?call:''}</svg>`;
  };
  new ResizeObserver(draw).observe(box);
}
/* cercador general (portada i mapa): rutes, comarques, municipis, llocs, carrers i adreces, i «de X a Y» */
function searchFix(q){const n=cnorm(q);if(n.length<2)return[];const out=[];
  const up=x=>x[0].toUpperCase()+x.slice(1);const tr=parseTrip(q);if(tr)return[{k:'rt',lbl:up(tr[0])+' → '+up(tr[1]),sub:t('s_trip'),ic:'i-route',a:tr[0],b:tr[1],sc:-9}];
  D.routes.forEach(r=>{const m=cnorm(r.name);if(m.includes(n))out.push({k:'r',id:r.id,lbl:r.name,sub:`${t('r_route')} · ${fmt(r.kmcat)} km`,ic:'i-route',sc:m.startsWith(n)?-.2:.1})});
  Object.entries(D.coms).forEach(([k,c])=>{const m=cnorm(c.n);const x=m===n?-.4:m.startsWith(n)?.05:m.split(' ').some(w=>w.startsWith(n))?.3:null;if(x!=null)out.push({k:'c',id:k,lbl:c.n,sub:`${t('r_com')} · ${fmt(S.com[k].km)} km`,ic:'i-area',sc:x})});
  return out}
function bindSearch(inp,res,onpick){
  const TOP=innerWidth>760?10:8;let items=[],sel=-1,q='',st='fi';
  const view=a=>{if(parseTrip(q))a=[];const out=[...searchFix(q),...a.map(x=>x.k==='mun'?{...x,sub:x.sub+' · '+(MUN[x.mi].km?fmt1(MUN[x.mi].km)+' km '+t('s_lanes'):t('sc_none').toLowerCase())}:x)].map((x,i)=>({x,i,s:x.sc??(.5+i*.02)})).sort((a,b)=>a.s-b.s||a.i-b.i).map(o=>o.x).slice(0,TOP);
    if(!parseTrip(q)&&q.length>2&&out[0]&&out[0].ll)out.splice(Math.min(1,out.length),0,{k:'pl',lbl:t('s_plan',{q:out[0].lbl}),ic:'i-route',h:out[0]});return out};
  const draw=()=>{if(q.length<2){res.classList.remove('on');return}
    res.innerHTML=items.map((h,i)=>hitHtml(h,i,sel,q)).join('')+(st==='loc'?`<div class="srx"><i></i>${esc(t('s_more'))}</div>`:!items.length?`<div class="empty">${esc(t('r_none'))} <button type="button" class="lnk" data-pick>${esc(t('s_pick'))}</button></div>`:'');
    res.classList.add('on');res.querySelectorAll('button[data-i]').forEach(b=>b.onmousedown=e=>{e.preventDefault();go(items[+b.dataset.i])});const pk=res.querySelector('[data-pick]');pk&&(pk.onmousedown=e=>{e.preventDefault();close();inp.blur();location.hash='planifica';setTimeout(()=>{plan.pickNext='b';toast(t('pl_tapmap'));sheet('peek')},120)})};
  const close=()=>res.classList.remove('on');const go=h=>{close();inp.blur();onpick(h)};
  const live=cLive((a,s)=>{if(q.length<2)return;items=view(a);st=s;sel=-1;draw()});
  inp.setAttribute('autocapitalize','off');inp.setAttribute('spellcheck','false');
  inp.addEventListener('input',()=>{q=inp.value.trim();if(q.length<2){live('');close();return}live(q)});
  const enter=()=>{if(items.length&&(sel>=0||st==='fi')){go(items[Math.max(0,sel)]);return}const x=q||inp.value.trim();if(x.length<2)return;const tr=parseTrip(x);if(tr){go({k:'rt',a:tr[0],b:tr[1]});return}geoFirst(x).then(h=>h?go(h):toast(t('r_none')))};
  inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){sel=Math.min(items.length-1,sel+1);draw();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);draw();e.preventDefault()}else if(e.key==='Enter'){e.preventDefault();enter()}else if(e.key==='Escape')close()});
  inp.addEventListener('blur',()=>setTimeout(close,160));
  inp.addEventListener('focus',()=>{cIdx().catch(()=>{});if(q.length>1&&items.length)draw()});
  return enter;
}
const llocHash=h=>'lloc/'+h.ll.map(v=>v.toFixed(5)).join(',')+','+encodeURIComponent(h.lbl)+(h.sub?'/'+encodeURIComponent(h.sub):'');
function planTo(h){plan.b={ll:h.ll,label:h.lbl};plan.vs=[];plan.loop=null;plan.res=null;location.hash=planHash()}
const pickGo=h=>{if(h.k==='rt'){Promise.all([geoFirst(h.a),geoFirst(h.b)]).then(([a,b])=>{if(!a||!b)toast(t('pl_notfound'));plan.a=a?{ll:a.ll,label:a.lbl}:null;plan.b=b?{ll:b.ll,label:b.lbl}:null;plan.vs=[];plan.loop=null;plan.res=null;if(a||b)location.hash=planHash()});return}
  if(h.k==='pl'){settle(h.h).then(planTo);return}if(h.k==='r'||h.k==='c'){location.hash=(h.k==='r'?'ruta-':'comarca-')+h.id;return}if(h.k==='mun'){location.hash='municipi-'+h.mi;return}location.hash=llocHash(h)};
const heroGo=bindSearch($('#hq'),$('#hres'),pickGo);
$('#hform').onsubmit=e=>{e.preventDefault();heroGo()};
/* rutes: les grans i vies verdes (BASE) i les sortides des de Barcelona (kind bcn i tren) */
const BASE=()=>D.routes.filter(r=>r.kind==='gran'||r.kind==='verda');
let rf='all',so=store.get('sortides','bcn');
const RDIRS={ca:'rutes/',es:'es/rutas/',en:'en/routes/'};
function cardHtml(r){const x=r.kind==='tren'?`<p class="tl"><b>${esc(r.ln)}</b>${esc(t('so_from',{s:r.st}))}</p>`:'';
  return`<div class="card" data-r="${esc(r.id)}"><div class="mini">${r.kind==='bcn'||r.kind==='tren'?zoomMap(r):miniMap(r)}<span class="pill">${esc(r.nm?t('lv_'+r.level):t('k_'+r.kind)+' · '+t('lv_'+r.level))}</span></div><div class="body">
  <h3><a href="#ruta-${esc(r.id)}">${esc(r.name)}</a></h3>${r.nm?`<p class="ft">${esc(r.sub[lang])}</p>${x}${r.av?`<p class="av">${esc(t('so_av'))}</p>`:''}`:`<p class="ft">${esc(r.from)} → ${esc(r.to)}</p>`}<div class="spark">${spark(r)}</div>
  <div class="facts"><span><b>${fmt(r.kmcat)} km</b>${esc(t(r.nm?'so_km':'p_kmcat'))}</span>${r.gain!=null?`<span><b>${fmt(r.gain)} m</b>${esc(t('gain'))}</span>`:''}<span><b>${fmtH(hoursFor(r.kmcat,r.gain))}</b>${esc(t('time'))}</span>${r.safe?`<span><b>${r.safe} %</b>${esc(t('so_safe'))}</span>`:''}</div><a class="cfx noframe" href="${RDIRS[lang]}${esc(r.id)}.html">${esc(t('c_more'))} →</a></div></div>`}
function bindCards(box){box.querySelectorAll('.card').forEach(c=>{c.onclick=e=>{if(e.target.closest('a'))return;location.hash='ruta-'+c.dataset.r}})}
/* mapa de la targeta enquadrat a la ruta, amb els municipis i els carrils principals de fons */
function zoomMap(r,W=320,H=220){let b=[180,90,-180,-90];r.lines.flat().forEach(p=>{b=[Math.min(b[0],p[1]),Math.min(b[1],p[0]),Math.max(b[2],p[1]),Math.max(b[3],p[0])]});
  const m=Math.max((b[2]-b[0])*.12,(b[3]-b[1])*.12,.012);b=[b[0]-m,b[1]-m,b[2]+m,b[3]+m];const P=proj(b,W,H,22),q=[b[0]-.25,b[1]-.2,b[2]+.25,b[3]+.2];
  const mu=MUNF.filter((f,i)=>{const z=MUN[i].b;return z[0]<q[2]&&z[2]>q[0]&&z[1]<q[3]&&z[3]>q[1]}).map(f=>polyPath(f,P)).join('');const L0=r.lines[0],Z=r.lines[r.lines.length-1],a=P(L0[0][1],L0[0][0]),z=P(Z[Z.length-1][1],Z[Z.length-1][0]);const d=pathOf(r.lines,P);
  return`<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${mu}" fill="var(--land)" stroke="var(--line2)" stroke-width=".7"/><path d="${d}" fill="none" stroke="var(--land)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="var(--pink)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${a[0]}" cy="${a[1]}" r="6" fill="var(--green)" stroke="var(--land)" stroke-width="2.5"/><circle cx="${z[0]}" cy="${z[1]}" r="6" fill="var(--ink)" stroke="var(--land)" stroke-width="2.5"/></svg>`}
function renderSort(){const box=$('#sorts');if(!box)return;
  $('#sofilter').innerHTML=['bcn','tren'].map(k=>`<button data-s="${k}" aria-pressed="${so===k}">${k==='bcn'?'🚲':'🚆'} ${esc(t('so_'+k))}</button>`).join('');
  $('#sofilter').querySelectorAll('button').forEach(b=>b.onclick=()=>{so=b.dataset.s;store.set('sortides',so);renderSort();box.scrollLeft=0});
  box.innerHTML=D.routes.filter(r=>r.kind===so).map(cardHtml).join('');bindCards(box);
  $('#sonote').innerHTML=so==='tren'?`<a class="btn pink socta" href="#trenbici">🚆 ${esc(t('tr_cta'))}</a><b>${esc(t('so_rules'))}</b> ${esc(t('so_rules_p'))} <a href="https://rodalies.gencat.cat/${lang==='en'?'en':lang}/alteracions_del_servei/" target="_blank" rel="noopener">${esc(t('so_status'))}</a> · <a class="noframe" href="${({ca:'sortides-bici-barcelona.html',es:'es/excursiones-bici-barcelona.html',en:'en/bike-rides-from-barcelona.html'})[lang]}">${esc(t('so_all'))}</a>`:`${esc(t('so_calc'))} <a class="noframe" href="${({ca:'sortides-bici-barcelona.html',es:'es/excursiones-bici-barcelona.html',en:'en/bike-rides-from-barcelona.html'})[lang]}">${esc(t('so_all'))}</a>`}
const FILT={all:()=>true,fam:r=>r.kind==='verda'||r.level==='familia',tour:r=>r.kind==='gran',verda:r=>r.kind==='verda'};
function renderFilter(){
  $('#rfilter').innerHTML=[['all','f_all'],['fam','f_fam'],['tour','f_tour'],['verda','f_verda']].map(([k,l])=>`<button data-f="${k}" aria-pressed="${rf===k}">${esc(t(l))}</button>`).join('');
  $('#rfilter').querySelectorAll('button').forEach(b=>b.onclick=()=>{rf=b.dataset.f;renderFilter();renderCards()});
}
let CATPATH=null;
function catPath(P){return COMF.map(f=>polyPath(f,P)).join('')}
function miniMap(r,W=320,H=220){
  const P=proj(CATB,W,H,14);const c=r.kind!=='verda'?'var(--pink)':'var(--green)';
  let b=[180,90,-180,-90];r.lines.flat().forEach(p=>{b=[Math.min(b[0],p[1]),Math.min(b[1],p[0]),Math.max(b[2],p[1]),Math.max(b[3],p[0])]});
  return`<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${catPath(P)}" fill="var(--land)" stroke="var(--line)" stroke-width=".6"/><path d="${pathOf(r.lines,P)}" fill="none" stroke="var(--land)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="${pathOf(r.lines,P)}" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function thumb(r){const W=56,H=56;let b=[180,90,-180,-90];r.lines.flat().forEach(p=>{b=[Math.min(b[0],p[1]),Math.min(b[1],p[0]),Math.max(b[2],p[1]),Math.max(b[3],p[0])]});const P=proj(b,W,H,7);return`<svg viewBox="0 0 ${W} ${H}"><path d="${pathOf(r.lines,P)}" fill="none" stroke="${r.kind!=='verda'?'var(--pink)':'var(--green)'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
function spark(r,W=280,H=34){if(r.prof.length<3)return'';const xs=r.prof.map(p=>p[0]),ys=r.prof.map(p=>p[1]);const x1=xs[xs.length-1],y0=Math.min(...ys),y1=Math.max(...ys)||1;const X=v=>v/x1*W,Y=v=>H-2-(v-y0)/(y1-y0||1)*(H-4);const d=r.prof.map((p,i)=>(i?'L':'M')+X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join('');return`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}L${W},${H}L0,${H}Z" fill="color-mix(in srgb,var(--brown) 18%,transparent)"/><path d="${d}" fill="none" stroke="var(--brown)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`}
const comName=c=>D.coms[c]?.n||c;
const INFRAME=(()=>{try{return window.self!==window.top}catch(e){return true}})();if(INFRAME)document.documentElement.classList.add('inframe');
const slugOf=s=>String(s).replace(/’/g,"'").toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function renderCards(){
  const rs=BASE().filter(FILT[rf]);
  $('#cards').innerHTML=rs.map(cardHtml).join('');bindCards($('#cards'));
  const dots=$('#dots');dots.innerHTML=rs.map((_,i)=>`<i class="${i?'':'on'}"></i>`).join('');
  $('#cards').onscroll=()=>{const el=$('#cards');const i=Math.round(el.scrollLeft/(el.firstElementChild?.offsetWidth+14||1));dots.querySelectorAll('i').forEach((d,j)=>d.classList.toggle('on',j===i))};
}
/* dades */
let level='mun',exN=25,exSort='km',exProv='',exQ='';
function renderData(){
  const T_=S.tot;
  $('#dataLead').textContent=t('data_lead',{km:fmt(T_.km),nl:fmt(T_.nl),n:fmt(T_.n)});
  $('#metric').innerHTML=[['km','m_km'],['h','m_h'],['d','m_d']].map(([k,l])=>`<button data-m="${k}" aria-pressed="${metric===k}">${esc(t(l))}</button>`).join('');
  $('#metric').querySelectorAll('button').forEach(b=>b.onclick=()=>{metric=b.dataset.m;store.set('metric',metric);renderData();if(app.ready){restyleDens();renderLegend();renderPop()}});
  $('#level').innerHTML=[['mun','lv_mun'],['com','lv_com']].map(([k,l])=>`<button data-l="${k}" aria-pressed="${level===k}">${esc(t(l))}</button>`).join('');
  $('#level').querySelectorAll('button').forEach(b=>b.onclick=()=>{level=b.dataset.l;renderData()});
  lazyChoro();renderProvs();renderInsights();renderBands();renderExplorer();renderComTbl();
  $('#srcline').innerHTML=esc(t('src_line',{d:fmtD8(S.date),m:fmtMY(D8_TRACES)}))+' <a href="https://carrilbici.opendata.cat/metodologia">carrilbici.opendata.cat</a>';
  $('#munlist').innerHTML=MUN.map(m=>`<option value="${esc(m.n)}">`).join('');
}
function comMetric(c){const a=S.com[c];return metric==='km'?a.km:metric==='h'?a.h:a.d}
const COMBR={km:[5,15,40,80,150],h:[0.05,0.15,0.3,0.6,1],d:[0.005,0.02,0.05,0.1,0.3]};
let choroSeen=false;function lazyChoro(){if(choroSeen){drawChoro();return}const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();choroSeen=true;drawChoro()}},{rootMargin:'600px'});io.observe($('#choro'));drawScaleOnly()}
function drawScaleOnly(){const br=level==='mun'?MET[metric].br:COMBR[metric];$('#scale').innerHTML=`<span>${esc(t(MET[metric].u))}</span>`}
function drawChoro(){
  const box=$('#choro');
  const draw=()=>{
    const W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
    const P=proj(CATB,W,H,20);let svg='';
    if(level==='mun'){const br=MET[metric].br;svg=MUNF.map((f,i)=>`<path class="m" data-i="${i}" d="${polyPath(f,P)}" fill="var(${QV[cls(MUN[i][metric],br)]})" stroke="var(--land)" stroke-width=".5"/>`).join('')+`<path d="${COMF.map(f=>polyPath(f,P)).join('')}" fill="none" stroke="var(--ink)" stroke-opacity=".25" stroke-width=".8" pointer-events="none"/>`}
    else{const br=COMBR[metric];svg=COMF.map(f=>{const c=f.properties.c;return`<path class="m" data-c="${c}" d="${polyPath(f,P)}" fill="var(${QV[cls(comMetric(c),br)]})" stroke="var(--land)" stroke-width="1"/>`}).join('')}
    let s=box.querySelector('svg');if(!s){s=document.createElementNS('http://www.w3.org/2000/svg','svg');box.prepend(s)}
    s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.innerHTML=svg;
  };
  if(!box._ro){box._ro=new ResizeObserver(draw);box._ro.observe(box);
    const tip=$('#ctip');
    box.addEventListener('mousemove',e=>{const el=e.target.closest('path.m');if(!el){tip.style.display='none';return}
      const r=box.getBoundingClientRect();let html;
      if(el.dataset.i){const m=MUN[+el.dataset.i];html=`<b>${esc(m.n)}</b><span>${esc(comName(m.c))} · ${fmt(m.pob)} ${esc(t('p_pob'))}</span><div class="big">${m.km?fmt1(m.km)+' km':esc(t('sc_none'))}</div>${m.km?`<span>${fmt(m.h,2)} ${esc(t('u_h'))}</span>`:''}`}
      else{const c=el.dataset.c,a=S.com[c];html=`<b>${esc(a.nm)}</b><span>${a.nl}/${a.n} ${esc(t('p_mun'))}</span><div class="big">${fmt(a.km)} km</div><span>${fmt(a.h,2)} ${esc(t('u_h'))}</span>`}
      tip.innerHTML=html;tip.style.display='block';const x=e.clientX-r.left,y=e.clientY-r.top;tip.style.left=Math.min(r.width-tip.offsetWidth-10,x+14)+'px';tip.style.top=Math.max(10,Math.min(r.height-tip.offsetHeight-10,y+14))+'px'});
    box.addEventListener('mouseleave',()=>tip.style.display='none');
    box.addEventListener('click',e=>{const el=e.target.closest('path.m');if(!el)return;location.hash=el.dataset.i?'municipi-'+el.dataset.i:'comarca-'+el.dataset.c});
  }else draw();
  const br=level==='mun'?MET[metric].br:COMBR[metric];
  $('#scale').innerHTML=`<span>${esc(t(MET[metric].u))}</span><i style="background:var(--q0)"></i>${esc(t('sc_none'))}`+br.map((b,k)=>`<i style="background:var(${QV[k+1]})"></i>${k===0?'&lt;'+fmt(b,2):''}`).join('')+`≥${fmt(br[br.length-1],2)}`;
}
function renderProvs(){
  const order=['Barcelona','Girona','Tarragona','Lleida'];const mx=Math.max(...order.map(p=>S.prov[p].h));
  $('#provs').innerHTML=order.map(p=>{const a=S.prov[p];return`<button class="prov" data-p="${esc(p)}"><h3>${esc(p)}</h3><span class="k">${fmt(a.km)} <small>km</small></span>
  <div class="meta"><span><b>${a.nl}</b>/${a.n} ${esc(t('p_mun'))}</span><span><b>${fmt(a.h,2)}</b> ${esc(t('p_per'))}</span><span><b>${fmt(a.cov,0)} %</b> ${esc(t('p_cov'))}</span></div>
  <div class="pbar" title="${fmt(a.h,2)} ${esc(t('p_per'))}"><i style="width:${a.h/mx*100}%"></i></div></button>`}).join('');
  $('#provs').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{location.hash='provincia-'+slugOf(b.dataset.p)});
}
function renderInsights(){
  const T_=S.tot,P=S.prov;const big=MUN.filter(m=>m.pob>=20000).sort((a,b)=>b.h-a.h)[0];
  const zc=Object.values(S.com).filter(c=>c.km===0).map(c=>c.nm);const b0=T_.big0.map(i=>MUN[i]);
  const L=[[fmt(T_.top10,0)+' %',t('ins1',{bcn:fmt(T_.bcn_share,0)+' %'})],[fmt(T_.cov,1)+' %',t('ins2',{n0:fmt(T_.n-T_.nl)})],['Girona',t('ins3',{h:fmt(P.Girona.h,2)})],
   [String(zc.length),t('ins4',{list:zc.join(', ')})],[big.n,t('ins5',{h:fmt(big.h,2)})],[b0[0].n,t('ins6',{pob:fmt(b0[0].pob),list:b0.slice(1,4).map(m=>m.n).join(', ')})]];
  $('#insights').innerHTML=L.map(([b,p])=>`<div class="ins"><b>${esc(b)}</b><p>${esc(p)}</p></div>`).join('');
}
function renderBands(){
  const B=S.tot.bands,mx=Math.max(...B.map(b=>b[5]));
  const lab=b=>b[1]>1e8?`+${fmt(b[0])}`:b[0]===0?`< ${fmt(b[1])}`:`${fmt(b[0])}–${fmt(b[1])}`;
  $('#bandbars').innerHTML=B.map(b=>`<span class="l">${lab(b)} ${esc(t('b_pob'))}</span><span class="b"><i style="width:${b[5]/mx*100}%"></i></span><span class="v">${fmt(b[5],2)}</span>`).join('');
  const K=S.tot.buckets,mk=Math.max(...K.map(b=>b[2]));
  const kl=b=>b[1]===0?t('d_none'):b[1]===1?t('d_lt1'):b[1]>1e8?`+${b[0]} km`:`${b[0]}–${b[1]} km`;
  $('#distbars').innerHTML=K.map((b,i)=>`<span class="l">${esc(kl(b))}</span><span class="b"><i style="width:${b[2]/mk*100}%;background:var(${QV[Math.min(i,5)]})"></i></span><span class="v">${fmt(b[2])}</span>`).join('');
}
function renderExplorer(){
  $('#exprov').innerHTML=`<option value="">${esc(t('ex_all'))}</option>`+Object.entries(PROVN).map(([k,v])=>`<option value="${k}"${exProv===k?' selected':''}>${v}</option>`).join('');
  $('#exsort').innerHTML=[['km','s_km'],['h','s_h'],['pob','s_pob'],['az','s_az'],['zero','s_zero']].map(([k,l])=>`<option value="${k}"${exSort===k?' selected':''}>${esc(t(l))}</option>`).join('');
  $('#extbl thead').innerHTML=`<tr><th>${esc(t('th_mun'))}</th><th class="hide-s">${esc(t('th_com'))}</th><th class="n hide-s">${esc(t('th_pob'))}</th><th class="n">${esc(t('th_km'))}</th><th class="n">${esc(t('th_h'))}</th><th class="n hide-s">${esc(t('th_rk'))}</th></tr>`;
  fillExplorer();
}
function fillExplorer(){
  const q=norm(exQ);let rows=MUN.filter(m=>(!exProv||m.p===exProv)&&(!q||m.nn.includes(q)||norm(comName(m.c)).includes(q)));
  if(exSort==='zero')rows=rows.filter(m=>m.km===0);
  const sorters={km:(a,b)=>b.km-a.km||b.pob-a.pob,h:(a,b)=>b.h-a.h,pob:(a,b)=>b.pob-a.pob,az:(a,b)=>a.n.localeCompare(b.n,'ca'),zero:(a,b)=>b.pob-a.pob};
  rows.sort(sorters[exSort]);const mx=Math.max(1,...rows.map(m=>m.km));
  $('#extbl tbody').innerHTML=rows.slice(0,exN).map(m=>`<tr data-i="${m.i}"><td><span class="nm">${esc(m.n)}</span></td><td class="cm hide-s">${esc(comName(m.c))}</td><td class="n hide-s">${fmt(m.pob)}</td><td class="n">${m.km?`<span class="kmbar"><i style="width:${Math.max(2,m.km/mx*70)}px"></i>${fmt1(m.km)}</span>`:'<span class="zero">0</span>'}</td><td class="n">${m.km?fmt(m.h,2):'<span class="zero">0</span>'}</td><td class="n hide-s">${m.rk?m.rk+'º':'–'}</td></tr>`).join('');
  $('#extbl tbody').querySelectorAll('tr').forEach(tr=>tr.onclick=()=>{location.hash='municipi-'+tr.dataset.i});
  $('#excount').textContent=t('ex_count',{n:fmt(Math.min(exN,rows.length)),t:fmt(rows.length)});
  $('#exmore').hidden=exN>=rows.length;
}
$('#exq').oninput=e=>{exQ=e.target.value;exN=25;fillExplorer()};
$('#exprov').onchange=e=>{exProv=e.target.value;exN=25;fillExplorer()};
$('#exsort').onchange=e=>{exSort=e.target.value;exN=25;fillExplorer()};
$('#exmore').onclick=()=>{exN+=50;fillExplorer()};
let ctSort='km',ctAll=false;
function renderComTbl(){
  $('#ctsort').innerHTML=[['km','s_km'],['h','s_h'],['cov','ct_cov']].map(([k,l])=>`<button data-s="${k}" aria-pressed="${ctSort===k}">${esc(t(l))}</button>`).join('');
  $('#ctsort').querySelectorAll('button').forEach(b=>b.onclick=()=>{ctSort=b.dataset.s;renderComTbl()});
  $('#cthead').innerHTML=`<tr><th>#</th><th>${esc(t('th_com'))}</th><th class="hide-s">${esc(t('ct_prov'))}</th><th class="n">${esc(t('th_km'))}</th><th class="n">${esc(t('th_h'))}</th><th class="n">${esc(t('ct_mun'))}</th><th class="n hide-s">${esc(t('ct_cov'))}</th></tr>`;
  const rows=Object.entries(S.com).map(([c,a])=>({c,...a})).sort((x,y)=>y[ctSort]-x[ctSort]||y.km-x.km);const mx=Math.max(...rows.map(r=>r.km));
  $('#ctbody').innerHTML=rows.slice(0,ctAll?99:12).map((r,i)=>`<tr data-c="${r.c}"><td class="cm">${i+1}</td><td><span class="nm">${esc(r.nm)}</span></td><td class="cm hide-s">${esc(r.p)}</td><td class="n">${r.km?`<span class="kmbar"><i style="width:${Math.max(2,r.km/mx*70)}px"></i>${fmt(r.km)}</span>`:'<span class="zero">0</span>'}</td><td class="n">${fmt(r.h,2)}</td><td class="n">${r.nl}/${r.n}</td><td class="n hide-s">${fmt(r.cov,0)} %</td></tr>`).join('');
  $('#ctbody').querySelectorAll('tr').forEach(tr=>tr.onclick=()=>{location.hash='comarca-'+tr.dataset.c});
  $('#ctmore').textContent=t(ctAll?'ct_less':'ct_more');$('#ctmore').onclick=()=>{ctAll=!ctAll;renderComTbl()};
}
/* com funciona */
let step=0,stepT;
function renderSteps(){
  $('#steps').innerHTML=[1,2,3].map((n,i)=>`<button class="step" data-s="${i}" aria-current="${step===i}"><span class="n">${n}</span><span><h3>${esc(t('st'+n+'_t'))}</h3><p>${esc(t('st'+n+'_p'))}</p></span></button>`).join('');
  $('#steps').querySelectorAll('.step').forEach(b=>b.onclick=()=>{step=+b.dataset.s;clearInterval(stepT);renderSteps();renderPhone()});
}
function nearVis(el,fn){if(el._nv)return;el._nv=1;if(!('IntersectionObserver' in window)){fn();return}const io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting)){io.disconnect();fn()}},{rootMargin:'1200px'});io.observe(el)}
/* revelat suau en fer scroll i navegació activa */
function initReveal(){if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const els=[...document.querySelectorAll('.band:not(.hero) h2, .band:not(.hero) .sub2, .card, .ins, .pv, .way, .step, .plansec .phone, #com .phone, .appsec .phone, .faq details, .feat')];
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
  els.forEach((el,i)=>{if(el.getBoundingClientRect().top<innerHeight)return;el.classList.add('rv');el.style.transitionDelay=(i%4)*60+'ms';io.observe(el)});
  const nav=$('.nav');addEventListener('scroll',()=>nav&&nav.classList.toggle('scrolled',scrollY>8),{passive:true});
  const links=[...document.querySelectorAll('.nav nav a[href^="#"]')].filter(a=>document.getElementById(a.getAttribute('href').slice(1)));
  const io2=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){links.forEach(a=>a.classList.toggle('cur',a.getAttribute('href')==='#'+e.target.id))}}),{rootMargin:'-45% 0px -50% 0px'});
  links.forEach(a=>io2.observe(document.getElementById(a.getAttribute('href').slice(1))));}
let LANES=null;const lanesP=()=>LANES?Promise.resolve(LANES):fetch('osm.json').then(r=>r.json()).then(o=>{LANES=o.lanes.filter(u=>u[0]!=='comp'&&u[0]!=='proj').map(u=>({c:u[0],m:u[3],ll:dec(u[4])}));return LANES});
function phoneSvg(b,W,H,top,extra=''){const P=proj(b,W,H,0);const inb=l=>l.ll.some(p=>p[1]>b[0]-.01&&p[1]<b[2]+.01&&p[0]>b[1]-.01&&p[0]<b[3]+.01);
  const ls=(LANES||[]).filter(inb);const path=c=>ls.filter(l=>c==='cami'?l.c==='cami':l.c!=='cami').map(l=>'M'+l.ll.map(p=>P(p[1],p[0]).map(v=>v.toFixed(1)).join(',')).join('L')).join('');
  const mb=MUNF.map((f,i)=>{const mm=MUN[i];return mm.b[2]<b[0]||mm.b[0]>b[2]||mm.b[3]<b[1]||mm.b[1]>b[3]?'':polyPath(f,P)}).join('');const lb=MUN.filter(mm=>mm.x>b[0]&&mm.x<b[2]&&mm.y>b[1]&&mm.y<b[3]&&mm.pob>1500).slice(0,8).map(mm=>{const q=P(mm.x,mm.y);return`<text x="${q[0].toFixed(0)}" y="${q[1].toFixed(0)}" font-size="11" font-weight="600" fill="var(--mute)" text-anchor="middle" style="paint-order:stroke;stroke:var(--land);stroke-width:3px">${esc(mm.n)}</text>`}).join('');
  return`<svg class="pm" viewBox="0 0 ${W} ${H+top}" preserveAspectRatio="xMidYMin slice"><rect width="${W}" height="${H+top}" fill="var(--land)"/><g transform="translate(0,${top})"><path d="${mb}" fill="none" stroke="var(--line2)" stroke-width="1" stroke-dasharray="3 3"/><path d="${path('x')}" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linecap="round"/><path d="${path('cami')}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linecap="round"/>${extra.replace(/__P__/g,'')}${lb}</g></svg>`}
function renderPhone(){
  const box=$('#phone');if(!box)return;if(!LANES)nearVis(box,()=>lanesP().then(renderPhone).catch(()=>{}));
  const W=300,H=470,top=70;const r=D.routes.find(x=>x.id==='carrilet'),px=D.routes.find(x=>x.id==='pirinexus');const m=MUN.find(x=>x.n==='Girona');
  const b=step===0?[2.775,41.955,2.86,42.0]:step===1?[2.4,41.92,2.9,42.2]:[2.55,41.85,3.1,42.2];const P=proj(b,W,H,0);
  const rt=step>0?[r,px].map(x=>`<path d="${pathOf(x.lines,P)}" fill="none" stroke="var(--land)" stroke-width="7" stroke-linecap="round"/><path d="${pathOf(x.lines,P)}" fill="none" stroke="${x.kind!=='verda'?'var(--pink)':'var(--green)'}" stroke-width="${(step===1&&x.id==='carrilet')||(step===2&&x.id==='pirinexus')?4.5:2.5}" stroke-linecap="round" opacity="${(step===1&&x.id==='carrilet')||(step===2&&x.id==='pirinexus')?1:.45}"/>`).join(''):'';
  const sheet=step===0?`<b>Girona</b><small>${esc(comName(m.c))} · ${fmt(m.pob)} ${esc(t('p_pob'))}</small><div class="kv3"><div><strong>${fmt1(m.km)}</strong>km</div><div><strong>${fmt(m.trams)}</strong>${esc(t('m_trams'))}</div><div><strong>${m.rk}º</strong>Cat.</div></div>`
   :step===1?`<b>${esc(r.name)}</b><small>${esc(r.from)} → ${esc(r.to)}</small><div class="kv3"><div><strong>${fmt(r.kmcat)}</strong>km</div><div><strong>${fmtH(hoursFor(r.kmcat,0))}</strong>${esc(t('time'))}</div><div><strong>${esc(t('lv_facil'))}</strong>&nbsp;</div></div>`
   :`<b>Pirinexus</b><small>${fmt(px.segs.length)} ${esc(t('p_stages').toLowerCase())} · GPX</small><div class="kv3"><div><strong>${fmt(px.kmcat)}</strong>km</div><div><strong>${fmt(px.gain)}</strong>m +</div><div><strong>${fmtH(hoursFor(px.kmcat,px.gain)).split(' · ')[1]||''}</strong>&nbsp;</div></div>`;
  box.innerHTML=phoneSvg(b,W,H,top,rt)+`<div class="sbar"><svg><use href="#i-search"/></svg>${esc(step===0?'Girona':step===1?'Carrilet':'Pirinexus')}</div><div class="sheet">${sheet}</div>`;
}
stepT=setInterval(()=>{if(document.hidden||!D)return;step=(step+1)%3;renderSteps();renderPhone()},4200);
document.querySelectorAll('.way a[data-go]').forEach(a=>a.addEventListener('click',()=>{rf=a.dataset.go;renderFilter();renderCards()}));
function renderPhone2(){const box=$('#phone2');if(!box)return;if(!LANES)nearVis(box,()=>lanesP().then(renderPhone2).catch(()=>{}));
  const m=MUN.find(x=>x.n==='Barcelona');const b=[2.14,41.372,2.2,41.418];
  box.innerHTML=phoneSvg(b,300,470,70)+`<div class="sbar"><svg><use href="#i-search"/></svg>Eixample</div><div class="sheet"><b>${esc(t('off_saved_b'))}</b><small>Barcelona · ${fmt(m.km)} km · ${fmt(m.trams)} ${esc(t('m_trams'))}</small><div class="kv3"><div><strong>✓</strong>offline</div><div><strong>${fmt(S.tot.nl)}</strong>${esc(t('nav_data').toLowerCase())}</div><div><strong>${fmt(S.tot.km)}</strong>km</div></div></div>`}
function renderSources(){
  $('#srclist').innerHTML=[['carrilbici.opendata.cat · OpenStreetMap (ODbL)','https://carrilbici.opendata.cat/'],['Ajuntament de Barcelona · Open Data BCN','https://opendata-ajuntament.barcelona.cat/data/ca/dataset/carril-bici'],['AMB · Bicivia','https://www.amb.cat/'],['ICGC / IGN · límits municipals','https://github.com/ArnauInes/geometries_cat_bcn_2024'],['ICGC · relleu i topònims (CC BY 4.0)','https://www.icgc.cat/'],['ICGC · geocodificador','https://www.icgc.cat/en/Tools-and-viewers/Tools/ICGC-Geocoder'],['Geofabrik · extractes d’OpenStreetMap','https://download.geofabrik.de/'],['BRouter · rutes de reserva','https://brouter.de/'],['Photon · Komoot','https://photon.komoot.io/'],...[...new Map(D.routes.map(r=>[r.src,r.srcurl])).entries()]].map(([n,u])=>`<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('');
}
$('#notify').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,out=$('#n_out');out.className='msg';
  if(!f.municipi.value.trim()||!f.missatge.value.trim()){out.textContent=t('n_bad');return}
  try{const r=await fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(f)).toString()});
    if(!r.ok)throw 0;out.textContent=t('n_ok');out.className='msg ok';f.reset()}catch(err){out.textContent=t('n_err')}
});


/* ---------- app instal·lable i sense connexió ---------- */
let instEvt=null;const STANDALONE=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
if('serviceWorker' in navigator&&!INFRAME&&/^https?:/.test(location.protocol)){addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
  navigator.serviceWorker.addEventListener('message',e=>{const d=e.data;if(d&&d.type==='save-progress'){const p=Math.round(d.done/d.total*100);toast(p<100?t('off_saving',{p}):t('off_saved'));const b=$('#psaveoff');if(b&&p>=100)b.textContent=t('off_saved_b')}})}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;document.documentElement.classList.add('can-install')});
addEventListener('appinstalled',()=>{instEvt=null;document.documentElement.classList.remove('can-install');toast(t('inst_done'))});
const IOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
async function doInstall(){$('#instbar')&&($('#instbar').hidden=true);if(instEvt){instEvt.prompt();const c=await instEvt.userChoice;instEvt=null;document.documentElement.classList.remove('can-install');if(c&&c.outcome==='accepted')toast(t('inst_done'));return}
  const sh=$('#instsheet');if(!sh){toast(t('inst_how'));return}
  const steps=IOS?[t('is_ios1'),t('is_ios2'),t('is_ios3')]:/android/i.test(navigator.userAgent)?[t('is_and1'),t('is_and2'),t('is_and3')]:[t('is_pc1'),t('is_pc2')];
  $('#isbody').innerHTML=`<ol>${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><p class="hint">${esc(t('is_note'))}</p>`;sh.hidden=false;
  sh.onclick=e=>{if(e.target===sh||e.target.closest('.isx'))sh.hidden=true}}
if(STANDALONE)document.documentElement.classList.add('standalone');
/* barra d'instal·lació discreta al mòbil (2a visita o després de 25 s), es pot tancar */
try{const nv=+(localStorage.getItem('rodem_visits')||0)+1;localStorage.setItem('rodem_visits',nv);
  if(!STANDALONE&&!INFRAME&&matchMedia('(max-width:760px)').matches&&!localStorage.getItem('rodem_instbar_x'))setTimeout(()=>{const b=$('#instbar');if(!b||document.body.classList.contains('in-app'))return;b.hidden=false;b.querySelector('.ibx').onclick=()=>{b.hidden=true;localStorage.setItem('rodem_instbar_x','1')}},nv>1?4000:25000)}catch(e){}
document.querySelectorAll('[data-install]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();doInstall()}));
addEventListener('offline',()=>toast(t('off_now')));addEventListener('online',()=>toast(t('on_now')));
if(STANDALONE||/[?&]app=1/.test(location.search)){if(!location.hash)history.replaceState(null,'','#mapa')}
const canSaveOff=()=>'serviceWorker' in navigator&&!INFRAME&&navigator.serviceWorker.controller;
function tileList(b,zmax=16){const urls=[];const sub='abcd';const dk=isDark();const ly=[dk?'dark_nolabels':'voyager_nolabels',dk?'dark_only_labels':'voyager_only_labels'];
  const lon2x=(lon,z)=>Math.floor((lon+180)/360*2**z),lat2y=(lat,z)=>Math.floor((1-Math.log(Math.tan(lat*Math.PI/180)+1/Math.cos(lat*Math.PI/180))/Math.PI)/2*2**z);
  const r=devicePixelRatio>1?'@2x':'';
  for(let z=8;z<=zmax;z++){const x0=lon2x(b[0],z),x1=lon2x(b[2],z),y0=lat2y(b[3],z),y1=lat2y(b[1],z);for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)(CARTO_KEY?ly:[0]).forEach((l,i)=>urls.push(CARTO_KEY?`https://${sub[(x+y)%4]}.basemaps.cartocdn.com/rastertiles/${l}/${z}/${x}/${y}${r}.png?key=${CARTO_KEY}`:ICGC.replace('{z}',z).replace('{x}',x).replace('{y}',y)))}
  return urls}
function saveOffline(b){if(!canSaveOff()){toast(t('off_unavail'));return}try{const tl=[];for(let ty=Math.floor(b[1]/PT);ty<=Math.floor(b[3]/PT);ty++)for(let tx=Math.floor(b[0]/PT);tx<=Math.floor(b[2]/PT);tx++)tl.push([ty,tx]);if(tl.length<=60)tl.forEach(([y,x])=>xTile(y,x).catch(()=>{}));xIndex().then(ix=>new Set(tl.map(([y,x])=>Math.floor(y/PBIG)+'_'+Math.floor(x/PBIG))).forEach(k=>ix.lset.has(k)&&xLong(...k.split('_')).catch(()=>{})))}catch(e){}let zmax=16,urls=tileList(b,zmax);while(urls.length>4000&&zmax>12){zmax--;urls=tileList(b,zmax)}
  navigator.serviceWorker.controller.postMessage({type:'save-tiles',urls});toast(t('off_saving',{p:0}))}
/* ---------- app del mapa ---------- */
const app={ready:false,view:{v:'home'},layers:Object.assign({pac:true,poi:true,dens:false,gran:true,verda:true,urba:false,obres:false,ronda:false,osm:true,base:true},store.get('layers3',{}))};
let map,routeL={},urbL={},densL,comLine,labelL,munLabelL,hi,startEnd,tiles,tileLabels,tilesOk=false,osmG={},stageSel=null,osmLayer=null,osmReq=null;
function initMap(){
  if(app.ready)return;app.ready=true;
  map=L.map('map',{preferCanvas:true,zoomControl:false,zoomSnap:.5,zoomDelta:1,minZoom:7,maxZoom:18,maxBounds:[[39.9,-0.8],[43.5,4.3]],attributionControl:true});
  map.attributionControl.setPrefix(false).addAttribution('Rodem · © OpenStreetMap (ODbL) · carrilbici.opendata.cat · ICGC/IGN · Open Data BCN · AMB');
  map.createPane('base').style.zIndex=240;map.createPane('lines').style.zIndex=420;map.createPane('top').style.zIndex=440;
  const land=css('--land');
  densL=L.geoJSON({type:'FeatureCollection',features:MUNF.map((f,i)=>({...f,properties:{i}}))},{pane:'base',style:f=>densStyle(f.properties.i),
    onEachFeature:(f,l)=>{l.on('click',e=>{if(e.originalEvent._hit||app.view.v==='plan')return;location.hash='municipi-'+f.properties.i});
      l.on('mouseover',()=>{if(!(app.view.v==='mun'&&app.view.id===f.properties.i))l.setStyle({weight:2,color:pal().ink})});l.on('mouseout',()=>{if(app.view.v==='mun'&&app.view.id===f.properties.i)return;densL.resetStyle(l)});
      l.bindTooltip(()=>{const m=MUN[f.properties.i];return`<b>${esc(m.n)}</b> · ${m.km?fmt1(m.km)+' km':esc(t('sc_none'))}`},{sticky:true,className:'tip',direction:'top',offset:[0,-8]})}}).addTo(map);
  comLine=L.geoJSON({type:'FeatureCollection',features:COMF},{pane:'base',interactive:false,style:{color:css('--ink'),opacity:.28,weight:1.1,fill:false}}).addTo(map);
  labelL=L.layerGroup(Object.entries(D.coms).map(([k,c])=>L.marker([c.y,c.x],{interactive:false,icon:L.divIcon({className:'clabel',html:esc(c.n),iconSize:null})})));
  munLabelL=L.layerGroup();
  map.on('zoomend moveend',zoomStuff);
  // carrils oficials BCN + AMB
  const U={bcn:[],amb:[],obres:[],ronda:[]};D.urban.forEach(u=>{const g=u[0]==='bi'||u[0]==='uni'?'bcn':u[0];(U[g]||(U[g]=[])).push(u)});
  const blue=css('--blue'),green=css('--green');
  const mk=(arr,o)=>L.layerGroup(arr.map(u=>{const pl=L.polyline(dec(u[3]),{pane:'lines',...o});pl.bindTooltip(()=>`${esc(u[1]||'')}${u[1]?' · ':''}${fmt(u[2]/1000,1)} km`,{sticky:true,className:'tip'});pl.on('click',e=>{if(app.view.v!=='plan')e.originalEvent._hit=true});return pl}));
  urbL.urba=L.layerGroup([mk(U.bcn,{color:blue,weight:3.2}),mk(U.amb,{color:blue,weight:2.8,opacity:.9})]);
  urbL.obres=mk(U.obres,{color:'#e98a00',weight:3,dashArray:'6 6'});urbL.ronda=mk(U.ronda,{color:green,weight:3,dashArray:'2 6'});
  // rutes
  D.routes.forEach(r=>{
    const col=r.kind!=='verda'?css('--pink'):css('--green');
    const casing=r.lines.map(l=>L.polyline(l,{pane:'lines',color:land,weight:8,opacity:.95,interactive:false}));
    const main=r.lines.map((l,si)=>{const p=L.polyline(l,{pane:'lines',color:col,weight:4.2,lineCap:'round'});p.on('click',e=>{if(app.view.v==='plan')return;e.originalEvent._hit=true;L.DomEvent.stop(e);location.hash='ruta-'+r.id});p.bindTooltip(()=>`<b>${esc(r.name)}</b> · ${esc(r.segs[si].l)}`,{sticky:true,className:'tip'});return p});
    routeL[r.id]={g:L.layerGroup([...casing,...main]),main,casing,kind:r.kind};
  });
  applyLayers();zoomStuff();
  map.setView([41.397,2.168],14,{animate:false});
  map.on('click',()=>{if($('#app').classList.contains('embed'))location.hash='mapa'});
  $('#embedGo').onclick=()=>{location.hash='mapa'};
  map.createPane('labels').style.zIndex=460;map.getPane('labels').style.pointerEvents='none';
  const im=new Image();im.onload=()=>{tilesOk=true;applyLayers();renderPop();renderLegend()};im.src=CARTO_KEY?CARTO('voyager_nolabels').replace('{s}','a').replace('{z}/{x}/{y}{r}','7/64/47'):ICGC.replace('{z}/{x}/{y}','7/64/47');
  $('#b_layers').onclick=e=>{e.stopPropagation();const p=$('#pop');p.classList.toggle('on');$('#b_layers').setAttribute('aria-expanded',p.classList.contains('on'))};
  document.addEventListener('click',e=>{if(!e.target.isConnected||e.target.closest('#pop')||e.target.closest('#b_layers')||e.target.closest('#mchips'))return;$('#pop').classList.remove('on');$('#b_layers').setAttribute('aria-expanded','false')});
  renderPop();renderLegend();renderChips();
  if(!store.get('coach',false)){$('#coach').classList.add('on');const ok=()=>{$('#coach').classList.remove('on');store.set('coach',true);map.off('dragstart',ok)};$('#coachOk').onclick=ok;map.on('dragstart',ok)}
  initSheet();initPlanMap();
}
let PAL=null;const pal=()=>PAL||(PAL={q:QV.map(css),land:css('--land'),ink:css('--ink')});
function densStyle(i){const m=MUN[i];const k=cls(m[metric],MET[metric].br);const on=app.layers.dens;const base=tilesOn();const P=pal();const z=map?map.getZoom():8;const fo=z>=13?.22:z>=12?.35:z>=11?.6:1;return{color:P.land,weight:z>=11?1.2:.6,opacity:base?.6:1,fillColor:on?P.q[k]:P.land,fillOpacity:base?(on?Math.min(.5,fo):0):(on?fo:1),...(base&&!on?{color:P.ink,opacity:z>=11?.18:0,weight:1}:{})}}
function restyleDens(){if(densL)densL.setStyle(f=>densStyle(f.properties.i))}
const tilesOn=()=>app.layers.base&&tilesOk;
/* MAPA DE FONS: per defecte, el de l'Institut Cartogràfic de Catalunya (gratuït, sense clau).
   Si tens una clau gratuïta de CARTO (carto.com/basemaps/apikey), posa-la aquí per fer servir l'estil Voyager. */
const CARTO_KEY='';
const CARTO=n=>`https://{s}.basemaps.cartocdn.com/rastertiles/${n}/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`;
const ICGC='https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/estandard-gris/MON3857NW/{z}/{x}/{y}.png';
const isDark=()=>{const th=document.documentElement.dataset.theme;return th?th==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
let lastZB=null;
function zoomStuff(){
  drawStations();
  const z=map.getZoom();const zb=z>=13?3:z>=12?2:z>=11?1:0;if(zb!==lastZB){lastZB=zb;restyleDens();if(app.view.v==='mun')hiMun(app.view.id)}const tl=tilesOn();z>=8&&z<11&&!tl?labelL.addTo(map):labelL.remove();restyleOSM();
  if(z>=11&&z<14&&!tl){const bb=map.getBounds();const vis=MUN.filter(m=>bb.contains([m.y,m.x]));if(vis.length<90){munLabelL.clearLayers();vis.forEach(m=>munLabelL.addLayer(L.marker([m.y,m.x],{interactive:false,pane:'top',icon:L.divIcon({className:'clabel mun',html:esc(m.n),iconSize:null})})));munLabelL.addTo(map)}else munLabelL.remove()}else munLabelL.remove();
  if(osmLayer){app.layers.osm?osmLayer.addTo(map):osmLayer.remove()}
  streetsStuff();pacStuff();restylePac();poiStuff();
  restyle();
}
function padTL(){return innerWidth>760?[440,30]:[24,64]}
function padBR(){return innerWidth>760?[80,20]:[70,Math.round(innerHeight*.5)]}
/* en obrir un enllaç directe, el mapa encara té la mida de la portada: cal remesurar-lo o l'enquadrament surt malament */
function fit(b){map.invalidateSize({animate:false,pan:false});map.fitBounds(b,{paddingTopLeft:padTL(),paddingBottomRight:padBR(),maxZoom:15})}
function ensureOSM(){
  if(osmLayer||osmReq||!app.layers.osm)return;
  osmReq=fetch('osm.json').then(r=>r.ok?r.json():null).then(o=>{if(!o)return;OSM=o;
    const st={seg:{color:css('--blue'),weight:2.6},carril:{color:css('--blue'),weight:2.4,dashArray:'6 4'},cami:{color:css('--green'),weight:2.4},comp:{color:'#8a9aa3',weight:2,dashArray:'2 5'},proj:{color:'#e98a00',weight:2,dashArray:'4 6'}};
    const grp={};o.lanes.forEach(u=>{if(u[0]==='proj')return;const k=u[3]+'|'+u[0]+'|'+u[1];const g=grp[k]||(grp[k]={c:u[0],m:u[3],n:o.names[u[1]],len:0,lines:[]});g.len+=u[2];g.lines.push(dec(u[4]))});
    const G={};Object.values(grp).forEach(g=>{const pl=L.polyline(g.lines,{pane:'lines',...st[g.c]});
      pl.on('click',e=>{if(app.view.v==='plan')return;e.originalEvent._hit=true;flash(g.lines);if(g.m>=0&&!(app.view.v==='mun'&&app.view.id===g.m)){app._nofit=true;location.hash='municipi-'+g.m}});
      pl.bindTooltip(()=>`${g.n?'<b>'+esc(g.n)+'</b><br>':''}${esc(t('lt_'+g.c))} · ${g.len>=1000?fmt(g.len/1000,1)+' km':fmt(g.len)+' m'}${g.m>=0?' · '+esc(MUN[g.m].n):''}`,{sticky:true,className:'tip'});(G[g.c]||(G[g.c]=[])).push(pl)});
    Object.entries(G).forEach(([c,arr])=>{osmG[c]=L.featureGroup(arr)});osmLayer=L.layerGroup(Object.entries(osmG).filter(([c])=>lt(c)).map(x=>x[1]));lastOW=null;
    zoomStuff();renderLegend()}).catch(()=>{});
}
let lastOW=null;function restyleOSM(){if(!osmLayer)return;const z=map.getZoom();const w=z<9?1.1:z<11?1.8:z<13?2.4:z<14?2.8:z<15?3.2:4.4;if(w===lastOW)return;lastOW=w;osmG.seg&&osmG.seg.setStyle({weight:w});osmG.carril&&osmG.carril.setStyle({weight:w*.9});osmG.cami&&osmG.cami.setStyle({weight:w*.9});osmG.comp&&osmG.comp.setStyle({weight:Math.max(1,w*.7)})}
function applyLayers(){
  showRoutes();
  ['urba','obres','ronda'].forEach(k=>app.layers[k]?urbL[k].addTo(map):urbL[k].remove());
  if(app.layers.osm)ensureOSM();
  if(osmLayer)Object.entries(osmG).forEach(([c,g])=>{lt(c)?osmLayer.addLayer(g):osmLayer.removeLayer(g)});
  $('#app')&&$('#app').classList.toggle('nolbl',!!app.layers.nolbl);
  if(app.layers.base&&tilesOk){const dk=isDark();if(!tiles||tiles._dk!==dk){tiles&&tiles.remove();tileLabels&&tileLabels.remove();if(CARTO_KEY){const o={maxZoom:20,subdomains:'abcd',detectRetina:true};tiles=L.tileLayer(CARTO(dk?'dark_nolabels':'voyager_nolabels'),{...o,attribution:'© OpenStreetMap · © CARTO'});tileLabels=L.tileLayer(CARTO(dk?'dark_only_labels':'voyager_only_labels'),{...o,pane:'labels'})}else{tiles=L.tileLayer(ICGC,{maxZoom:20,maxNativeZoom:20,className:dk?'tdark':'tlight',attribution:'Mapa de fons © <a href="https://www.icgc.cat">ICGC</a> · © OpenStreetMap'});tileLabels=L.layerGroup()}tiles._dk=dk}tiles.addTo(map);tileLabels.addTo(map)}else{tiles&&tiles.remove();tileLabels&&tileLabels.remove()}
  restyleDens();if(map)zoomStuff();
  if(typeof drawStations==='function'&&app.ready)drawStations();
  store.set('layers3',app.layers);
}
const LT=[['seg','--blue',''],['carril','--blue','6 4'],['cami','--green',''],['comp','#8a9aa3','2 5']];
const PRESETS={lanes:{osm:1,t_seg:1,t_carril:1,t_cami:1,t_comp:0,pac:0,poi:0,gran:0,verda:0,urba:0,obres:0,ronda:0,dens:0},
  move:{osm:1,t_seg:1,t_carril:1,t_cami:1,t_comp:1,pac:1,poi:1,gran:0,verda:0,urba:0,obres:0,ronda:0,dens:0},
  leisure:{osm:1,t_seg:1,t_carril:1,t_cami:1,t_comp:0,pac:0,poi:0,gran:1,verda:1,urba:0,obres:0,ronda:1,dens:0},
  all:{osm:1,t_seg:1,t_carril:1,t_cami:1,t_comp:1,pac:1,poi:1,gran:1,verda:1,urba:1,obres:1,ronda:1,dens:1,tren:1}};
function curPreset(){return Object.keys(PRESETS).find(k=>Object.entries(PRESETS[k]).every(([x,v])=>!!app.layers[x]===!!v))||null}
function setPreset(k){Object.assign(app.layers,Object.fromEntries(Object.entries(PRESETS[k]).map(([x,v])=>[x,!!v])));renderPop();applyLayers();renderLegend();renderChips()}
function lt(k){return app.layers['t_'+k]!==false}
function renderPop(){
  const tog=(k,l,s,ic)=>`<button class="tog" role="switch" data-k="${k}" aria-checked="${!!app.layers[k]}">${ic}<span>${esc(t(l))}${s?`<small>${esc(t(s))}</small>`:''}</span><span class="sw"></span></button>`;
  const cp=curPreset();
  const lanes=`<div class="ltf${app.layers.osm?'':' off'}">${LT.map(([k,c,d])=>`<button class="ltc" data-lt="${k}" aria-pressed="${lt(k)}"><svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="${c.startsWith('--')?`var(${c})`:c}" stroke-width="4" stroke-linecap="round" ${d?`stroke-dasharray="${d}"`:''}/></svg>${esc(t('lt_'+k))}</button>`).join('')}</div>`;
  $('#pop').innerHTML=`<div class="pophd"><h3>${esc(t('v_title'))}</h3><button class="ibtn sm" id="popx" aria-label="${esc(t('close'))}"><svg><use href="#i-x"/></svg></button></div>
   <div class="presets">${[['lanes','🚲'],['move','🏙️'],['leisure','🌳'],['all','✨']].map(([k,e])=>`<button data-ps="${k}" aria-pressed="${cp===k}"><span>${e}</span>${esc(t('ps_'+k))}</button>`).join('')}</div>
   <h4>${esc(t('v_lanes'))}</h4>${tog('osm','l_osm','l_osm_s',`<span class="ln" style="background:var(--blue)"></span>`)}${lanes}
   <h4>${esc(t('v_city'))}</h4>${tog('pac','l_pac','l_pac_s',`<span class="ln" style="background:var(--pac);height:8px;opacity:.6"></span>`)}${tog('poi','l_poi','l_poi_s',`<span class="poi" style="background:var(--blue);display:inline-grid;width:18px;height:18px;font-size:10px">P</span>`)}${tog('tren','l_tren','l_tren_s','<span aria-hidden="true" style="font-size:18px">🚆</span>')}${tog('urba','l_urba','l_urba_s','<span class="ln" style="background:var(--blue);opacity:.6"></span>')}${tog('obres','l_obres','l_obres_s','<span class="ln" style="background:#e98a00"></span>')}
   <h4>${esc(t('v_routes'))}</h4>${tog('gran','l_gran','l_gran_s','<span class="ln" style="background:var(--pink)"></span>')}${tog('verda','l_verda','l_verda_s','<span class="ln" style="background:var(--green)"></span>')}${tog('ronda','l_ronda','l_ronda_s','<span class="ln" style="background:var(--green);opacity:.6"></span>')}
   <h4>${esc(t('v_map'))}</h4>${tog('dens','l_dens','l_dens_s','<span class="sq"></span>')}${tog('nolbl','l_lbl','l_lbl_s','<svg class="ic"><use href="#i-pin"/></svg>').replace(`aria-checked="${!!app.layers.nolbl}"`,`aria-checked="${!app.layers.nolbl}"`)}${tilesOk?tog('base','l_base','l_base_s','<svg class="ic"><use href="#i-area"/></svg>'):''}
   ${app.layers.dens?`<div class="seg full sm" id="pmetric" style="margin-top:6px">${[['km','m_km'],['h','m_h'],['d','m_d']].map(([k,l])=>`<button data-m="${k}" aria-pressed="${metric===k}">${esc(t(l))}</button>`).join('')}</div>`:''}`;
  $('#popx').onclick=()=>{$('#pop').classList.remove('on');$('#b_layers').setAttribute('aria-expanded','false')};
  $('#pop').querySelectorAll('[data-ps]').forEach(b=>b.onclick=()=>setPreset(b.dataset.ps));
  $('#pop').querySelectorAll('[data-lt]').forEach(b=>b.onclick=()=>{const k='t_'+b.dataset.lt;app.layers[k]=!lt(b.dataset.lt);if(!app.layers.osm)app.layers.osm=true;renderPop();applyLayers();renderLegend();renderChips()});
  $('#pop').querySelectorAll('.tog').forEach(b=>b.onclick=()=>{const k=b.dataset.k;app.layers[k]=!app.layers[k];if(k==='base')toast(t(app.layers.base?'tiles_on':'tiles_off'));renderPop();applyLayers();renderLegend();renderChips()});
  $('#pmetric')&&$('#pmetric').querySelectorAll('button').forEach(b=>b.onclick=()=>{metric=b.dataset.m;store.set('metric',metric);renderPop();restyleDens();renderLegend();renderData()});
}
/* xips de filtre ràpid sobre el mapa */
const CHIPS=[['osm','--blue','ch_lanes'],['pac','--pac','ch_pac'],['poi','--blue','ch_poi'],['rts','--pink','ch_routes'],['tren','--ink','ch_tren']];
function renderChips(){const el=$('#mchips');if(!el)return;
  el.innerHTML=CHIPS.map(([k,c,l])=>{const on=k==='rts'?(app.layers.gran||app.layers.verda):!!app.layers[k];return`<button data-c="${k}" aria-pressed="${on}">${k==='tren'?'<span aria-hidden="true">🚆</span>':`<i${k==='poi'?' class="sq"':''} style="background:var(${c})">${k==='poi'?'P':''}</i>`}${esc(t(l))}</button>`}).join('')+`<button class="more" data-c="more" aria-label="${esc(t('v_title'))}"><svg><use href="#i-layers"/></svg>${esc(t('ch_more'))}</button>`;
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=b.dataset.c;if(k==='more'){const p=$('#pop');p.classList.add('on');$('#b_layers').setAttribute('aria-expanded','true');renderPop();return}if(k==='rts'){const v=!(app.layers.gran||app.layers.verda);app.layers.gran=app.layers.verda=v}else app.layers[k]=!app.layers[k];applyLayers();renderLegend();renderChips();if($('#pop').classList.contains('on'))renderPop();
    toast(t(b.getAttribute('aria-pressed')==='true'?'ch_hidden':'ch_shown',{x:t(CHIPS.find(c=>c[0]===k)[2])}))})}

function renderLegend(){
  const br=MET[metric].br;
  const LR=(col,lbl,st)=>`<div style="display:flex;align-items:center;gap:8px;margin-top:4px"><i style="display:inline-block;width:24px;${st}"></i>${esc(lbl)}</div>`;const lrows=[...(app.layers.osm?[['seg','var(--blue)',''],['carril','var(--blue)','dashed'],['cami','var(--green)',''],['comp','#8a9aa3','dotted']].filter(([c])=>lt(c)).map(([c,col,s])=>LR(col,t('lt_'+c),`height:0;border-top:3px ${s||'solid'} ${col}`)):[]),...(app.layers.gran?[LR('',t('l_gran'),'height:4px;border-radius:2px;background:var(--pink)')]:[]),...(app.layers.verda?[LR('',t('l_verda'),'height:4px;border-radius:2px;background:var(--green)')]:[]),...(app.layers.pac?[LR('',t('l_pac'),'height:8px;border-radius:4px;background:var(--pac);opacity:.55')]:[]),...(app.layers.poi?[LR('',t('l_poi'),'height:12px;width:12px;border-radius:4px;background:var(--blue)')]:[])];
  $('#mlegend').innerHTML=!app.layers.dens?(lrows.length?`<b>${esc(t('lg_head'))}</b>${lrows.join('')}`:''):app.layers.dens?`<b>${esc(t(MET[metric].u))}</b><div class="row"><i style="background:var(--q0)"></i>${br.map((_,k)=>`<i style="background:var(${QV[k+1]})"></i>`).join('')}</div><div class="ends"><span>0</span><span>${fmt(br[0],2)}</span><span>${fmt(br[2],2)}</span><span>≥${fmt(br[4],2)}</span></div>`:'';
  $('#mlegend').hidden=!$('#mlegend').innerHTML;
}
/* les sortides des de Barcelona només es pinten quan n'obres una: totes alhora taparien el mapa */
function showRoutes(){D.routes.forEach(r=>{const on=r.nm?app.view.v==='route'&&app.view.id===r.id:app.layers[r.kind];on?routeL[r.id].g.addTo(map):routeL[r.id].g.remove()})}
function restyle(){
  if(!map)return;showRoutes();const z=map.getZoom(),sel=app.view.v==='route'?app.view.id:null;
  Object.entries(routeL).forEach(([id,o])=>{const s=sel&&id!==sel;const w=(z>=12?6:z>=10?5:4.2)+(id===sel?2:0);
    o.main.forEach((p,si)=>{const st=id===sel&&stageSel!=null;p.setStyle({weight:st&&si===stageSel?w+2:w,opacity:s?.3:st&&si!==stageSel?.45:1})});
    o.casing.forEach(p=>p.setStyle({weight:w+4,opacity:s?.25:.95}));if(id===sel)o.main.forEach(p=>p.bringToFront())});
}

/* carrers de Barcelona sense connexió (quan no hi ha fons de carrers) */
let bcnS=null,bcnReq=null,bcnLayer=null,bcnLbl=null,lastSW=null;
const BCNB=L.latLngBounds([41.317,2.052],[41.47,2.23]);
const abbr=n=>n.replace(/^Carrer (de l'|de la |de les |dels |del |de |d')?/,'C. $1').replace(/^Avinguda (de l'|de la |dels |del |de |d')?/,'Av. $1').replace(/^Passeig (de l'|de la |dels |del |de |d')?/,'Pg. $1').replace(/^Plaça (de l'|de la |dels |del |de |d')?/,'Pl. $1').replace(/^Ronda (de l'|de la |dels |del |de |d')?/,'Rda. $1').replace(/^Passatge (de l'|de la |dels |del |de |d')?/,'Ptge. $1');
function streetsStuff(){
  if(!map)return;const z=map.getZoom();const tl=tilesOn();const want=(tl?z>=14&&z<16:z>=13)&&map.getBounds().intersects(BCNB);   // amb mapa de fons, només els noms (14-15), per sobre de les línies
  if(!want){bcnLayer&&bcnLayer.remove();bcnLbl&&bcnLbl.remove();return}
  if(!bcnS){if(!bcnReq)bcnReq=fetch('bcn_carrers.json').then(r=>r.json()).then(o=>{bcnS={names:o.names,segs:o.s.map(s=>{const ll=dec(s[3]);return{n:s[1],ll,a:ll[0],b:ll[ll.length-1],m:ll[Math.floor(ll.length/2)]}})};
    bcnLayer=L.polyline(bcnS.segs.map(s=>s.ll),{pane:'base',color:'#e6e1d3',weight:2,interactive:false,lineCap:'round',smoothFactor:1.5});bcnLbl=L.layerGroup();lastSW=null;streetsStuff()}).catch(()=>{});return}
  tl?bcnLayer.remove():bcnLayer.addTo(map);const w=z<14?1.4:z<15?2.6:z<16?4.5:z<17?7:11;if(w!==lastSW){lastSW=w;bcnLayer.setStyle({weight:w,color:isDark()?'#23404b':'#e6e1d3'})}
  bcnLbl.clearLayers();if(z<14){bcnLbl.remove();return}
  const bb=map.getBounds().pad(-.03);const byN={};
  for(const s of bcnS.segs){if(!bb.contains(s.m))continue;const n=bcnS.names[s.n];if(!n)continue;(byN[n]||(byN[n]=[])).push(s)}
  const cand=[];
  for(const n in byN){const ss=byN[n];const pts=[];ss.forEach(s=>{pts.push(map.latLngToContainerPoint(s.a),map.latLngToContainerPoint(s.b))});
    let best=[0,null,null];const step=Math.max(1,Math.floor(pts.length/40));
    for(let i=0;i<pts.length;i+=step)for(let j=i+1;j<pts.length;j+=step){const d=pts[i].distanceTo(pts[j]);if(d>best[0])best=[d,pts[i],pts[j]]}
    if(!best[1])continue;const mx=(best[1].x+best[2].x)/2,my=(best[1].y+best[2].y)/2;
    let nm=null,nd=1e9;ss.forEach(s=>{const q=map.latLngToContainerPoint(s.m);const d=(q.x-mx)**2+(q.y-my)**2;if(d<nd){nd=d;nm=q}});
    const lab=abbr(n);const tw=lab.length*6.4;if(best[0]<tw*1.1||nd>400)continue;
    let ang=Math.atan2(best[2].y-best[1].y,best[2].x-best[1].x)*180/Math.PI;if(ang>90)ang-=180;if(ang<-90)ang+=180;
    cand.push([best[0],lab,nm.x,nm.y,ang])}
  const occ=new Set();let c=0;const sz=map.getSize();
  cand.sort((x,y)=>y[0]-x[0]).forEach(([d,lab,mx,my,ang])=>{if(c>180)return;if(mx<30||my<20||mx>sz.x-30||my>sz.y-20)return;
    const k0=Math.round(mx/100),k1=Math.round(my/30);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(occ.has((k0+i)+','+(k1+j)))return;
    occ.add(k0+','+k1);
    bcnLbl.addLayer(L.marker(map.containerPointToLatLng([mx,my]),{interactive:false,pane:'top',icon:L.divIcon({className:'slbl',html:`<span style="transform:translate(-50%,-50%) rotate(${ang.toFixed(1)}deg)">${esc(lab)}</span>`,iconSize:[0,0]})}));c++});
  bcnLbl.addTo(map);
}
/* panells */
const panel=html=>{const b=$('#pbody');b.innerHTML=html;b.scrollTop=0;return b};
function bindItems(el){el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{location.hash='ruta-'+b.dataset.r});el.querySelectorAll('[data-m]').forEach(b=>{if(b.closest('#pmetric'))return;b.onclick=()=>{location.hash='municipi-'+b.dataset.m}});el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{location.hash='comarca-'+b.dataset.c})}
const itemHtml=r=>`<button class="ritem" data-r="${esc(r.id)}"><span class="th">${thumb(r)}</span><span><b>${esc(r.name)}</b><small>${esc(r.from)} → ${esc(r.to)} · ${fmtH(hoursFor(r.kmcat,r.gain))}</small></span><span class="k">${fmt(r.kmcat)} km</span></button>`;
const munRow=m=>`<button class="mrow" data-m="${m.i}"><span>${esc(m.n)}<small>${esc(comName(m.c))} · ${fmt(m.pob)} ${esc(t('p_pob'))}</small></span><span class="k">${m.km?fmt1(m.km)+' km':'0'}</span></button>`;
function refreshPanel(){const v=app.view;v.v==='plan'?showPlan():v.v==='lloc'?showLloc(v.ll,v.lbl,v.sub,false):v.v==='route'?showRoute(v.id,false):v.v==='com'?showCom(v.id,false):v.v==='mun'?showMun(v.id,false):v.v==='prov'?showProv(v.id,false):showHome()}
let firstHome=true;
function showHome(){
  app.view={v:'home'};if(firstHome){firstHome=false;if(innerWidth<=760)setTimeout(()=>sheet('peek'),40)}stageSel=null;clearMun();restyle();hideHi();startEnd&&startEnd.remove();
  const sv=D.routes.filter(r=>saved.includes(r.id));const top=MUN.filter(m=>m.km>0).sort((a,b)=>b.km-a.km).slice(0,8);
  bindItems(panel(`<h2 class="hello">${esc(t('hello'))}</h2><p class="hint">${esc(t('p_intro'))}</p><button class="plcta" id="plcta"><span class="ic"><svg><use href="#i-route"/></svg></span><span><b>${esc(t('pl_cta'))}</b><small>${esc(t('pl_cta_s'))}</small></span><svg class="ar"><use href="#i-arrow"/></svg></button><button class="plcta trcta" id="trcta"><span class="ic" aria-hidden="true">🚆</span><span><b>${esc(t('tr_cta'))}</b><small>${esc(t('tr_cta_s'))}</small></span><svg class="ar"><use href="#i-arrow"/></svg></button><a class="aboutlnk" href="#inici">${esc(t('about_lnk'))}<svg><use href="#i-arrow"/></svg></a>
  ${sv.length?`<div class="sech"><h3>${esc(t('p_saved'))}</h3></div><div class="rlist">${sv.map(itemHtml).join('')}</div>`:''}
  <div class="sech"><h3>${esc(t('so_t'))}</h3></div><div class="seg full sm" id="hso">${['bcn','tren'].map(k=>`<button data-s="${k}" aria-pressed="${so===k}">${k==='bcn'?'🚲':'🚆'} ${esc(t('so_'+k))}</button>`).join('')}</div><div class="rlist" id="hsol" style="margin-top:8px">${D.routes.filter(r=>r.kind===so).map(itemHtml).join('')}</div>
  <div class="sech"><h3>${esc(t('p_routes'))}</h3></div><div class="rlist">${BASE().map(itemHtml).join('')}</div>
  <div class="sech"><h3>${esc(t('ct_prov'))}</h3></div><div class="chips">${['Barcelona','Girona','Tarragona','Lleida'].map(p=>`<button data-pv="${p}">${p} · ${fmt(S.prov[p].km)} km</button>`).join('')}</div>
  <div class="sech"><h3>${esc(t('p_top'))}</h3></div><div>${top.map(munRow).join('')}</div>`));
  $('#pbody').querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{location.hash='provincia-'+slugOf(b.dataset.pv)});
  $('#plcta').onclick=()=>{location.hash='planifica'};$('#trcta').onclick=()=>{location.hash='trenbici'};
  $('#hso').querySelectorAll('button').forEach(b=>b.onclick=()=>{so=b.dataset.s;store.set('sortides',so);$('#hso').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));const l=$('#hsol');l.innerHTML=D.routes.filter(r=>r.kind===so).map(itemHtml).join('');bindItems(l)});
}
function showRoute(id,move=true){
  const r=D.routes.find(x=>x.id===id);if(!r){showHome();return}
  if(app.view.id!==id)stageSel=null;app.view={v:'route',id};clearMun();
  if(!r.nm&&!app.layers[r.kind]){app.layers[r.kind]=true;applyLayers()}
  restyle();
  if(move){fit(L.latLngBounds(r.lines.flat()));sheet('mid')}
  if(startEnd)startEnd.remove();const f=r.lines[0][0],l=r.lines[r.lines.length-1].slice(-1)[0];
  const pin=(ll,txt,c)=>L.marker(ll,{pane:'top',interactive:false,icon:L.divIcon({className:'',html:`<div class="pin" style="background:${c}">${txt}</div>`,iconSize:[28,28],iconAnchor:[14,14]})});
  startEnd=L.layerGroup([pin(f,'A',css('--green')),pin(l,'B',css('--ink'))]).addTo(map);
  const isSaved=saved.includes(r.id);const h=hoursFor(r.kmcat,r.gain);
  const b=panel(`<div class="rhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button><div class="acts"><button class="ibtn" id="psave" aria-pressed="${isSaved}" aria-label="${esc(t('p_save'))}"><svg><use href="#i-heart"/></svg></button><button class="ibtn" id="pshare" aria-label="${esc(t('p_share'))}"><svg><use href="#i-share"/></svg></button></div></div>
  <div class="tagrow"><span class="tag ${r.kind!=='verda'?'p':'g'}">${esc(t('k_'+r.kind))}</span><span class="tag">${esc(t('lv_'+r.level))}</span><span class="tag">${esc(t('sf_'+r.surface))}</span></div>
  <h2 class="rname">${esc(r.name)}</h2><div class="fromto"><i style="background:var(--green)">A</i>${esc(r.from)}<span>→</span><i style="background:var(--ink)">B</i>${esc(r.to)}</div></div>
  ${r.nm?`${r.av?`<p class="av">${esc(r.av[lang])}</p>`:''}<p class="rtx">${esc(r.tx[lang])}</p>${r.ln?`<div class="trow"><span>🚆</span><span>${esc(t('so_go',{l:r.ln,s:r.st}))}</span></div>`:''}<div class="trow"><span>↩️</span><span>${esc(r.ret[lang])}</span></div>${r.safe?`<div class="trow"><span>🛡️</span><span>${esc(t('so_safe_l',{p:r.safe}))}</span></div>`:''}${r.ln?`<a class="tst" href="https://rodalies.gencat.cat/${lang==='en'?'en':lang}/alteracions_del_servei/" target="_blank" rel="noopener">${esc(t('so_status'))} ↗</a>`:''}`:''}
  <div class="kv"><div><b>${fmt(r.kmcat)} km</b><span>${esc(t(r.nm?'so_km':'p_kmcat'))}</span></div><div><b id="rgain">${r.gain!=null?fmt(r.gain)+' m':'–'}</b><span>${esc(t('gain'))}</span></div>
  <div class="wide"><span><b id="ptime">${fmtH(h)}</b><span>${esc(t('time'))}</span></span><div class="seg sm" id="pace">${['pace_easy','pace_norm','pace_fast'].map((k,i)=>`<button data-p="${i}" aria-pressed="${pace===i}">${esc(t(k))}</button>`).join('')}</div></div></div>
  ${r.prof.length>2?`<div class="sech" style="margin-top:14px"><h3>${esc(t('p_profile'))}</h3><span class="hint">${r.emax!=null?esc(t('alt'))+' '+fmt(r.emax)+' m':''}</span></div><div class="prof" id="prof"><svg></svg></div><div class="slegend"><span><i style="background:#7cc79a"></i>${esc(t('sl_0'))}</span><span><i style="background:#f2c14e"></i>${esc(t('sl_1'))}</span><span><i style="background:#ef8a3c"></i>${esc(t('sl_2'))}</span><span><i style="background:#d6453d"></i>${esc(t('sl_3'))}</span></div>`:`<p class="note" id="noprof">${esc(t('p_noprof'))}</p>`}
  <button class="btn pink" id="rgo" style="width:100%;margin-top:14px"><svg><use href="#i-route"/></svg>${esc(t('rt_go'))}</button><div class="cta2"><button class="btn" id="dl"><svg><use href="#i-dl"/></svg>${esc(t('p_dl'))}</button><button class="btn ghost" id="pshare2"><svg><use href="#i-share"/></svg>${esc(t('p_share'))}</button></div>
  ${r.segs.length>1?`<div class="sech"><h3>${esc(t('p_stages'))}</h3><span class="hint">${r.segs.length}</span></div><div class="stages">${r.segs.map((s,i)=>`<button class="stage" data-st="${i}" aria-current="${stageSel===i}"><span class="no">${i+1}</span><span>${esc(s.l)}<small>${s.g!=null?'+'+fmt(s.g)+' m · ':''}${fmtH(hoursFor(s.km,s.g))}</small></span><span class="k">${fmt1(s.km)} km</span></button>`).join('')}</div>`:''}
  <div id="rst"></div>
  <div class="sech"><h3>${esc(t('p_coms'))}</h3></div><div class="chips">${r.coms.map(([c,k])=>`<button data-c="${esc(c)}">${esc(comName(c))} · ${fmt(k)} km</button>`).join('')}</div>
  <div class="sech"><h3>${esc(t('p_muns'))}</h3><span class="hint">${r.muns.length}</span></div><p class="hint">${esc(r.muns.join(', '))}</p>
  ${Math.abs(r.km-r.kmcat)>1?`<p class="note">${esc(t('p_total',{km:fmt(r.km)}))}</p>`:''}
  <p class="src">${esc(t('p_src'))}: <a href="${esc(r.srcurl)}">${esc(r.src)}</a></p>`);
  $('#pback').onclick=()=>{location.hash='mapa'};bindItems(b);
  $('#pace').querySelectorAll('button').forEach(x=>x.onclick=()=>{pace=+x.dataset.p;store.set('pace',pace);showRoute(id,false);renderCards()});
  b.querySelectorAll('.stage').forEach(x=>x.onclick=()=>{const i=+x.dataset.st;stageSel=stageSel===i?null:i;restyle();b.querySelectorAll('.stage').forEach(y=>y.setAttribute('aria-current',+y.dataset.st===stageSel));if(stageSel!=null){fit(L.latLngBounds(r.lines[i]));drawProfile(r)}else drawProfile(r)});
  trOnRoute(r);
  $('#dl').onclick=()=>gpx(r);$('#rgo').onclick=()=>followRoute(r);
  const share=async()=>{const u=location.href.split('#')[0]+'#ruta-'+r.id;try{if(navigator.share&&window.self===window.top){await navigator.share({title:r.name,url:u});return}await navigator.clipboard.writeText(u);toast(t('p_copied'))}catch(e){toast(u)}};
  $('#pshare').onclick=share;$('#pshare2').onclick=share;
  $('#psave').onclick=()=>{saved=saved.includes(r.id)?saved.filter(x=>x!==r.id):[...saved,r.id];store.set('saved',saved);$('#psave').setAttribute('aria-pressed',saved.includes(r.id));toast(t(saved.includes(r.id)?'p_saved_t':'p_unsaved'))};
  if(r.prof.length>2)drawProfile(r);else profFor(r).then(ok=>{if(ok&&app.view.v==='route'&&app.view.id===id)showRoute(id,false)}).catch(()=>{});
}
/* perfil d'altitud per a les rutes que no en porten: es calcula un cop i es desa al mòbil */
async function profFor(r){if(r._pf||INFRAME)return false;r._pf=1;const k='prof_'+r.id,set=p=>{r.prof=p.prof;r.gain=p.gain;r.emax=p.emax;return true};
  const c=store.get(k,null);if(c&&c.km===r.km)return set(c);
  const pts=r.lines.flat(),cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+map.distance(pts[i-1],pts[i]));
  const e=await elevFor({pts,cum,dist:cum[cum.length-1]});const p={km:r.km,gain:Math.round(e.up/10)*10,emax:Math.round(Math.max(...e.e)),prof:e.d.map((d,i)=>[+(d/1000).toFixed(2),Math.round(e.e[i])])};store.set(k,p);return set(p)}
function drawProfile(r){
  const box=$('#prof');if(!box)return;const s=box.querySelector('svg');
  const pts=[];let acc=0;r.lines.forEach(l=>l.forEach((p,i)=>{if(i)acc+=map.distance(l[i-1],p)/1000;pts.push([acc,p])}));
  const total=r.prof[r.prof.length-1][0],scale=total/(acc||1);
  const draw=()=>{
    const W=box.clientWidth,H=box.clientHeight,pl=36,pb=22,pt=10;if(W<80||H<60)return;
    const ys=r.prof.map(p=>p[1]);const y0=Math.max(0,Math.floor((Math.min(...ys)-20)/50)*50),y1=Math.ceil((Math.max(...ys)+20)/50)*50;
    const X=v=>pl+v/total*(W-pl-6),Y=v=>pt+(1-(v-y0)/(y1-y0))*(H-pt-pb);
    let segs='';for(let i=1;i<r.prof.length;i++){const a=r.prof[i-1],b=r.prof[i];const dx=(b[0]-a[0])*1000;const g=dx>0?(b[1]-a[1])/dx*100:0;const c=g>9?'#d6453d':g>6?'#ef8a3c':g>3?'#f2c14e':'#7cc79a';segs+=`<path d="M${X(a[0]).toFixed(1)},${Y(a[1]).toFixed(1)}L${X(b[0]).toFixed(1)},${Y(b[1]).toFixed(1)}L${X(b[0]).toFixed(1)},${H-pb}L${X(a[0]).toFixed(1)},${H-pb}Z" fill="${c}" opacity=".85"/>`}
    const line=r.prof.map((p,i)=>(i?'L':'M')+X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join('');
    let hl='';if(stageSel!=null){const sg=r.segs[stageSel];hl=`<rect x="${X(sg.o)}" y="${pt}" width="${Math.max(2,X(sg.o+sg.km)-X(sg.o))}" height="${H-pt-pb}" fill="var(--ink)" opacity=".08"/>`}
    const st=total>300?100:total>120?50:total>40?10:total>12?5:1;const xt=[];for(let k=0;k<=total;k+=st)xt.push(k);
    s.setAttribute('viewBox',`0 0 ${W} ${H}`);
    s.innerHTML=`${hl}${segs}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="1.6"/>${[y0,(y0+y1)/2,y1].map(v=>`<line x1="${pl}" x2="${W-6}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="2 4"/><text x="${pl-6}" y="${Y(v)+4}" text-anchor="end">${fmt(v)}</text>`).join('')}
    ${xt.filter((v,i)=>W>360||i%2===0).map(v=>`<text x="${X(v)}" y="${H-4}" text-anchor="middle">${fmt(v)}</text>`).join('')}<text x="${W-4}" y="${H-4}" text-anchor="end">km</text>
    <line id="pc" y1="${pt}" y2="${H-pb}" stroke="var(--ink)" stroke-width="1.5" visibility="hidden"/><circle id="pd" r="5" fill="var(--panel)" stroke="var(--ink)" stroke-width="2.5" visibility="hidden"/><g id="pt" visibility="hidden"><rect rx="8" height="24" fill="var(--ink)"/><text y="16" x="8" fill="var(--panel)" style="stroke:none" font-weight="700"></text></g>
    <rect x="${pl}" y="0" width="${W-pl}" height="${H}" fill="transparent" id="ph"/>`;
    const hit=s.querySelector('#ph'),pc=s.querySelector('#pc'),pd=s.querySelector('#pd'),pg=s.querySelector('#pt'),ptx=pg.querySelector('text'),prc=pg.querySelector('rect');
    const mv=ev=>{const rc=s.getBoundingClientRect();const cx=(ev.touches?ev.touches[0].clientX:ev.clientX)-rc.left;const km=Math.max(0,Math.min(total,(cx-pl)/(W-pl-6)*total));
      let j=0;while(j<r.prof.length-1&&r.prof[j+1][0]<km)j++;const e=r.prof[j][1];
      pc.setAttribute('x1',X(km));pc.setAttribute('x2',X(km));pd.setAttribute('cx',X(km));pd.setAttribute('cy',Y(e));[pc,pd,pg].forEach(n=>n.setAttribute('visibility','visible'));
      ptx.textContent=`${fmt(km,1)} km · ${fmt(e)} m`;const tw=ptx.getComputedTextLength()+16;prc.setAttribute('width',tw);pg.setAttribute('transform',`translate(${Math.min(W-tw-4,Math.max(pl,X(km)-tw/2))},${pt-6})`);
      const tk=km/scale;let lo=0,hi2=pts.length-1;while(lo<hi2){const m=(lo+hi2)>>1;pts[m][0]<tk?lo=m+1:hi2=m}if(pts[lo])showHi(pts[lo][1]);if(ev.cancelable&&ev.touches)ev.preventDefault()};
    hit.addEventListener('mousemove',mv);hit.addEventListener('touchmove',mv,{passive:false});hit.addEventListener('touchstart',mv,{passive:false});
    hit.addEventListener('mouseleave',()=>{[pc,pd,pg].forEach(n=>n.setAttribute('visibility','hidden'));hideHi()});
  };
  if(app.pro)app.pro.disconnect();app.pro=new ResizeObserver(draw);app.pro.observe(box);
}
let flashL=null;function flash(ll){flashL&&flashL.remove();flashL=L.polyline(ll,{pane:'top',color:css('--pink'),weight:9,opacity:.55,interactive:false}).addTo(map);setTimeout(()=>{flashL&&flashL.remove();flashL=null},1800)}
function showHi(ll){if(!hi)hi=L.circleMarker(ll,{pane:'top',radius:8,color:css('--ink'),weight:3,fillColor:'#fff',fillOpacity:1,interactive:false});hi.setLatLng(ll).addTo(map)}
function hideHi(){hi&&hi.remove()}
function gpx(r){
  const segs=r.segs.map(s=>{const l=dec(s.p);return`<trkseg>${l.map((p,i)=>`<trkpt lat="${p[0].toFixed(5)}" lon="${p[1].toFixed(5)}">${s.e&&s.e[i]!=null?`<ele>${s.e[i]}</ele>`:''}</trkpt>`).join('')}</trkseg>`}).join('');
  const x=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rodem" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(r.name)}</name></metadata><trk><name>${esc(r.name)}</name>${segs}</trk></gpx>`;
  const fn='rodem-'+r.id+'.gpx';
  if(window.self!==window.top&&window.claude&&window.claude.use){window.claude.use('downloads').then(dl=>dl?dl.save({filename:fn,data:x}):toast(t('dl_err'))).catch(()=>{});return}
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([x],{type:'application/gpx+xml'}));a.download=fn;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}catch(e){toast(t('dl_err'))}
}
function cmpRows(rows){const mx=Math.max(...rows.map(r=>r[1]),0.0001);return`<div class="cmp">${rows.map(([l,v,me])=>`<span class="l">${esc(l)}</span><span class="b"><i class="${me?'me':''}" style="width:${v/mx*100}%"></i></span><span class="v">${fmt(v,2)}</span>`).join('')}</div>`}
function showMun(i,move=true){
  const m=MUN[i];if(!m){showHome();return}
  app.view={v:'mun',id:i};stageSel=null;restyle();hideHi();startEnd&&startEnd.remove();
  if(app._nofit){app._nofit=false;move=false;sheet('mid')}
  if(move){fit([[m.b[1],m.b[0]],[m.b[3],m.b[2]]]);sheet('mid')}
  hiMun(i);
  const C=S.com[m.c],P=S.prov[PROVN[m.p]];const rs=D.routes.filter(r=>r.muns.includes(m.n));
  const ded=m.seg+m.car+m.cam;const nlP=Object.values(S.com).length;
  const b=panel(`<div class="rhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button></div>
  <div class="tagrow"><span class="tag b">${esc(t('m_tag'))}</span><button class="tag" data-c="${esc(m.c)}" style="border:0">${esc(comName(m.c))}</button><span class="tag">${esc(PROVN[m.p])}</span></div>
  <h2 class="rname">${esc(m.n)}</h2><p class="hint" style="margin-top:4px">${fmt(m.pob)} ${esc(t('m_pob'))} · ${fmt(m.a,1)} ${esc(t('m_area'))}</p></div>
  <button class="plcta" id="pgo"><span class="ic"><svg><use href="#i-route"/></svg></span><span><b>${esc(t('pl_goto',{n:m.n}))}</b><small>${esc(t('pl_cta_s'))}</small></span><svg class="ar"><use href="#i-arrow"/></svg></button>
  ${m.km>0?`<div class="kv"><div><b>${fmt1(m.km)}</b><span>${esc(t('mk_km'))}</span></div><div><b>${fmt(m.h,2)}</b><span>${esc(t('mk_h'))}</span></div>
   <div><b>${fmt(m.trams)}</b><span>${esc(t('m_trams'))}</span></div><div><b>${fmt1(m.comp)}</b><span>${esc(t('m_comp'))}</span></div></div>
   <p class="hint">${esc(t('m_rk',{r:m.rk,t:S.tot.nl}))}${m.rh?' · '+esc(t('m_rh',{r:m.rh})):''} · ${esc(t('m_rkc',{r:MUN.filter(x=>x.c===m.c&&x.km>m.km).length+1,t:C.n,c:lang==='ca'?cArt(C.nm,'a'):C.nm}))}</p>
   ${ded>0?`<div class="sech"><h3>${lang==='en'?'Type of lane':lang==='es'?'Tipo de carril':'Tipus de carril'}</h3></div>${typeBar(m)}<p class="hint" style="margin-top:8px">${m.lit?`${m.lit}% ${lang==='en'?'lit':lang==='es'?'iluminado':'il·luminat'} · `:''}${m.pav}% ${lang==='en'?'paved':lang==='es'?'pavimentado':'pavimentat'}</p>`:''}`
   :`<p class="note" style="margin-top:16px">${esc(t('m_none',{n:m.n}))} ${esc(t('m_none2'))}</p>`}
  <div class="sech"><h3>${esc(t('m_cmp'))}</h3></div>${cmpRows([[t('m_this'),m.h,1],[t('m_com')+' · '+C.nm,C.h],[t('m_prov')+' · '+PROVN[m.p],P.h],[t('m_cat'),S.tot.h]])}
  ${streetsHtml(i)}
  ${rs.length?`<div class="sech"><h3>${esc(t('m_routes'))}</h3></div><div class="rlist">${rs.map(itemHtml).join('')}</div>`:''}
  <p class="note">${esc(t('m_osm_p'))}</p>
  <div class="cta2">${INFRAME?'':`<a class="btn" href="${({ca:"municipis/",es:"es/municipios/",en:"en/municipalities/"})[lang]}${slugOf(m.n)}.html">${esc(t('m_page'))}</a>`}<button class="btn ghost" data-c="${esc(m.c)}">${esc(t('m_gocom'))}</button></div><button class="btn ghost" id="psaveoff" style="width:100%;margin-top:8px"><svg><use href="#i-dl"/></svg>${esc(t('off_btn'))}</button><button class="btn ghost" id="prep" style="width:100%;margin-top:8px">${esc(t('m_report'))}</button>
  <p class="src">${esc(t('p_src'))}: <a href="https://carrilbici.opendata.cat/">carrilbici.opendata.cat</a> · OpenStreetMap (ODbL)</p>`);
  $('#pback').onclick=()=>history.length>1?history.back():(location.hash='mapa');bindItems(b);
  $('#prep').onclick=()=>{$('#n_mun').value=m.n;location.hash='cobertura'};
  $('#pgo').onclick=async()=>planTo({ll:await townLL(m),lbl:m.n});
  $('#psaveoff').onclick=()=>saveOffline(m.b);
}
function hiMun(i){densL.eachLayer(l=>{if(l.feature.properties.i===i){l.setStyle({weight:3,color:pal().ink,opacity:1});l.bringToFront()}else if(l.options.weight===3)densL.resetStyle(l)})}
let comHi=null;function hiCom(c){comHi&&comHi.remove();comHi=c?L.geoJSON(COMF.find(f=>f.properties.c===c),{pane:'lines',interactive:false,style:{color:pal().ink,weight:3.5,fill:false}}).addTo(map):null}
function clearMun(){comHi&&app.view.v!=='com'&&app.view.v!=='prov'&&(comHi.remove(),comHi=null);densL&&densL.eachLayer(l=>{if(l.options.weight===3)densL.resetStyle(l)})}
function streetsHtml(i){
  if(!OSM){if(MUN[i].km>0){ensureOSM();osmReq&&osmReq.then(()=>{if(app.view.v==='mun'&&app.view.id===i)showMun(i,false)})}return''}
  const agg={};OSM.lanes.forEach(u=>{if(u[3]!==i||u[0]==='comp'||u[0]==='proj')return;const n=OSM.names[u[1]]||'';if(!n||/^(carril|via|vía|cami|camí|ciclovia|ciclovía)[ -]?bici(cleta)?$/i.test(n.trim()))return;agg[n]=(agg[n]||0)+u[2]});
  const top=Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,8);if(!top.length)return'';
  const mx=top[0][1];return`<div class="sech"><h3>${esc(t('m_streets'))}</h3></div><div class="cmp">${top.map(([n,v])=>`<span class="l" style="white-space:normal;max-width:170px">${esc(n)}</span><span class="b"><i class="me" style="width:${v/mx*100}%"></i></span><span class="v">${v>=1000?fmt(v/1000,1)+' km':fmt(v)+' m'}</span>`).join('')}</div>`}
function typeBar(m){const ded=m.seg+m.car+m.cam||1;const parts=[[m.seg,'var(--blue)',lang==='en'?'Segregated':lang==='es'?'Segregado':'Segregat'],[m.car,'var(--q2)',lang==='en'?'Painted lane':lang==='es'?'Carril pintado':'Carril pintat'],[m.cam,'var(--green)',lang==='en'?'Bike path':lang==='es'?'Camino bici':'Camí bici']].filter(p=>p[0]>0.005);
  return`<div style="display:flex;height:12px;border-radius:6px;overflow:hidden;margin-top:8px">${parts.map(p=>`<i style="width:${p[0]/ded*100}%;background:${p[1]}"></i>`).join('')}</div><div class="slegend" style="margin-top:8px">${parts.map(p=>`<span><i style="background:${p[1]}"></i>${esc(p[2])} ${fmt1(p[0])} km</span>`).join('')}</div>`}
function showCom(c,move=true){
  const C=D.coms[c],A=S.com[c];if(!C){showHome();return}
  app.view={v:'com',id:c};stageSel=null;restyle();hideHi();startEnd&&startEnd.remove();clearMun();hiCom(c);
  if(move){fit([[C.b[1],C.b[0]],[C.b[3],C.b[2]]]);sheet('mid')}
  const rs=D.routes.filter(r=>r.coms.some(x=>x[0]===c));const ms=MUN.filter(m=>m.c===c).sort((a,b)=>b.km-a.km||b.pob-a.pob);
  const P=S.prov[A.p];
  const b=panel(`<div class="rhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button></div>
  <div class="tagrow"><span class="tag">${esc(t('c_tag'))}</span><span class="tag">${esc(A.p)}</span></div><h2 class="rname">${esc(C.n)}</h2><p class="hint" style="margin-top:4px">${esc(t('c_cap'))}: ${esc(C.cap)} · ${fmt(A.pob)} ${esc(t('m_pob'))}</p></div>
  <div class="kv"><div><b>${fmt(A.km)}</b><span>${esc(t('mk_km'))}</span></div><div><b>${fmt(A.h,2)}</b><span>${esc(t('mk_h'))}</span></div><div><b>${A.nl}/${A.n}</b><span>${esc(t('c_mun'))}</span></div><div><b>${fmt(A.cov,0)} %</b><span>${esc(t('c_cov'))}</span></div></div>
  <p class="hint">${esc(t('c_rk',{r:A.rk}))}</p>
  ${A.km>0?`<div class="sech"><h3>${esc(t('m_cmp'))}</h3></div>${cmpRows([[C.n,A.h,1],[t('m_prov')+' · '+A.p,P.h],[t('m_cat'),S.tot.h]])}`:`<p class="note">${esc(t('c_none'))}</p>`}
  ${rs.length?`<div class="sech"><h3>${esc(t('m_routes'))}</h3></div><div class="rlist">${rs.map(itemHtml).join('')}</div>`:''}
  <div class="sech"><h3>${esc(t('p_muns'))}</h3><span class="hint">${ms.length}</span></div><div>${ms.map(munRow).join('')}</div>`);
  $('#pback').onclick=()=>history.length>1?history.back():(location.hash='mapa');bindItems(b);
}
const PROVB={Barcelona:[[41.19,1.36],[42.32,2.78]],Girona:[[41.65,1.72],[42.5,3.33]],Lleida:[[40.97,0.32],[42.86,1.86]],Tarragona:[[40.52,0.16],[41.59,1.66]]};
function showProv(p,move=true){
  const A=S.prov[p];if(!A){showHome();return}
  app.view={v:'prov',id:p};stageSel=null;restyle();hideHi();startEnd&&startEnd.remove();clearMun();comHi&&comHi.remove();comHi=L.geoJSON({type:'FeatureCollection',features:COMF.filter(f=>S.com[f.properties.c].p===p)},{pane:'lines',interactive:false,style:{color:pal().ink,weight:2.5,fill:false}}).addTo(map);
  if(move){fit(PROVB[p]);sheet('mid')}
  const cs=A.coms.map(c=>({c,...S.com[c]})).filter(c=>c.p===p).sort((x,y)=>y.km-x.km);
  const ms=MUN.filter(m=>PROVN[m.p]===p).sort((x,y)=>y.km-x.km).slice(0,10);
  const b=panel(`<div class="rhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button></div>
  <div class="tagrow"><span class="tag">${esc(t('ct_prov'))}</span></div><h2 class="rname">${esc(p)}</h2><p class="hint" style="margin-top:4px">${fmt(A.pob)} ${esc(t('m_pob'))} · ${fmt(A.n)} ${esc(t('p_muns').toLowerCase())}</p></div>
  <div class="kv"><div><b>${fmt(A.km)}</b><span>${esc(t('mk_km'))}</span></div><div><b>${fmt(A.h,2)}</b><span>${esc(t('mk_h'))}</span></div><div><b>${A.nl}/${A.n}</b><span>${esc(t('c_mun'))}</span></div><div><b>${fmt(A.cov,0)} %</b><span>${esc(t('c_cov'))}</span></div></div>
  <div class="sech"><h3>${esc(t('m_cmp'))}</h3></div>${cmpRows(['Barcelona','Girona','Tarragona','Lleida'].map(q=>[q,S.prov[q].h,q===p]).concat([[t('m_cat'),S.tot.h]]))}
  <div class="sech"><h3>${esc(t('lv_com'))}</h3><span class="hint">${cs.length}</span></div><div>${cs.map(c=>`<button class="mrow" data-c="${c.c}"><span>${esc(c.nm)}<small>${c.nl}/${c.n} ${esc(t('c_mun'))} · ${fmt(c.h,2)} ${esc(t('u_h'))}</small></span><span class="k">${fmt(c.km)} km</span></button>`).join('')}</div>
  <div class="sech"><h3>${esc(t('p_top'))}</h3></div><div>${ms.map(munRow).join('')}</div>`);
  $('#pback').onclick=()=>history.length>1?history.back():(location.hash='mapa');bindItems(b);
}
/* cercador del mapa */
const appGo=bindSearch($('#q'),$('#res'),h=>{$('#q').value='';$('#qclr').classList.remove('on');pickGo(h)});
$('#q').addEventListener('input',()=>$('#qclr').classList.toggle('on',!!$('#q').value));
$('#qclr').onclick=()=>{$('#q').value='';$('#qclr').classList.remove('on');$('#res').classList.remove('on');$('#q').focus()};
$('#q').addEventListener('focus',()=>{if(innerWidth<=760)sheet('full')});
/* full inferior (mòbil) */
let sheetH=null;
function sheet(s){if(innerWidth>760)return;const el=$('#side');const H=innerHeight;const h=s==='peek'?150:s==='full'?H*.9:H*.5;el.style.height=h+'px';sheetH=h;$('#app').style.setProperty('--sheet',h+'px')}
function initSheet(){
  const el=$('#side'),hd=$('#handle'),top=$('#stop');let y0=null,h0=0,moved=false;
  const start=e=>{if(innerWidth>760)return;if(e.target.closest('input,button:not(.handle)'))return;y0=(e.touches?e.touches[0]:e).clientY;h0=el.getBoundingClientRect().height;moved=false;el.classList.add('drag')};
  const move=e=>{if(y0==null)return;const y=(e.touches?e.touches[0]:e).clientY;const h=Math.max(120,Math.min(innerHeight*.92,h0+(y0-y)));if(Math.abs(y-y0)>4)moved=true;el.style.height=h+'px';if(e.cancelable)e.preventDefault()};
  const end=()=>{if(y0==null)return;el.classList.remove('drag');const h=el.getBoundingClientRect().height,H=innerHeight;y0=null;
    if(!moved){sheet(h<H*.4?'mid':h<H*.8?'full':'peek');return}
    const snaps=[150,H*.5,H*.9];let best=snaps[0];snaps.forEach(s=>{if(Math.abs(s-h)<Math.abs(best-h))best=s});el.style.height=best+'px';$('#app').style.setProperty('--sheet',best+'px')};
  [hd,top].forEach(n=>{n.addEventListener('touchstart',start,{passive:true});n.addEventListener('mousedown',start)});
  addEventListener('touchmove',move,{passive:false});addEventListener('mousemove',move);addEventListener('touchend',end);addEventListener('mouseup',end);
}
/* controls */
let tt;function toast(m){const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),3000)}
/* fitxa d'un lloc trobat amb el cercador */
let llocMk=null;const clearLloc=()=>{llocMk&&llocMk.remove();llocMk=null};
function showLloc(ll,lbl,sub,move=true){
  app.view={v:'lloc',ll,lbl,sub};stageSel=null;clearMun();restyle();hideHi();startEnd&&startEnd.remove();clearLloc();const m=munAt(ll),h={ll,lbl,sub};
  llocMk=L.marker(ll,{pane:'top',interactive:false,icon:L.divIcon({className:'',html:'<div class="pin big" style="background:var(--pink)"><svg class="ic"><use href="#i-pin"/></svg></div>',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(map);
  if(move){map.setView(ll,Math.max(15,Math.min(17,map.getZoom())),{animate:false});if(innerWidth<=760)map.panBy([0,innerHeight*.2],{animate:false})}
  const b=panel(`<div class="rhead"><div class="bar"><button class="back" id="pback"><svg><use href="#i-back"/></svg>${esc(t('back'))}</button><div class="acts"><button class="ibtn" id="llsh" aria-label="${esc(t('p_share'))}"><svg><use href="#i-share"/></svg></button></div></div>
   <h2 class="rname">${esc(lbl)}</h2>${sub?`<p class="hint" style="margin-top:4px">${esc(sub)}</p>`:''}</div>
   <button class="btn pink" id="llto" style="width:100%;margin-top:14px"><svg><use href="#i-route"/></svg>${esc(t('ll_to'))}</button><div class="cta2"><button class="btn ghost" id="llfr">${esc(t('pl_from_here'))}</button><button class="btn ghost" data-m="${m.i}">${esc(m.n)}</button></div><div id="llst"></div><div id="llnr"></div>`);trCard(ll);
  bindItems(b);$('#pback').onclick=()=>{location.hash='mapa'};$('#llto').onclick=()=>planTo(h);$('#llfr').onclick=()=>{plan.a={ll,label:lbl};plan.b=null;plan.vs=[];plan.loop=null;plan.res=null;location.hash=planHash()};
  $('#llsh').onclick=async()=>{const u=location.href;try{if(navigator.share&&window.self===window.top){await navigator.share({title:lbl,url:u});return}await navigator.clipboard.writeText(u);toast(t('p_copied'))}catch(e){if(!e||e.name!=='AbortError')toast(u)}};
  sheet('mid');
  poiTile(Math.floor(ll[0]/PT),Math.floor(ll[1]/PT)).then(j=>{const box=$('#llnr');if(!box||app.view.ll!==ll)return;const N={};j.p.forEach(p=>{const d=kmTo(ll,[p[1],p[2]])*1000;if(d<600&&(!N[p[0]]||d<N[p[0]][0]))N[p[0]]=[d,p]});const e=Object.entries(N).sort((a,b)=>a[1][0]-b[1][0]);if(!e.length)return;
    box.innerHTML=`<div class="sech"><h3>${esc(t('ll_near'))}</h3></div>${e.map(([k,[d,p]],i)=>`<button class="mrow" data-n="${i}"><span>${PIC[k][0].length>1||k==='drinking_water'?PIC[k][0]:'🅿️'} ${esc(p[3]||t('poi_'+k))}${p[3]?`<small>${esc(t('poi_'+k))}</small>`:''}</span><span class="k">${fmtD(d)}</span></button>`).join('')}`;
    box.querySelectorAll('[data-n]').forEach(x=>x.onclick=()=>{const p=e[+x.dataset.n][1][1];map.setView([p[1],p[2]],18);showHi([p[1],p[2]])})}).catch(()=>{})}
$('#b_close').onclick=()=>{location.hash='inici'};$('#b_plan').onclick=()=>{location.hash='planifica'};
$('#b_zin').onclick=()=>map.zoomIn();$('#b_zout').onclick=()=>map.zoomOut();
$('#b_home').onclick=()=>{location.hash='mapa';fit([[40.5,0.15],[42.9,3.35]])};
let me;$('#b_loc').onclick=()=>{if(!navigator.geolocation){toast(t('loc_err'));return}
  navigator.geolocation.getCurrentPosition(p=>{const ll=[p.coords.latitude,p.coords.longitude];UPOS=ll;me=me||L.circleMarker(ll,{pane:'top',radius:9,color:'#fff',weight:3,fillColor:css('--blue'),fillOpacity:1}).addTo(map);me.setLatLng(ll);map.setView(ll,14);
    const near=MUN.reduce((a,m)=>{const d=(m.y-ll[0])**2+(m.x-ll[1])**2;return d<a[0]?[d,m]:a},[9,null])[1];if(near){toast(t('near',{n:near.n}));app._nofit=true;location.hash='municipi-'+near.i}},()=>toast(t('loc_err')),{enableHighAccuracy:true,timeout:9000})};
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('in-app')&&!e.target.closest('input')){$('#pop').classList.remove('on');if(app.view.v!=='home')location.hash='mapa'}});
/*MOTOR*/
/*CERCA*/
/*PLANNER*/
/*TREN*/
/* rutes per hash */
let embedded=null;
const HERO_VIEW=()=>innerWidth>900?[[41.33,2.02],[41.5,2.25]]:[[41.36,2.08],[41.46,2.22]];
function setMode(inApp){
  document.documentElement.classList.remove('boot-app');const el=$('#app');document.body.classList.toggle('in-app',inApp);
  if(inApp){if(el.parentNode!==document.body)document.body.appendChild(el);el.classList.remove('embed')}
  else{const f=$('#heroFig');if(el.parentNode!==f)f.appendChild(el);el.classList.add('embed')}
  if(!map)return;
  const touch=matchMedia('(pointer:coarse)').matches;
  if(inApp){map.scrollWheelZoom.enable();map.dragging.enable();map.touchZoom.enable();map.doubleClickZoom.enable()}
  else{map.scrollWheelZoom.disable();map.doubleClickZoom.disable();if(touch){map.dragging.disable();map.touchZoom.disable()}else{map.dragging.enable()}}
  setTimeout(()=>{map.invalidateSize();if(!inApp&&embedded!==false){map.setView([41.397,2.168],innerWidth>900?14:13,{animate:false})}},40);
}
function route(){
  if(!D)return;const h0=location.hash.slice(1);const h=h0;
  if(h0==='prova-planificador'){planSelfTest();return}
  if(h0==='inici'){document.body.classList.contains('in-app')&&setMode(false);if(!app.ready){}scrollTo(0,0)}
  const inApp=h==='mapa'||/^(ruta|comarca|municipi|provincia)-/.test(h)||/^(planifica|trenbici|lloc)(\/|$)/.test(h);
  if(inApp||app.ready){initMap();setMode(inApp)}else{const go=()=>{initMap();if(!document.body.classList.contains('in-app'))setMode(false)};let done=0;const go1=(ev)=>{if(done)return;done=1;EV.forEach(e=>removeEventListener(e,go1,true));('requestIdleCallback' in window)?requestIdleCallback(go,{timeout:600}):setTimeout(go,60)};const EV=['pointerdown','pointermove','touchstart','keydown','wheel'];EV.forEach(e=>addEventListener(e,go1,{capture:true,passive:true}));const sc=()=>{if(scrollY>60){removeEventListener('scroll',sc);go1()}};addEventListener('scroll',sc,{passive:true});const hf=$('#heroFig');hf&&hf.addEventListener('mouseenter',go1);const ph=$('#heroFig img.ph');ph&&(ph.style.cursor='pointer',ph.onclick=()=>{location.hash='mapa'});const later=()=>setTimeout(go1,2500);document.readyState==='complete'?later():addEventListener('load',later,{once:true})}
  if(!inApp){embedded=true;if(h&&document.getElementById(h))document.getElementById(h).scrollIntoView();return}
  embedded=false;
  if(!h.startsWith('lloc'))clearLloc();
  if(h.startsWith('planifica')||h.startsWith('trenbici')){plan.mode=h[0]==='t'?'tren':'bici';if(plan.mode==='bici')trClear();const m=h.split('/');const pp=s=>{const q=(s||'').split(',');const v=q.slice(0,2).map(Number);let nm=null;if(q.length>2){try{nm=decodeURIComponent(q.slice(2).join(','))}catch(e){}}return q[0]&&v.length===2&&v.every(isFinite)?{ll:v,label:nm}:null};
    const was=app.view.v==='plan';if(m.length>1){const old=allP().map(getP).filter(Boolean);const nm=p=>{if(p&&!p.label){const o=old.find(x=>x.label&&Math.abs(x.ll[0]-p.ll[0])<2e-5&&Math.abs(x.ll[1]-p.ll[1])<2e-5);if(o)p.label=o.label}return p};
      const lm=/^l(\d+)-(\d+)$/.exec(m[4]||'');plan.a=nm(pp(m[1]));plan.b=nm(pp(m[2]));if(plan.mode==='tren'){const v=+m[3];if(m[3]&&v<3)plan.tp=v;else if(v>=10&&v<=80)plan.tk=v}else if(PROF[m[3]])plan.prof=m[3];plan.loop=lm?{km:+lm[1],seed:+lm[2]}:null;plan.vs=lm?[]:(m[4]||'').split(';').map(x=>nm(pp(x))).filter(Boolean).slice(0,8);if(m.length>3&&plan.mode==='bici')plan.opt={asf:/a/.test(m[5]||''),flat:/p/.test(m[5]||'')}}
    showPlan();if(!was||m.length>1){plan.res=null;runPlan()}return}
  if(app.view.v==='plan'||plan.layer)clearPlan();
  if(h.startsWith('lloc/')){const m=h.split('/'),q=(m[1]||'').split(','),ll=[+q[0],+q[1]];const d=x=>{try{return decodeURIComponent(x||'')}catch(e){return''}};if(ll.every(isFinite)){showLloc(ll,d(q.slice(2).join(','))||t('pl_point'),d(m.slice(2).join('/')));return}}
  if(h.startsWith('ruta-'))showRoute(h.slice(5));else if(h.startsWith('comarca-'))showCom(h.slice(8));else if(h.startsWith('municipi-'))showMun(+h.slice(9));else if(h.startsWith('provincia-'))showProv(Object.keys(S.prov).find(p=>slugOf(p)===h.slice(10)));else showHome();
}
addEventListener('hashchange',route);
applyLang();
{const go=()=>load().catch(e=>{console.error(e)});if(location.hash.length>1)go();else if(document.readyState==='complete')setTimeout(go,30);else addEventListener('load',()=>setTimeout(go,30),{once:true})}
}
