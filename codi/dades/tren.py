#!/usr/bin/env python3
"""Xarxa de tren per a «Tren + bici»: estacions, línies, parades en ordre, minuts aproximats i freqüència orientativa.
Estacions: ICGC (icgc_llocs.json). Parades: mapa de Rodalies de Catalunya i d'FGC.
Els minuts entre estacions són una estimació: només coneixem bé els temps de les parades marcades amb @ i la resta
s'interpola per distància. L'app ho diu i enllaça amb l'horari oficial.
Quan canviï el servei (obres, línies noves), edita LINIES o AVISOS i executa:  python3 codi/dades/tren.py [relleu.tif]"""
import json, math, os, sys
H = os.path.dirname(os.path.abspath(__file__)); W = os.path.normpath(f'{H}/../../web')
# «Nom@minut» = temps conegut · «Nom~f» = a partir d'aquí, un tren cada f minuts aprox. (cap de setmana)
SUD = 'Estació de França@0; Passeig de Gràcia@6; Sants@12'
LINIES = [
 ('R1', 'renfe', '7DBCEC', 15, 'Molins de Rei@0~30; Sant Feliu de Llobregat; Sant Joan Despí; Cornellà; l\'Hospitalet de Llobregat@14~15; Sants@21; Plaça de Catalunya@26; Arc de Triomf@29; el Clot@33; Sant Adrià de Besòs@38; Badalona@42; Montgat; Montgat Nord; el Masnou@51; Ocata; Premià de Mar; Vilassar de Mar; Cabrera de Mar-Vilassar de Mar; Mataró@68~30; Sant Andreu de Llavaneres; Caldes d\'Estrac; Arenys de Mar@81; Canet de Mar; Sant Pol de Mar; Calella@95; Pineda de Mar; Santa Susanna; Malgrat de Mar; Blanes@108~60; Tordera; Maçanet-Massanes@124'),
 ('R2', 'renfe', '009A44', 30, 'Castelldefels@0; Gavà; Viladecans; el Prat de Llobregat@13; Bellvitge Gornal; Sants@23; Passeig de Gràcia@28; el Clot@33; Sant Andreu@37; Montcada i Reixac; la Llagosta; Mollet-Sant Fost; Montmeló; Granollers Centre@62'),
 ('R2N', 'renfe', 'A9C938', 30, 'Aeroport@0; el Prat de Llobregat@8; Bellvitge Gornal; Sants@19; Passeig de Gràcia@25; el Clot@30; Sant Andreu@34; Montcada i Reixac; la Llagosta; Mollet-Sant Fost; Montmeló; Granollers Centre@59~60; les Franqueses-Granollers Nord; Cardedeu; Llinars del Vallès; Santa Maria de Palautordera; Sant Celoni@81; Gualba; Riells i Viabrea-Breda; Hostalric; Maçanet-Massanes@98'),
 ('R2S', 'renfe', '005F27', 15, SUD + '; Bellvitge Gornal; el Prat de Llobregat; Viladecans; Gavà; Castelldefels@32; Platja de Castelldefels; Garraf; Sitges@46; Vilanova i la Geltrú@54~30; Cubelles; Cunit; Segur de Calafell; Calafell; Sant Vicenç de Calders@73'),
 ('R3', 'renfe', 'E4002B', 60, 'l\'Hospitalet de Llobregat@0; Sants@7; Plaça de Catalunya@12; Arc de Triomf@15; la Sagrera-Meridiana; Fabra i Puig; Torre del Baró; Montcada-Bifurcació; Montcada-Ripollet; Santa Perpètua de Mogoda la Florida; Mollet-Santa Rosa; Parets del Vallès; Granollers-Canovelles@49; les Franqueses del Vallès; la Garriga@60; Figaró; Sant Martí de Centelles - Aiguafreda; Centelles; Balenyà-els Hostalets; Balenyà-Tona-Seva; Vic@90; Manlleu; Torelló; Borgonyà; Sant Quirze de Besora-Montesquiu; la Farga de Bebié; Ripoll@124~150; Campdevànol; Ribes de Freser; Planoles; Toses; la Molina@168; Urtx-Alp; Puigcerdà@180; la Tor de Querol@186'),
 ('R4', 'renfe', 'F7A30E', 30, 'Sant Vicenç de Calders@0~60; el Vendrell; l\'Arboç; els Monjos; Vilafranca del Penedès@24~30; la Granada; Lavern-Subirats; Sant Sadurní d\'Anoia@36; Gelida; Martorell Central@47; Castellbisbal; el Papiol; Molins de Rei@59; Sant Feliu de Llobregat; Sant Joan Despí; Cornellà; l\'Hospitalet de Llobregat@73; Sants@80; Plaça de Catalunya@85; Arc de Triomf@88; la Sagrera-Meridiana; Fabra i Puig; Torre del Baró; Montcada-Bifurcació; Montcada i Reixac-Manresa; Montcada i Reixac-Santa Maria; Cerdanyola del Vallès@107; Barberà del Vallès; Sabadell Sud; Sabadell Centre@116; Sabadell Nord; Terrassa Est; Terrassa Estació del Nord@127~60; Sant Miquel de Gonteres-Viladecavalls; Viladecavalls; Vacarisses-Torreblanca; Vacarisses; Castellbell i el Vilar-Monistrol de Montserrat; Sant Vicenç de Castellet@157; Manresa@165'),
 ('R7', 'renfe', 'B57CBB', 30, 'Fabra i Puig@0; Torre del Baró; Montcada-Bifurcació; Montcada i Reixac-Manresa; Montcada i Reixac-Santa Maria; Cerdanyola del Vallès; Cerdanyola-Universitat@21'),
 ('R8', 'renfe', '8C0061', 60, 'Martorell Central@0; Castellbisbal; Rubí Can Vallhonrat; Sant Cugat Coll Favà; Cerdanyola-Universitat@21; Santa Perpètua de Mogoda Riera de Caldes; Mollet-Sant Fost; Montmeló; Granollers Centre@42'),
 ('R11', 'renfe', '0064A7', 60, 'Sants@0; Passeig de Gràcia@6; el Clot; Sant Andreu; Granollers Centre@33; Sant Celoni@50; Gualba; Riells i Viabrea-Breda; Hostalric; Maçanet-Massanes@65; Sils; Caldes de Malavella; Riudellots; Fornells de la Selva; Girona@88; Celrà; Bordils-Juià; Flaçà@101; Sant Jordi Desvalls; Camallera; Sant Miquel de Fluvià; Vilamalla; Figueres@124~120; Vilajuïga; Llançà@141; Colera; Portbou@152; Cervera de la Marenda@160'),
 ('RG1', 'renfe', '0064A7', 240, 'Mataró@0; Arenys de Mar; Calella; Blanes@40; Tordera; Maçanet-Massanes@56; Sils; Caldes de Malavella; Riudellots; Fornells de la Selva; Girona@82; Celrà; Bordils-Juià; Flaçà; Sant Jordi Desvalls; Camallera; Sant Miquel de Fluvià; Vilamalla; Figueres@118'),
 ('R12', 'renfe', 'FFD400', 240, 'l\'Hospitalet de Llobregat@0; Sants@7; Plaça de Catalunya@12; Arc de Triomf@15; Sabadell Centre; Terrassa Estació del Nord@55; Sant Vicenç de Castellet@84; Manresa@92; Rajadell; Aguilar de Segarra; Seguers-Sant Pere Sallavinera; Calaf@125; Sant Martí Sesgueioles; Sant Guim de Freixenet; Cervera@155; Tàrrega@168; Anglesola; Bellpuig; Castellnou de Seana; Golmés; Mollerussa@188; Bell-lloc d\'Urgell; Lleida-Pirineus@212'),
 ('R13', 'renfe', 'E8308A', 240, SUD + '; Vilanova i la Geltrú@50; Sant Vicenç de Calders@66; Roda de Mar; Roda de Berà; Salomó; Vilabella; Nulles-Bràfim; Valls@96; la Plana-Picamoixons@101; la Riba; Vilaverd; Montblanc@115; l\'Espluga de Francolí; Vimbodí; Vinaixa; la Floresta; les Borges Blanques@148; Juneda; Puigverd de Lleida-Artesa de Lleida; Lleida-Pirineus@168'),
 ('R14', 'renfe', '6E4C9A', 180, SUD + '; Vilanova i la Geltrú@50; Sant Vicenç de Calders@66; Torredembarra; Altafulla-Tamarit; Tarragona@84; Vila-seca; Reus@100; la Selva del Camp; Alcover; la Plana-Picamoixons@118; la Riba; Vilaverd; Montblanc@132; l\'Espluga de Francolí; Vimbodí; Vinaixa; la Floresta; les Borges Blanques@164; Juneda; Puigverd de Lleida-Artesa de Lleida; Lleida-Pirineus@184'),
 ('R15', 'renfe', '9A8B75', 120, SUD + '; Vilanova i la Geltrú@50; Sant Vicenç de Calders@66; Torredembarra; Altafulla-Tamarit; Tarragona@84; Vila-seca; Reus@100~240; les Borges del Camp; Riudecanyes-Botarell; Duesaigües-l\'Argentera; Pradell; Marçà-Falset@130; Capçanes; els Guiamets; Móra la Nova@147; Ascó; Flix; Riba-roja d\'Ebre@175'),
 ('R16', 'renfe', 'B5123E', 120, SUD + '; Vilanova i la Geltrú@50; Sant Vicenç de Calders@66; Torredembarra; Altafulla-Tamarit; Tarragona@84; Vila-seca; Port Aventura; Cambrils@103; l\'Hospitalet de l\'Infant; l\'Ametlla de Mar@124; l\'Ampolla-el Perelló-Deltebre; Camarles-Deltebre; l\'Aldea-Amposta-Tortosa@143; Campredó; Tortosa@158'),
 ('R17', 'renfe', 'F47216', 180, SUD + '; Vilanova i la Geltrú@50; Sant Vicenç de Calders@66; Torredembarra; Altafulla-Tamarit; Tarragona@84'),
 ('RL2', 'fgc', '9B2743', 240, 'Lleida-Pirineus@0; Alcoletge; Vilanova de la Barca; Térmens; Vallfogona de Balaguer; Balaguer@30; Gerb; Sant Llorenç de Montgai; Vilanova de la Sal; Santa Linya; Àger; Cellers-Llimiana@68; Guàrdia de Tremp; Tremp@83; Salàs de Pallars; la Pobla de Segur@97'),
 ('S1', 'fgc', 'E87D1E', 12, 'Catalunya@0; Provença@3; Gràcia@6; Sarrià@13; Peu del Funicular; Baixador de Vallvidrera; les Planes; la Floresta*; Valldoreix; Sant Cugat Centre@27; Mira-sol; Hospital General; Rubí Centre@34; les Fonts; Terrassa-Rambla@44; Vallparadís-Universitat; Terrassa Estació del Nord; Terrassa-Nacions Unides@50'),
 ('S2', 'fgc', '79AE1F', 12, 'Catalunya@0; Provença@3; Gràcia@6; Sarrià@13; Peu del Funicular; Baixador de Vallvidrera; les Planes; la Floresta*; Valldoreix; Sant Cugat Centre@27; Volpelleres; Sant Joan; Bellaterra; Universitat Autònoma@35; Sant Quirze; Sabadell-Can Feu-Gràcia; Sabadell-Plaça Major@45; La Creu Alta; Sabadell Nord; Sabadell-Parc del Nord@51'),
 ('R5', 'fgc', '3FA9D5', 60, 'Espanya@0; Magòria-la Campana; Ildefons Cerdà; l\'Hospitalet-Av. Carrilet@10; Almeda; Cornellà-Riera; Sant Boi@19; Molí Nou; Colònia Güell; Santa Coloma de Cervelló; Sant Vicenç dels Horts@27; Can Ros; Quatre Camins; Pallejà; Sant Andreu de la Barca@35; el Palau; Martorell Vila Castellbisbal; Martorell Central@42; Martorell-Enllaç@44; Abrera; Olesa de Montserrat@55; Aeri de Montserrat@62; Monistrol de Montserrat@66; Castellbell i el Vilar; Sant Vicenç-Castellgalí; Manresa-Viladordis; Manresa-Alta; Manresa-Baixador@90'),
 ('R6', 'fgc', '1B6AA5', 60, 'Espanya@0; l\'Hospitalet-Av. Carrilet@10; Almeda; Cornellà-Riera; Sant Boi@19; Molí Nou; Sant Vicenç dels Horts@27; Quatre Camins; Pallejà; Sant Andreu de la Barca@35; Martorell Vila Castellbisbal; Martorell Central@42; Martorell-Enllaç@44; Sant Esteve Sesrovires; la Beguda; Can Parellada; Masquefa@58; Piera@68; Vallbona d\'Anoia; Capellades; la Pobla de Claramunt; Vilanova del Camí; Igualada@92'),
]
# estacions que l'ICGC no té o que té amb un altre nom
EXTRA = {'les Franqueses-Granollers Nord': (41.6171, 2.2945), 'la Tor de Querol': (42.4590, 1.9045), 'Cervera de la Marenda': (42.4416, 3.1635), 'la Sagrera-Meridiana': (41.4222, 2.1866), 'la Floresta*': (41.4445, 2.0727), 'Espanya': (41.3745, 2.1486)}
NOM = {'la Floresta*': 'la Floresta', 'Sants': 'Barcelona Sants', 'Plaça de Catalunya': 'Barcelona Plaça de Catalunya', 'Catalunya': 'Barcelona Plaça de Catalunya (FGC)', 'Arc de Triomf': 'Barcelona Arc de Triomf', 'Passeig de Gràcia': 'Barcelona Passeig de Gràcia', 'el Clot': 'Barcelona el Clot', 'Sant Andreu': 'Barcelona Sant Andreu', 'Fabra i Puig': 'Barcelona Fabra i Puig',
       'Espanya': 'Barcelona Plaça Espanya (FGC)', 'Provença': 'Barcelona Provença', 'Gràcia': 'Barcelona Gràcia', 'Sarrià': 'Barcelona Sarrià', 'Estació de França': 'Barcelona Estació de França', 'Torre del Baró': 'Barcelona Torre del Baró', 'la Sagrera-Meridiana': 'Barcelona la Sagrera-Meridiana', 'Lleida-Pirineus': 'Lleida Pirineus', 'Terrassa Estació del Nord': 'Terrassa Estació del Nord',
       'Cornellà-Riera': 'Cornellà Riera (FGC)', 'Universitat Autònoma': 'Universitat Autònoma (UAB)', 'Sant Martí de Centelles - Aiguafreda': 'Sant Martí de Centelles-Aiguafreda', 'La Creu Alta': 'Sabadell la Creu Alta'}
