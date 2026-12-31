-- Sugerencias sobre rutas y funciones. Cualquiera puede mandar una; la página no puede leerlas: solo se ven desde el panel de Supabase.
create table public.sugerencias (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('ruta', 'funcion', 'otra')),
  ruta text references public.rutas (id) on update cascade on delete set null, -- vacío: una ruta nueva, o no aplica
  texto text not null check (char_length(texto) between 5 and 1000),
  atendida boolean not null default false,
  creado timestamptz not null default now()
);
create index on public.sugerencias (ruta);
create index on public.sugerencias (creado);
alter table public.sugerencias enable row level security;
revoke all on public.sugerencias from anon, authenticated;

create function public.enviar_sugerencia(p_tipo text, p_ruta text, p_texto text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ip text; v_texto text := btrim(coalesce(p_texto, ''), E' \t\r\n');
  h json := nullif(current_setting('request.headers', true), '')::json;
begin
  if p_tipo is null or p_tipo not in ('ruta', 'funcion', 'otra') then raise exception 'tipo_invalido'; end if;
  if char_length(v_texto) not between 5 and 1000 then raise exception 'texto_invalido'; end if;
  if p_ruta is not null and not exists (select 1 from public.rutas where id = p_ruta) then raise exception 'ruta_desconocida'; end if;

  -- Mismo registro por conexión que los tiempos, con otro hash para que cada límite cuente aparte
  v_ip := encode(extensions.digest('sugerencia:' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), ''), 'sha256'), 'hex');
  delete from public.tiempos_intentos where en < now() - interval '1 hour';
  if (select count(*) from public.tiempos_intentos where ip = v_ip) >= 5
    or (select count(*) from public.sugerencias where creado > now() - interval '1 day') >= 300 then raise exception 'muchos_intentos'; end if;
  insert into public.tiempos_intentos (ip) values (v_ip);

  insert into public.sugerencias (tipo, ruta, texto) values (p_tipo, case when p_tipo = 'ruta' then p_ruta end, v_texto);
end $$;
revoke execute on function public.enviar_sugerencia from public;
grant execute on function public.enviar_sugerencia to anon, authenticated;
