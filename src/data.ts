import index from './data/index.json';

export type LatLon = [number, number];
/** 0 calle · 1 ciclovía separada · 2 ciclocarril pintado · 3 carril bus-bici */
export type Facility = 0 | 1 | 2 | 3;

export interface Unclear { kind: 'otro' | 'banqueta' | 'calle' | 'sin_marcar' | 'sendero'; km0: number; km1: number; len: number; start: LatLon; end: LatLon; via?: string }
export interface Bridge { km: number; len: number; pt: LatLon }
export interface Entry { km: number; lat: number; lon: number; name: string; kind: 'avenida' | 'peatonal' | 'calle' | 'escaleras' | 'servicio'; cls: string; bridge: boolean }
export interface Crossing { km: number; lat: number; lon: number; name: string; crossing: string; street: string; major: boolean }
export interface Barrier { km: number; lat: number; lon: number; name: string; barrier: string }
export interface House { km: number; lat: number; lon: number; dist: number; type: string }
export interface HouseZone { km0: number; km1: number; n: number; close: number; pt: LatLon }
export interface CrimeBin { km0: number; km1: number; total: number; violent: number; bike: number; night: number; pt: LatLon }
export interface Landmark { name: string; km: number; lat: number; lon: number }
export interface KmPost { km: number; pt: LatLon; place: string }
export interface Detour { name: string; L: number; via: string; pts: LatLon[] }
export interface Invasion { z: number; km0: number; km1: number; status: string; title: string; where: string; why: string; alts: Detour[]; seg: LatLon[] }
export interface Leg { km0: number; km1: number; name: string; fac: Facility; pt: LatLon }
export interface Metro { km: number; lat: number; lon: number; name: string; dist: number }

export interface RouteData {
  total_km: number; gain_smooth: number; ele0: number; ele1: number; ele_max: number;
  path: LatLon[]; cum: number[]; ext: LatLon[]; ext_km: number;
  unclear: Unclear[]; bridges: Bridge[]; entries: Entry[]; crossings: Crossing[];
  barriers: Barrier[]; houses: House[]; house_zones: HouseZone[]; profile: { km: number; ele: number }[];
  crime: CrimeBin[]; landmarks: Landmark[]; kms: KmPost[]; invasions: Invasion[];
  /** Solo en rutas calculadas: guía calle por calle, tipo de carril por tramo [km0, km1, tipo] y metro cercano. */
  legs?: Leg[]; infra?: [number, number, Facility][]; metro?: Metro[];
  /** Solo en las letras: metros por andador o banqueta sin ciclovía. */
  walk?: number;
  /** Tramo [km0, km1] sin datos de denuncias: hoy, la ruta completa. No es lo mismo que cero denuncias. */
  crime_gap?: [number, number];
  /** Tramos [km0, km1] sin denuncias descargadas: el total de la ruta es parcial. */
  crime_gaps?: [number, number][];
}

export type RouteId = 'cuernavaca' | 'circuito' | 'larga' | 'dinamos-polanco' | `letra-${string}` | `reto-${string}`;
/** La galería muestra un grupo a la vez: rutas para ir a un lugar, el reto de cada mes, o rutas que dibujan una letra. */
export type Group = 'rutas' | 'retos' | 'letras';
export interface WxPoint { name: string; short: string; lat: number; lon: number; ele: number }
export interface RouteMeta {
  id: RouteId; group: Group; kind: string; title: string; heading: string; blurb: string; files: [string, string][]; wx: [WxPoint, WxPoint]; wxNote: string; loop: boolean;
  km: number; up: number; pct: number; streets: number; mix: number[]; crimes: number; perKm: number | null; eleMin: number; eleMax: number; spark: number[]; gapKm?: number; line: LatLon[];
}

