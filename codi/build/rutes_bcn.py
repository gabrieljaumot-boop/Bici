#!/usr/bin/env python3
"""Rutes des de Barcelona: en bici des de casa (kind 'bcn') i tren + bici (kind 'tren').

Les de l'AMB, el Vallès i el Maresme es tracen amb el motor del planificador sobre web/xarxa (traca.js).
Les altres són trams de rutes que ja tenim (Transcat, Pirinexus i vies verdes).
Escriu-les dins web/data.json; si ja hi eren, les substitueix. Després cal executar build_html.py i gen_pages.py."""
import json, math, os, subprocess, sys
import numpy as np
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
B = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(os.path.dirname(os.path.dirname(B)), 'web')
DATA = json.load(open(f'{W}/data.json')); OLD = {r['id']: r for r in DATA['routes']}
P = dict(arc=(41.3917, 2.1808), esp=(41.3748, 2.1490), sants=(41.3795, 2.1405), mar=(41.4180, 2.2262), montcada=(41.4855, 2.1870), cerd=(41.4917, 2.1405),
  sc=(41.4672, 2.0850), ripollet=(41.4970, 2.1570), sbd=(41.5475, 2.1090), terr=(41.5615, 2.0105), papiol=(41.4370, 2.0120), molins=(41.4080, 2.0190), corn=(41.3610, 2.0740),
  bdn=(41.4465, 2.2490), montgat=(41.4686, 2.2800), masnou=(41.4790, 2.3130), premia=(41.4902, 2.3590), vilassar=(41.5025, 2.3930), mataro=(41.5335, 2.4455),
  calella=(41.6125, 2.6590), blanes=(41.6740, 2.7790), sab=(41.4480, 1.9770), martorell=(41.4740, 1.9280), prat=(41.3250, 2.0900), platja=(41.2990, 2.1060),
  gava=(41.2650, 2.0250), cast=(41.2640, 1.9760), esplug=(41.3770, 2.0880), a1=(41.3922, 2.0934), a2=(41.3992, 2.1039), a3=(41.4068, 2.1066), a4=(41.4122, 2.1138), a5=(41.4160, 2.1210), a6=(41.4182, 2.1279), a7=(41.4218, 2.1332), vh=(41.4245, 2.1420),
  granollers=(41.5985, 2.2905), franqueses=(41.6171, 2.2945), garriga=(41.6846, 2.2888), montmelo=(41.5520, 2.2480), mollet=(41.5330, 2.2200))
