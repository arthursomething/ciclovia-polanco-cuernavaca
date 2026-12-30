-- La fecha ya no se pide: es el día en que se sube el tiempo, en la Ciudad de México.
alter table public.tiempos alter column fecha set default (now() at time zone 'America/Mexico_City')::date;

drop function public.agregar_tiempo(text, text, integer, date, text);
create function public.agregar_tiempo(p_ruta text, p_apodo text, p_segundos integer, p_clave text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_km numeric; v_id uuid; v_ip text;
  h json := nullif(current_setting('request.headers', true), '')::json;
begin
  select km into v_km from public.rutas where id = p_ruta;
  if v_km is null then raise exception 'ruta_desconocida'; end if;
  if length(coalesce(p_clave, '')) < 32 then raise exception 'clave_invalida'; end if;
  if p_segundos is null or v_km * 3600 / greatest(p_segundos, 1) not between 2 and 45 then raise exception 'tiempo_invalido'; end if;

  v_ip := encode(extensions.digest(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''), 'sha256'), 'hex');
  delete from public.tiempos_intentos where en < now() - interval '1 hour';
  if (select count(*) from public.tiempos_intentos where ip = v_ip) >= 20 then raise exception 'muchos_intentos'; end if;
  insert into public.tiempos_intentos (ip) values (v_ip);

  insert into public.tiempos (ruta, apodo, segundos, dueno)
  values (p_ruta, regexp_replace(btrim(p_apodo), '\s+', ' ', 'g'), p_segundos, encode(extensions.digest(p_clave, 'sha256'), 'hex'))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.agregar_tiempo from public;
grant execute on function public.agregar_tiempo to anon, authenticated;
