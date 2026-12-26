[out:json][timeout:180];
area["ISO3166-2"="MX-CMX"][admin_level=4]->.a;
(
  way(area.a)["highway"="cycleway"];
  way(area.a)["highway"]["cycleway"~"^(lane|track|opposite_lane|opposite_track|share_busway|separate)$"];
  way(area.a)["highway"]["cycleway:left"~"^(lane|track|share_busway)$"];
  way(area.a)["highway"]["cycleway:right"~"^(lane|track|share_busway)$"];
  way(area.a)["highway"]["cycleway:both"~"^(lane|track|share_busway)$"];
  way(area.a)["highway"~"^(path|footway|pedestrian)$"]["bicycle"="designated"];
);
out body geom;