type Raw = Omit<RouteMeta, 'id' | 'group' | 'kind' | 'title' | 'heading' | 'blurb' | 'files' | 'wx' | 'wxNote' | 'loop'> & { wx: { lat: number; lon: number; ele: number }[] };
const I = index as unknown as Record<RouteId, Raw>;
const make = (id: RouteId, t: Pick<RouteMeta, 'kind' | 'title' | 'heading' | 'blurb' | 'files' | 'wxNote' | 'loop'>, names: [string, string][]): RouteMeta =>
  ({ id, group: id.startsWith('letra-') ? 'letras' : id.startsWith('reto-') ? 'retos' : 'rutas', ...I[id], ...t, wx: I[id].wx.map((p, i) => ({ ...p, name: names[i][0], short: names[i][1] })) as [WxPoint, WxPoint] });

/** Las letras (y el 2027, que queda antes de la A) salen solas del índice: basta con generar src/data/routes/letra-<x>.json. */
const letter = (id: RouteId): RouteMeta => {
  const x = id.slice(6).toUpperCase(), year = /^\d+$/.test(x), t = year ? x : `Letra ${x}`, loop = id === 'letra-d' || id === 'letra-o';
  return make(id, {
    kind: 'Dibujo', title: t, heading: t, loop, blurb: '', files: [['Ruta (GPX)', `${id}.gpx`]],
    wxNote: year ? 'Hoy y los próximos 4 días en la salida y la llegada.' : 'Hoy y los 4 días siguientes. Todas las letras están en el centro, así que comparten pronóstico.',
  }, [['Inicio', 'Salida'], loop ? ['Punto más lejano', 'Lejano'] : ['Fin', 'Llegada']]);
};

/** Un reto por mes, de enero a diciembre: La más larga en 12 pasos. Dónde corta cada uno está en pipeline/retos.mjs. */
const RETOS: [mes: string, meta: string, corto: string, blurb: string][] = [
  ['enero', 'Metro Lázaro Cárdenas', 'L. Cárdenas', 'Para empezar el año: de Huipulco al metro Lázaro Cárdenas, casi todo por Tlalpan y planito.'],
  ['febrero', 'Ángel Urraza', 'Del Valle', 'Lo de enero y un poco más: bajas por Lázaro Cárdenas y terminas en la Del Valle.'],
  ['marzo', 'Metro San Antonio Abad', 'San A. Abad', 'Le das la vuelta a la Del Valle y a la Narvarte, y cierras en San Antonio Abad, a un paso del Centro.'],
  ['abril', 'Acueducto de Chapultepec', 'Chapultepec', 'Aquí ya cruzas el Centro: pasas por la Alameda y Garibaldi, y acabas en el acueducto.'],
  ['mayo', 'Centro de Azcapotzalco', 'Azcapo', 'Subes al norte por la México-Tacuba hasta el centro de Azcapotzalco.'],
  ['junio', 'Ángel de la Independencia', 'El Ángel', 'Medio año, medio camino. Te toca festejar en el Ángel.'],
  ['julio', 'Metro San Pedro de los Pinos', 'San Pedro', 'El primero de más de 100 km. Pasas Polanco y Chapultepec, y terminas en San Pedro de los Pinos.'],
  ['agosto', 'Metro Chilpancingo', 'Chilpancingo', 'El último planito: das la vuelta por la Condesa y la Roma, y llegas a Chilpancingo.'],
  ['septiembre', 'Vía del tren, Unidad Independencia', 'U. Indep.', 'Dejas la ciudad plana y agarras la vía del tren a Cuernavaca. Ojo: aquí empieza la subida.'],
  ['octubre', 'Parque Lineal, Ajusco', 'Ajusco', 'Ahora sí, a subir: por la ciclopista hasta el Parque Lineal del Ajusco.'],
  ['noviembre', 'El Sifón', 'El Sifón', 'Ya en el bosque, hasta El Sifón. Llévate agua y algo para el frío.'],
  ['diciembre', 'Fierro del Toro', 'F. del Toro', 'La más larga completa, de Huipulco a Fierro del Toro. Si llegaste hasta aquí, ya la tienes.'],
];
const reto = ([mes, meta, corto, blurb]: (typeof RETOS)[number], i: number): RouteMeta => make(`reto-${mes}`, {
  kind: `Mes ${i + 1} de 12`, title: `Reto de ${mes}`, heading: `Reto de ${mes}`, loop: false, blurb,
  files: [['Ruta (GPX)', `reto-${mes}.gpx`]],
  wxNote: 'Hoy y los próximos 4 días en la salida y la llegada.' + (i < 8 ? '' : ' La llegada está más arriba que Huipulco: cuando llegas ya hace más frío.'),
}, [['Huipulco', 'Salida'], [meta, corto]]);
/** El reto del mes en curso, en la Ciudad de México. */
export const retoActual = (): RouteId => `reto-${RETOS[+new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }).slice(5, 7) - 1][0]}`;

