/*
  Dónde se guardan los tiempos. Con SUPABASE lleno, en la base compartida (supabase/migrations).
  Vacío, solo en este navegador: sirve para revisar el diseño, y la página lo avisa.
  La llave es la pública ("publishable"): puede ir en el código, porque la base solo acepta las funciones de supabase/migrations.
*/
const SUPABASE = { url: 'https://ghmyacxifuiqecyzbkpd.supabase.co', key: 'sb_publishable_RdAeO2q7r0hILPqmnu51lg_lXkSBt43' };
export const SHARED = !!SUPABASE.url;

export interface Tiempo { id: string; apodo: string; segundos: number; fecha: string; origen: 'manual' | 'strava'; mio: boolean }
export type Nuevo = Pick<Tiempo, 'apodo' | 'segundos'>;
/** La fecha es el día en que se sube el tiempo, no la escribe nadie. */
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });

// El navegador recuerda el apodo y una clave al azar, que permite borrar los tiempos propios sin tener cuenta
interface Yo { apodo: string; clave: string }
const YO = 'tiempos-yo';
let yo: Yo | null = null;
export function me(): Yo {
  if (yo) return yo;
  try { yo = JSON.parse(localStorage.getItem(YO) || 'null'); } catch { /* almacenamiento no disponible */ }
  if (!yo?.clave) {
    yo = { apodo: '', clave: Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('') };
    remember('');
  }
  return yo;
}
function remember(apodo: string) {
  yo = { ...me(), apodo };
  try { localStorage.setItem(YO, JSON.stringify(yo)); } catch { /* ignorar */ }
}

export async function rpc<T>(fn: string, body: object): Promise<T> {
  const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SUPABASE.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) {
    let code = '';
    try { code = JSON.parse(text).message; } catch { /* respuesta sin JSON */ }
    throw new Error(code || `Error ${r.status}`);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

type Local = Record<string, Tiempo[]>;
const LOCAL = 'tiempos-prueba';
const readLocal = (): Local => { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}'); } catch { return {}; } };
const writeLocal = (d: Local) => localStorage.setItem(LOCAL, JSON.stringify(d));

export async function list(ruta: string): Promise<Tiempo[]> {
  if (SHARED) return rpc('ver_tiempos', { p_ruta: ruta, p_clave: me().clave });
  // Igual que la base: solo el mejor de cada apodo
  const seen = new Set<string>();
  return (readLocal()[ruta] ?? []).sort((a, b) => a.segundos - b.segundos)
    .filter((t) => { const k = t.apodo.toLowerCase(); return !seen.has(k) && !!seen.add(k); });
}
export async function add(ruta: string, t: Nuevo): Promise<string> {
  let id = String(Date.now());
  if (SHARED) id = await rpc('agregar_tiempo', { p_ruta: ruta, p_apodo: t.apodo, p_segundos: t.segundos, p_clave: me().clave });
  else { const d = readLocal(); (d[ruta] ??= []).push({ ...t, id, fecha: today(), origen: 'manual', mio: true }); writeLocal(d); }
  remember(t.apodo);
  return id;
}
export async function remove(ruta: string, id: string): Promise<void> {
  if (SHARED) return rpc('borrar_tiempo', { p_id: id, p_clave: me().clave });
  const d = readLocal(); d[ruta] = (d[ruta] ?? []).filter((t) => t.id !== id); writeLocal(d);
}
