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
  /** Tramo [km0, km1] sin datos de denuncias: hoy, la ruta completa. No es lo mismo que cero denuncias. */
  crime_gap?: [number, number];
  /** Tramos [km0, km1] sin denuncias descargadas: el total de la ruta es parcial. */
  crime_gaps?: [number, number][];
}

export type RouteId = 'cuernavaca' | 'circuito' | 'larga' | 'dinamos' | 'dinamos-polanco' | 'letra-c' | 'letra-d' | 'letra-m' | 'letra-x';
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

const letter = (l: 'c' | 'd' | 'm' | 'x', blurb: string, from: string, to: string): RouteMeta => make(`letra-${l}`, {
  kind: 'Dibujo', title: `Letra ${l.toUpperCase()}`, heading: `Letra ${l.toUpperCase()}`, loop: l === 'd', blurb,
  files: [['Ruta (GPX)', `letra-${l}.gpx`]],
  wxNote: `Hoy y los 4 días siguientes en ${l === 'd' ? 'la salida y el punto más lejano' : 'la salida y la llegada'}.`,
}, [[from, 'Salida'], [to, l === 'd' ? 'Lejano' : 'Llegada']]);

/** Para agregar una ruta: generar sus datos con pipeline/ y sumarla aquí. */
export const ROUTES: RouteMeta[] = [
  make('cuernavaca', {
    kind: 'Vía histórica', title: 'Soumaya a El Sifón', heading: 'Ciclovía de Soumaya a El Sifón', loop: false,
    blurb: 'La antigua vía del tren a Cuernavaca, de Polanco al bosque del Ajusco. Casi todo es subida.',
    files: [['Ruta (GPX)', 'ciclovia-cuernavaca-soumaya-sifon.gpx'], ['Capas (KML)', 'ciclovia-cuernavaca-capas.kml']],
    wxNote: 'Hoy y los 4 días siguientes en los dos extremos de la ruta. El Sifón está 660 m más arriba que Polanco: casi siempre hace más frío y llueve antes.',
  }, [['Polanco', 'Polanco'], ['El Sifón', 'Sifón']]),
  make('circuito', {
    kind: 'Circuito', title: 'Vuelta a la ciudad', heading: 'Vuelta a la ciudad', loop: true,
    blurb: 'Un anillo que sale de Polanco y regresa al mismo punto, por el sur, el oriente y el norte.',
    files: [['Ruta (GPX)', 'circuito.gpx']],
    wxNote: 'Hoy y los 4 días siguientes en la salida y en el punto más al sur del circuito.',
  }, [['Polanco', 'Polanco'], ['Extremo sur', 'Sur']]),
  make('larga', {
    kind: 'Reto', title: 'La más larga', heading: 'La ruta más larga por ciclovía', loop: false,
    blurb: 'De Huipulco a Fierro del Toro, en el límite con Morelos. Cruza la ciudad entera y termina con la subida al Ajusco.',
    files: [['Ruta (GPX)', 'larga.gpx']],
    wxNote: 'Hoy y los 4 días siguientes en la salida y la llegada. Fierro del Toro está 700 m más arriba que Huipulco: llegas cansado y con más frío.',
  }, [['Huipulco', 'Salida'], ['Fierro del Toro', 'Llegada']]),
  make('dinamos', {
    kind: 'Reto', title: 'Huipulco a Los Dinamos', heading: 'De Huipulco a Los Dinamos, la larga', loop: false,
    blurb: 'Recorre la ciudad por ciclovía y sube al Cuarto Dinamo. Los últimos 9 km son por la carretera del bosque.',
    files: [['Ruta (GPX)', 'dinamos.gpx']],
    wxNote: 'Hoy y los 4 días siguientes en la salida y la llegada. El Cuarto Dinamo está más de 800 m más arriba que Huipulco: llegas cansado y con más frío.',
  }, [['Huipulco', 'Salida'], ['Cuarto Dinamo', 'Llegada']]),
  make('dinamos-polanco', {
    kind: 'Reto', title: 'Polanco a Los Dinamos', heading: 'De Polanco a Los Dinamos', loop: false,
    blurb: 'Sale del Museo Jumex, rodea el centro y el sur por ciclovía y sube al Cuarto Dinamo. Los últimos 9 km son por carretera.',
    files: [['Ruta (GPX)', 'dinamos-polanco.gpx']],
    wxNote: 'Hoy y los 4 días siguientes en la salida y la llegada. El Cuarto Dinamo está más de 800 m más arriba que Polanco: llegas cansado y con más frío.',
  }, [['Museo Jumex', 'Salida'], ['Cuarto Dinamo', 'Llegada']]),
  letter('c', 'Por el Centro y la Doctores, sobre Balderas y Niños Héroes. Empieza junto al metro Isabel la Católica.', 'Isabel la Católica', 'Obrera'),
  letter('d', 'Sube por Vértiz hasta la Doctores y baja por la ciclovía de San Antonio Abad y Tlalpan. Termina donde empieza.', 'Vértiz y Diagonal San Antonio', 'San Antonio Abad'),
  letter('m', 'Por el Parque de los Venados y la Portales. El primer pico queda sobre División del Norte.', 'Uxmal', 'Portales'),
  letter('x', 'Por la Condesa y la Roma: el cruce queda junto al Parque España. Tiene tramos de andador donde toca bajarse de la bici.', 'Roma', 'Insurgentes'),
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
