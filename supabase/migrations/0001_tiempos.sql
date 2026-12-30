-- Tiempos que comparten los ciclistas en cada ruta y cada letra.
-- La página usa la llave pública, así que nadie lee ni escribe las tablas directo: solo a través de las tres funciones.
create extension if not exists pgcrypto with schema extensions;

create table public.rutas (id text primary key, km numeric not null check (km > 0));

create table public.tiempos (
  id uuid primary key default gen_random_uuid(),
  ruta text not null references public.rutas (id) on update cascade,
  apodo text not null check (apodo ~ '^[[:alnum:]][[:alnum:] ._-]{1,19}$'),
  segundos integer not null check (segundos between 60 and 604800),
  fecha date not null,
  -- 'manual' hoy. 'strava' queda reservado: su API no permite mostrar los datos de un atleta a otras personas.
  origen text not null default 'manual' check (origen in ('manual', 'strava')),
  dueno text not null,               -- hash de la clave que guarda el navegador; permite borrar lo propio
  oculto boolean not null default false, -- para moderar desde el panel sin borrar
  creado timestamptz not null default now()
);
create index on public.tiempos (ruta, segundos);

-- Límite por conexión: solo guarda un hash, y solo durante una hora
create table public.tiempos_intentos (ip text not null, en timestamptz not null default now());
create index on public.tiempos_intentos (ip, en);

alter table public.rutas enable row level security;
alter table public.tiempos enable row level security;
alter table public.tiempos_intentos enable row level security;
revoke all on public.rutas, public.tiempos, public.tiempos_intentos from anon, authenticated;

-- El mejor tiempo de cada quien en una ruta
create function public.ver_tiempos(p_ruta text, p_clave text default '')
returns table (id uuid, apodo text, segundos integer, fecha date, origen text, mio boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.apodo, b.segundos, b.fecha, b.origen, b.mio from (
    select distinct on (t.dueno, lower(t.apodo)) t.id, t.apodo, t.segundos, t.fecha, t.origen, t.creado,
      t.dueno = encode(extensions.digest(p_clave, 'sha256'), 'hex') as mio
    from public.tiempos t
    where t.ruta = p_ruta and not t.oculto and t.origen = 'manual'
    order by t.dueno, lower(t.apodo), t.segundos, t.creado
  ) b order by b.segundos, b.creado limit 100
$$;

create function public.agregar_tiempo(p_ruta text, p_apodo text, p_segundos integer, p_fecha date, p_clave text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_km numeric; v_id uuid; v_ip text;
  h json := nullif(current_setting('request.headers', true), '')::json;
begin
  select km into v_km from public.rutas where id = p_ruta;
  if v_km is null then raise exception 'ruta_desconocida'; end if;
  if length(coalesce(p_clave, '')) < 32 then raise exception 'clave_invalida'; end if;
  if p_segundos is null or v_km * 3600 / greatest(p_segundos, 1) not between 2 and 45 then raise exception 'tiempo_invalido'; end if;
  if p_fecha is null or p_fecha < date '2000-01-01' or p_fecha > (now() at time zone 'America/Mexico_City')::date then raise exception 'fecha_invalida'; end if;

  v_ip := encode(extensions.digest(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''), 'sha256'), 'hex');
  delete from public.tiempos_intentos where en < now() - interval '1 hour';
  if (select count(*) from public.tiempos_intentos where ip = v_ip) >= 20 then raise exception 'muchos_intentos'; end if;
  insert into public.tiempos_intentos (ip) values (v_ip);

  insert into public.tiempos (ruta, apodo, segundos, fecha, dueno)
  values (p_ruta, regexp_replace(btrim(p_apodo), '\s+', ' ', 'g'), p_segundos, p_fecha, encode(extensions.digest(p_clave, 'sha256'), 'hex'))
  returning id into v_id;
  return v_id;
end $$;

create function public.borrar_tiempo(p_id uuid, p_clave text)
returns void language sql security definer set search_path = '' as $$
  delete from public.tiempos where id = p_id and dueno = encode(extensions.digest(p_clave, 'sha256'), 'hex')
$$;

revoke execute on function public.ver_tiempos, public.agregar_tiempo, public.borrar_tiempo from public;
grant execute on function public.ver_tiempos, public.agregar_tiempo, public.borrar_tiempo to anon, authenticated;
