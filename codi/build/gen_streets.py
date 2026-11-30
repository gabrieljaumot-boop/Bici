# Executat dins de gen_pages.py: una pàgina per a cada carrer o via amb ≥1 km de carril bici (ca/es/en).
ST = {
 'ca': dict(k='Carril bici', idx='Carrers amb carril bici de Catalunya', idxd='Els {n} carrers i vies de Catalunya amb més d’un quilòmetre de carril bici: Diagonal, Gran Via, Meridiana, vies verdes i molts més, amb mapa i longitud.',
   idxl='Els {n} carrers i vies amb més d’1 km de carril bici, municipi per municipi. Toca’n un per veure el mapa del tram i planificar-hi una ruta.',
   t='Carril bici: {s} ({m}) · {km} km · Rodem', d='{s} ({m}) té {km} km de carril bici{tp}. Mapa del tram, tipus de carril i com planificar-hi una ruta en bici.',
   lead='<b>{s}</b> té <b>{km} km de carril bici</b> a {m}{tp}. És la {r} via amb més carril del municipi.', cap='El carril bici {s} (rosa) i la resta de carrils de {m} (blau).',
   types='Tipus de carril', tseg='segregat', tcar='pintat a la calçada', tcam='camí bici', tpx=', majoritàriament {t}', go='Planifica una ruta per aquí', gob='Com hi vaig?', gop='Obre el planificador amb la ruta d’una punta a l’altra del tram, per carrils bici i carrers tranquils.',
   oth='Altres carrers de {m} amb carril bici', near='Carrers amb carril bici a prop', mun='Fitxa de {m}',
   q1='Té carril bici {s}?', a1='Sí. {s} té {km} km de carril bici a {m}, segons OpenStreetMap (novembre de 2026).', q2='Quin tipus de carril bici té {s}?', a2='El {p}% és carril {t}.',
   q3='Com puc anar en bici per {s}?', a3='Obre el planificador de Rodem: et porta fins al carril bici {s} pels carrers més tranquils, amb indicacions pas a pas.', all='Tots els carrers amb carril bici'),
 'es': dict(k='Carril bici', idx='Calles con carril bici de Cataluña', idxd='Las {n} calles y vías de Cataluña con más de un kilómetro de carril bici: Diagonal, Gran Via, Meridiana, vías verdes y muchas más, con mapa y longitud.',
   idxl='Las {n} calles y vías con más de 1 km de carril bici, municipio por municipio. Toca una para ver el mapa del tramo y planificar una ruta.',
   t='{s} ({m}): carril bici de {km} km · Rodem', d='{s} ({m}) tiene {km} km de carril bici{tp}. Mapa del tramo, tipo de carril y cómo planificar una ruta en bici.',
   lead='<b>{s}</b> tiene <b>{km} km de carril bici</b> en {m}{tp}. Es la {r} vía con más carril del municipio.', cap='El carril bici de {s} (rosa) y el resto de carriles de {m} (azul).',
   types='Tipo de carril', tseg='segregado', tcar='pintado en la calzada', tcam='camino bici', tpx=', mayoritariamente {t}', go='Planifica una ruta por aquí', gob='¿Cómo llego?', gop='Abre el planificador con la ruta de un extremo al otro del tramo, por carriles bici y calles tranquilas.',
   oth='Otras calles de {m} con carril bici', near='Calles con carril bici cerca', mun='Ficha de {m}',
   q1='¿Tiene carril bici {s}?', a1='Sí. {s} tiene {km} km de carril bici en {m}, según OpenStreetMap (noviembre de 2026).', q2='¿Qué tipo de carril bici tiene {s}?', a2='El {p}% es carril {t}.',
   q3='¿Cómo puedo ir en bici por {s}?', a3='Abre el planificador de Rodem: te lleva hasta el carril bici de {s} por las calles más tranquilas, con indicaciones paso a paso.', all='Todas las calles con carril bici'),
 'en': dict(k='Bike lane', idx='Streets with bike lanes in Catalonia', idxd='The {n} streets and paths in Catalonia with over a kilometre of bike lane: Diagonal, Gran Via, Meridiana, greenways and many more, with map and length.',
   idxl='The {n} streets and paths with over 1 km of bike lane, town by town. Tap one to see the map and plan a route along it.',
   t='Bike lane: {s} ({m}) · {km} km · Rodem', d='{s} ({m}) has {km} km of bike lane{tp}. Map of the section, lane type and how to plan a bike route along it.',
   lead='<b>{s}</b> has <b>{km} km of bike lane</b> in {m}{tp}. It ranks {r} in town by bike lane length.', cap='The bike lane on {s} (pink) and the rest of the lanes in {m} (blue).',
   types='Lane type', tseg='segregated', tcar='painted on the road', tcam='bike path', tpx=', mostly {t}', go='Plan a route along here', gob='How do I get there?', gop='Open the planner with a route from one end of the section to the other, along bike lanes and quiet streets.',
   oth='Other streets in {m} with bike lanes', near='Nearby streets with bike lanes', mun='{m} town page',
   q1='Does {s} have a bike lane?', a1='Yes. {s} has {km} km of bike lane in {m}, according to OpenStreetMap (November 2026).', q2='What type of bike lane does {s} have?', a2='{p}% is a {t} lane.',
   q3='How can I cycle along {s}?', a3='Open Rodem’s planner: it takes you to the {s} bike lane along the quietest streets, with turn-by-turn directions.', all='All streets with bike lanes'),
}
CSS2 += ".map .hl{fill:none;stroke:var(--pink);stroke-width:5;stroke-linecap:round;stroke-linejoin:round}.map .lane.fa{opacity:.45}\n"
def street_svg(mi, nm, W=900, H=520):
    segs = SGEO[(mi, nm)]; pts_all = [p for _, _, e in segs for p in dec5(e)]
    ys = [p[0] for p in pts_all]; xs = [p[1] for p in pts_all]
    b = (min(xs), min(ys), max(xs), max(ys)); dx = max((b[2] - b[0]) * .25, .004); dy = max((b[3] - b[1]) * .25, .003)
    b = fitb((b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy), W, H); P = projf(b, W, H, 0)
    w_, s_, e_, n_ = b
    inb = lambda p: w_ <= p[1] <= e_ and s_ <= p[0] <= n_
    mun = ''.join(f'<path class="mun" d="{geom_path(f["geometry"], P)}"/>' for j, f in enumerate(MS) if _bb_hit(j, b))
    fa = []
    for j in set([mi] + [x['i'] for _, x in NEAR[mi][:12]]):
        for c_, enc in LBM[j]:
            q = dec5(enc)
            if len(q) < 2 or not any(inb(p) for p in q[::3] + [q[-1]]): continue
            fa.append('M' + 'L'.join(f'{round(a)},{round(b2)}' for a, b2 in (P(p[1], p[0]) for p in q)))
    hl = ''.join('M' + 'L'.join(f'{a:.1f},{b2:.1f}' for a, b2 in (P(p[1], p[0]) for p in dec5(e))) for _, _, e in segs)
    return f'<svg class="map" viewBox="0 0 {W} {H}" role="img" aria-label="{E(nm)}">{mun}<path class="lane fa" d="{"".join(fa)}"/><path class="hl" d="{hl}"/></svg>'