def T(ca, es, en): return {'ca': ca, 'es': es, 'en': en}
SAME = T('Torna pel mateix camí.', 'Vuelve por el mismo camino.', 'Ride back the same way.')
def back(l, s): return T(f'Torna en tren ({l}) des de {s}.', f'Vuelve en tren ({l}) desde {s}.', f'Take the train back ({l}) from {s}.')
HOME = T('Acabes a Barcelona: no cal tornar en tren.', 'Acabas en Barcelona: no hace falta volver en tren.', 'You finish in Barcelona, so there is no train back.')
CIRC = T('És circular: acabes on has començat.', 'Es circular: acabas donde has empezado.', 'It is a loop: you finish where you started.')
# id, kind, way|cut|est (ruta, estació d'inici, estació final), nom, subtítol, text, inici, final, nivell, ferm, línia, tornada
from rutes_tren import noves
NOVES = noves(T, back, HOME)
R = [
 dict(id='bcn-besos', k='bcn', way='arc mar montcada', nm=T('Riu Besòs fins a Montcada', 'Río Besòs hasta Montcada', 'Along the Besòs river to Montcada'),
  sub=T('La sortida més fàcil: carril bici fins al mar i camí de riu', 'La salida más fácil: carril bici hasta el mar y camino de río', 'The easiest ride out: bike lane to the sea, then the river path'),
  tx=T('Creues la ciutat per carril bici fins a la desembocadura del Besòs i remuntes pel parc fluvial, sense cotxes. Bona per estrenar-te o per anar-hi amb canalla si comences directament al riu.', 'Cruzas la ciudad por carril bici hasta la desembocadura del Besòs y remontas por el parque fluvial, sin coches. Buena para estrenarte o para ir con niños si empiezas directamente en el río.', 'Cross the city on bike lanes to the mouth of the Besòs, then follow the car-free river park upstream. Good for a first ride, or with children if you start at the river.'),
  a='Arc de Triomf', b='Montcada i Reixac', lv='familia', sf='asfalt', ret=SAME),
 dict(id='bcn-masnou', k='bcn', way='arc mar bdn montgat masnou', nm=T('Costa nord fins al Masnou', 'Costa norte hasta El Masnou', 'North coast to El Masnou'),
  sub=T('Per la costa, passant per Badalona i Montgat', 'Por la costa, pasando por Badalona y Montgat', 'Up the coast through Badalona and Montgat'),
  tx=T('Segueixes el litoral per Badalona i Montgat fins al Masnou. És plana, però els caps de setmana els passeigs són plens de gent a peu: ves-hi a poc a poc.', 'Sigues el litoral por Badalona y Montgat hasta El Masnou. Es llana, pero los fines de semana los paseos están llenos de gente a pie: ve despacio.', 'Follow the shore through Badalona and Montgat to El Masnou. It is flat, but the promenades are busy with walkers at weekends, so take it slowly.'),
  a='Arc de Triomf', b='El Masnou', lv='facil', sf='mixt', ret=back('R1', 'el Masnou')),
 dict(id='bcn-delta', k='bcn', way='arc prat platja', nm=T('Platja del Prat i delta del Llobregat', 'Playa de El Prat y delta del Llobregat', 'El Prat beach and the Llobregat delta'),
  sub=T('Del centre a la platja per l’Hospitalet i el Prat', 'Del centro a la playa por L’Hospitalet y El Prat', 'From the city centre to the beach via L’Hospitalet and El Prat'),
  tx=T('Surts per la Gran Via, creues el Llobregat i arribes a la platja del Prat per carril bici. Tot és pla, i a prop tens els espais naturals del delta.', 'Sales por la Gran Via, cruzas el Llobregat y llegas a la playa de El Prat por carril bici. Todo es llano, y cerca tienes los espacios naturales del delta.', 'Head out along Gran Via, cross the Llobregat and reach El Prat beach on bike lanes. It is flat all the way, with the delta nature areas close by.'),
  a='Arc de Triomf', b='Platja del Prat', lv='familia', sf='asfalt', ret=SAME),
 dict(id='bcn-aigues', k='bcn', way='esp esplug a1 a2 a3 a4 a5 a6 a7 vh', nm=T('Carretera de les Aigües', 'Carretera de les Aigües', 'Carretera de les Aigües'),
  sub=T('El balcó de Barcelona, per un camí de terra a Collserola', 'El balcón de Barcelona, por un camino de tierra en Collserola', 'Barcelona’s balcony, on a dirt track in the Collserola hills'),
  tx=T('Puges per Esplugues i recorres la carretera de les Aigües, un camí de terra amb tota la ciutat als peus. La pujada és la part dura. Hi ha molta gent caminant i corrent: passa a poc a poc.', 'Subes por Esplugues y recorres la carretera de les Aigües, un camino de tierra con toda la ciudad a los pies. La subida es la parte dura. Hay mucha gente caminando y corriendo: pasa despacio.', 'Climb through Esplugues and ride the carretera de les Aigües, a dirt track with the whole city below. The climb is the hard part. Expect plenty of walkers and runners, so go slowly.'),
  a='Plaça d’Espanya', b='Vall d’Hebron', lv='mitja', sf='mixt', ret=T('Des de la Vall d’Hebron tot fa baixada fins al centre.', 'Desde la Vall d’Hebron todo es bajada hasta el centro.', 'From Vall d’Hebron it is downhill to the centre.')),
 dict(id='bcn-santcugat', k='bcn', way='arc mar montcada cerd sc', nm=T('Sant Cugat pel riu', 'Sant Cugat por el río', 'Sant Cugat by the river'),
  sub=T('Voltes Collserola en lloc de travessar-la', 'Rodeas Collserola en lugar de cruzarla', 'Go around the Collserola hills instead of over them'),
  tx=T('Remuntes el Besòs i el riu Ripoll i arribes a Sant Cugat per Cerdanyola, gairebé tot en carril bici. Fas més quilòmetres que per Collserola, però t’estalvies la muntanya.', 'Remontas el Besòs y el río Ripoll y llegas a Sant Cugat por Cerdanyola, casi todo en carril bici. Haces más kilómetros que por Collserola, pero te ahorras la montaña.', 'Follow the Besòs and the Ripoll rivers and reach Sant Cugat through Cerdanyola, mostly on bike lanes. It is longer than crossing Collserola, but you skip the mountain.'),
  a='Arc de Triomf', b='Sant Cugat del Vallès', lv='facil', sf='asfalt', ret=back('FGC S1/S2', 'Sant Cugat')),
 dict(id='bcn-sabadell', k='bcn', way='arc mar montcada ripollet sbd', nm=T('Sabadell pel riu Ripoll', 'Sabadell por el río Ripoll', 'Sabadell along the Ripoll river'),
  sub=T('Del mar al Vallès seguint dos rius', 'Del mar al Vallès siguiendo dos ríos', 'From the sea to the Vallès along two rivers'),
  tx=T('Enllaces el parc fluvial del Besòs amb el camí del riu Ripoll fins a Sabadell. Puja molt de mica en mica.', 'Enlazas el parque fluvial del Besòs con el camino del río Ripoll hasta Sabadell. Sube muy poco a poco.', 'Link the Besòs river park with the Ripoll river path up to Sabadell. It climbs very gradually.'),
  a='Arc de Triomf', b='Sabadell', lv='facil', sf='mixt', ret=back('FGC S2 / R4', 'Sabadell')),
 dict(id='bcn-volta', k='bcn', way='arc mar montcada cerd sc papiol molins corn esp', nm=T('Volta a Collserola', 'Vuelta a Collserola', 'Loop around Collserola'),
  sub=T('Tota la serra pel Besòs, el Vallès i el Llobregat', 'Toda la sierra por el Besòs, el Vallès y el Llobregat', 'All the way round the hills via the Besòs, the Vallès and the Llobregat'),
  tx=T('La gran volta d’un dia: Besòs amunt, Cerdanyola, Sant Cugat, Valldoreix, el Papiol i tornada per la vall del Llobregat. Entre Valldoreix i el Papiol hi ha camins de terra amb pendent.', 'La gran vuelta de un día: Besòs arriba, Cerdanyola, Sant Cugat, Valldoreix, El Papiol y vuelta por el valle del Llobregat. Entre Valldoreix y El Papiol hay caminos de tierra con pendiente.', 'The big day out: up the Besòs, Cerdanyola, Sant Cugat, Valldoreix, El Papiol and back along the Llobregat valley. There are hilly dirt tracks between Valldoreix and El Papiol.'),
  a='Arc de Triomf', b='Plaça d’Espanya', lv='mitja', sf='mixt', ret=T('Acabes a plaça d’Espanya, a uns 3 km de l’inici.', 'Acabas en plaza de España, a unos 3 km del inicio.', 'You finish at Plaça d’Espanya, about 3 km from the start.')),
 dict(id='tren-mataro', k='tren', way='mataro vilassar premia masnou montgat bdn mar arc', ln='R1', st='Mataró', nm=T('De Mataró a Barcelona per la costa', 'De Mataró a Barcelona por la costa', 'Mataró to Barcelona along the coast'),
  sub=T('Tren fins a Mataró i tornada pels pobles del Maresme', 'Tren hasta Mataró y vuelta por los pueblos del Maresme', 'Train to Mataró and back through the Maresme towns'),
  tx=T('Vas en tren fins a Mataró i tornes pedalant cap al sud. Fins a Vilassar vas per l’interior i després per carrers tranquils vora la costa, per no agafar la N-II. Si et canses, tens estacions de l’R1 a cada poble.', 'Vas en tren hasta Mataró y vuelves pedaleando hacia el sur. Hasta Vilassar vas por el interior y después por calles tranquilas cerca de la costa, para no coger la N-II. Si te cansas, tienes estaciones de la R1 en cada pueblo.', 'Take the train to Mataró and ride back south. You go inland as far as Vilassar, then follow quiet streets near the coast, to stay off the N-II road. If you get tired, every town has an R1 station.'),
  a='Mataró', b='Barcelona', lv='facil', sf='mixt', ret=HOME),
 dict(id='tren-blanes', k='tren', way='blanes calella', ln='R1', st='Blanes', nm=T('De Blanes a Calella', 'De Blanes a Calella', 'Blanes to Calella'),
  sub=T('La Tordera i les platges de l’Alt Maresme', 'La Tordera y las playas del Alt Maresme', 'The Tordera river and the beaches of the Alt Maresme'),
  tx=T('Baixes a Blanes, creues la Tordera i tornes cap al sud per Malgrat, Santa Susanna i Pineda. Curta, plana i amb moltes parades per banyar-se.', 'Bajas en Blanes, cruzas la Tordera y vuelves hacia el sur por Malgrat, Santa Susanna y Pineda. Corta, llana y con muchas paradas para bañarse.', 'Get off at Blanes, cross the Tordera and head south through Malgrat, Santa Susanna and Pineda. Short, flat and full of places to stop for a swim.'),
  a='Blanes', b='Calella', lv='familia', sf='mixt', ret=back('R1', 'Calella')),
 dict(id='tren-martorell', k='tren', way='martorell sab papiol molins corn sants', ln='R4 / FGC', st='Martorell', nm=T('De Martorell a Barcelona pel Llobregat', 'De Martorell a Barcelona por el Llobregat', 'Martorell to Barcelona along the Llobregat'),
  sub=T('Riu avall des de Martorell', 'Río abajo desde Martorell', 'Downriver from Martorell'),
  tx=T('Tornes a la ciutat seguint la vall del Llobregat per Sant Andreu de la Barca, el Papiol i Molins de Rei. Combina camins de riu, carrils i alguns trams de polígon.', 'Vuelves a la ciudad siguiendo el valle del Llobregat por Sant Andreu de la Barca, El Papiol y Molins de Rei. Combina caminos de río, carriles y algunos tramos de polígono.', 'Return to the city down the Llobregat valley via Sant Andreu de la Barca, El Papiol and Molins de Rei. A mix of river paths, bike lanes and some industrial estates.'),
  a='Martorell', b='Barcelona', lv='facil', sf='mixt', ret=HOME),
 dict(id='tren-terrassa', k='tren', way='terr sbd ripollet montcada mar arc', ln='FGC S1 / R4', st='Terrassa', nm=T('De Terrassa al mar', 'De Terrassa al mar', 'Terrassa to the sea'),
  sub=T('Baixada pel Ripoll i el Besòs fins a la platja', 'Bajada por el Ripoll y el Besòs hasta la playa', 'Down the Ripoll and the Besòs to the beach'),
  tx=T('El tren fa la pujada i tu fas la baixada: Terrassa, Sabadell, el riu Ripoll i el Besòs fins al mar, i d’allà al centre.', 'El tren hace la subida y tú la bajada: Terrassa, Sabadell, el río Ripoll y el Besòs hasta el mar, y de ahí al centro.', 'The train does the climbing and you do the descent: Terrassa, Sabadell, the Ripoll and the Besòs to the sea, then into the centre.'),
  a='Terrassa', b='Barcelona', lv='facil', sf='mixt', ret=HOME),
 dict(id='tren-castelldefels', k='tren', way='cast gava prat sants', ln='R2 Sud', st='Platja de Castelldefels', nm=T('De Castelldefels a Barcelona', 'De Castelldefels a Barcelona', 'Castelldefels to Barcelona'),
  sub=T('Platja, pinedes i el Prat', 'Playa, pinares y El Prat', 'Beach, pine woods and El Prat'),
  tx=T('Comences a la platja de Castelldefels i tornes per Gavà Mar i el Prat, tot pla.', 'Empiezas en la playa de Castelldefels y vuelves por Gavà Mar y El Prat, todo llano.', 'Start at Castelldefels beach and ride back through Gavà Mar and El Prat, flat all the way.'),
  a='Castelldefels', b='Barcelona', lv='facil', sf='mixt', ret=HOME),
 dict(id='tren-penedes', k='tren', cut=[('transcat', 13, 0, None), ('transcat', 14, 0, None), ('transcat', 15, 0, 52)], ln='R4', st='Vilafranca del Penedès', nm=T('Vinyes del Penedès: de Vilafranca a Martorell', 'Viñas del Penedès: de Vilafranca a Martorell', 'Penedès vineyards: Vilafranca to Martorell'),
  sub=T('Entre vinyes, amb Sant Sadurní i el cava a mig camí', 'Entre viñedos, con Sant Sadurní y el cava a medio camino', 'Through the vines, with Sant Sadurní and its cava halfway'),
  tx=T('Un tram del Transcat entre vinyes, amb pujades curtes. Tens l’R4 a Vilafranca, Sant Sadurní, Gelida i Martorell, i la pots escurçar on vulguis.', 'Un tramo del Transcat entre viñas, con subidas cortas. Tienes la R4 en Vilafranca, Sant Sadurní, Gelida y Martorell, y la puedes acortar donde quieras.', 'A stretch of the Transcat through vineyards, with short climbs. The R4 stops at Vilafranca, Sant Sadurní, Gelida and Martorell, so you can cut it short anywhere.'),
  a='Vilafranca del Penedès', b='Martorell', lv='mitja', sf='mixt', ret=back('R4', 'Martorell')),
 dict(id='tren-costabrava', k='tren', cut=[('pirinexus', 4, 134, 0), ('pirinexus', 3, None, 135)], ln='R11', st='Girona', nm=T('De Girona a la Costa Brava', 'De Girona a la Costa Brava', 'Girona to the Costa Brava'),
  sub=T('Pel vell carrilet, de Girona a Platja d’Aro', 'Por el viejo carrilet, de Girona a Platja d’Aro', 'On the old narrow-gauge line from Girona to Platja d’Aro'),
  tx=T('Surts de l’estació de Girona i segueixes la ruta del carrilet per Cassà i Llagostera fins al mar. A la costa no hi ha tren: compta la tornada a Girona o fes-hi nit.', 'Sales de la estación de Girona y sigues la ruta del carrilet por Cassà y Llagostera hasta el mar. En la costa no hay tren: cuenta la vuelta a Girona o haz noche.', 'Leave Girona station and follow the old railway route through Cassà and Llagostera to the sea. There is no train on the coast, so plan the ride back to Girona or stay the night.'),
  a='Girona', b='Platja d’Aro', lv='facil', sf='mixt', ret=T('Torna a Girona pel mateix camí.', 'Vuelve a Girona por el mismo camino.', 'Ride back to Girona the same way.')),
 dict(id='tren-amer', k='tren', cut=[('carrilet', 0, 256, 164)], ln='R11', st='Girona', nm=T('De Girona a Amer pel Carrilet', 'De Girona a Amer por el Carrilet', 'Girona to Amer on the Carrilet'),
  sub=T('La part més suau de la Via Verda del Carrilet', 'La parte más suave de la Vía Verde del Carrilet', 'The gentlest part of the Carrilet greenway'),
  tx=T('Remuntes el Ter per la via verda fins a Amer i tornes a Girona de baixada. Si vols més, la via continua fins a Olot.', 'Remontas el Ter por la vía verde hasta Amer y vuelves a Girona de bajada. Si quieres más, la vía sigue hasta Olot.', 'Follow the Ter up the greenway to Amer and roll back down to Girona. If you want more, the greenway goes on to Olot.'),
  a='Girona', b='Amer', lv='familia', sf='terra', ret=T('Torna a Girona pel mateix camí, de baixada.', 'Vuelve a Girona por el mismo camino, de bajada.', 'Ride back to Girona the same way, downhill.')),
 dict(id='tren-figueres', k='tren', cut=[('transcat', 25, 0, None), ('transcat', 26, 0, None), ('transcat', 27, 0, None)], ln='R11', st='Girona', nm=T('De Girona a Figueres', 'De Girona a Figueres', 'Girona to Figueres'),
  sub=T('L’Empordà interior, d’estació a estació', 'El Empordà interior, de estación a estación', 'Inland Empordà, from station to station'),
  tx=T('Camins i carreteres petites del Gironès a l’Alt Empordà, seguint el Transcat. Comences i acabes en estacions de l’R11.', 'Caminos y carreteras pequeñas del Gironès al Alt Empordà, siguiendo el Transcat. Empiezas y acabas en estaciones de la R11.', 'Tracks and small roads from the Gironès to the Alt Empordà, following the Transcat. You start and finish at R11 stations.'),
  a='Girona', b='Figueres', lv='mitja', sf='mixt', ret=back('R11', 'Figueres')),
 dict(id='tren-tortosa', k='tren', cut=[('zafan', 0, 192, 157)], ln='R16', st='Tortosa', nm=T('De Tortosa a Xerta per la Via Verda', 'De Tortosa a Xerta por la Vía Verde', 'Tortosa to Xerta on the greenway'),
  sub=T('La part més plana de la Via Verda del Baix Ebre', 'La parte más llana de la Vía Verde del Baix Ebre', 'The flattest part of the Baix Ebre greenway'),
  tx=T('Segueixes l’Ebre per l’antiga via del tren fins a Xerta. El viatge en tren és llarg, i per això té més sentit en un cap de setmana. La via verda continua cap a la Terra Alta.', 'Sigues el Ebro por la antigua vía del tren hasta Xerta. El viaje en tren es largo, por eso tiene más sentido en un fin de semana. La vía verde continúa hacia la Terra Alta.', 'Follow the Ebre along the old railway to Xerta. The train journey is long, so it works best as a weekend. The greenway carries on towards the Terra Alta.'),
  a='Tortosa', b='Xerta', lv='familia', sf='asfalt', ret=T('Torna a Tortosa pel mateix camí.', 'Vuelve a Tortosa por el mismo camino.', 'Ride back to Tortosa the same way.')),
 dict(id='tren-ripoll', k='tren', cut=[('ferro', 0, 2, 37)], ln='R3', st='Ripoll', nm=T('De Ripoll a Sant Joan de les Abadesses', 'De Ripoll a Sant Joan de les Abadesses', 'Ripoll to Sant Joan de les Abadesses'),
  sub=T('La Ruta del Ferro, entre dos monestirs del Ripollès', 'La Ruta del Hierro, entre dos monasterios del Ripollès', 'The Iron Route, between two Ripollès monasteries'),
  tx=T('Una via verda asfaltada i curta que puja suaument per la vall del Ter.', 'Una vía verde asfaltada y corta que sube suavemente por el valle del Ter.', 'A short, paved greenway that climbs gently up the Ter valley.'),
  a='Ripoll', b='Sant Joan de les Abadesses', lv='familia', sf='asfalt', ret=T('Torna a Ripoll pel mateix camí, de baixada.', 'Vuelve a Ripoll por el mismo camino, de bajada.', 'Ride back to Ripoll the same way, downhill.'),
  av=T('Ara no hi ha tren directe: per les obres de l’R3, entre Barcelona i la Garriga es va en bus, amb molt poc espai per a bicis. La reobertura es preveu per al primer trimestre del 2027. Alternativa: tren fins a les Franqueses i 10 km en bici fins a la Garriga.', 'Ahora no hay tren directo: por las obras de la R3, entre Barcelona y La Garriga se va en autobús, con muy poco espacio para bicis. La reapertura se prevé para el primer trimestre de 2027. Alternativa: tren hasta Les Franqueses y 10 km en bici hasta La Garriga.', 'There is no direct train at the moment: because of works on the R3, Barcelona–La Garriga is covered by bus, with very little room for bikes. Reopening is expected in the first quarter of 2027. Alternative: train to Les Franqueses and a 10 km ride to La Garriga.')),
] + NOVES
def est(rid, a, b):
    """tros d'una ruta llarga entre els dos punts més propers a dues estacions de web/tren.json"""
    S = {s[0]: (s[1] / 1e5, s[2] / 1e5) for s in json.load(open(f'{W}/tren.json'))['st']}; q = []
    for s in OLD[rid]['segs']: q += dec(s['p'], s.get('e'))
    i, j = (min(range(len(q)), key=lambda k: hav(q[k], S[n])) for n in (a, b))
    return q[i:j + 1] if i < j else q[j:i + 1][::-1]
