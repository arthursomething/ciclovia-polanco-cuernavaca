insert into public.rutas (id, km) values ('letra-2027', 6.9) on conflict (id) do update set km = excluded.km;