def street_ends(mi, nm):
    ends = []
    for _, _, e in SGEO[(mi, nm)]:
        q = dec5(e)
        if q: ends += [q[0], q[-1]]
    best = (0, ends[0], ends[-1])
    for i_ in range(len(ends)):
        for j_ in range(i_ + 1, len(ends)):
            d_ = (ends[i_][0] - ends[j_][0]) ** 2 + ((ends[i_][1] - ends[j_][1]) * .75) ** 2
            if d_ > best[0]: best = (d_, ends[i_], ends[j_])
    return best[1], best[2]
SKEYS = sorted(SPG, key=lambda k: -streets[k[0]][k[1]])
SMETA = {}
for key in SKEYS:
    mi, nm = key; segs = SGEO[key]; by = collections.Counter()
    for c_, ln, _ in segs: by[c_] += ln
    tot = sum(by.values()) or 1; dom, dv = by.most_common(1)[0]
    rank = [k for k, _ in streets[mi].most_common()].index(nm) + 1
    SMETA[key] = dict(by=by, tot=tot, dom=dom, pct=round(dv / tot * 100), rank=rank, ends=street_ends(mi, nm), c=((min(p[0] for _, _, e in segs for p in dec5(e)) + max(p[0] for _, _, e in segs for p in dec5(e))) / 2, (min(p[1] for _, _, e in segs for p in dec5(e)) + max(p[1] for _, _, e in segs for p in dec5(e))) / 2))