# trams afectats: (línia, de, fins, tipus, text). tipus: 'bus' = no hi va el tren; 'avis' = hi va, però compte
AVISOS = [
 ('R3', 'l\'Hospitalet de Llobregat', 'la Garriga', 'bus', {'ca': 'Per obres, entre Barcelona i la Garriga l’R3 es fa en bus, amb lloc per a 5 bicis com a màxim.', 'es': 'Por obras, entre Barcelona y La Garriga la R3 se hace en autobús, con sitio para 5 bicis como máximo.', 'en': 'Because of works, the R3 is replaced by buses between Barcelona and La Garriga, with room for 5 bikes at most.'}),
 ('R15', 'Móra la Nova', 'Riba-roja d\'Ebre', 'avis', {'ca': 'El tram de Móra la Nova a Riba-roja va estar tallat el 2026. Comprova que hi hagi servei.', 'es': 'El tramo de Móra la Nova a Riba-roja estuvo cortado en 2026. Comprueba que haya servicio.', 'en': 'The Móra la Nova–Riba-roja stretch was closed during 2026. Check that trains are running.'}),
]
AVISOS_DATA = '2026-12-17'


def main(dem=None):
    I = json.load(open(f'{H}/icgc_llocs.json'))['estacions']; pos = {}
    for n, y, x in I: pos.setdefault(n.replace('Est. ', '', 1) if n.startswith('Est. ') else n, []).append((y, x))
    for n in ('Roda de Mar', 'Port Aventura'): pos[n] = pos[f'Baixador de {n}']
    for n, (la, lo) in EXTRA.items(): pos[n] = [(round(la * 1e5), round(lo * 1e5))]
    # la Floresta del Vallès i la de les Garrigues: la primera, si l'ICGC la té, és la que cau prop de Sant Cugat
    v = [p for p in pos.get('la Floresta', []) if p[0] < 4146000]
    if v: pos['la Floresta*'] = v[:1]
    pos['la Floresta'] = [p for p in pos['la Floresta'] if p[0] > 4146000] or pos['la Floresta']
    ST, ix, L = [], {}, []; km = lambda a, b: math.hypot((a[0] - b[0]) * 1.11195, (a[1] - b[1]) * 1.11195 * .748) / 1000
    for lid, op, col, fr, txt in LINIES:
        sq, mn, fq, f = [], [], [], fr
        for tok in txt.split(';'):
            tok = tok.strip(); t = None
            if '~' in tok: tok, f = tok.split('~'); f = int(f)
            if '@' in tok: tok, t = tok.split('@'); t = int(t)
            if tok not in pos: sys.exit(f'{lid}: no trobo l\'estació «{tok}»')
            if tok not in ix: ix[tok] = len(ST); ST.append([NOM.get(tok, tok[0].upper() + tok[1:]), *pos[tok][0]])
            sq.append(ix[tok]); mn.append(t); fq.append(f)
        kn = [i for i, m in enumerate(mn) if m is not None]; P = [ST[i][1:3] for i in sq]
        if kn[0] != 0 or kn[-1] != len(sq) - 1: sys.exit(f'{lid}: falten minuts als extrems')
        for a, b in zip(kn, kn[1:]):
            d = [km(P[i], P[i + 1]) + 1.1 for i in range(a, b)]; t, s = mn[a], sum(d)            # +1,1 km per cada parada (frenada i arrencada)
            v = s / max(1, mn[b] - mn[a]) * 60
            if not 18 < v < 130: print(f'  compte: {lid} {ST[sq[a]][0]} → {ST[sq[b]][0]}: {v:.0f} km/h')
            for i in range(a + 1, b): t += (mn[b] - mn[a]) * d[i - a - 1] / s; mn[i] = t
        for i in range(len(sq) - 1):
            if km(P[i], P[i + 1]) > 45: print(f'  compte: {lid} {ST[sq[i]][0]} → {ST[sq[i + 1]][0]}: {km(P[i], P[i + 1]):.0f} km sense parades')
        av = []
        for l, a, b, k, tx in AVISOS:
            if l == lid: i, j = sorted((sq.index(ix[a]), sq.index(ix[b]))); av.append([i, j, k, tx])
        L.append({'id': lid, 'op': op, 'c': col, 's': sq, 'm': [round(m) for m in mn], 'f': fq, **({'av': av} if av else {})})
    if dem and os.path.exists(dem):
        sys.path.insert(0, H); from catalunya import Dem
        for s, e in zip(ST, Dem(dem).at([s[1] for s in ST], [s[2] for s in ST])): s.append(int(round(float(e))))
    else:
        old = {s[0]: s[3] for s in json.load(open(f'{W}/tren.json'))['st']} if os.path.exists(f'{W}/tren.json') else {}
        for s in ST: s.append(old.get(s[0], 0))
    json.dump({'v': 1, 'av': AVISOS_DATA, 'st': ST, 'ln': L}, open(f'{W}/tren.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(ST), 'estacions,', len(L), 'línies,', os.path.getsize(f'{W}/tren.json') // 1000, 'kB')


if __name__ == '__main__': main(*sys.argv[1:2])
