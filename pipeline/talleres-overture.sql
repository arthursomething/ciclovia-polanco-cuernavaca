-- Negocios de bici de Overture Maps (páginas de Facebook, Foursquare, Microsoft) en la zona -> cache/overture.json
-- duckdb < talleres-overture.sql   (cambiar la versión: https://docs.overturemaps.org/release/latest/)
INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';
COPY (
  SELECT names.primary AS name, phones, confidence, round((bbox.ymin + bbox.ymax) / 2, 6) AS lat, round((bbox.xmin + bbox.xmax) / 2, 6) AS lon
  FROM read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=places/type=place/*')
  WHERE bbox.xmin BETWEEN -99.38 AND -98.93 AND bbox.ymin BETWEEN 19.1 AND 19.6
    AND (taxonomy.primary IN ('bike_store', 'bike_repair_maintenance') OR regexp_matches(lower(strip_accents(names.primary)), '\b(bici|bike|cicl[ie]|cleta)'))
) TO 'cache/overture.json' (ARRAY true);
