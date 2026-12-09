import raw from './data/route.json';

export type LatLon = [number, number];

export interface Unclear { kind: 'otro' | 'banqueta' | 'calle' | 'sin_marcar' | 'sendero'; km0: number; km1: number; len: number; start: LatLon; end: LatLon }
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
export interface NetWay { id: string; name: string; pts: LatLon[] }

export interface RouteData {
  total_km: number; gain: number; gain_smooth: number; ele0: number; ele1: number; ele_max: number;
  path: LatLon[]; cum: number[]; ext: LatLon[]; ext_km: number;
  network: NetWay[]; unclear: Unclear[]; bridges: Bridge[]; entries: Entry[]; crossings: Crossing[];
  barriers: Barrier[]; houses: House[]; house_zones: HouseZone[]; profile: { km: number; ele: number }[];
  crime: CrimeBin[]; landmarks: Landmark[]; kms: KmPost[]; invasions: Invasion[];
}

export const D = raw as unknown as RouteData;

/** Inicio y final de la ruta, usados para el pronóstico. */
export const ENDS = {
  start: { name: 'Polanco', sub: 'Museo Soumaya', lat: D.landmarks[0].lat, lon: D.landmarks[0].lon, ele: D.ele0 },
  end: { name: 'El Sifón', sub: 'Cicloestación', lat: D.landmarks[D.landmarks.length - 1].lat, lon: D.landmarks[D.landmarks.length - 1].lon, ele: D.ele1 },
};
