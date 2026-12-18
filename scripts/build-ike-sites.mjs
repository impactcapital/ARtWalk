// Converts the Ike KML export into apps/walker/public/data/ike-sites.geojson.
// Each location appears twice in the KML (suffix 1 and 2) at identical coordinates; we merge them into one site.
import { readFileSync, writeFileSync } from "node:fs";

const src = new URL("../data/ike/MIA-IKE-600_map_pins.kml", import.meta.url);
const out = new URL("../apps/walker/public/data/ike-sites.geojson", import.meta.url);

const kml = readFileSync(src, "utf8");
const re = /<name>([^<]+)<\/name>\s*<Point>\s*<coordinates>([^<]+)<\/coordinates>/g;

const sites = new Map();
for (const m of kml.matchAll(re)) {
  const panel = m[1].trim();
  const [lon, lat] = m[2].trim().split(",").map(Number);
  const parsed = /^MIA-IKE-(\d+)([A-Z])(\d)$/.exec(panel);
  if (!parsed || !Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new Error(`Unexpected placemark: ${panel} ${m[2]}`);
  }
  const [, group, letter] = parsed;
  const id = `MIA-IKE-${group}${letter}`;
  const site = sites.get(id) ?? { id, group, lon, lat, panels: [] };
  if (site.lon !== lon || site.lat !== lat) {
    throw new Error(`Panels of ${id} have different coordinates`);
  }
  site.panels.push(panel);
  sites.set(id, site);
}

const features = [...sites.values()]
  .sort((a, b) => a.id.localeCompare(b.id))
  .map((s) => ({
    type: "Feature",
    id: s.id,
    geometry: { type: "Point", coordinates: [s.lon, s.lat] },
    properties: { id: s.id, group: s.group, panels: s.panels.sort() },
  }));

writeFileSync(out, JSON.stringify({ type: "FeatureCollection", features }));
console.log(`${features.length} sites from ${[...sites.values()].reduce((n, s) => n + s.panels.length, 0)} placemarks`);
