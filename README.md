# Rutas en bici por la Ciudad de México

Galería de rutas sobre la red de ciclovías de la CDMX. La entrada es el mapa de la ciudad con todas las rutas y una tarjeta por cada una; al elegirla se abre su detalle.

| Ruta | km | Subida | En ciclovía |
|---|---|---|---|
| **Soumaya a El Sifón**: la antigua vía del tren a Cuernavaca | 45.8 | 777 m | 92% |
| **Vuelta a la ciudad**: circuito que sale de Polanco y regresa | 39.1 | 106 m | 95% |
| **La más larga**: de Fierro del Toro a Huipulco, sin repetir camino | 180.8 | 498 m | 96% |
| **La larga desde Los Dinamos**: baja del Cuarto Dinamo y sigue La más larga hasta Huipulco | 151.1 | 339 m | 89% |

Cada ruta tiene:

- **Ruta**: perfil de elevación interactivo, tipo de carril y lista tramo a tramo con filtros. Descarga en GPX.
- **Dónde entrar**: estaciones cercanas, cruces, calles, puentes y bolardos. Toca el mapa para ver las 5 entradas más cercanas.
- **Clima**: hoy y los 4 días siguientes en dos puntos de la ruta (Open-Meteo, en vivo).
- **Riesgo**: denuncias de la FGJ CDMX (2023–2024) a menos de 150 m, y comparación por kilómetro entre rutas.

Direcciones: `#/`, `#/larga`, `#/larga/entrar`, `#/larga/clima`, `#/larga/riesgo`.

## Uso

```bash
npm install
npm run dev       # servidor local
npm run build     # build estático en dist/
npm run deploy    # publica dist/ en la rama gh-pages
```

## Cómo se calcularon las rutas

En `pipeline/` (Node, sin dependencias). Los datos descargados quedan en `pipeline/cache/`, fuera del repo.

1. `cycle.overpassql`, `roads.overpassql`: red ciclista y calles de OpenStreetMap.
2. `graph.mjs`: grafo dirigido; respeta sentidos y distingue ciclovía separada, ciclocarril y bus-bici.
3. `corridors.mjs`, `connectors.mjs`: junta los dos lados de una avenida en un corredor y busca enlaces cortos por calle.
4. `longest.mjs`, `realize.mjs`: busca el camino más largo sin repetir corredor y lo traza sobre las calles reales. Encontrar el máximo exacto no es viable a esta escala: es la mejor de decenas de búsquedas, no un récord demostrado.
5. `loop.mjs`: circuito alrededor del centro que premia la amplitud y castiga la calle.
6. `audit.mjs`: revisa sentidos, continuidad y tramos repetidos.
7. `crime-fetch.mjs`, `build-route.mjs`, `make-index.mjs`: denuncias, elevación, guía de calles e índice de la galería.

Para acortar una ruta que ya existe: `node pipeline/cut-route.mjs <origen> <id> <lat,lon del nuevo inicio> "<título>"`. No necesita los datos de OpenStreetMap.

Para darle otro inicio (así se hizo la de Los Dinamos), desde `pipeline/` y con los datos de la zona en `cache/` (`roads`, `cycle`, `points` → `pts.json`, `places` → `poi.json`):

```bash
node approach.mjs larga 19.2657,-99.2940 dinamos-nodos.json    # camino por calles hasta la ruta; dice dónde entra
node build-route.mjs dinamos-inicio dinamos-nodos.json --tramo # datos de ese tramo
node cut-route.mjs larga dinamos 19.3042144,-99.2390697 "La larga desde Los Dinamos: Cuarto Dinamo a Huipulco" dinamos-inicio
```

Si faltan las denuncias en `cache/`, el tramo queda marcado como sin datos (`crime_gap`) y la página lo dice.

`make-index.mjs` conserva la red ciclista de fondo; `--red` la regenera y necesita los datos de toda la ciudad.

Para agregar una ruta: generar `src/data/routes/<id>.json`, sumarla a `make-index.mjs` y a `ROUTES` en `src/data.ts`.

## Límites

Los trazos dependen de lo que está mapeado en OpenStreetMap y no se han recorrido en persona. La ciclovía puede estar cerrada, invadida o en obra: revisa el trazo antes de salir.

Datos: © OpenStreetMap (ODbL), Open-Meteo, FGJ CDMX.
