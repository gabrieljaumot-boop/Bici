# Rodem · Mapa bici Catalunya

https://mapabicicatalunya.com

Mapa dels carrils bici de tot Catalunya (947 municipis), zones pacificades, grans rutes i vies verdes, i un planificador de rutes en bici que prioritza carrils bici i carrers tranquils. Català, castellà i anglès. Funciona com a app instal·lable (PWA) i sense connexió.

## Estructura

- `web/` — la web publicada, llesta per servir (no cal compilar res).
  - `index.html` + `app.*.js` — l'app (mapa, planificador, navegació GPS).
  - `municipis/`, `comarques/`, `rutes/`, `provincia/`, `es/`, `en/` — 3.000+ pàgines estàtiques per al SEO.
  - `xarxa/` — carrers i camins per al planificador (teules de 0,04°) i, a `xarxa/l/`, la xarxa de llarga distància (0,2°).
  - `cerca/` — índex del cercador (llocs, carrers i centres de poble). `serveis/` — aparcaments, fonts i tallers.
  - `eines/actualitza.py` — actualitza les dades de carrils.
- `codi/src/` — codi font de l'app (plantilla, CSS, JS, traduccions).
- `codi/build/` — scripts que generen `web/` (dades, pàgines, sitemap).
- `codi/proves/` — proves del planificador.
- `netlify.toml` — Netlify publica la carpeta `web/`.

## Publicar a Netlify

1. Netlify → **Add new site → Import an existing project → GitHub** → tria aquest repositori.
2. Deixa la comanda de build buida. La carpeta de publicació (`web`) ja ve de `netlify.toml`.
3. Cada `git push` torna a publicar la web.

## Comprovar el planificador

Un cop publicada, obre `https://mapabicicatalunya.com/#prova-planificador`: calcula 11 rutes reals, curtes i de punta a punta de Catalunya, i diu amb quines dades s'ha fet cadascuna.

## Dades

Carrils: [carrilbici.opendata.cat](https://carrilbici.opendata.cat/) a partir d'OpenStreetMap (ODbL). Carrers, llocs i serveis: extracte d'OpenStreetMap de Geofabrik. Relleu, centres de poble i topònims: ICGC (CC BY 4.0). Adreces amb número: geocodificador de l'ICGC i Photon. Límits: ICGC/IGN. Barcelona: Open Data BCN. AMB.

## Actualitzacions automàtiques (GitHub Actions)

- **Carrils bici (setmanal)**, cada dilluns: mira si la font té dades noves i, només si n'hi ha, regenera i publica el web.
- **Carrers, desnivells i cercador (tot Catalunya)**, el dia 1 de cada mes i quan canvia `codi/dades/`: amb una sola descàrrega refà la xarxa, els desnivells, el cercador i els serveis. Abans de publicar comprova que les dades són completes i calcula 12 rutes reals; si alguna cosa no quadra, no publica res.

## Canviar l'app

Edita `codi/src/` (mai `web/index.html` ni `web/app.*.js`, que es generen) i executa, des de l'arrel:

```
npm ci --prefix codi
python3 codi/build/build_html.py   # app, portades i sw.js
python3 codi/build/gen_pages.py    # pàgines de municipis, comarques, rutes i sitemap
```

Sortides des de Barcelona (en bici i tren + bici): es defineixen a `codi/build/rutes_bcn.py` i `codi/build/rutes_tren.py`; després d'editar-les, executa `RELLEU=relleu.tif python3 codi/build/rutes_bcn.py` i regenera. El relleu el baixa `python3 codi/dades/relleu.py relleu.tif cau`.

## Com funciona el planificador

- `codi/src/motor.js` — el motor (graf, A*, voltes, BRouter de reserva). Corre en un Web Worker.
- `codi/src/cerca.js` — el cercador: primer al mòbil (llocs i carrers), després ICGC i Photon.
- `codi/src/planner.js` — estat i pantalla.
- `codi/src/tren.js` — tren + bici: combinacions, escapades i estacions. Les línies són a `web/tren.json`, que genera `codi/dades/tren.py` (amb les obres vigents: cal revisar-les quan canviï el servei). Els minuts de tren són aproximats; no hi ha horaris.
- `codi/dades/llocs.py` — pobles, barris i estacions oficials de l'ICGC per al cercador (`icgc_llocs.json`).
- `codi/dades/catalunya.py` — genera `xarxa/`, `cerca/` i `serveis/`. En trajectes de més de 30 teules, l'app carrega tot el detall només a 5 km de cada punt, i entremig la xarxa de llarga distància: els trams que fan servir els camins òptims de tots els perfils.
- Mentre l'índex digui `"parcial": 1`, només hi ha carrers propis d'algunes zones; per a la resta, l'app fa servir BRouter.

Proves: `node codi/proves/motor_test.js`, `node codi/proves/llarga_vs_detall.js`, `node codi/proves/cerca_test.js` i `node codi/proves/tren_test.js`.

Nota: `analysis.py`, `process_osm.py` i `build_data.py` són els scripts de la primera càrrega i encara tenen rutes absolutes; el dia a dia el fa `web/eines/actualitza.py`.