RL = os.environ.get('RELLEU'); DEM = None   # RELLEU=relleu.tif (codi/dades/relleu.py): posa altitud a les rutes que no en tenen
if RL:
    import rasterio; from rasterio.windows import Window
    DEM = rasterio.open(RL); ESC = float(DEM.tags().get('escala', 1))
def alt(pts):
    """altituds del terreny cada ~20 m, suavitzades, i tornades als punts de la ruta"""
    d = [0]; xs = []; out = []
    for a, b in zip(pts, pts[1:]): d.append(d[-1] + hav(a, b))
    la = [p[0] for p in pts]; lo = [p[1] for p in pts]; n = max(2, int(d[-1] / 20)); gx = np.linspace(0, d[-1], n)
    v = np.array([x[0] for x in DEM.sample(zip(np.interp(gx, d, lo), np.interp(gx, d, la)))], float) * ESC; v[v < -5] = 0
    k = np.ones(9) / 9; v = np.convolve(np.pad(v, 4, 'edge'), k, 'valid')
    return [int(round(x)) for x in np.interp(d, gx, v)]
def perfil(pts, el):
    prof = [[0.0, el[0]]]; d = 0; ref = el[0]; gain = 0
    for (a, b), e in zip(zip(pts, pts[1:]), el[1:]):
        d += hav(a, b) / 1000
        if d - prof[-1][0] >= .2: prof.append([round(d, 2), e])
        if e > ref + 5: gain += e - ref; ref = e
        elif e < ref - 5: ref = e
    return prof, round(gain), min(el), max(el)
