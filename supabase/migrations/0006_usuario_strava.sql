-- La columna apodo guarda ahora el usuario de Strava que escribe cada quien (no se verifica): hasta 30 caracteres, y puede llevar _ al inicio o apóstrofo.
alter table public.tiempos drop constraint tiempos_apodo_check;
alter table public.tiempos add constraint tiempos_apodo_check check (apodo ~ '^[[:alnum:]_][[:alnum:] ._''-]{1,29}$');
