# Rutas en bici por la Ciudad de México

Galería de rutas sobre la red de ciclovías de la CDMX. La entrada es el mapa de la ciudad con todas las rutas y una tarjeta por cada una; al elegirla se abre su detalle.

| Ruta | km | Subida | En ciclovía |
|---|---|---|---|
| **Soumaya a El Sifón**: la antigua vía del tren a Cuernavaca | 45.8 | 777 m | 92% |
| **Vuelta a la ciudad**: circuito que sale de Polanco y regresa | 39.1 | 106 m | 95% |
| **La más larga**: de Huipulco a Fierro del Toro, sin repetir camino | 177.5 | 1,184 m | 96% |
| **Polanco a Los Dinamos**: del Museo Jumex al Cuarto Dinamo | 66.6 | 996 m | 80% |

Cada ruta empieza en el extremo más cercano a la ciudad y termina en el más lejano. Los kilómetros y la subida son solo de inicio a fin: el regreso no está incluido y puede duplicar la distancia. La excepción es el circuito, que regresa al punto de salida.

Cada ruta tiene:

- **Ruta**: perfil de elevación interactivo, tipo de carril y lista tramo a tramo con filtros. Descarga en GPX.
- **Dónde entrar**: estaciones cercanas, cruces, calles, puentes y bolardos. Toca el mapa para ver las 5 entradas más cercanas.
- **Taller**: los talleres de bici a menos de 500 m, por kilómetro, y el tramo más largo sin ninguno.
- **Clima**: hoy y los 4 días siguientes en dos puntos de la ruta (Open-Meteo, en vivo).
- **Riesgo**: denuncias de la FGJ CDMX (2023–2024) a menos de 150 m, y comparación por kilómetro entre rutas. Polanco a Los Dinamos todavía no tiene estos datos, y los de La más larga son parciales.

El botón **Compartir** de cada ruta abre el menú del celular (WhatsApp, Mensajes…) o copia el enlace en la computadora.

Cada ruta se puede llevar a otra app con tres botones (`src/mapas.ts`). **Google Maps** calcula su propio camino entre un máximo de 9 paradas, así que se eligen las que mejor siguen el trazo y las rutas de más de 20 km van en partes. **Mapas** (de Apple, solo en iPhone, iPad y Mac) no acepta paradas en bici, así que va en tramos de unos 5 km; en las letras solo lleva al inicio. Los dos pueden variar alguna calle; el trazo exacto está en el **GPX**.

Direcciones: `#/`, `#/larga`, `#/larga/entrar`, `#/larga/talleres`, `#/larga/clima`, `#/larga/riesgo`.

## Uso

```bash
npm install
npm run dev       # servidor local
npm run build     # build estático en dist/
npm run deploy:borrador  # publica dist/ solo en /borrador/, para revisar antes
npm run deploy    # publica dist/ en la rama gh-pages (no toca /borrador/)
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

La más larga se calculó primero de Fierro del Toro a Huipulco. La versión actual y Polanco a Los Dinamos salen de la ciudad, pero no son aquella línea al revés: muchas ciclovías de la ciudad son de un solo sentido. Se recalcularon en el sentido en que se ruedan, con la salida, el Museo Jumex y la entrada a Magdalena Contreras fijos. Desde `pipeline/`:

```bash
git show defed7d:public/descargas/larga.gpx > cache/larga-original.gpx
git show defed7d:src/data/routes/larga.json > cache/larga-original.json
node turn-around.mjs cache/larga-original.gpx 19.298872,-99.150753 ciudad 19.3042144,-99.2390697
node anchor.mjs ciudad-corredor.json ciudad-0.json 19.44064,-99.20378   # imprime los nodos fijos
node longest.mjs 2 60 5 ciudad-0.json <nodos fijos>
node realize.mjs long-5-2-fijo.json ciudad-crudo.json
node tidy.mjs ciudad-crudo.json ciudad-nodos.json   # quita rodeos por calle
node extend.mjs ciudad-nodos.json 19.2657,-99.2940 dinamos-polanco-nodos.json 19.44064,-99.20378   # la subida, por el camino más corto
node append-back.mjs ciudad-nodos.json cache/larga-original.gpx larga-nodos.json   # la ciclopista del sur tiene los dos sentidos
node build-route.mjs larga larga-nodos.json
node build-route.mjs dinamos-polanco dinamos-polanco-nodos.json --titulo="Museo Jumex a Los Dinamos"
```

`points.overpassql` y `places.overpassql` van en `cache/pts.json` y `cache/poi.json`. Si faltan las denuncias, la ruta queda marcada como sin datos (`crime_gap`) y la página lo dice.

Las denuncias de La más larga vienen de la versión anterior, solo donde las dos van por las mismas calles: `node carry-crime.mjs cache/larga-original.json larga`. El resto está en `crime_gaps` (59.7 de 177.5 km), así que su total es parcial.

### Retos

Un reto por mes (`#/retos`): La más larga en 12 pasos. Todos salen de Huipulco y cada mes terminan más lejos, hasta la ruta completa en diciembre. Dónde corta cada uno está en `retos.mjs`, y los textos en `src/data.ts`. Hay que volver a generarlos si cambia La más larga:

```bash
node retos.mjs && node make-index.mjs
```

### Letras

`letters.mjs` busca dónde dibujar una letra con calles: prueba miles de lugares, tamaños y giros, respeta los sentidos y se queda con los trazos que más se parecen. Evita vías rápidas; avenidas principales y andadores cuestan más, pero no están prohibidos.

