-- Pasaporte de los retos: una tarjeta por ciclista con 12 sellos y un QR. Los sellos solo los pone quien tenga una clave de organizador.
-- Igual que los tiempos: nadie lee ni escribe las tablas directo, solo a través de las funciones.
create table public.pasaportes (
  codigo text primary key check (codigo ~ '^[0-9A-HJKMNP-TV-Z]{16}$'), -- al azar (80 bits); es lo que lleva el QR
  apodo text check (apodo ~ '^[[:alnum:]_][[:alnum:] ._''-]{0,29}$'),  -- opcional; es el único dato de la persona
  creado timestamptz not null default now()
);
create index on public.pasaportes (creado);

create table public.sellos (
  pasaporte text not null references public.pasaportes (codigo) on delete cascade,
  reto text not null references public.rutas (id) on update cascade check (reto like 'reto-%'),
  puesto timestamptz not null default now(),
  primary key (pasaporte, reto)
);
create index on public.sellos (reto);

-- Quién puede sellar. Solo se guarda el hash de la clave; borrar la fila le quita el permiso
create table public.organizadores (clave_hash text primary key check (clave_hash ~ '^[0-9a-f]{64}$'), nombre text not null, creado timestamptz not null default now());

alter table public.pasaportes enable row level security;
alter table public.sellos enable row level security;
alter table public.organizadores enable row level security;
revoke all on public.pasaportes, public.sellos, public.organizadores from anon, authenticated;

create function public.ver_pasaporte(p_codigo text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v json;
begin
  select json_build_object('codigo', p.codigo, 'apodo', p.apodo, 'sellos', coalesce(
    (select json_object_agg(s.reto, (s.puesto at time zone 'America/Mexico_City')::date) from public.sellos s where s.pasaporte = p.codigo), '{}'::json))
  into v from public.pasaportes p where p.codigo = p_codigo;
  if v is null then raise exception 'no_existe'; end if;
  return v;
end $$;

create function public.crear_pasaporte(p_apodo text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ip text; v_codigo text; v_bytes bytea := extensions.gen_random_bytes(16);
  v_apodo text := nullif(regexp_replace(btrim(coalesce(p_apodo, '')), '\s+', ' ', 'g'), '');
  h json := nullif(current_setting('request.headers', true), '')::json;
begin
  if v_apodo !~ '^[[:alnum:]_][[:alnum:] ._''-]{0,29}$' then raise exception 'apodo_invalido'; end if;
  -- Límite amplio: en una rodada, muchos teléfonos pueden salir por la misma conexión
  v_ip := encode(extensions.digest('pasaporte:' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''), 'sha256'), 'hex');
  delete from public.tiempos_intentos where en < now() - interval '1 hour';
  if (select count(*) from public.tiempos_intentos where ip = v_ip) >= 40
    or (select count(*) from public.pasaportes where creado > now() - interval '1 day') >= 1000 then raise exception 'muchos_intentos'; end if;
  insert into public.tiempos_intentos (ip) values (v_ip);

  select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(v_bytes, i) & 31) + 1, 1), '' order by i) into v_codigo from generate_series(0, 15) i;
  insert into public.pasaportes (codigo, apodo) values (v_codigo, v_apodo);
  return v_codigo;
end $$;

create function public.es_organizador(p_clave text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizadores where clave_hash = encode(extensions.digest(coalesce(p_clave, ''), 'sha256'), 'hex'))
$$;

-- Pone (o quita, si fue un error) el sello de un reto y regresa el pasaporte como quedó
create function public.sellar(p_clave text, p_codigo text, p_reto text, p_quitar boolean default false)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_organizador(p_clave) then raise exception 'sin_permiso'; end if;
  if not exists (select 1 from public.pasaportes where codigo = p_codigo) then raise exception 'no_existe'; end if;
  if p_reto is null or p_reto not like 'reto-%' or not exists (select 1 from public.rutas where id = p_reto) then raise exception 'reto_desconocido'; end if;
  if p_quitar then delete from public.sellos where pasaporte = p_codigo and reto = p_reto;
  else insert into public.sellos (pasaporte, reto) values (p_codigo, p_reto) on conflict do nothing; end if;
  return public.ver_pasaporte(p_codigo);
end $$;

revoke execute on function public.ver_pasaporte, public.crear_pasaporte, public.es_organizador, public.sellar from public;
grant execute on function public.ver_pasaporte, public.crear_pasaporte, public.es_organizador, public.sellar to anon, authenticated;
