-- Cada pasaporte nuevo va ligado a un correo (uno por correo). No se verifica y no sale en la tarjeta: solo sirve para que el organizador la encuentre.
alter table public.pasaportes add column correo text check (correo = lower(correo) and char_length(correo) <= 254 and correo ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
create unique index on public.pasaportes (correo); -- los de prueba, de antes de pedirlo, quedan sin correo

drop function public.crear_pasaporte(text);
create function public.crear_pasaporte(p_correo text, p_apodo text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ip text; v_codigo text; v_bytes bytea := extensions.gen_random_bytes(16);
  v_correo text := lower(btrim(coalesce(p_correo, '')));
  v_apodo text := nullif(regexp_replace(btrim(coalesce(p_apodo, '')), '\s+', ' ', 'g'), '');
  h json := nullif(current_setting('request.headers', true), '')::json;
begin
  if char_length(v_correo) > 254 or v_correo !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'correo_invalido'; end if;
  if v_apodo !~ '^[[:alnum:]_][[:alnum:] ._''-]{0,29}$' then raise exception 'apodo_invalido'; end if;
  -- Límite amplio: en una rodada, muchos teléfonos pueden salir por la misma conexión
  v_ip := encode(extensions.digest('pasaporte:' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''), 'sha256'), 'hex');
  delete from public.tiempos_intentos where en < now() - interval '1 hour';
  if (select count(*) from public.tiempos_intentos where ip = v_ip) >= 40
    or (select count(*) from public.pasaportes where creado > now() - interval '1 day') >= 1000 then raise exception 'muchos_intentos'; end if;
  insert into public.tiempos_intentos (ip) values (v_ip);

  select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(v_bytes, i) & 31) + 1, 1), '' order by i) into v_codigo from generate_series(0, 15) i;
  insert into public.pasaportes (codigo, apodo, correo) values (v_codigo, v_apodo, v_correo) on conflict (correo) do nothing;
  if not found then return null; end if; -- ya hay uno con ese correo. Sin excepción, para que el intento sí cuente en el límite
  return v_codigo;
end $$;

-- Solo para el organizador: el código del pasaporte de un correo, o nada si no hay
create function public.buscar_pasaporte(p_clave text, p_correo text)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_organizador(p_clave) then raise exception 'sin_permiso'; end if;
  return (select codigo from public.pasaportes where correo = lower(btrim(p_correo)));
end $$;

revoke execute on function public.crear_pasaporte, public.buscar_pasaporte from public;
grant execute on function public.crear_pasaporte, public.buscar_pasaporte to anon, authenticated;
