# Rodem · Mapa bici Catalunya

https://mapabicicatalunya.com

Mapa dels carrils bici de tot Catalunya (947 municipis), zones pacificades, grans rutes i vies verdes, i un planificador de rutes en bici que prioritza carrils bici i carrers tranquils. Català, castellà i anglès. Funciona com a app instal·lable (PWA) i sense connexió.

## Estructura

- `web/` — la web publicada, llesta per servir (no cal compilar res).
  - `index.html` + `app.*.js` — l'app (mapa, planificador, navegació GPS).
  - `municipis/`, `comarques/`, `rutes/`, `provincia/`, `es/`, `en/` — 3.000+ pàgines estàtiques per al SEO.
  - `eines/xarxa.py` — precarrega els carrers de l'AMB per al planificador (vegeu `eines/LLEGEIX-ME.txt`).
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

Un cop publicada, obre `https://mapabicicatalunya.com/#prova-planificador`: calcula 10 rutes reals (AMB, Girona, Lleida) i mostra el resultat.

## Dades

Carrils: [carrilbici.opendata.cat](https://carrilbici.opendata.cat/) a partir d'OpenStreetMap (ODbL). Carrers del planificador: OpenStreetMap via Overpass. Límits: ICGC/IGN. Barcelona: Open Data BCN. AMB.

## Actualitzacions automàtiques (GitHub Actions)

- **Carrils bici (setmanal)**, cada dilluns: mira si la font té dades noves i, només si n'hi ha, regenera i publica el web.
- **Carrers per al planificador**, el dia 1 de cada mes: refresca els carrers zona per zona i publica al final, encara que alguna zona falli.

## Canviar l'app

Edita `codi/src/` (mai `web/index.html` ni `web/app.*.js`, que es generen) i executa, des de l'arrel:

```
npm ci --prefix codi
python3 codi/build/build_html.py   # app, portades i sw.js
python3 codi/build/gen_pages.py    # pàgines de municipis, comarques, rutes i sitemap
```

Sortides des de Barcelona (en bici i tren + bici): es defineixen a `codi/build/rutes_bcn.py`; després d'editar-les, executa'l i regenera. El desnivell el calcula `web/eines/elevacio.py`.

Proves del planificador: `python3 codi/proves/mock_overpass.py && node codi/proves/plan_stress.js`.

Nota: `analysis.py`, `process_osm.py` i `build_data.py` són els scripts de la primera càrrega i encara tenen rutes absolutes; el dia a dia el fa `web/eines/actualitza.py`.