def dec(p, e=None):
    x = y = 0; o = []
    for i in range(0, len(p), 2):
        x += p[i]; y += p[i + 1]; o.append((y / 1e5, x / 1e5, e[i // 2] if e else None))
    return o
def enc(pts):
    o = []; px = py = 0
    for q in pts:
        x, y = round(q[1] * 1e5), round(q[0] * 1e5); o += [x - px, y - py]; px, py = x, y
    return o
def hav(a, b): return math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 111195 * math.cos(math.radians((a[0] + b[0]) / 2)))
def dp(pts, tol):
    keep = [False] * len(pts); keep[0] = keep[-1] = True; st = [(0, len(pts) - 1)]; k = 111195; c = math.cos(math.radians(pts[0][0]))
    while st:
        s, e = st.pop(); ax, ay = pts[s][1] * k * c, pts[s][0] * k; dx, dy = pts[e][1] * k * c - ax, pts[e][0] * k - ay; L = dx * dx + dy * dy; bd = 0; bi = -1
        for i in range(s + 1, e):
            x, y = pts[i][1] * k * c - ax, pts[i][0] * k - ay; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0; d = math.hypot(x - t * dx, y - t * dy)
            if d > bd: bd, bi = d, i
        if bd > tol: keep[bi] = True; st += [(s, bi), (bi, e)]
    return [p for p, q in zip(pts, keep) if q]
MS = json.load(open(f'{B}/mun_simpl.json'))['features']; GE = [shape(f['geometry']).buffer(0) for f in MS]; TR = STRtree(GE)
MU = DATA['muns']; CO = [m[1] for m in json.load(open(f'{W}/stats.json'))['mun']]
def places(pts):
    mk = {}; ck = {}
    for a, b in zip(pts, pts[1:]):
        L = hav(a, b); n = max(1, int(L // 150) + 1)
        for j in range(n):
            t = (j + .5) / n; p = Point(a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t)
            i = next((int(i) for i in TR.query(p) if GE[i].contains(p)), None)
            if i is not None: mk[i] = mk.get(i, 0) + L / n; ck[CO[i]] = ck.get(CO[i], 0) + L / n
    ms = [MUNN[i] for i in mk if mk[i] > 150]
    return ms, [[c, round(v / 1000, 1)] for c, v in sorted(ck.items(), key=lambda t: -t[1]) if v > 300]
MUNN = [m[0] for m in json.load(open(f'{W}/stats.json'))['mun']]
tr = json.loads(subprocess.run(['node', f'{B}/traca.js'], input=json.dumps([{'id': r['id'], 'way': [P[w] for w in r['way'].split()]} for r in R if 'way' in r]), capture_output=True, text=True, check=True).stdout)
new = []
for r in R:
    ex = {}
    if 'way' in r:
        t = tr[r['id']]; pts = [(a, b, None) for a, b in t['pts']]; by = t['by']; tot = sum(by.values())
        ex = {'safe': round((by['cyc'] + by['pac']) / tot * 100), 'busy': round(by['busy'] / tot * 100)}
        if max(t['snap']) > 250: sys.exit(f"{r['id']}: un punt de pas queda massa lluny de la xarxa {t['snap']}")
        src, url = 'Rodem · OpenStreetMap (ODbL)', 'https://www.openstreetmap.org/copyright'
    else:
        pts = []
        if 'est' in r: pts = est(*r['est'])
        for rid, si, i0, i1 in r.get('cut', ()):
            s = OLD[rid]['segs'][si]; q = dec(s['p'], s.get('e')); n = len(q)
            rev = i0 is None or (i1 is not None and i0 > i1); i0 = (n - 1) if i0 is None else i0; i1 = (n - 1) if i1 is None else i1
            part = q[i1:i0 + 1][::-1] if rev else q[i0:i1 + 1]
            if pts and hav(pts[-1], part[0]) > 400: sys.exit(f"{r['id']}: els trams no enllacen ({hav(pts[-1], part[0]):.0f} m)")
            pts += part
        b0 = r['est'][0] if 'est' in r else r['cut'][0][0]; src, url = OLD[b0]['src'], OLD[b0]['srcurl']
    dist = sum(hav(a, b) for a, b in zip(pts, pts[1:])) / 1000; el = [p[2] for p in pts]; prof = []; gain = lo = hi = None
    s = dp(pts, 5 if 'way' in r else 0)
    if DEM and any(e is None for e in el): el = alt(pts); m = {p[:2]: e for p, e in zip(pts, el)}; s = [(p[0], p[1], m[p[:2]]) for p in s]
    if all(e is not None for e in el): prof, gain, lo, hi = perfil(pts, el)
    ms, cs = places(pts)
    o = {'id': r['id'], 'kind': r['k'], 'name': r['nm']['ca'], 'nm': r['nm'], 'sub': r['sub'], 'tx': r['tx'], 'color': '#e3166f', 'km': round(dist, 1), 'kmcat': round(dist, 1), 'gain': gain, 'emin': lo, 'emax': hi,
         'level': r['lv'], 'surface': r['sf'], 'from': r['a'], 'to': r['b'], 'ret': r['ret'], **({'ln': r['ln'], 'st': r['st']} if 'ln' in r else {}), **({'av': r['av']} if 'av' in r else {}), **ex,
         'coms': cs, 'muns': ms, 'prof': prof, 'segs': [{'l': f"{r['a']} – {r['b']}", 'km': round(dist, 1), 'o': 0.0, 'g': gain, 'p': enc(s), 'e': [p[2] for p in s] if prof else None}], 'src': src, 'srcurl': url}
    o0 = OLD.get(r['id'])
    if o0 and not prof and o0.get('prof') and o0['segs'][0]['p'] == o['segs'][0]['p']:   # conserva l'altitud ja calculada
        for k in ('gain', 'emin', 'emax', 'prof'): o[k] = o0[k]
        o['segs'] = o0['segs']
    new.append(o); print(f"{r['id']:20} {dist:5.1f} km  ↑{gain}  segur {ex.get('safe', '–')}%  trànsit {ex.get('busy', '–')}%  {len(s)} punts", tr.get(r['id'], {}).get('bad', ''))
base = [r for r in DATA['routes'] if r['kind'] not in ('bcn', 'tren')]
for r in base:                      # rutes senyalitzades sense perfil
    if DEM and not r['prof']:
        Q = [dec(s['p']) for s in r['segs']]; pts = [p for q in Q for p in q]; el = alt(pts); r['prof'], r['gain'], r['emin'], r['emax'] = perfil(pts, el); k = 0
        for s, q in zip(r['segs'], Q): e = el[k:k + len(q)]; k += len(q); s['e'] = e; s['g'] = perfil(q, e)[1]
        print(f"{r['id']:20} altitud: ↑{r['gain']} m, {r['emin']}–{r['emax']} m")
DATA['routes'] = base + new
json.dump(DATA, open(f'{W}/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
