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

export type RouteId = 'cuernavaca' | 'circuito' | 'larga' | 'dinamos' | 'dinamos-polanco' | `letra-${string}`;
/** La galería muestra un grupo a la vez: rutas para ir a un lugar, o rutas que dibujan una letra. */
export type Group = 'rutas' | 'letras';
export interface WxPoint { name: string; short: string; lat: number; lon: number; ele: number }
export interface RouteMeta {
  id: RouteId; group: Group; kind: string; title: string; heading: string; blurb: string; files: [string, string][]; wx: [WxPoint, WxPoint]; wxNote: string; loop: boolean;
  km: number; up: number; pct: number; streets: number; mix: number[]; crimes: number; perKm: number | null; eleMin: number; eleMax: number; spark: number[]; gapKm?: number; line: LatLon[];
}

type Raw = Omit<RouteMeta, 'id' | 'group' | 'kind' | 'title' | 'heading' | 'blurb' | 'files' | 'wx' | 'wxNote' | 'loop'> & { wx: { lat: number; lon: number; ele: number }[] };
const I = index as unknown as Record<RouteId, Raw>;
const make = (id: RouteId, t: Pick<RouteMeta, 'kind' | 'title' | 'heading' | 'blurb' | 'files' | 'wxNote' | 'loop'>, names: [string, string][]): RouteMeta =>
  ({ id, group: id.startsWith('letra-') ? 'letras' : 'rutas', ...I[id], ...t, wx: I[id].wx.map((p, i) => ({ ...p, name: names[i][0], short: names[i][1] })) as [WxPoint, WxPoint] });

/** Las letras (y el 2027, que queda antes de la A) salen solas del índice: basta con generar src/data/routes/letra-<x>.json. */
const letter = (id: RouteId): RouteMeta => {
  const x = id.slice(6).toUpperCase(), year = /^\d+$/.test(x), t = year ? x : `Letra ${x}`, loop = id === 'letra-d' || id === 'letra-o';
  return make(id, {
    kind: 'Dibujo', title: t, heading: t, loop, blurb: '', files: [['Ruta (GPX)', `${id}.gpx`]],
    wxNote: year ? 'Así va a estar donde empiezas y donde terminas.' : 'Las letras están todas en el centro, así que el clima es el mismo para cualquiera.',
  }, [['Inicio', 'Salida'], loop ? ['Punto más lejano', 'Lejano'] : ['Fin', 'Llegada']]);
};

/** Para agregar una ruta: generar sus datos con pipeline/ y sumarla aquí. */
export const ROUTES: RouteMeta[] = [
  make('cuernavaca', {
    kind: 'Vía histórica', title: 'Soumaya a El Sifón', heading: 'Ciclovía de Soumaya a El Sifón', loop: false,
    blurb: 'Por aquí pasaba el tren a Cuernavaca. Ahora la ruedas de Polanco hasta el bosque del Ajusco, casi toda de subida.',
    files: [['Ruta (GPX)', 'ciclovia-cuernavaca-soumaya-sifon.gpx'], ['Capas (KML)', 'ciclovia-cuernavaca-capas.kml']],
    wxNote: 'El Sifón está 660 m más arriba que Polanco, así que casi siempre hace más frío y llueve antes. Llévate algo para taparte.',
  }, [['Polanco', 'Polanco'], ['El Sifón', 'Sifón']]),
  make('circuito', {
    kind: 'Circuito', title: 'Vuelta a la ciudad', heading: 'Vuelta a la ciudad', loop: true,
    blurb: 'Para sumar km sin sufrir en las subidas. Son 39, casi todos por ciclovía, y terminas donde empezaste: en Polanco.',
    files: [['Ruta (GPX)', 'circuito.gpx']],
    wxNote: 'Checa los dos lados: puede estar seco en Polanco y lloviendo en el sur.',
  }, [['Polanco', 'Polanco'], ['Extremo sur', 'Sur']]),
  make('larga', {
    kind: 'Reto', title: 'La más larga', heading: 'La ruta más larga por ciclovía', loop: false,
    blurb: 'Son 177 km, casi todos por ciclovía, y cuando ya no traes piernas te toca subir el Ajusco. Para un día con muchas ganas.',
    files: [['Ruta (GPX)', 'larga.gpx']],
    wxNote: 'Fierro del Toro está 700 m más arriba que Huipulco. Sales con calor y llegas con frío, así que llévate algo para taparte.',
  }, [['Huipulco', 'Salida'], ['Fierro del Toro', 'Llegada']]),
  make('dinamos', {
    kind: 'Reto', title: 'Huipulco a Los Dinamos', heading: 'De Huipulco a Los Dinamos', loop: false,
    blurb: 'Son 148 km y lo más pesado está al final: 9 km de subida por carretera hasta el Cuarto Dinamo. Lleva agua y comida.',
    files: [['Ruta (GPX)', 'dinamos.gpx']],
    wxNote: 'El Cuarto Dinamo está más de 800 m arriba que Huipulco. Sales con calor y llegas con frío, así que llévate algo para taparte.',
  }, [['Huipulco', 'Salida'], ['Cuarto Dinamo', 'Llegada']]),
  make('dinamos-polanco', {
    kind: 'Reto', title: 'Polanco a Los Dinamos', heading: 'De Polanco a Los Dinamos', loop: false,
    blurb: 'Para subir a los Dinamos sin aventarte los 148 km desde Huipulco. Los últimos 9 son de subida por carretera, y sí se sienten.',
    files: [['Ruta (GPX)', 'dinamos-polanco.gpx']],
    wxNote: 'El Cuarto Dinamo está más de 800 m arriba que Polanco. Sales con calor y llegas con frío, así que llévate algo para taparte.',
  }, [['Museo Jumex', 'Salida'], ['Cuarto Dinamo', 'Llegada']]),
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