/** Para agregar una ruta: generar sus datos con pipeline/ y sumarla aquí. */
export const ROUTES: RouteMeta[] = [
  make('cuernavaca', {
    kind: 'Vía histórica', title: 'Soumaya a El Sifón', heading: 'Ciclovía de Soumaya a El Sifón', loop: false,
    blurb: 'La antigua vía del tren a Cuernavaca, de Polanco al bosque del Ajusco. Casi todo es de subida.',
    files: [['Ruta (GPX)', 'ciclovia-cuernavaca-soumaya-sifon.gpx'], ['Capas (KML)', 'ciclovia-cuernavaca-capas.kml']],
    wxNote: 'Hoy y los próximos 4 días en los dos extremos de la ruta. El Sifón está 660 m más arriba que Polanco: casi siempre hace más frío y llueve antes.',
  }, [['Polanco', 'Polanco'], ['El Sifón', 'Sifón']]),
  make('circuito', {
    kind: 'Circuito', title: 'Vuelta a la ciudad', heading: 'Vuelta a la ciudad', loop: true,
    blurb: 'Sales de Polanco, le das la vuelta a la ciudad y regresas al mismo lugar.',
    files: [['Ruta (GPX)', 'circuito.gpx']],
    wxNote: 'Hoy y los próximos 4 días en la salida y en el punto más al sur del circuito.',
  }, [['Polanco', 'Polanco'], ['Extremo sur', 'Sur']]),
  make('larga', {
    kind: 'De punta a punta', title: 'La más larga', heading: 'La ruta más larga por ciclovía', loop: false,
    blurb: 'De Huipulco a Fierro del Toro, ya casi en Morelos. Cruzas toda la ciudad y al final subes el Ajusco.',
    files: [['Ruta (GPX)', 'larga.gpx']],
    wxNote: 'Hoy y los próximos 4 días en la salida y la llegada. Fierro del Toro está 700 m más arriba que Huipulco: cuando llegas ya hace más frío.',
  }, [['Huipulco', 'Salida'], ['Fierro del Toro', 'Llegada']]),
  make('dinamos-polanco', {
    kind: 'Al bosque', title: 'Polanco a Los Dinamos', heading: 'De Polanco a Los Dinamos', loop: false,
    blurb: 'Sales del Museo Jumex, rodeas el centro y el sur por ciclovía y subes al Cuarto Dinamo. Los últimos 9 km son por carretera.',
    files: [['Ruta (GPX)', 'dinamos-polanco.gpx']],
    wxNote: 'Hoy y los próximos 4 días en la salida y la llegada. El Cuarto Dinamo está más de 800 m arriba que Polanco: cuando llegas ya hace más frío.',
  }, [['Museo Jumex', 'Salida'], ['Cuarto Dinamo', 'Llegada']]),
  ...RETOS.map(reto),
  ...(Object.keys(I) as RouteId[]).filter((id) => id.startsWith('letra-')).sort().map(letter),
];

/** Datos completos de la ruta abierta. Cambia con loadRoute(); los módulos la leen en vivo. */
export let D: RouteData;
export let R: RouteMeta;
const files = import.meta.glob<{ default: unknown }>('./data/routes/*.json');

export async function loadRoute(id: RouteId) {
  const data = (await files[`./data/routes/${id}.json`]()).default as RouteData;
  return { data, meta: ROUTES.find((r) => r.id === id)! };
}
export function setRoute(data: RouteData, meta: RouteMeta) { D = data; R = meta; }
