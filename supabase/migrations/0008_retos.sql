-- Los 12 retos del año. La fila de 'dinamos' se queda: la ruta ya no está en la página, pero puede tener sugerencias.
insert into public.rutas (id, km) values
  ('reto-enero', 14.8),
  ('reto-febrero', 29.6),
  ('reto-marzo', 44.5),
  ('reto-abril', 59.2),
  ('reto-mayo', 73.6),
  ('reto-junio', 89.5),
  ('reto-julio', 104.8),
  ('reto-agosto', 118.3),
  ('reto-septiembre', 133.1),
  ('reto-octubre', 147.9),
  ('reto-noviembre', 164.1),
  ('reto-diciembre', 177.5)
on conflict (id) do update set km = excluded.km;
