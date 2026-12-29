[out:json][timeout:280];
area["ISO3166-2"="MX-CMX"][admin_level=4]->.a;
(
  node(area.a)["railway"="station"]["name"];
  nwr(area.a)["tourism"~"^(attraction|museum|viewpoint|artwork)$"]["name"];
  nwr(area.a)["historic"]["name"];
  nwr(area.a)["leisure"~"^(park|garden|nature_reserve|track|stadium|sports_centre)$"]["name"];
  nwr(area.a)["amenity"~"^(marketplace|library|theatre|arts_centre)$"]["name"];
  nwr(area.a)["place"="square"]["name"];
);
out tags center;