for lg in LGS:
    CUR[0] = lg; Z = ST[lg]; dep = SDIR[lg].count('/') + 1; up = '../' * dep; hq = '' if lg == 'ca' else '?lang=' + lg; T = L[lg]
    tname = {'seg': Z['tseg'], 'carril': Z['tcar'], 'cami': Z['tcam']}
    for key in SKEYS:
        mi, nm = key; m = MUN[mi]; M_ = SMETA[key]; v = streets[mi][nm]
        tp = F(Z['tpx'], t=tname.get(M_['dom'], M_['dom'])) if M_['pct'] >= 60 else ''
        kw = dict(s=nm, m=m['n'], km=km(v / 1000), tp=tp, r=ordn(M_['rank'], lg))
        a_, b_ = M_['ends']
        plan_url = f"{up}index.html{hq}#planifica/{a_[0]:.5f},{a_[1]:.5f},{_q(nm)}/{b_[0]:.5f},{b_[1]:.5f},{_q(nm)}/segur"
        bars = ''.join(f"<span>{E(cap1(tname.get(c_, c_)))}</span><span class='b'><i style='width:{ln / M_['tot'] * 100:.0f}%'></i></span><span class='v'>{km(ln / 1000)} km</span>" for c_, ln in M_['by'].most_common())
        others = [(k2, streets[mi][k2[1]]) for k2 in SKEYS if k2[0] == mi and k2 != key]
        near = sorted([(hav({'y': M_['c'][0], 'x': M_['c'][1]}, {'y': SMETA[k2]['c'][0], 'x': SMETA[k2]['c'][1]}), k2) for k2 in SKEYS if k2[0] != mi], key=lambda t: t[0])[:6]
        oth = (f"<h2>{F(Z['oth'], m=E(m['n']))}</h2><ul class='tags'>" + ''.join(f"<li><a href='{up}{spath(lg, k2)}'>{E(k2[1])} · {km(v2 / 1000)} km</a></li>" for k2, v2 in others[:20]) + '</ul>') if others else ''
        nr = f"<h2>{Z['near']}</h2><ul class='tags'>" + ''.join(f"<li><a href='{up}{spath(lg, k2)}'>{E(k2[1])} ({E(MUN[k2[0]]['n'])})</a></li>" for d_, k2 in near) + '</ul>'
        faq = [(F(Z['q1'], **kw), F(Z['a1'], **kw)), (F(Z['q2'], **kw), F(Z['a2'], p=M_['pct'], t=tname.get(M_['dom'], M_['dom']))), (F(Z['q3'], **kw), F(Z['a3'], **kw))]
        body = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › <a href='index.html'>{Z['idx']}</a> › <a href='{up}{mpath(lg, m)}'>{E(m['n'])}</a></nav><p class='muted'>{Z['k']}</p><h1>{E(nm)}, {E(m['n'])}</h1>"
                f"<p class='lead'>{F(Z['lead'], **{k: E(v_) if k in ('s', 'm') else v_ for k, v_ in kw.items()})}</p>"
                f"<figure style='margin:0'>{street_svg(mi, nm)}<figcaption class='muted' style='font-size:13.5px'>{E(F(Z['cap'], s=nm, m=m['n']))}</figcaption></figure>"
                f"<div class='cta alt'><p>{Z['go']}<br><span class='muted' style='font-weight:400;font-size:15px'>{Z['gop']}</span></p><a class='btn pink' href='{plan_url}'>{Z['gob']}</a></div>"
                f"<h2>{Z['types']}</h2><div class='bars'>{bars}</div>{oth}{nr}"
                f"<h2>{L3[lg]['faqh']}</h2>" + ''.join(f"<h3>{E(q)}</h3><p>{E(a2)}</p>" for q, a2 in faq)
                + f"<ul class='tags' style='margin-top:28px'><li><a href='{up}{mpath(lg, m)}'>{E(F(Z['mun'], m=m['n']))}</a></li><li><a href='index.html'>{Z['all']}</a></li></ul>")
        ld = {'@context': 'https://schema.org', '@type': 'Place', 'name': f"{nm}, {m['n']}", 'description': F(Z['d'], **kw), 'geo': {'@type': 'GeoCoordinates', 'latitude': round(M_['c'][0], 5), 'longitude': round(M_['c'][1], 5)},
              'containedInPlace': {'@type': 'City', 'name': m['n']}, 'url': f"{SITE}/{spath(lg, key)}"}
        page(lg, spath(lg, key), {k: spath(k, key) for k in LGS}, F(Z['t'], **kw), F(Z['d'], **kw), body, dep, faq,
             [('Rodem', ''), (Z['idx'], f"{SDIR[lg]}/index.html"), (m['n'], mpath(lg, m)), (nm, spath(lg, key))], ld, f"og/m/{m['s']}.jpg" if os.path.exists(f"{D}/og/m/{m['s']}.jpg") else None)
        urls.append(f"{SITE}/{spath(lg, key)}")
    # índex
    bym = collections.defaultdict(list)
    for key in SKEYS: bym[key[0]].append(key)
    order = sorted(bym, key=lambda mi: -sum(streets[mi][k[1]] for k in bym[mi]))
    ib = (f"<nav class='bc'><a href='{up}index.html{hq}'>Rodem</a> › {Z['idx']}</nav><h1>{Z['idx']}</h1><p class='lead'>{F(Z['idxl'], n=len(SKEYS))}</p>"
          + ''.join(f"<h2><a href='{up}{mpath(lg, MUN[mi])}'>{E(MUN[mi]['n'])}</a></h2><div class='grid'>" + ''.join(f"<a href='{up}{spath(lg, k)}'>{E(k[1])} <span class='muted'>{km(streets[mi][k[1]] / 1000)} km</span></a>" for k in bym[mi]) + '</div>' for mi in order))
    page(lg, f"{SDIR[lg]}/index.html", {k: f"{SDIR[k]}/index.html" for k in LGS}, Z['idx'] + ' · Rodem', F(Z['idxd'], n=len(SKEYS)), ib, dep, None, [('Rodem', ''), (Z['idx'], f"{SDIR[lg]}/index.html")])
    urls.append(f"{SITE}/{SDIR[lg]}/index.html")
