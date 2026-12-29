[out:json][timeout:280];
area["ISO3166-2"="MX-CMX"][admin_level=4]->.a;
(
  node(area.a)["highway"~"^(crossing|traffic_signals)$"];
  node(area.a)["barrier"];
);
out body;
