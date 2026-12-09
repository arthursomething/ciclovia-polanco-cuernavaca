# Ciclovía Polanco–Cuernavaca

Mapa interactivo de la ciclovía del antiguo Ferrocarril México–Cuernavaca, del Museo Soumaya (Polanco) a la cicloestación El Sifón (Tlalpan): 45.8 km, 777 m de subida acumulada.

- **Tramo a tramo:** todo lo que encuentras en la ruta, ordenado por kilómetro: tramos confusos, cruces de avenidas, puentes, casas construidas sobre la vía y sus rodeos, zonas con más denuncias.
- **Dónde entrar:** entradas por calle, andadores, puentes y bolardos. Toca el mapa (o usa tu ubicación) para ver las 5 entradas más cercanas.
- **Clima:** pronóstico de hoy y los 4 días siguientes en Polanco (2,269 m) y El Sifón (2,933 m), con probabilidad de lluvia por hora y avisos de frío, viento y UV. Se consulta en vivo cada vez que abres la página.
- **Perfil y riesgo:** altimetría y denuncias de la FGJ CDMX a menos de 150 m del trazo. Incluye descargas en GPX y KML.

## Uso

```bash
npm install
npm run dev       # servidor local
npm run build     # build estático en dist/
npm run deploy    # publica dist/ en la rama gh-pages
```

## Estructura

```
src/
  data/route.json   trazo y capas (extraídos de OpenStreetMap, octubre 2026)
  data.ts           tipos de los datos y extremos de la ruta
  map.ts            mapa Leaflet y capas
  tabs/tramos.ts    lista tramo a tramo
  tabs/entrar.ts    entradas y "más cercano a mí"
  tabs/clima.ts     pronóstico a 5 días (Open-Meteo)
  tabs/perfil.ts    gráficas de altimetría y denuncias
public/descargas/   ruta en GPX y capas en KML
```

## Datos

- Trazo, cruces, entradas y construcciones: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).
- Elevación y clima: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). El pronóstico no necesita API key.
- Denuncias: carpetas de investigación de la FGJ CDMX, [datos abiertos](https://datos.cdmx.gob.mx/), 2023–2024.

OpenStreetMap no tiene todas las construcciones ni todos los cambios recientes en la vía: confirma con la capa satelital o con las fotos de Mapillary antes de salir.
