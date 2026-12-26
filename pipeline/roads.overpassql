[out:json][timeout:280][maxsize:1500000000];
area["ISO3166-2"="MX-CMX"][admin_level=4]->.a;
way(area.a)["highway"~"^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|unclassified|living_street|pedestrian|cycleway|path|footway|service)$"]["access"!~"^(private|no)$"]["service"!~"^(parking_aisle|driveway|drive-through)$"];
out body geom;