```bash
node letters.mjs C 19.35,-99.20,19.45,-99.12 60   # deja las 6 mejores en cache/letra-C-0.json, letra-C-1.json, ...
node build-route.mjs letra-c letra-C-nodos.json --titulo="Letra C"
```

`node letters.mjs 2027` busca un número completo en una sola rodada: acomoda cada cifra por separado y las une por calle. El 2027 publicado se rueda del 7 hacia el 2, por los sentidos de las calles.

La búsqueda es al azar: cada corrida da opciones distintas y conviene escoger a ojo. El abecedario publicado se escogió así, en una zona de unos 3 por 4 km del centro; su línea exacta está en cada GPX. `SHAPES` tiene el trazo de cada letra. La altitud sale del modelo Copernicus de 90 m, el mismo de Open-Meteo. La página toma del índice todas las rutas `letra-*`, sin tocar `src/data.ts`.

`make-index.mjs` conserva la red ciclista de fondo; `--red` la regenera y necesita los datos de toda la ciudad.

Para agregar una ruta: generar `src/data/routes/<id>.json`, sumarla a `make-index.mjs` y a `ROUTES` en `src/data.ts`.

### Talleres de bici

`src/data/talleres.json` tiene todos los de la ciudad; la página calcula cuáles le quedan cerca a cada ruta (`src/tabs/talleres.ts`), así que una ruta nueva no necesita nada. Salen del [DENUE del INEGI](https://www.inegi.org.mx/app/descarga/?ti=6) (actividad 811493, noviembre de 2026) y de OpenStreetMap. El DENUE solo cubre la CDMX aquí: en el Estado de México y Morelos solo hay lo de OpenStreetMap. Las tiendas que no dicen si reparan quedan fuera. Overture Maps solo sirve para confirmar: un taller queda sin confirmar si ninguna otra fuente reciente lo tiene, y eso no prueba que cerró. Para quitar uno que ya cerró, sumar su `"lat,lon"` a `talleres-cerrados.json`; los avisos de **¿Ya cerró?** llegan a la tabla `sugerencias`. Para actualizar, bajar el CSV de la entidad 09 y el resultado de `talleres.overpassql` en `cache/talleres.json`, correr `talleres-overture.sql` con DuckDB, y luego:

```bash
node talleres.mjs cache/denue_inegi_09_.csv
```

### Tiempos

Cada ruta y cada letra tiene una lista de tiempos con el usuario de Strava que escribe cada quien, sin verificar (`src/tabs/tiempos.ts`). Se guardan en el proyecto `rutas-cdmx` de Supabase, y `src/tiempos-api.ts` tiene su dirección y su llave pública. Sin esos datos, cada tiempo se queda solo en el navegador de quien lo escribe.

Para usar otra base: correr ahí `supabase/migrations/` y cambiar esos dos datos (nunca poner la llave secreta). El plan gratis se pausa tras una semana casi sin visitas; se reactiva desde el panel. Al agregar una ruta hay que sumar su distancia a la tabla `rutas`. Para ocultar un tiempo, marcar `oculto` en la tabla `tiempos`.

Strava: su API solo permite mostrar los datos de un atleta a ese mismo atleta, así que lo que venga de ahí no puede salir en la lista pública.

### Vista 3D

En las rutas (no en las letras) el botón **3D** abre el mapa con relieve, y **Recorrer la ruta** mueve la cámara a lo largo del trazo. Está en `src/vista3d.ts` (botones, siempre cargado) y `src/map3d.ts` (MapLibre GL, cerca de 1 MB, se descarga solo al abrirla).

- Relieve: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) en AWS, sin llave. Se dibuja 1.5 veces más alto que el real (`EXAG`); los metros que se leen son los reales.
- Imagen: la misma foto satelital de Esri del mapa normal.
- Necesita WebGL y conexión. **Dónde entrar** y **Riesgo** regresan al mapa normal.

### Pasaporte de retos

`#/pasaporte` le da a cada ciclista una tarjeta con 12 sellos y un QR, sin cuenta (`src/pasaporte.ts`). Pide un correo, uno por pasaporte, que no se verifica ni sale en la tarjeta: sirve para que el organizador la encuentre desde `#/sellar` si alguien pierde su enlace. El código va en el enlace, así que guardar el enlace es guardar la tarjeta. El QR abre ese mismo enlace y sirve igual si un día la tarjeta pasa a Apple Wallet o Google Wallet.

Los sellos los pone un organizador: abre una vez `#/sellar/<clave>` en su teléfono y desde ahí escanea. La base revisa la clave en cada sello y solo guarda su hash, en la tabla `organizadores`. Para cambiarla, borrar la fila y poner otra:

```bash
CLAVE=$(openssl rand -hex 24); echo "$CLAVE"; printf %s "$CLAVE" | sha256sum   # el hash va en clave_hash
```

La clave nunca va en el repositorio. Las tablas están en `supabase/migrations/0009_pasaporte.sql` y `0010_pasaporte_correo.sql`.

### Sugerencias y apoyo

`#/sugerencias` manda una sugerencia a la tabla `sugerencias` del mismo proyecto de Supabase (`src/hoja.ts`). La página no puede leerlas: se ven en el panel, en Table Editor, y ahí se marca `atendida`. Cinco por hora por conexión.

`#/apoyar` lleva al enlace de pago de `src/apoyo.ts`, donde cada quien pone su monto. Sin enlace, solo se ve en el borrador.

## Límites

Los trazos dependen de lo que está mapeado en OpenStreetMap y no se han recorrido en persona. La ciclovía puede estar cerrada, invadida o en obra: revisa el trazo antes de salir.

Datos: © OpenStreetMap (ODbL), Open-Meteo, FGJ CDMX, INEGI (DENUE 11/2026).
