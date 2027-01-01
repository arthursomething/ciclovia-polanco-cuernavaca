// Busca cada taller en Google y guarda solo el id del lugar (lo único que Google deja conservar) -> src/data/google-ids.json
//   GOOGLE_PLACES_KEY=... node google-ids.mjs [cuántos]     (Text Search Pro: una consulta por taller, 5,000 gratis al mes)
// Nombre, punto y estado se usan solo para decidir si es el mismo taller; no se escriben.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const KEY = process.env.GOOGLE_PLACES_KEY || 'proxy', data = new URL('../src/data/', import.meta.url), F = new URL('google-ids.json', data);
const S = JSON.parse(readFileSync(new URL('talleres.json', data))), ids = existsSync(F) ? JSON.parse(readFileSync(F)) : {};
const GEN = new Set('taller de bicicletas bicicleta bicis bici reparacion reparadora servicio servicios y el la los las del mantenimiento casa bike bikes refacciones para en mexico venta accesorios a agencia'.split(' '));
const words = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [], own = (s) => words(s).filter((w) => !GEN.has(w) && w.length > 2);
const dist = (s, l) => Math.hypot((s[0] - l.latitude) * 110574, (s[1] - l.longitude) * 104990), isBike = (p) => /bicycle/.test((p.types ?? []).join()) || /bici|bike|cicl|cleta/i.test(p.displayName?.text ?? '');
const count = { nombre: 0, lugar: 0, 'sin coincidencia': 0, cerrado: 0 }, todo = S.filter((s) => !ids[`${s[0]},${s[1]}`]).slice(0, +process.argv[2] || undefined);
async function one(s) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.types,places.businessStatus' }, body: JSON.stringify({ textQuery: s[2], languageCode: 'es', regionCode: 'MX', pageSize: 10, locationBias: { circle: { center: { latitude: s[0], longitude: s[1] }, radius: 300 } } }) });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
  const c = ((await res.json()).places ?? []).filter(isBike).map((p) => ({ p, d: dist(s, p.location), same: own(p.displayName.text).some((w) => own(s[2]).includes(w)) })).sort((a, b) => a.d - b.d);
  const hit = c.find((x) => x.same && x.d < 300) ?? c.find((x) => x.d < 40);
  if (!hit) { count['sin coincidencia']++; return; }
  ids[`${s[0]},${s[1]}`] = hit.p.id; count[hit.same ? 'nombre' : 'lugar']++; if (hit.p.businessStatus === 'CLOSED_PERMANENTLY') count.cerrado++;
}
try { for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(one)); } finally { writeFileSync(F, JSON.stringify(ids)); console.log(todo.length, 'consultas', count); }
